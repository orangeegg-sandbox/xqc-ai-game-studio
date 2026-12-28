import { createReadStream, existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { opendir } from 'node:fs/promises';
import { basename, dirname, join, parse, relative, sep } from 'node:path';
import { appRoot, checkPart, localDirectory, within } from './locations.mjs';
import { digest, requireThat, StudioError } from './files.mjs';

const unavailable = 'Choose an existing game folder without links.';
const switched = 'The connected game folder changed. Connect it again.';
const excluded =
  /^(?:\.|node_modules$|library$|obj$|bin$|logs$|temp$|intermediate$|deriveddatacache$|binaries$|saved$|packages$|usersettings$)/i;
const entries = {
  godot: /\.tscn$/i,
  three: /(?:^|\/)index\.html$|\.(?:gltf|glb|scene\.json)$/i,
  unity: /\.(?:unity|prefab)$/i,
  unreal: /\.(?:umap|uproject)$/i,
  custom: /\.(?:tscn|html|scene|level|gltf|glb|unity|umap|scene\.json|level\.json)$/i,
};

function identity(root) {
  const stat = lstatSync(root, { bigint: true });
  return stat.dev + '/' + stat.ino;
}

// A connection is an explicit local host choice. Never infer one from a plan,
// a deliverable, a review, or a backup imported into a different workspace.
export function gameDirectory(input, store, project) {
  let root;
  try {
    root = localDirectory(input);
  } catch {
    throw new StudioError(unavailable);
  }
  const protectedRoots = [appRoot, realpathSync(dirname(store.base)), store.folder(project)];
  requireThat(
    root !== parse(root).root && !protectedRoots.some((p) => within(root, p) || within(p, root)),
    'Select a game folder outside Studio and its project storage.',
  );
  for (let dir = root; dirname(dir) !== dir; dir = dirname(dir)) {
    requireThat(
      !/^\.(?:gamestudio|studio)$/i.test(basename(dir)) && !existsSync(join(dir, '.gamestudio')),
      'Select a game folder outside Studio and its project storage.',
    );
  }
  return { root, identity: identity(root) };
}

export function checkGameRoot(game) {
  try {
    if (
      localDirectory(game.root) === game.root &&
      identity(game.root) === game.identity &&
      !existsSync(join(game.root, '.gamestudio'))
    )
      return;
  } catch {}
  throw new StudioError(switched, 409);
}

// Internal paths are always from the scanned index. Re-check every segment
// before reading or writing because a project may move while Studio is open.
function fileInfo(root, path, limit) {
  const error = 'This game file is unavailable, linked or too large.';
  try {
    const parts = path.split('/');
    for (const part of parts) {
      checkPart(part);
      requireThat(!part.startsWith('.'), error);
    }
    const full = join(root, ...parts);
    requireThat(within(root, full) && localDirectory(dirname(full)) === dirname(full), error, 409);
    const meta = lstatSync(full);
    requireThat(
      meta.isFile() && !meta.isSymbolicLink() && meta.nlink === 1 && meta.size <= limit,
      error,
      409,
    );
    return {
      full,
      mode: meta.mode,
      size: meta.size,
      stamp: [meta.dev, meta.ino, meta.size, meta.mtimeMs, meta.ctimeMs].join('/'),
    };
  } catch {
    throw new StudioError(error, 409);
  }
}

export function gameFile(root, path, limit = 2 * 1024 * 1024) {
  const { full, mode, size } = fileInfo(root, path, limit);
  try {
    const bytes = readFileSync(full);
    if (bytes.length === size) return { full, mode, bytes };
  } catch {}
  throw new StudioError('The scene changed. Refresh the scene list.', 409);
}

export function gameText(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    if (!text.includes('\0')) return text;
  } catch {}
  throw new StudioError('The selected scene is not UTF-8 text.', 422);
}

// A map can be much larger than a text outline. Bind its capture request to
// the actual bytes without loading an entire Unreal map into server memory.
export async function sceneDigest(game, path, signal) {
  const limit = 256 * 1024 * 1024;
  checkGameRoot(game);
  const file = fileInfo(game.root, path, limit);
  const sum = createHash('sha256');
  try {
    let total = 0;
    for await (const bytes of createReadStream(file.full, { signal, highWaterMark: 256 * 1024 })) {
      total += bytes.length;
      if (total > file.size) break;
      sum.update(bytes);
    }
    checkGameRoot(game);
    if (total === file.size && fileInfo(game.root, path, limit).stamp === file.stamp)
      return sum.digest('hex');
  } catch (error) {
    if (signal.aborted) throw error;
  }
  throw new StudioError('The scene changed. Refresh the scene list.', 409);
}

const ignoredName = (name) => {
  if (excluded.test(name)) return true;
  try {
    checkPart(name);
    return false;
  } catch {
    return true;
  }
};

// Bounded, async indexing avoids blocking Studio on large existing projects.
// No scripts, package managers, project imports or network requests run here.
export async function walkGame(root, visit, signal) {
  let seen = 0,
    limited = false;
  async function walk(directory, depth) {
    if (depth > 14) {
      limited = true;
      return;
    }
    if (localDirectory(directory) !== directory || existsSync(join(directory, '.gamestudio'))) return;
    for await (const entry of await opendir(directory)) {
      signal?.throwIfAborted();
      if (++seen > 25000) {
        limited = true;
        break;
      }
      if (ignoredName(entry.name) || entry.isSymbolicLink()) continue;
      const file = join(directory, entry.name);
      if (entry.isDirectory()) await walk(file, depth + 1);
      else if (entry.isFile()) {
        if (visit(relative(root, file).split(sep).join('/')) === false) {
          seen = Infinity;
          limited = true;
          break;
        }
      }
    }
  }
  try {
    await walk(root, 0);
  } catch (error) {
    if (error instanceof StudioError || signal?.aborted) throw error;
    throw new StudioError('The selected game folder could not be indexed.', 409);
  }
  return limited;
}

