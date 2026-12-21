import { existsSync, lstatSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  digest,
  directory,
  imageLimit,
  locked,
  pngInfo,
  readFile,
  requireThat,
  StudioError,
  writeAtomic,
} from './files.mjs';
import { id, hash, planSchema, imagesOf, emptyPlan } from './model.mjs';

const format = 1;
const planLimit = 6 * 1024 * 1024;
export const archiveLimit = 96 * 1024 * 1024;
const record = z.strictObject({
  format: z.literal(format),
  id,
  revision: id,
  updated: z.number().int().nonnegative(),
  plan: planSchema,
});
const archive = z.strictObject({
  format: z.literal('studio-backup-v1'),
  plan: planSchema,
  images: z.record(hash, z.string()),
});
function json(path) {
  return JSON.parse(readFile(path, planLimit).toString('utf8'));
}
function encode(project) {
  const data = JSON.stringify(record.parse(project));
  requireThat(
    Buffer.byteLength(data) <= planLimit,
    'Project is too large. Split it into smaller chapters.',
    413,
  );
  return data;
}
function verifyImages(plan, read) {
  let total = 0;
  const images = imagesOf(plan);
  requireThat(images.size <= 350, 'Too many images in this project.');
  for (const key of images) {
    const bytes = read(key);
    requireThat(digest(bytes) === key, 'Image does not match the saved version.');
    pngInfo(bytes);
    total += bytes.length;
    requireThat(total <= 60 * 1024 * 1024, 'This project exceeds the 60 MB media limit.', 413);
  }
}

export function createStore(storageRoot) {
  const base = directory(join(directory(storageRoot), 'projects'));
  const folder = (projectId) => {
    const path = join(base, id.parse(projectId));
    requireThat(existsSync(path), 'Project no longer exists.', 404);
    return directory(path);
  };
  const media = (projectId, key) =>
    join(directory(join(folder(projectId), 'media')), hash.parse(key) + '.png');
  function putImage(projectId, bytes) {
    const info = pngInfo(bytes),
      blob = digest(bytes);
    const path = media(projectId, blob);
    if (!existsSync(path) || digest(readFile(path, imageLimit)) !== blob) writeAtomic(path, bytes);
    return { blob, ...info };
  }
  function image(projectId, key) {
    const path = media(projectId, key);
    requireThat(existsSync(path), 'Image missing. Keep the original or restore a backup.', 404);
    const bytes = readFile(path, imageLimit);
    requireThat(digest(bytes) === key, 'Image is damaged.', 422);
    return bytes;
  }
  function make(plan, images = new Map()) {
    const newId = randomUUID();
    const item = {
      format,
      id: newId,
      revision: randomUUID(),
      updated: Date.now(),
      plan: planSchema.parse(plan),
    };
    const data = encode(item);
    verifyImages(item.plan, (k) => images.get(k));
    const dir = join(base, newId);
    mkdirSync(dir, { mode: 0o700 });
    for (const bytes of images.values()) putImage(newId, bytes);
    writeAtomic(join(dir, 'project.json'), data);
    return item;
  }
  function get(projectId, previous = false) {
    const path = join(folder(projectId), previous ? 'previous.json' : 'project.json');
    const raw = json(path);
    requireThat(
      raw?.format === format,
      'This project uses an unsupported version. The original was left untouched.',
      422,
    );
    const item = record.parse(raw);
    requireThat(item.id === projectId, 'Project identity mismatch.', 422);
    return item;
  }
  function list() {
    return readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory() && id.safeParse(d.name).success)
      .map((dir) => {
        try {
          const { id, updated, plan } = get(dir.name);
          return {
            id,
            updated,
            name: plan.name,
            scenes: plan.scenes.length,
            reviews: plan.reviews.length,
            pitch: plan.pitch.slice(0, 260),
          };
        } catch {
          const result = {
            id: dir.name,
            name: 'Unreadable project',
            updated: 0,
            issue: true,
            recoverable: false,
          };
          try {
            result.name = get(dir.name, true).plan.name;
            result.recoverable = true;
          } catch {}
          return result;
        }
      })
      .sort((a, b) => b.updated - a.updated);
  }
  function save(projectId, revision, plan, publish) {
    const dir = folder(projectId);
    return locked(dir, () => {
      const prior = get(projectId);
      requireThat(
        prior.revision === revision,
        'A newer revision exists. Export your draft or reopen the saved version.',
        409,
      );
      const next = { ...prior, revision: randomUUID(), updated: Date.now(), plan: planSchema.parse(plan) };
      const bytes = encode(next);
      // Existing content-addressed images never change. Verify new references at the boundary.
      let total = 0;
      for (const key of imagesOf(next.plan)) {
        const path = media(projectId, key);
        requireThat(
          existsSync(path),
          'A referenced image is missing. Restore it or remove its reference.',
          422,
        );
        const stat = lstatSync(path);
        requireThat(
          stat.isFile() && !stat.isSymbolicLink() && stat.size <= imageLimit,
          'Invalid stored image.',
        );
        total += stat.size;
      }
      requireThat(
        total <= 60 * 1024 * 1024 && imagesOf(next.plan).size <= 350,
        'Limit of 350 images or 60 MB per project.',
        413,
      );
      writeAtomic(join(dir, 'previous.json'), encode(prior));
      const commit = () => writeAtomic(join(dir, 'project.json'), bytes);
      if (publish) publish(commit, next.revision);
      else commit();
      return next;
    });
  }
  function backup(projectId, plan) {
    const valid = planSchema.parse(plan);
    const images = {};
    verifyImages(valid, (key) => {
      const bytes = image(projectId, key);
      images[key] = bytes.toString('base64');
      return bytes;
    });
    return { format: 'studio-backup-v1', plan: valid, images };
  }
  function copy(input) {
    const { plan, images } = archive.parse(input);
    const blobs = new Map();
    const refs = imagesOf(plan);
    requireThat(refs.size === Object.keys(images).length, 'Unexpected set of images.');
    for (const key of refs) {
      const raw = images[key];
      requireThat(raw && /^[A-Za-z0-9+/]*={0,2}$/.test(raw), 'Missing or malformed image data.');
      blobs.set(key, Buffer.from(raw, 'base64'));
    }
    // Imported files cannot establish engine provenance, project bindings or permission to run.
    for (const review of plan.reviews)
      for (const v of review.versions) {
        if (v.source === 'capture') {
          v.source = 'manual';
          v.label = ('Imported · ' + v.label).slice(0, 160);
        }
        v.captureId = null;
      }
    return make(plan, blobs);
  }
  function recover(projectId) {
    const { plan } = get(projectId, true);
    return copy(backup(projectId, plan));
  }
  return {
    base,
    folder,
    make,
    create: (name) => make(emptyPlan(name)),
    get,
    list,
    save,
    putImage,
    image,
    backup,
    copy,
    recover,
  };
}
