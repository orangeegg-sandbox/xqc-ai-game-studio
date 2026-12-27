import {
  closeSync,
  openSync,
  readFileSync,
  lstatSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  fsyncSync,
  existsSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { crc32 } from 'node:zlib';

export class StudioError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function requireThat(ok, message, status) {
  if (!ok) throw new StudioError(message, status);
}
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function directory(path) {
  if (!existsSync(path)) mkdirSync(path, { mode: 0o700 });
  const meta = lstatSync(path);
  requireThat(meta.isDirectory() && !meta.isSymbolicLink(), 'Use a local Studio folder without links.');
  return path;
}
export function readFile(path, limit) {
  const stat = lstatSync(path);
  requireThat(stat.isFile() && !stat.isSymbolicLink() && stat.size <= limit, 'Unexpected file type or size.');
  return readFileSync(path);
}
export function writeAtomic(path, bytes, {mode = 0o600, beforeReplace} = {}) {
  const tmp = join(dirname(path), '.pending-' + randomUUID());
  const fd = openSync(tmp, 'wx', mode);
  try {
    try {
      writeFileSync(fd, bytes);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    beforeReplace?.();
    renameSync(tmp, path);
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}
export function locked(folder, fn) {
  const path = join(folder, '.writing');
  let fd;
  try {
    fd = openSync(path, 'wx', 0o600);
  } catch (e) {
    if (e.code === 'EEXIST')
      throw new StudioError('Another save is in progress. Retry after it finishes.', 409);
    throw e;
  }
  try {
    return fn();
  } finally {
    closeSync(fd);
    unlinkSync(path);
  }
}

// Imports are re-encoded by the browser. Only bounded PNGs become media objects.
export const imageLimit = 8 * 1024 * 1024;
export function pngInfo(bytes) {
  const check = (ok) => requireThat(ok, 'Use an intact PNG up to 8 MB and 4096 pixels per side.');
  check(
    bytes.length >= 57 &&
      bytes.length <= imageLimit &&
      bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
  );
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  check(width > 0 && height > 0 && width <= 4096 && height <= 4096);
  let printed = false;
  for (let at = 8; at <= bytes.length - 12;) {
    const n = bytes.readUInt32BE(at),
      end = at + 8 + n;
    check(end + 4 <= bytes.length);
    const type = bytes.toString('ascii', at + 4, at + 8);
    check(at === 8 ? type === 'IHDR' && n === 13 : type !== 'IHDR');
    check(crc32(bytes.subarray(at + 4, end)) === bytes.readUInt32BE(end));
    if (type === 'IDAT') printed = true;
    if (type === 'IEND') {
      check(printed && n === 0 && end + 4 === bytes.length);
      return { width, height };
    }
    at = end + 4;
  }
  throw new StudioError('Incomplete PNG.');
}