export async function gameIndex(game, signal, allowEmptyWeb = false) {
  const { root, kind } = game;
  checkGameRoot(game);
  let marker;
  let main;
  if (kind === 'godot') {
    requireThat(existsSync(join(root, 'project.godot')), 'Select the folder containing project.godot.');
    marker = 'project.godot';
    const settings = gameText(gameFile(root, marker).bytes);
    requireThat(/^\s*config_version\s*=\s*5\s*$/m.test(settings), 'Choose a Godot 4 project.');
    main = settings.match(/^\s*run\/main_scene="res:\/\/([^"\n]+)"/m)?.[1];
  } else if (kind === 'unity') {
    requireThat(
      existsSync(join(root, 'Assets')) && existsSync(join(root, 'ProjectSettings', 'ProjectVersion.txt')),
      'Select the Unity folder containing Assets and ProjectSettings.',
    );
    marker = 'ProjectSettings/ProjectVersion.txt';
    gameFile(root, marker);
    requireThat(
      lstatSync(join(root, 'Assets')).isDirectory() && !lstatSync(join(root, 'Assets')).isSymbolicLink(),
      unavailable,
    );
  } else if (kind === 'three') {
    marker = ['index.html', 'package.json'].find((name) => existsSync(join(root, name)));
  } else if (kind === 'unreal') {
    let inspected = 0;
    for await (const item of await opendir(root)) {
      signal?.throwIfAborted();
      if (++inspected > 25000) break;
      if (item.isFile() && !ignoredName(item.name) && /\.uproject$/i.test(item.name)) {
        marker = item.name;
        break;
      }
    }
  }
  const scenes = [];
  let count = 0;
  const limited = await walkGame(
    root,
    (path) => {
      count++;
      if (!entries[kind].test(path)) return;
      scenes.push(path);
      if (scenes.length >= 1000) return false;
    },
    signal,
  );
  if (kind === 'three' && !marker) marker = scenes.find((p) => p.endsWith('/index.html'));
  // Only Chat's explicit new web game flow may connect a blank directory.
  // This is a read-only connection. No placeholder files are created here.
  if (kind === 'three' && !marker && allowEmptyWeb && !count) {
    const dir = await opendir(root);
    try {
      requireThat(!(await dir.read()), 'Choose an empty folder or an existing web game.');
    } finally { await dir.close(); }
    return { scenes: [], limited: false, emptyWeb: true };
  }
  if (kind === 'three') requireThat(marker, 'Choose a web project with index.html or package.json.');
  if (kind === 'unreal') requireThat(marker, 'Choose a folder containing an Unreal .uproject file.');
  if (kind === 'custom') requireThat(count, 'Choose a game folder with project files.');
  if (marker) gameFile(root, marker);
  const score = (p) =>
    p === main || p === 'index.html' || (kind === 'unity' && /\.unity$/i.test(p))
      ? 0
      : p.endsWith('/index.html')
        ? 1
        : /\.uproject$/i.test(p)
          ? 3
          : 2;
  scenes.sort((a, b) => score(a) - score(b) || a.localeCompare(b, 'en'));
  checkGameRoot(game);
  return { scenes, limited };
}

// Read-only scene outlines for other engine types. Do not try to parse a
// binary map as text or claim to have inspected an unopened native editor.
export function inspectOther(game, path) {
  const { size } = fileInfo(game.root, path, Infinity);
  const info = { path, size, nodes: [], cameras: [] };
  if (/\.(?:glb|umap)$/i.test(path) || size > 2 * 1024 * 1024) {
    return info;
  }
  const { bytes } = gameFile(game.root, path);
  info.hash = digest(bytes);
  const node = (type, name) => {
    if (typeof name === 'string' && name.length && info.nodes.length < 500)
      info.nodes.push({
        path: String(info.nodes.length + 1),
        name: name.slice(0, 140),
        type,
        properties: [],
      });
  };
  let text;
  try {
    text = gameText(bytes);
  } catch (error) {
    // Unity binary scenes and custom binary formats can still use a capture kit.
    if (game.kind === 'unity' || game.kind === 'custom') return info;
    throw error;
  }
  if (/\.(?:unity|prefab)$/i.test(path)) {
    for (const block of text.split(/^--- !u!/m))
      if (/^1\s/.test(block)) node('GameObject', block.match(/^\s*m_Name:\s*([^\r\n]+)/m)?.[1]);
  } else if (/\.(?:gltf|scene\.json|level\.json|uproject)$/i.test(path)) {
    try {
      const json = JSON.parse(text);
      for (const n of Array.isArray(json?.nodes) ? json.nodes : []) node('Node', n?.name);
      for (const n of Array.isArray(json?.Modules) ? json.Modules : []) node('Module', n?.Name);
      for (const n of Array.isArray(json?.Plugins) ? json.Plugins : [])
        if (n?.Enabled) node('Plugin', n?.Name);
      if (json?.object?.type) {
        const queue = [json.object];
        for (let i = 0; i < queue.length && i < 500; i++) {
          const obj = queue[i];
          node('Object3D', obj?.name || obj?.type);
          if (Array.isArray(obj?.children) && queue.length < 500)
            queue.push(...obj.children.slice(0, 500 - queue.length));
        }
      }
    } catch {}
  } else if (/\.html$/i.test(path)) {
    for (const m of text.matchAll(/<(canvas|section|button|main|nav|div)\b[^>]*?\bid=["']([^"'\r\n]+)["']/gi))
      node(m[1], m[2]);
  }
  return info;
}
