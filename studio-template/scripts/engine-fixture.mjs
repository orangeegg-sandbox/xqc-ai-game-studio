// Offline example built from the bundled Hotaru art and a new disposable plan.
// No existing project, real model or game folder is changed.
import { randomUUID as uid } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { unzipSync } from 'fflate';
import { createStore } from '../projects/store.mjs';
import { externalScene, hotaruPlan } from '../projects/hotaru.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { packageProject } from '../projects/delivery.mjs';
import { digest } from '../projects/files.mjs';
import { defaultEngine } from '../projects/design.mjs';
import { buildModel } from '../projects/blender.mjs';

export function extract(bytes, folder) {
  const bundle = unzipSync(bytes);
  for (const [key, view] of Object.entries(bundle)) {
    const path = resolve(folder, key);
    if (!path.startsWith(resolve(folder) + sep)) throw Error('Invalid output');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, view, { flag: 'wx' });
  }
  return bundle;
}
export async function makeFixture(root, options = {}) {
  const store = createStore(root);
  const { plan: base, images } = hotaruPlan();
  const prompt = 'Add a new scene after the player walks into the temple.';
  const project = projectContext(base, prompt, { kind: 'board', id: base.boards[0].id });
  const result = localPlan({ prompt, context: { project } });
  const { plan } = proposeProject(base, project, result.operations);
  plan.name = 'Hotaru · Temple study';
  const scene = plan.scenes.at(-1);
  const shape = { shape: 'lantern', height: 1.7, palette: 'cedar' };
  const lamp = options.lamp ?? (await buildModel(shape, new AbortController().signal));
  const mesh = digest(lamp);
  const version = (name, blob, format, source, prompt) => ({
    id: uid(),
    created: Date.now(),
    source,
    name,
    blob,
    format,
    prompt,
    credit: 'Hotaru Crossing · Studio example',
  });
  const art = plan.assets[0];
  art.name = 'River at the threshold';
  art.brief = 'Use the opening artwork to check staging. Replace it with an interior concept after review.';
  const concept = version('study.png', images.keys().next().value, 'png', 'manual', 'Hotaru art reference');
  art.versions = [concept];
  art.selected = concept.id;
  art.scenes = plan.scenes.slice(0, 3).map((s) => s.id);
  const candidate = version('Stone lantern', mesh, 'glb', 'blender', JSON.stringify(shape));
  plan.assets.push({
    id: uid(),
    name: 'Temple Lantern',
    kind: 'model',
    brief: 'Stone lantern with a cedar roof. Place it inside the temple.',
    scenes: [scene.id],
    sections: art.sections,
    selected: candidate.id,
    versions: [candidate],
  });
  plan.delivery = defaultEngine('godot');
  const models = new Map([[mesh, lamp]]);
  if (options.extended) {
    const artDir = plan.sections.find((s) => s.title.includes('入場'));
    art.sections = artDir ? [artDir.id] : [];
    plan.assets[1].scenes = [plan.scenes[1].id];
    plan.assets[1].sections = [];
    plan.assets[1].brief = 'A low stone lantern on the bridge approach, with a cedar roof and amber paper.';
    for (const [index, shape, name, brief] of [
      [2, 'gate', 'Vermilion gate', 'A wooden gate with a rope marking the shrine threshold.'],
      [
        3,
        'altar',
        'Temple altar',
        'A paper-lit offering alcove. Keep the gold crest visible above the votive lamps.',
      ],
    ]) {
      const settings = { shape, palette: 'vermilion', height: 4 };
      const data = await buildModel(settings, new AbortController().signal);
      const blob = digest(data);
      const v = version(name, blob, 'glb', 'blender', JSON.stringify(settings));
      models.set(blob, data);
      plan.assets.push({
        id: uid(),
        name,
        kind: 'model',
        brief,
        scenes: [plan.scenes[index].id],
        sections: index === 3 ? [plan.storyboard[0].section] : [],
        versions: [v],
        selected: v.id,
      });
    }
    plan.links[0].requires = plan.scenes[0].grants;
    plan.links[1].requires = plan.scenes[1].grants;
    plan.pitch = 'Carry a light from the teahouse through the gate to a quiet offering alcove.';
    plan.scope = 'Four connected scenes. This is a story and asset preview.';
    scene.intent = 'A quiet pause after the crossing.';
    scene.outcome = 'The light reaches the altar.';
  }
  const item = store.make(plan, images, new Map(), new Map(), models);
  const config = {
    revision: item.revision,
    assets: item.plan.assets.map((a) => a.id),
    characters: [],
    story: true,
    mix: false,
    hud: false,
  };
  async function build(kind, starter = false) {
    const next = store.get(item.id);
    next.plan.delivery = defaultEngine(kind);
    const state = store.save(item.id, next.revision, next.plan);
    return packageProject(
      store,
      item.id,
      { ...config, revision: state.revision, target: starter ? kind : 'files' },
      new AbortController().signal,
    );
  }
  return { store, item, config, build, scene, status: externalScene().build };
}
