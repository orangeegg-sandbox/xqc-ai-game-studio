// File System Access runs only in the user's browser after a native chooser.
// The Studio HTTP service never accepts an engine directory or an absolute path.
import { engineSchema, folderName } from './design.mjs';
const identical = (a, b) => a?.length === b?.length && a?.every((v, i) => v === b[i]);
function check(ok, message) {
  if (!ok) throw Error(message);
}
export async function fingerprint(bytes) {
  const buffer = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buffer)].map((n) => n.toString(16).padStart(2, '0')).join('');
}
function split(path) {
  const parts = path.split('/'),
    name = parts.pop();
  check(
    folderName.safeParse(parts.join('/')).success &&
      /^studio-[\p{L}\p{N}_-]+\.(?:png|glb|fbx|wav|json)$/u.test(name) &&
      path.length < 226,
    'Invalid export path.',
  );
  return { parts, name };
}
async function container(root, parts, create = false) {
  let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
  return dir;
}
async function data(root, path) {
  const { parts, name } = split(path);
  try {
    const dir = await container(root, parts);
    const handle = await dir.getFileHandle(name);
    const file = await handle.getFile();
    check(file.size <= 48 * 1024 * 1024, 'Existing file is too large to check safely.');
    return new Uint8Array(await file.arrayBuffer());
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
}
async function fileExists(root, path) {
  try {
    const parts = path.split('/'),
      name = parts.pop();
    const dir = await container(root, parts);
    await dir.getFileHandle(name);
    return true;
  } catch (e) {
    if (e.name === 'NotFoundError') return false;
    throw e;
  }
}
async function checkEngine(root, engine) {
  if (engine === 'custom') return;
  if (engine === 'unreal') {
    for await (const item of root.values())
      if (item.kind === 'file' && item.name.toLowerCase().endsWith('.uproject')) return;
  } else {
    const marks = {
      godot: ['project.godot'],
      unity: ['ProjectSettings/ProjectVersion.txt'],
      three: ['package.json', 'index.html'],
    }[engine];
    for (const file of marks) if (await fileExists(root, file)) return;
  }
  throw Error('Choose the root folder of the selected engine project.');
}

async function verifiedManifest(bytes) {
  const incoming = JSON.parse(new TextDecoder().decode(bytes));
  const { contentHash, ...body } = incoming;
  const encode = (value) => new TextEncoder().encode(JSON.stringify(value, null, 2) + '\n');
  check(
    contentHash === (await fingerprint(encode(body))) && identical(encode(incoming), bytes),
    'This manifest has local changes.',
  );
  return body;
}
export async function checkPackage(project, profile, files) {
  const config = engineSchema.parse(profile);
  const manifest = config.folders.story + '/studio-' + project.slice(0, 8) + '.json';
  const json = files[manifest];
  check(json, 'Missing export manifest.');
  const meta = await verifiedManifest(json);
  check(
    meta.format === 'studio-game-1' && meta.project === project && meta.engine === config.kind,
    'This package belongs to a different project.',
  );
  const paths = new Set([manifest.toLowerCase()]);
  for (const f of meta.files) {
    const { parts } = split(f.path);
    const target =
      config.folders[
        f.kind === 'hud' || f.kind === 'values' ? 'story' : f.kind === 'timings' ? 'sprite' : f.kind
      ];
    check(
      target === parts.join('/') && !paths.has(f.path.toLowerCase()),
      'Unexpected or duplicate asset path.',
    );
    const bytes = files[f.path];
    check(
      bytes && bytes.length === f.bytes && (await fingerprint(bytes)) === f.sha256,
      'Asset data changed.',
    );
    paths.add(f.path.toLowerCase());
  }
  check(paths.size === Object.keys(files).length, 'Unexpected files in engine package.');
  return { manifest, meta, files };
}

// Only files named in the previous Studio manifest, with exactly the saved
// bytes, can be updated. Files removed from a brief are never deleted.
export async function inspectFolder(root, pack) {
  const { manifest, files, meta } = pack;
  await checkEngine(root, meta.engine);
  const saved = await data(root, manifest);
  const managed = new Map();
  if (saved) {
    try {
      const old = await verifiedManifest(saved);
      if (
        old.format === 'studio-game-1' &&
        old.project === meta.project &&
        old.engine === meta.engine &&
        Array.isArray(old.files)
      ) {
        for (const file of old.files) managed.set(file.path, file.sha256);
        managed.set(manifest, await fingerprint(saved));
      }
    } catch {}
  }
  const result = [];
  for (const path of [...meta.files.map((f) => f.path), manifest]) {
    const before = path === manifest ? saved : await data(root, path);
    const expected = before && (await fingerprint(before));
    const next = files[path];
    const status = !before
      ? 'new'
      : identical(before, next)
        ? 'same'
        : expected === managed.get(path)
          ? 'update'
          : 'conflict';
    result.push({ path, status, expected, after: await fingerprint(next) });
  }
  return result;
}
async function write(root, path, bytes, expected) {
  const { parts, name } = split(path);
  const dir = await container(root, parts, bytes !== null);
  if (bytes === null) {
    await matches(root, path, expected);
    await dir.removeEntry(name);
    return;
  }
  const file = await dir.getFileHandle(name, { create: true });
  let output;
  try {
    output = await file.createWritable({ keepExistingData: false });
    await output.write(bytes);
    // A browser writable stream commits at close. Recheck the visible file
    // after streaming, in case an engine saved while the stream was open.
    if (expected === null)
      check((await file.getFile()).size === 0, 'A new game file appeared while writing.');
    else await matches(root, path, expected);
    await output.close();
  } catch (e) {
    await output?.abort().catch(() => {});
    throw e;
  }
}
async function matches(root, path, expected) {
  const bytes = await data(root, path);
  check(
    (bytes ? await fingerprint(bytes) : null) === expected,
    'A game file changed after inspection. Check the folder again.',
  );
  return bytes;
}
async function transact(root, rows) {
  for (const row of rows) await matches(root, row.path, row.expected);
  const changed = [];
  try {
    for (const row of rows) {
      const prior = await matches(root, row.path, row.expected);
      try {
        await write(root, row.path, row.bytes, row.expected);
      } catch (error) {
        if (!prior) {
          const empty = await data(root, row.path);
          if (empty?.length === 0) await write(root, row.path, null, await fingerprint(empty));
        }
        throw error;
      }
      changed.push({ path: row.path, bytes: prior, expected: row.after, after: row.expected });
      await matches(root, row.path, row.after);
    }
  } catch (e) {
    let partial = false;
    for (const undo of changed.reverse()) {
      try {
        await matches(root, undo.path, undo.expected);
        await write(root, undo.path, undo.bytes, undo.expected);
      } catch {
        partial = true;
      }
    }
    if (partial)
      throw Error('The folder changed while writing. Check the affected files before trying again.');
    throw e;
  }
  return changed.reverse();
}
export async function installPackage(root, pack, preview) {
  const checked = await inspectFolder(root, pack);
  check(JSON.stringify(checked) === JSON.stringify(preview), 'The folder changed. Inspect it again.');
  check(
    !checked.some((r) => r.status === 'conflict'),
    'An existing file has local edits. No files were written.',
  );
  return transact(
    root,
    checked.filter((r) => r.status !== 'same').map((row) => ({ ...row, bytes: pack.files[row.path] })),
  );
}
export async function restorePackage(root, undo) {
  await transact(root, undo);
}
