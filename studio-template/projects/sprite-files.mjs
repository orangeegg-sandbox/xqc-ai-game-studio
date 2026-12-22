import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { digest, directory, pngInfo, readFile, requireThat, writeAtomic } from './files.mjs';
import { sheetMeta, tagNames } from './sprite-sheet.mjs';

const HEX = /^[a-f0-9]{64}$/;
export const sourceLimit = 6 * 1024 * 1024;

// Aseprite frame headers contain an unsigned duration at byte 8. Leave
// every cel, layer, tag, palette entry and compressed pixel stream intact.
export function retimeSource(bytes, slot, times) {
  requireThat(
    times.length === tagNames(slot).length * 8 &&
      times.every((t) => Number.isInteger(t) && t >= 40 && t <= 2000),
    'Invalid animation timing.',
    422,
  );
  const next = Buffer.from(bytes);
  verifySource(next, slot, (at, i) => next.writeUInt16LE(times[i], at + 8));
  return next;
}
export function verifySource(bytes, slot, frame) {
  requireThat(
    Buffer.isBuffer(bytes) &&
      bytes.length >= 128 &&
      bytes.length <= sourceLimit &&
      bytes.readUInt32LE(0) === bytes.length &&
      bytes.readUInt16LE(4) === 0xa5e0 &&
      bytes.readUInt16LE(6) === tagNames(slot).length * 8 &&
      bytes.readUInt16LE(8) === 64 &&
      bytes.readUInt16LE(10) === 64 &&
      bytes.readUInt16LE(12) === 32,
    'Aseprite 來源必須保留 64 × 64、RGBA 和指定格數。',
    422,
  );
  let at = 128;
  for (let i = 0; i < bytes.readUInt16LE(6); i++) {
    requireThat(at + 16 <= bytes.length && bytes.readUInt16LE(at + 4) === 0xf1fa, '原稿缺少動畫格。', 422);
    const size = bytes.readUInt32LE(at);
    requireThat(size >= 16 && at + size <= bytes.length, '原稿的動畫格不完整。', 422);
    frame?.(at, i);
    at += size;
  }
  requireThat(at === bytes.length, '原稿含有未能識別的資料。', 422);
}
export function nativeFile(folder, key) {
  requireThat(HEX.test(key), 'Unknown source.');
  return join(directory(join(folder, 'sprite-sources')), key + '.aseprite');
}
export function putSource(folder, slot, bytes) {
  verifySource(bytes, slot);
  const key = digest(bytes);
  const path = nativeFile(folder, key);
  if (!existsSync(path)) writeAtomic(path, bytes);
  else requireThat(digest(readFile(path, sourceLimit)) === key, '可編輯原稿已損壞。', 422);
  return key;
}
export function nativeBytes(folder, slot, key) {
  const path = nativeFile(folder, key);
  requireThat(existsSync(path), '找不到分層原稿，請從包含角色原稿的備份還原。', 404);
  const bytes = readFile(path, sourceLimit);
  requireThat(digest(bytes) === key, '分層原稿與紀錄不符。', 422);
  verifySource(bytes, slot);
  return bytes;
}
export function checkAtlas(bytes, slot) {
  const { width, height } = pngInfo(bytes);
  requireThat(
    width === 512 && height === tagNames(slot).length * 64 && bytes[24] === 8 && bytes[25] === 6,
    '圖集的尺寸或透明色彩格式不符。',
    422,
  );
}
export function checkMeta(data, slot) {
  requireThat(Array.isArray(data?.frames) && Array.isArray(data?.meta?.layers), '缺少動畫格或圖層。', 422);
  const times = data.frames.map((f) => f?.duration);
  const layers = data.meta.layers.map((l) => l?.name);
  requireThat(
    times?.length === tagNames(slot).length * 8 &&
      times.every((t) => Number.isInteger(t) && t >= 40 && t <= 2000) &&
      layers?.length >= 1 &&
      layers.length <= 64 &&
      layers.every((n) => typeof n === 'string' && n.length <= 160),
    '請保留原來的動畫標籤，幀長須介乎 40 至 2000 毫秒。',
    422,
  );
  const meta = sheetMeta(slot, times, layers);
  requireThat(isDeepStrictEqual(meta, data), '圖格佈局、角色或腳底定位點有變。', 422);
  return { times, layers };
}
export function sourcesOf(plan) {
  const result = new Map();
  for (const actor of plan.sprites?.characters ?? [])
    for (const v of actor.versions) {
      requireThat(!result.has(v.native) || result.get(v.native) === actor.slot, '原稿的角色類型不符。', 422);
      result.set(v.native, actor.slot);
    }
  return result;
}
