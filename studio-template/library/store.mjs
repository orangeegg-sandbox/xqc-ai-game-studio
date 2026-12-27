import { readFileSync, mkdirSync, writeFileSync, renameSync, unlinkSync, openSync, closeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { source, snapshot } from './catalog.mjs';

const defaultRoot = fileURLToPath(new URL('../', import.meta.url));

function verified(id, pack) {
  const checked = snapshot(id, pack.revision, pack.entries);
  if (pack.id !== id || checked.hash !== pack.hash) throw Error('Library integrity check failed.');
  return checked;
}

function stateFile(id, root) {
  source(id);
  if (typeof root === 'object') return join(root.storage, 'library', id + '.json');
  // The cache lives outside Vite's served root and outside all active skill directories.
  return resolve(root, '../.studio/library', id + '.json');
}

function bundled(id, root) {
  const file = join(typeof root === 'object' ? root.source : root, 'library/snapshots', id + '.json');
  return verified(id, JSON.parse(readFileSync(file, 'utf8')));
}

export function readState(id, root = defaultRoot) {
  const file = stateFile(id, root);
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'));
    return { current: verified(id, state.current), previous: verified(id, state.previous) };
  } catch (err) {
    return {
      current: bundled(id, root),
      previous: null,
      warning:
        err.code === 'ENOENT'
          ? ''
          : 'Saved update unreadable. Using the bundled copy. Check the local library cache before making changes.',
    };
  }
}

export function readCurrent(id, root) {
  return readState(id, root).current;
}

// One atomic replacement publishes both versions together. Refuse stale previews
// even if a second local dev/preview process has updated the same collection.
export function publish(id, baseHash, targetHash, candidate, root = defaultRoot) {
  const file = stateFile(id, root);
  const lock = file + '.lock';
  const tmp = file + '.' + randomUUID() + '.tmp';
  mkdirSync(dirname(file), { recursive: true });
  const handle = openSync(lock, 'wx');
  try {
    const { current, previous, warning } = readState(id, root);
    if (warning || current.hash !== baseHash) throw Error('Collection changed. Reopen the library.');
    const next = verified(id, candidate ?? previous);
    if (next.hash !== targetHash || next.hash === current.hash)
      throw Error('Review the current preview first.');
    writeFileSync(tmp, JSON.stringify({ current: next, previous: current }), { flag: 'wx' });
    renameSync(tmp, file);
    return { current: next, previous: current };
  } finally {
    closeSync(handle);
    unlinkSync(lock);
    try {
      unlinkSync(tmp);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
}
