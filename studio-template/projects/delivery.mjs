import { enabled, exportValues } from './connectors.mjs';
import { resolvedFeature } from './objects.mjs';
import { layoutOf } from './world.mjs';
import { zipSync } from 'fflate';
import { z } from 'zod';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { defaultEngine, candidateFor, assetOf, fileBase, gameAssetPath } from './design.mjs';
import { requireThat, digest, directory, writeAtomic, readFile } from './files.mjs';
import { id } from './model.mjs';
import { loadModel, modelLimit } from './models.mjs';
import { modelToFbx } from './blender.mjs';
import { loadSample } from './audio-files.mjs';
import { events, cueSamples, encodeWav, loops, sampleRate } from './hotaru-audio.mjs';
import { findVersion, sheetMeta } from './sprite-sheet.mjs';

const keys = z
  .array(id)
  .max(300)
  .refine((v) => new Set(v).size === v.length);
const contract = z.strictObject({
  revision: id,
  assets: keys,
  plugins: z
    .array(z.string().max(40))
    .max(24)
    .refine((ids) => new Set(ids).size === ids.length)
    .default([]),
  characters: keys,
  story: z.boolean(),
  rooms: z.boolean().default(false),
  mix: z.boolean(),
  hud: z.boolean(),
  target: z.enum(['files', 'three', 'godot', 'unity', 'unreal']).default('files'),
});
const json = (data) => Buffer.from(JSON.stringify(data, null, 2) + '\n');
export function gameManifest(project, engine, files, story) {
  const manifest = { format: 'studio-game-1', project, engine, files, story };
  return json({ ...manifest, contentHash: digest(json(manifest)) });
}
export function threeLibrary(bundle) {
  for (const name of ['three.module.min.js', 'three.core.min.js']) {
    bundle['vendor/' + name] = readFileSync(new URL('../node_modules/three/build/' + name, import.meta.url));
  }
  for (const file of ['loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js']) {
    const source = readFileSync(
      new URL('../node_modules/three/examples/jsm/' + file, import.meta.url),
      'utf8',
    );
    bundle['vendor/' + file] = Buffer.from(
      source.replaceAll("from 'three';", "from '../three.module.min.js';"),
    );
  }
  bundle['vendor/LICENSE'] = readFileSync(new URL('../node_modules/three/LICENSE', import.meta.url));
}
async function fbxFor(folder, key, data, signal) {
  const cache = directory(join(folder, 'conversions')),
    file = join(cache, key + '-v1.fbx');
  if (existsSync(file) && existsSync(file + '.sha256')) {
    const bytes = readFile(file, modelLimit * 3);
    if (
      readFile(file + '.sha256', 64).toString() === digest(bytes) &&
      bytes.toString('ascii', 0, 18) === 'Kaydara FBX Binary'
    )
      return bytes;
  }
  const output = await modelToFbx(data, signal);
  signal.throwIfAborted();
  writeAtomic(file, output);
  writeAtomic(file + '.sha256', digest(output));
  return output;
}
export function storyData(plan, files, rooms = false) {
  const included = new Set(files.map((f) => f.asset));
  const layouts = rooms ? new Map(layoutOf(plan).map((row) => [row.scene.id, row])) : null;
  const spatial = ({ room, exits, scene }) => ({
    ...room,
    doors: scene.kind === 'ending' ? [] : exits.map((d) => ({ link: d.edge.id, x: d.x, y: d.y })),
    features: room.features.map(({ id, title, kind, x, y, w, h, asset, required }) => ({
      id,
      title,
      kind,
      x,
      y,
      w,
      h,
      required,
      asset: included.has(asset) ? asset : null,
    })),
  });
  const outgoing = (key) =>
    plan.links.flatMap((l) => {
      const to = l.from === key ? l.to : l.both && l.to === key ? l.from : undefined;
      return to ? [{ id: l.id, to, label: l.label, requires: l.requires.trim() }] : [];
    });
  return {
    start: plan.start,
    scenes: plan.scenes.map((s) => ({
      id: s.id,
      title: s.title,
      action: s.action,
      outcome: s.outcome,
      kind: s.kind,
      grants: s.grants.trim(),
      ...(layouts ? { room: spatial(layouts.get(s.id)) } : {}),
      exits: s.kind === 'ending' ? [] : outgoing(s.id),
      assets: files.filter((f) => f.scenes?.includes(s.id)).map((f) => f.asset),
    })),
  };
}
const buildLimit = 110 * 1024 * 1024;
export async function packageProject(store, project, body, signal, preview = false, proposal) {
  const config = contract.parse(body);
  if (preview) requireThat(config.target === 'three', 'Choose the Three.js story preview.');
  const state = store.get(project),
    plan = preview && proposal ? proposal : state.plan;
  requireThat(state.revision === config.revision, 'The project changed. Reopen the latest version.', 409);
  const starter = config.target !== 'files';
  const engine = starter ? defaultEngine(config.target) : plan.delivery;
  requireThat(engine, 'Choose a target engine first.', 409);
  const folders = engine.folders;
  const files = [],
    bundle = {};
  const folder = store.folder(project);
  let size = 0;
  const add = (path, bytes, props = {}) => {
    requireThat(!Object.hasOwn(bundle, path) && path.length < 226, 'Duplicate or long game asset path.', 422);
    size += bytes.length;
    requireThat(size <= buildLimit, 'Choose fewer assets for this export.', 413);
    bundle[path] = bytes;
    files.push({ path, bytes: bytes.length, sha256: digest(bytes), ...props });
  };
  for (const key of config.assets) {
    signal.throwIfAborted();
    const asset = assetOf(plan, key),
      v = candidateFor(asset);
    requireThat(v, 'Select a version for each game asset.', 409);
    const convert = v.format === 'glb' && ['unity', 'unreal'].includes(engine.kind);
    requireThat(!convert || enabled(plan, 'blender'), 'Blender is disabled in this project.', 403);
    const type = convert ? 'fbx' : v.format;
    // File names are independent of revisions so engine-generated metadata
    // and prefab references stay intact when the selected version changes.
    const path = gameAssetPath(asset, engine);
    let data =
      v.format === 'png'
        ? store.image(project, v.blob)
        : v.format === 'glb'
          ? loadModel(folder, v.blob)
          : loadSample(folder, v.blob);
    if (convert) data = await fbxFor(folder, v.blob, data, signal);
    add(path, data, {
      kind: asset.kind,
      name: asset.name,
      asset: key,
      version: v.id,
      format: type,
      scenes:
        config.rooms && config.story
          ? [
              ...new Set([
                ...asset.scenes,
                ...plan.scenes
                  .filter((s) => s.room?.features.some((f) => resolvedFeature(plan, f).asset === key))
                  .map((s) => s.id),
              ]),
            ]
          : asset.scenes,
      credit: v.credit,
    });
  }
  for (const key of config.characters) {
    const found = findVersion(plan, key);
    requireThat(found, 'Choose an available character.', 409);
    const { character, version } = found;
    const base = folders.sprite + '/' + fileBase(character.id, character.name);
    const meta = sheetMeta(character.slot, version.times, version.layers);
    meta.meta.image = base.split('/').at(-1) + '.png';
    add(base + '.png', store.image(project, version.atlas), {
      kind: 'sprite',
      asset: character.id,
      version: key,
      name: character.name,
      slot: character.slot,
    });
    add(base + '.json', json(meta), { kind: 'timings', asset: character.id, version: key });
  }
  if (config.mix) {
    const mix = plan.sounds?.draft;
    requireThat(mix, 'Save a sound mix first.');
    for (const event of events) {
      const r = mix.events[event];
      const pcm = cueSamples(event, r, r.sample ? loadSample(folder, r.sample) : undefined);
      const start = Math.round((r.delay * sampleRate) / 1000);
      const wave = new Float32Array(pcm.length + start);
      for (let i = 0; i < pcm.length; i++) wave[i + start] = (pcm[i] * mix.master) / 100;
      add(
        folders.audio + '/studio-' + project.slice(0, 8) + '-' + event + '.wav',
        Buffer.from(encodeWav(wave)),
        { kind: 'audio', event, loop: loops(event) },
      );
    }
  }
  if (config.hud) {
    requireThat(plan.hud?.draft, 'Save a UI draft first.');
    add(folders.story + '/studio-' + project.slice(0, 8) + '-ui.json', json(plan.hud.draft), { kind: 'hud' });
  }
  for (const plugin of config.plugins) {
    let payload;
    try {
      payload = exportValues(plan, project, plugin, engine.kind);
    } catch (e) {
      requireThat(false, e.message, 409);
    }
    add(folders.story + '/studio-values-' + plugin + '.json', json(payload), { kind: 'values', plugin });
  }
  const story = config.story ? storyData(plan, files, config.rooms) : undefined;
  if (starter && config.target !== 'unreal')
    requireThat(story?.start && story.scenes.length, 'Choose a start scene in Story & Rules.', 409);
  requireThat(files.length || story?.scenes.length, 'Choose assets or a story to export.');
  const file =
    starter && (config.target === 'three' || config.target === 'godot')
      ? 'studio-game.json'
      : folders.story + '/studio-' + project.slice(0, 8) + '.json';
  bundle[file] = gameManifest(project, engine.kind, files, story);
  if (config.target === 'unreal') {
    bundle['import_studio.py'] = readFileSync(new URL('../engines/unreal/import_studio.py', import.meta.url));
  } else if (config.target === 'unity') {
    for (const name of ['StudioStory.cs', 'Editor/StudioImport.cs']) {
      bundle['Assets/Studio/' + name] = readFileSync(new URL('../engines/unity/' + name, import.meta.url));
    }
    bundle['ProjectSettings/ProjectVersion.txt'] = Buffer.from('m_EditorVersion: 6000.3.28f1\n');
    bundle['Packages/manifest.json'] = json({
      dependencies: { 'com.unity.modules.audio': '1.0.0', 'com.unity.modules.imgui': '1.0.0' },
    });
    bundle['README.md'] = Buffer.from(
      'Open this separate preview project in Unity 6. Select the JSON manifest in Assets/Story. Choose Studio → Preview selected story, then press Play. The generated group is undoable.\n',
    );
  } else if (starter) {
    for (const name of config.target === 'godot'
      ? ['project.godot', 'Main.tscn', 'main.gd']
      : ['index.html', 'main.mjs', 'serve.mjs', 'style.css']) {
      bundle[name] = readFileSync(new URL('../engines/' + config.target + '/' + name, import.meta.url));
    }
    if (config.target === 'three') {
      bundle['Play.cmd'] = Buffer.from(
        '@echo off\r\ncd /d "%~dp0"\r\nnode serve.mjs --open\r\nif errorlevel 1 pause\r\n',
      );
      threeLibrary(bundle);
    }
  }
  signal.throwIfAborted();
  requireThat(
    store.get(project).revision === config.revision,
    'The project changed. Prepare the files again.',
    409,
  );
  if (preview) {
    delete bundle['serve.mjs'];
    return new Map(Object.entries(bundle));
  }
  return Buffer.from(zipSync(bundle, { level: 4, mtime: new Date(2026, 11, 22) }));
}
