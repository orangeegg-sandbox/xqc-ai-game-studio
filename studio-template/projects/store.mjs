import { existsSync, lstatSync, readdirSync, mkdirSync, unlinkSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { projectLocations } from './locations.mjs';
import { reviewExisting } from './open-project.mjs';
import { publishMarkdown } from './markdown-files.mjs';
import { removeFiles, reviewRemoval } from './project-removal.mjs';
import { randomUUID } from 'node:crypto';
import { assetBlobs } from './design.mjs';
import { inspectModel, loadModel, saveModel, modelLimit } from './models.mjs';
import { samplesOf } from './sounds.mjs';
import { saveSample, loadSample, readClips, waveLimit } from './audio-files.mjs';
import { checkWave } from './hotaru-audio.mjs';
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
import {
  checkAtlas,
  nativeBytes,
  nativeFile,
  putSource,
  sourcesOf,
  sourceLimit,
  verifySource,
} from './sprite-files.mjs';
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
  sources: z.record(hash, z.string()).optional(),
  samples: z.record(hash, z.string()).optional(),
  models: z.record(hash, z.string()).optional(),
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
const soundKeys = (plan) => new Set([...samplesOf(plan.sounds), ...assetBlobs(plan, 'wav')]);
function verifyImages(plan, read) {
  let total = 0;
  const images = imagesOf(plan);
  requireThat(images.size <= 350, 'Too many images in this project.');
  for (const key of images) {
    const bytes = read(key);
    requireThat(Buffer.isBuffer(bytes), 'Image missing.');
    requireThat(digest(bytes) === key, 'Image does not match the saved version.');
    pngInfo(bytes);
    total += bytes.length;
    requireThat(total <= 60 * 1024 * 1024, 'This project exceeds the 60 MB media limit.', 413);
  }
  return total;
}

export function createStore(storageRoot, onSave) {
  const base = directory(join(directory(resolve(storageRoot)), 'projects'));
  const locations = projectLocations(base);
  const linked = locations.linked;
  // The design is shared in place. Operational grants must originate
  // in this profile and this attachment, never in the chosen folder.
  function controls(project) {
    const original = folder(project);
    const binding = linked(project);
    return binding ? directory(join(directory(join(base, '.linked')), binding)) : original;
  }
  function firstSync(project) {
    return !!linked(project) && !existsSync(join(controls(project), 'markdown-enabled'));
  }
  function enableSync(project) {
    if (firstSync(project)) writeAtomic(join(controls(project), 'markdown-enabled'), project);
  }
  function reviewLink(path) {
    return reviewExisting(locations, path, record, planLimit, (root, plan) => {
      // Use plain reads here. The normal write-capable media helpers create
      // a missing parent directory, even when a blob is absent.
      const media = (dir, key, ext, limit) => {
        const bytes = readFile(join(root, dir, key + ext), limit);
        requireThat(digest(bytes) === key, 'A required project asset is missing or damaged.', 422);
        return bytes;
      };
      const images = new Map();
      let total = verifyImages(plan, (key) => {
        const bytes = readFile(join(root, 'media', key + '.png'), imageLimit);
        images.set(key, bytes);
        return bytes;
      });
      for (const item of plan.sprites?.characters ?? [])
        for (const v of item.versions) checkAtlas(images.get(v.atlas), item.slot);
      for (const key of assetBlobs(plan, 'glb')) {
        const bytes = media('models', key, '.glb', modelLimit);
        inspectModel(bytes);
        total += bytes.length;
      }
      for (const key of soundKeys(plan)) {
        const bytes = media('samples', key, '.wav', waveLimit);
        requireThat(checkWave(bytes), 'This audio clip is missing or damaged.', 422);
        total += bytes.length;
      }
      for (const [key, slot] of sourcesOf(plan)) {
        const bytes = media('sprite-sources', key, '.aseprite', sourceLimit);
        verifySource(bytes, slot);
        total += bytes.length;
      }
      requireThat(total <= 60 * 1024 * 1024, 'Project media limit exceeded.', 413);
    });
  }
  function attach(review) {
    return locked(base, () => {
      const { location, summary, stamp } = reviewLink(review.location.path);
      requireThat(
        stamp === review.stamp && summary.id === review.summary.id,
        'The selected folder changed. Review it again.',
        409,
      );
      locations.attach(summary.id, location);
      return { id: summary.id };
    });
  }
  function detach(project, binding) {
    return locked(base, () => {
      locations.detach(project, binding);
      return { detached: true };
    });
  }
  const folder = (projectId) => {
    const key = id.parse(projectId);
    const external = locations.lookup(key);
    if (external) return external;
    const path = join(base, key);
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
  function newRecord(plan) {
    return {
      format,
      id: randomUUID(),
      revision: randomUUID(),
      updated: Date.now(),
      plan: planSchema.parse(plan),
    };
  }
  function create(name, location) {
    const plan = emptyPlan(name);
    if (location === undefined) return make(plan);
    const item = newRecord(plan);
    locations.create(item.id, location, encode(item));
    return published(item);
  }
  // The structured record and its media are the recovery source. A failed
  // mirror must never make an already committed game change appear to fail.
  function published(item, accepted) {
    try {
      if (firstSync(item.id) && !accepted) return item;
      publishMarkdown(folder(item.id), item, accepted);
      return item;
    } catch (error) {
      return {
        ...item,
        markdownWarning: error instanceof StudioError ? error.message : 'Check the Markdown workspace.',
      };
    }
  }
  function make(plan, images = new Map(), sources = new Map(), clips = new Map(), models = new Map()) {
    const item = newRecord(plan);
    const newId = item.id;
    const data = encode(item);
    let size = verifyImages(item.plan, (k) => images.get(k));
    requireThat(images.size === imagesOf(item.plan).size, 'Unexpected set of images.');
    const expectedModels = assetBlobs(item.plan, 'glb');
    requireThat(expectedModels.size === models.size, 'Unexpected model files.', 422);
    for (const key of expectedModels) {
      const data = models.get(key);
      inspectModel(data);
      requireThat(digest(data) === key, 'The model does not match its version.', 422);
      size += data.length;
    }
    const samples = soundKeys(item.plan);
    requireThat(samples.size === clips.size, 'Unexpected set of audio clips.', 422);
    for (const key of samples) {
      const bytes = clips.get(key);
      requireThat(checkWave(bytes) && digest(bytes) === key, 'Invalid audio clip.', 422);
      size += bytes.length;
    }
    const expected = sourcesOf(item.plan);
    requireThat(sources.size === expected.size, 'Unexpected character files.');
    for (const [key, slot] of expected) {
      const file = sources.get(key);
      verifySource(file, slot);
      requireThat(digest(file) === key, 'Character source changed.');
      size += file.length;
    }
    requireThat(size <= 60 * 1024 * 1024, 'Project media limit exceeded.', 413);
    for (const c of item.plan.sprites?.characters ?? [])
      for (const v of c.versions) checkAtlas(images.get(v.atlas), c.slot);
    const dir = join(base, newId);
    mkdirSync(dir, { mode: 0o700 });
    for (const bytes of images.values()) putImage(newId, bytes);
    for (const bytes of clips.values()) saveSample(dir, bytes);
    for (const bytes of models.values()) saveModel(dir, bytes);
    for (const [key, slot] of expected) putSource(dir, slot, sources.get(key));
    writeAtomic(join(dir, 'project.json'), data);
    return published(item);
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
  // Visibility belongs to this Studio library, independent of the game
  // plan and even of the drive that holds a custom project.
  const marker = (key) => join(base, id.parse(key) + '.removed');
  function setRemoved(key, removed) {
    const file = marker(key);
    requireThat(!linked(key), 'Linked folders can only be detached.', 403);
    requireThat(typeof removed === 'boolean', 'Choose a project action.');
    requireThat(
      existsSync(join(base, key)) || existsSync(locations.pointer(key)),
      'Project no longer exists.',
      404,
    );
    if (removed) writeAtomic(file, key);
    else if (existsSync(file)) unlinkSync(file);
    return { removed };
  }
  function rename(key, revision, name) {
    const next = z.string().trim().min(1).max(160).parse(name);
    const current = get(key);
    return save(key, revision, { ...current.plan, name: next });
  }
  function reviewDelete(key, revision) {
    requireThat(!linked(key), 'Linked folders can only be detached.', 403);
    return reviewRemoval({ get, folder }, key, revision);
  }
  function deleteProject(review) {
    const key = id.parse(review.project);
    return locked(base, () => {
      requireThat(!linked(key), 'Linked folders can only be detached.', 403);
      removeFiles({ get, folder }, review);
      for (const file of [locations.pointer(key), marker(key)]) if (existsSync(file)) unlinkSync(file);
      return { deleted: true };
    });
  }
  function list({ includeRemoved = false } = {}) {
    const keys = new Set();
    for (const d of readdirSync(base, { withFileTypes: true })) {
      const key = d.isDirectory()
        ? d.name
        : d.isFile() && d.name.endsWith('.location.json')
          ? d.name.slice(0, -'.location.json'.length)
          : null;
      if (id.safeParse(key).success) keys.add(key);
    }
    return [...keys]
      .filter((key) => includeRemoved || !existsSync(marker(key)))
      .map((key) => {
        const removed = existsSync(marker(key));
        try {
          const { id, updated, plan, revision } = get(key);
          return {
            id,
            updated,
            name: plan.name,
            linked: linked(key),
            path: folder(key),
            revision,
            removed,
            scenes: plan.scenes.length,
            reviews: plan.reviews.length,
            pitch: plan.pitch.slice(0, 260),
          };
        } catch (error) {
          const result = {
            id: key,
            removed,
            ...(error instanceof StudioError && error.status === 409 ? { unavailable: true } : {}),
            name: 'Unreadable project',
            updated: 0,
            issue: true,
            recoverable: false,
          };
          // A disconnected drive still has a useful path in My projects.
          // Reading this label grants no access to the missing directory.
          try {
            const ref = locations.reference(key);
            result.path = ref.path;
            result.linked = ref.linked;
            result.name = basename(result.path);
          } catch {}
          try {
            result.name = get(key, true).plan.name;
            result.recoverable = true;
          } catch {}
          return result;
        }
      })
      .sort((a, b) => b.updated - a.updated);
  }
  function save(projectId, revision, plan, publish, accepted) {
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
      const images = imagesOf(next.plan);
      for (const key of images) {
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
      const seenModels = assetBlobs(prior.plan, 'glb');
      for (const key of assetBlobs(next.plan, 'glb')) {
        if (!seenModels.has(key)) total += loadModel(dir, key).length;
        else {
          const stat = lstatSync(join(directory(join(dir, 'models')), key + '.glb'));
          requireThat(
            stat.isFile() && !stat.isSymbolicLink() && stat.size <= modelLimit,
            'Invalid stored model.',
            422,
          );
          total += stat.size;
        }
      }
      for (const key of soundKeys(next.plan)) total += loadSample(dir, key).length;
      for (const [key] of sourcesOf(next.plan)) {
        const stat = lstatSync(nativeFile(dir, key));
        requireThat(
          stat.isFile() && !stat.isSymbolicLink() && stat.size <= sourceLimit,
          'Invalid sprite source.',
        );
        total += stat.size;
      }
      requireThat(
        total <= 60 * 1024 * 1024 && images.size <= 350,
        'Limit of 350 images or 60 MB per project.',
        413,
      );
      writeAtomic(join(dir, 'previous.json'), encode(prior));
      const commit = () => writeAtomic(join(dir, 'project.json'), bytes);
      if (publish) publish(commit, next.revision);
      else commit();
      onSave?.(next, prior);
      return published(next, accepted);
    });
  }
  function backup(projectId, plan) {
    const valid = planSchema.parse(plan);
    const images = {};
    let total = verifyImages(valid, (key) => {
      const bytes = image(projectId, key);
      images[key] = bytes.toString('base64');
      return bytes;
    });
    const samples = {};
    const models = {};
    for (const key of assetBlobs(valid, 'glb')) {
      const data = loadModel(folder(projectId), key);
      models[key] = data.toString('base64');
      total += data.length;
    }
    for (const key of soundKeys(valid)) {
      const bytes = loadSample(folder(projectId), key);
      samples[key] = bytes.toString('base64');
      total += bytes.length;
    }
    requireThat(total <= 60 * 1024 * 1024, 'Project media limit exceeded.', 413);
    const sources = {};
    for (const [key, slot] of sourcesOf(valid)) {
      const bytes = nativeBytes(folder(projectId), slot, key);
      total += bytes.length;
      requireThat(total <= 60 * 1024 * 1024, 'Project media limit exceeded.', 413);
      sources[key] = bytes.toString('base64');
    }
    return {
      format: 'studio-backup-v1',
      plan: valid,
      images,
      ...(Object.keys(sources).length ? { sources } : {}),
      ...(Object.keys(samples).length ? { samples } : {}),
      ...(Object.keys(models).length ? { models } : {}),
    };
  }
  function copy(input) {
    const { plan, images, sources = {}, samples = {}, models = {} } = archive.parse(input);
    const clips = readClips(plan.sounds, samples, assetBlobs(plan, 'wav'));
    const meshes = new Map();
    const requiredModels = assetBlobs(plan, 'glb');
    requireThat(Object.keys(models).length === requiredModels.size, 'Unexpected model files.', 422);
    for (const key of requiredModels) {
      const data = models[key];
      requireThat(data && data.length <= 4 * Math.ceil(modelLimit / 3), 'Invalid model data.', 422);
      const bytes = Buffer.from(data, 'base64');
      requireThat(bytes.toString('base64') === data, 'Invalid model data.', 422);
      meshes.set(key, bytes);
    }
    const files = new Map();
    const expected = sourcesOf(plan);
    requireThat(Object.keys(sources).length === expected.size, 'Unexpected set of sprite sources.');
    for (const [key] of expected) {
      const raw = sources[key];
      requireThat(
        raw && raw.length <= (sourceLimit * 4) / 3 + 4 && /^[A-Za-z0-9+/]*={0,2}$/.test(raw),
        'Missing or invalid character source.',
      );
      files.set(key, Buffer.from(raw, 'base64'));
    }
    const blobs = new Map();
    const refs = imagesOf(plan);
    requireThat(refs.size === Object.keys(images).length, 'Unexpected set of images.');
    for (const key of refs) {
      const raw = images[key];
      requireThat(raw && /^[A-Za-z0-9+/]*={0,2}$/.test(raw), 'Missing or malformed image data.');
      blobs.set(key, Buffer.from(raw, 'base64'));
    }
    // Imported files cannot establish engine provenance, project bindings or permission to run.
    // Keep the field mappings, but a new project must check its own game files.
    for (const connector of plan.connectors ?? []) connector.checks = [];
    for (const review of plan.reviews)
      for (const v of review.versions) {
        if (v.source === 'capture') {
          v.source = 'manual';
          v.label = ('Imported · ' + v.label).slice(0, 160);
        }
        v.captureId = null;
      }
    return make(plan, blobs, files, clips, meshes);
  }
  function recover(projectId) {
    const { plan } = get(projectId, true);
    return copy(backup(projectId, plan));
  }
  return {
    base,
    folder,
    linked,
    controls,
    reviewLink,
    attach,
    detach,
    firstSync,
    enableSync,
    make,
    create,
    get,
    list,
    setRemoved,
    rename,
    reviewDelete,
    deleteProject,
    save,
    putImage,
    image,
    backup,
    copy,
    recover,
  };
}
