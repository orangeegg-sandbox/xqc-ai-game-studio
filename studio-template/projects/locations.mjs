import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, isAbsolute, join, parse, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { readFile, requireThat, StudioError, writeAtomic } from './files.mjs';

export const appRoot = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const badPath = 'Choose an existing local folder without links.';
const missing = 'The project folder is unavailable. Check its location or reconnect the drive.';
const invalidName = 'Use a folder name without reserved characters or a trailing space or dot.';
const registered = z.strictObject({
  project: z.uuid(),
  path: z.string().min(1).max(4096),
  device: z.string(),
  inode: z.string(),
  linked: z.uuid().optional(),
});
export const within = (root, path) => {
  const rest = relative(root, path);
  return !isAbsolute(rest) && rest !== '..' && !rest.startsWith('..' + sep);
};
export function checkPart(name) {
  requireThat(
    !!name &&
      name.length <= 180 &&
      !/[<>:"/\\|?*\x00-\x1f]|[ .]$/.test(name) &&
      !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name),
    invalidName,
  );
}

// Resolve only real local directories. Never create missing ancestors or follow
// a link in a saved path when an external drive is removed or replaced.
export function localDirectory(input) {
  requireThat(
    typeof input === 'string' &&
      input.length <= 4096 &&
      isAbsolute(input) &&
      !/^[\\/]{2}|[\x00-\x1f]/.test(input) &&
      (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(input)),
    badPath,
  );
  const root = parse(input).root;
  let current = root;
  for (const part of input.slice(root.length).split(/[\\/]/).filter(Boolean)) {
    checkPart(part);
    current = join(current, part);
    const info = lstatSync(current);
    requireThat(info.isDirectory() && !info.isSymbolicLink(), badPath);
  }
  const actual = realpathSync.native(current);
  requireThat(relative(actual, current) === '', badPath);
  return actual;
}

export function projectLocations(base) {
  // Keep external locations in the private Studio registry only. An import,
  // chat or plan edit can never supply a project binding.
  const pointer = (key) => join(base, key + '.location.json');
  const storage = realpathSync(dirname(base));
  function allowed(path) {
    requireThat(
      !within(appRoot, path) && !within(storage, path) && !within(path, appRoot) && !within(path, storage),
      'Choose a folder outside the Studio application and its private storage.',
    );
  }
  function reference(key) {
    const ref = registered.parse(JSON.parse(readFile(pointer(key), 32768)));
    requireThat(ref.project === key, missing, 409);
    return ref;
  }
  // lstat also sees dangling links. Never replace any existing registry entry.
  const occupied = (path) => !!lstatSync(path, { throwIfNoEntry: false });
  function linked(key) {
    z.uuid().parse(key);
    if (occupied(pointer(key))) return reference(key).linked;
  }
  function existing(input) {
    let path;
    try {
      path = localDirectory(input);
    } catch {
      throw new StudioError(badPath);
    }
    allowed(path);
    const parts = path.toLowerCase().split(sep);
    requireThat(
      dirname(path) !== path &&
        !parts.includes('.gamestudio') &&
        !parts.some(
          (part, i) =>
            part === '.studio' && (!parts[i + 1] || ['projects', 'library'].includes(parts[i + 1])),
        ),
      'Choose an external Studio project folder.',
      409,
    );
    for (let p = dirname(path); ; p = dirname(p)) {
      requireThat(
        !occupied(join(p, 'project.json')),
        'Choose a location outside an existing project folder.',
        409,
      );
      if (dirname(p) === p) break;
    }
    const stat = lstatSync(path, { bigint: true });
    return { path, device: String(stat.dev), inode: String(stat.ino) };
  }
  function checkFree(key, location) {
    z.uuid().parse(key);
    const collision = 'This project or folder is already registered. Open the existing entry in My projects.';
    requireThat(
      !occupied(join(base, key)) && !occupied(pointer(key)) && !occupied(join(base, key + '.removed')),
      collision,
      409,
    );
    for (const file of readdirSync(base)) {
      if (!file.endsWith('.location.json')) continue;
      const id = file.slice(0, -'.location.json'.length);
      if (!z.uuid().safeParse(id).success) continue;
      let ref;
      try {
        ref = reference(id);
      } catch {
        continue;
      }
      requireThat(
        !(ref.device === location.device && ref.inode === location.inode) &&
          !within(ref.path, location.path) &&
          !within(location.path, ref.path),
        collision,
        409,
      );
    }
  }
  function attach(key, location) {
    checkFree(key, location);
    writeFileSync(pointer(key), JSON.stringify({ project: key, ...location, linked: randomUUID() }), {
      flag: 'wx',
      mode: 0o600,
    });
  }
  function detach(key, link) {
    requireThat(linked(key) === z.uuid().parse(link), 'This folder link changed. Reopen My projects.', 409);
    unlinkSync(pointer(key));
  }
  function lookup(key) {
    if (!occupied(pointer(key))) return;
    try {
      const ref = reference(key);
      const path = localDirectory(ref.path);
      allowed(path);
      const stat = lstatSync(path, { bigint: true });
      requireThat(
        !existsSync(join(base, key)) && String(stat.dev) === ref.device && String(stat.ino) === ref.inode,
        missing,
        409,
      );
      return path;
    } catch {
      throw new StudioError(missing, 409);
    }
  }
  function create(key, location, data) {
    const { parent, folder } = z
      .strictObject({
        parent: z.string().trim().min(1).max(4096),
        folder: z.string().min(1).max(180),
      })
      .parse(location);
    checkPart(folder);
    let home;
    try {
      home = localDirectory(parent);
    } catch (e) {
      if (e instanceof StudioError) throw e;
      throw new StudioError(badPath);
    }
    const dest = join(home, folder);
    allowed(dest);
    requireThat(basename(dest) === folder && dirname(dest) === home && dest.length <= 4096, invalidName);
    // Avoid storing a project inside another Studio project's asset/work tree.
    for (let p = home; ; p = dirname(p)) {
      if (existsSync(join(p, 'project.json')))
        throw new StudioError('Choose a location outside an existing project folder.', 409);
      if (dirname(p) === p) break;
    }
    try {
      mkdirSync(dest, { mode: 0o700 });
    } catch (error) {
      if (error.code === 'EEXIST')
        throw new StudioError('This folder already exists. Choose a different folder name.', 409);
      throw new StudioError('Studio cannot create a folder here. Choose another location.');
    }
    const file = join(dest, 'project.json');
    let written = false;
    try {
      const stat = lstatSync(dest, { bigint: true });
      requireThat(stat.isDirectory() && !stat.isSymbolicLink() && !existsSync(pointer(key)), badPath);
      writeAtomic(file, data);
      written = true;
      writeAtomic(
        pointer(key),
        JSON.stringify({
          project: key,
          path: dest,
          device: String(stat.dev),
          inode: String(stat.ino),
        }),
      );
    } catch (error) {
      // Only undo files from this create. Never recursively remove a user's directory.
      try {
        if (written && readFile(file, Buffer.byteLength(data)).toString() === data) unlinkSync(file);
        rmdirSync(dest);
      } catch {}
      throw error;
    }
  }
  return { lookup, create, reference, pointer, existing, checkFree, attach, detach, linked };
}
