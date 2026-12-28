import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { samplesOf } from './sounds.mjs';
import { assetBlobs } from './design.mjs';
import { imagesOf } from './model.mjs';
import { inspectModel, modelLimit } from './models.mjs';
import { checkWave } from './hotaru-audio.mjs';
import { waveLimit } from './audio-files.mjs';
import { checkAtlas, sourceLimit, sourcesOf, verifySource } from './sprite-files.mjs';
import { digest, imageLimit, pngInfo, readFile, requireThat, StudioError } from './files.mjs';
import { mediaLimit, inlineLimit } from './archive-limits.mjs';

export class InlineLimit extends StudioError {
  constructor() {
    super('This design needs a project archive. Use Project archive instead.', 413);
  }
}
export const mediaFull = 'Limit of 350 images or 256 MiB of media per design.';
export const soundKeys = (plan) => new Set([...samplesOf(plan.sounds), ...assetBlobs(plan, 'wav')]);

const types = {
  images: ['media', '.png', imageLimit, 'Image is damaged.'],
  samples: ['samples', '.wav', waveLimit, 'This audio clip is missing or damaged.'],
  sources: ['sprite-sources', '.aseprite', sourceLimit, '分層原稿與紀錄不符。'],
  models: ['models', '.glb', modelLimit, 'Model file changed or is damaged.'],
};

// A validated plan is the only file inventory. A backup never enumerates the
// project folder, follows links, or includes unreferenced or working files.
export function mediaFromDisk(root) {
  const checked = new Set();
  return ({ folder, filename, limit }) => {
    if (!checked.has(folder)) {
      const info = lstatSync(join(root, folder));
      requireThat(info.isDirectory() && !info.isSymbolicLink(), 'Choose a local project without links.', 409);
      checked.add(folder);
    }
    const path = join(root, folder, filename);
    requireThat(lstatSync(path).nlink === 1, 'Choose a local project without links.', 409);
    return readFile(path, limit);
  };
}

// Named versions often reference the same large asset. Validate each unique
// file once and still check every plan's own byte, image and sprite limits.
export function verifyMedia(plan, load, cache = new Map(), max = mediaLimit) {
  let total = 0;
  const images = imagesOf(plan);
  requireThat(images.size <= 350, mediaFull, 413);
  const atlases = new Map();
  for (const actor of plan.sprites?.characters ?? [])
    for (const v of actor.versions) {
      if (!atlases.has(v.atlas)) atlases.set(v.atlas, new Set());
      atlases.get(v.atlas).add(actor.slot);
    }
  const visit = (kind, key, slot) => {
    const [folder, ext, limit, problem] = types[kind];
    const filename = key + ext;
    const path = folder + '/' + filename;
    let saved = cache.get(path);
    if (!saved) {
      const bytes = load({ kind, key, folder, filename, path, limit });
      requireThat(Buffer.isBuffer(bytes) && bytes.length <= limit && digest(bytes) === key, problem, 422);
      if (kind === 'images') pngInfo(bytes);
      if (kind === 'models') inspectModel(bytes);
      if (kind === 'samples') requireThat(checkWave(bytes), problem, 422);
      saved = { bytes, slots: new Set() };
      cache.set(path, saved);
    }
    if (kind === 'sources' && !saved.slots.has(slot)) {
      verifySource(saved.bytes, slot);
      saved.slots.add(slot);
    }
    if (kind === 'images')
      for (const type of atlases.get(key) ?? []) {
        if (!saved.slots.has(type)) checkAtlas(saved.bytes, type);
        saved.slots.add(type);
      }
    total += saved.bytes.length;
    if (max === inlineLimit && total > max) throw new InlineLimit();
    requireThat(total <= max, mediaFull, 413);
  };
  for (const key of images) visit('images', key);
  for (const key of assetBlobs(plan, 'glb')) visit('models', key);
  for (const key of soundKeys(plan)) visit('samples', key);
  for (const [key, slot] of sourcesOf(plan)) visit('sources', key, slot);
  return total;
}
