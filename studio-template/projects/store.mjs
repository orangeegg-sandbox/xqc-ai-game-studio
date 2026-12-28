import { existsSync, lstatSync, readdirSync, mkdtempSync, renameSync, rmSync, unlinkSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { projectLocations } from './locations.mjs';
import { reviewExisting } from './open-project.mjs';
import { publishMarkdown } from './markdown-files.mjs';
import { removeFiles, reviewRemoval } from './project-removal.mjs';
import { randomUUID } from 'node:crypto';
import { assetBlobs } from './design.mjs';
import { loadModel, modelLimit } from './models.mjs';
import { loadSample, readClips } from './audio-files.mjs';
import { mediaFromDisk, mediaFull, soundKeys, verifyMedia } from './archive-media.mjs';
import { planLimit, inlineLimit, mediaLimit } from './archive-limits.mjs';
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
import { nativeFile, sourcesOf, sourceLimit } from './sprite-files.mjs';
import { id, hash, planSchema, imagesOf, emptyPlan } from './model.mjs';

export { archiveLimit } from './archive-limits.mjs';
const format = 1;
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
// A portable design carries the author's mappings and images but cannot grant
// the new project a verified engine capture or file observation.
export function portablePlan(source) {
  const plan = planSchema.parse(source);
  for (const connector of plan.connectors ?? []) connector.checks = [];
  for (const review of plan.reviews)
    for (const v of review.versions) {
      if (v.source === 'capture') {
        v.source = 'manual';
        v.label = ('Imported · ' + v.label).slice(0, 160);
      }
      v.captureId = null;
    }
  return plan;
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
    return reviewExisting(locations, path, record, planLimit, (root, plan) =>
      verifyMedia(plan, mediaFromDisk(root)),
    );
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
  function published(item, accepted, staged) {
    try {
      if (firstSync(item.id) && !accepted) return item;
      publishMarkdown(staged ?? folder(item.id), item, accepted);
      return item;
    } catch (error) {
      return {
        ...item,
        markdownWarning: error instanceof StudioError ? error.message : 'Check the Markdown workspace.',
      };
    }
  }
  // A new project only appears in My projects after every file is ready.
  // Stage beside its UUID so publishing is a single same-volume rename.
  function restore(plan, load, extras) {
    const item = newRecord(plan);
    const data = encode(item);
    const media = new Map();
    verifyMedia(item.plan, load, media);
    const dest = join(base, item.id);
    const dir = mkdtempSync(join(base, '.restoring-'));
    try {
      extras?.(dir, item, (snapshot) => verifyMedia(snapshot, load, media));
      // Paths come from verifyMedia and validated plan hashes, never the ZIP.
      for (const [path, {bytes}] of media) {
        const [folderName, file] = path.split('/');
        writeAtomic(join(directory(join(dir, folderName)), file), bytes);
      }
      writeAtomic(join(dir, 'project.json'), data);
      const result = published(item, undefined, dir);
      requireThat(!lstatSync(dest, { throwIfNoEntry: false }), 'Project already exists.', 409);
      renameSync(dir, dest);
      return result;
    } finally {
      if (dirname(dir) === base && basename(dir).startsWith('.restoring-') &&
          lstatSync(dir, { throwIfNoEntry: false })?.isDirectory())
        rmSync(dir, { recursive: true, force: false });
    }
  }
  function make(plan, images = new Map(), sources = new Map(), clips = new Map(), models = new Map()) {
    const valid = planSchema.parse(plan);
    requireThat(images.size === imagesOf(valid).size, 'Unexpected set of images.');
    requireThat(models.size === assetBlobs(valid, 'glb').size, 'Unexpected model files.', 422);
    requireThat(clips.size === soundKeys(valid).size, 'Unexpected set of audio clips.', 422);
    requireThat(sources.size === sourcesOf(valid).size, 'Unexpected character files.');
    const sets = { images, sources, samples: clips, models };
    return restore(valid, ({ kind, key }) => sets[kind].get(key));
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
      requireThat(total <= mediaLimit && images.size <= 350, mediaFull, 413);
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
    const disk = mediaFromDisk(folder(projectId));
    const media = [];
    verifyMedia(valid, (spec) => {
      const bytes = disk(spec);
      media.push([spec, bytes]);
      return bytes;
    }, undefined, inlineLimit);
    const output = { format: 'studio-backup-v1', plan: valid, images: {} };
    for (const [{ kind, key }, bytes] of media) {
      output[kind] ??= {};
      output[kind][key] = bytes.toString('base64');
    }
    return output;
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
    return make(portablePlan(plan), blobs, files, clips, meshes);
  }
  function recover(projectId) {
    const { plan } = get(projectId, true);
    return restore(portablePlan(plan), mediaFromDisk(folder(projectId)));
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
    restore,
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
