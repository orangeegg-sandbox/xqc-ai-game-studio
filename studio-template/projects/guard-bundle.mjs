import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { zipSync } from 'fflate';
import { digest, requireThat } from './files.mjs';
import { guardValues } from './connectors.mjs';
import { guardStage } from './guard-stage.mjs';
import { defaultEngine } from './design.mjs';
import { gameManifest, threeLibrary } from './delivery.mjs';

const request = z.strictObject({
  revision: z.uuid(),
  plugin: z.literal('lantern-guard'),
  engine: z.enum(['three', 'godot']),
});
const json = (data) => Buffer.from(JSON.stringify(data, null, 2) + '\n');
const local = (name) => readFileSync(new URL('../engines/guard/' + name, import.meta.url));

// All executable files are fixed, reviewed Studio sources. A plugin JSON can
// only fill declared data fields. It can never select a script or a URL.
export function guardBundle(store, project, body, playing = false) {
  const { revision, engine, plugin } = request.parse(body);
  const saved = store.get(project);
  requireThat(revision === saved.revision, 'The project changed. Prepare the files again.', 409);
  requireThat(!playing || engine === 'three', 'Only the browser guard test can play here.');
  let data;
  try {
    data = guardValues(saved.plan, project, engine);
  } catch (e) {
    requireThat(false, e.message, 409);
  }
  const bundle = {};
  const folder = defaultEngine(engine).folders.story;
  const path = folder + '/studio-values-' + plugin + '.json';
  const bytes = json(data);
  bundle[path] = bytes;
  const values = { path, bytes: bytes.length, sha256: digest(bytes), kind: 'values', plugin };
  bundle[folder + '/studio-' + project.slice(0, 8) + '.json'] = gameManifest(project, engine, [values]);
  const stage = folder + '/studio-stage.json';
  bundle[stage] = Buffer.from(JSON.stringify(guardStage()));
  if (engine === 'three') {
    for (const name of ['index.html', 'main.mjs', 'trial.mjs', 'style.css'])
      bundle[name] = local('three/' + name);
    bundle['studio-game.json'] = gameManifest(project, engine, [
      values,
      { path: stage, bytes: bundle[stage].length, sha256: digest(bundle[stage]), kind: 'stage' },
    ]);
    threeLibrary(bundle);
    if (!playing) {
      bundle['Play.cmd'] = Buffer.from('@echo off\r\ncd /d "%~dp0"\r\nnode serve.mjs --open\r\n');
      bundle['serve.mjs'] = readFileSync(new URL('../engines/three/serve.mjs', import.meta.url));
    }
  } else {
    for (const name of [
      'project.godot',
      'Main.tscn',
      'main.gd',
      'addons/studio_values/plugin.cfg',
      'addons/studio_values/plugin.gd',
      'addons/studio_values/values.gd',
    ])
      bundle[name] = local('godot/' + name);
  }
  if (playing) return new Map(Object.entries(bundle));
  bundle['README.md'] = local('README.md');
  return Buffer.from(zipSync(bundle, { level: 5, mtime: new Date(2026, 11, 23) }));
}
