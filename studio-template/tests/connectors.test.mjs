import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { unzipSync } from 'fflate';
import { workshop } from '../projects/workshop.mjs';
import { planSchema } from '../projects/model.mjs';
import { guardBundle } from '../projects/guard-bundle.mjs';
import { agentPlan, setHumanOnly } from '../projects/audience.mjs';
import { defaultEngine, retainLinks } from '../projects/design.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { messageContext } from '../projects/selection.mjs';
import { checkDesign } from '../projects/intelligence.mjs';
import { packageProject } from '../projects/delivery.mjs';
import { checkPackage } from '../projects/folder-sync.mjs';
import {
  convert,
  installPlugin,
  pluginManifest,
  guardSpec,
  inspectValues,
  exportValues,
  guardValues,
  compareValues,
  implementationSummary,
} from '../projects/connectors.mjs';
import { trial } from '../engines/guard/three/trial.mjs';

function setup() {
  const { plan } = workshop(),
    id = uid(),
    revision = uid();
  return { plan, id, revision, store: { get: () => ({ plan, id, revision }), folder: () => '' } };
}
test('data plugins accept only unique keys, primitive types and explicit project mappings', () => {
  const p = workshop().plan;
  for (const invalid of [
    { id: '../../export' },
    { id: 'a/b' },
    { version: 0 },
    { fields: [] },
    { command: 'unwanted' },
    { fields: [...guardSpec.fields, guardSpec.fields[0]] },
    { engines: ['three', 'three'] },
    { fields: [{ key: 'constructor', label: 'bad', type: 'text' }] },
    { fields: [{ key: '_private', label: 'bad', type: 'number' }] },
    { fields: [{ key: 'health', label: 'hp', type: 'integer' }] },
    { fields: [{ key: 'hp', label: 'hp', unit: 'hp', type: 'ms' }] },
    { fields: [{ key: 'hp', label: 'hp', type: 'number', url: 'file:///bad' }] },
  ])
    assert.equal(pluginManifest.safeParse({ ...guardSpec, ...invalid }).success, false);
  assert.throws(() => installPlugin(p, guardSpec));
  const spec = {
    format: guardSpec.format,
    id: 'trader',
    name: 'Economy',
    version: 1,
    engines: ['custom'],
    fields: [{ key: 'cost', label: 'Cost', type: 'number', unit: 'coins' }],
  };
  p.connectors = installPlugin(p, spec);
  const added = p.connectors.at(-1);
  assert.equal(added.enabled, false);
  assert.throws(() => exportValues(p, uid(), 'trader', 'custom'));
  added.enabled = true;
  assert.throws(() => exportValues(p, uid(), 'trader', 'custom'));
  added.links.cost = uid();
  assert.ok(!planSchema.safeParse(p).success);
  added.links.cost = p.sections.find((s) => s.title === 'Craft lantern').object.properties[0].id;
  assert.deepEqual(exportValues(p, uid(), 'trader', 'custom').values, { cost: 41 });
  assert.throws(() => exportValues(p, uid(), 'trader', 'unity'));
  assert.equal(convert('1.24 s', { type: 'ms' }), 1240);
  assert.throws(() => convert('13', { type: 'ms' }));
  assert.throws(() => convert('12 coins', { type: 'number', unit: 'gems' }));
  assert.throws(() => convert('url(invalid)', { type: 'colour' }));
});
test('game proof records only mapped data. A design edit changes checks and a human-only dependency blocks the entire handoff', () => {
  const { plan: p, id } = setup(),
    plugin = guardSpec.id;
  const game = guardValues(p, id, 'godot');
  const read = (patch) =>
    inspectValues(p, id, plugin, 'godot', 'test.json', JSON.stringify({ ...game, ...patch }));
  const checked = read({ format: 'studio-runtime-1' });
  assert.equal(checked.kind, 'runtime');
  assert.ok(compareValues(p, p.connectors[0], checked).every((row) => row.state === 'match'));
  for (const patch of [
    { plugin: 'new' },
    { project: uid() },
    { format: 'invalid' },
    { engine: 'unity' },
    { version: 4 },
    { values: {} },
    { values: { ...game.values, damage: '12' } },
    { values: { ...game.values, extra: 1 } },
  ])
    assert.throws(() => read(patch));
  p.connectors[0].checks.push(checked);
  const next = structuredClone(p);
  next.sections.find((s) => s.title === 'Perfect guard').object.properties[0].value = '200 ms';
  const changed = planSchema.parse(retainLinks(next, p));
  assert.deepEqual(implementationSummary(changed)[0].changed, ['window_ms', 'opens_ms']);
  assert.equal(checkDesign(changed).issues.filter((i) => i.code === 'fileValue').length, 2);
  assert.match(messageContext(changed, 'Check game values').assessment, /test.json.+5\/7/);
  const restricted = setHumanOnly(changed, p.artDirection, true);
  assert.equal(agentPlan(restricted).connectors.length, 0);
  assert.doesNotMatch(messageContext(restricted, 'What is implemented?').assessment, /test.json/);
  assert.throws(() => exportValues(restricted, id, plugin, 'godot'), /Human only/);
  p.connectors[0].enabled = false;
  assert.throws(() => guardValues(p, id, 'three'));
  p.disabledTools = ['codex'];
  assert.throws(
    () =>
      parseRequest({ get: () => ({ plan: p }) }, {}, id, {
        id: uid(),
        agent: 'codex',
        revision: uid(),
        mode: 'Plan',
        consent: true,
        prompt: 'test',
        edit: false,
        reviewed: '{}',
        images: [],
        textOnly: true,
      }),
    /disabled/,
  );
});
test('constant comparison is literal only. No source body, unrelated strings or expressions leave the browser', () => {
  const { plan: p, id } = setup();
  const read = (text, file = 'combat.gd') => inspectValues(p, id, guardSpec.id, 'godot', file, text);
  const q = read(
    [
      'const WINDOW_MS := 160',
      'const OPENS_MS: int = 440 # cue',
      'const DAMAGE = call_untrusted()',
      'const KEY_LIGHT = "#FFC56B"',
      'const PASSWORD = "do not import"',
    ].join('\n'),
  );
  assert.deepEqual(q.values, { window_ms: 160, opens_ms: 440, key_light: '#FFC56B' });
  assert.doesNotMatch(JSON.stringify(q), /PASSWORD|call_untrusted|do not import/);
  assert.throws(() => read('const DAMAGE = 30 + 30'));
  assert.throws(() => read('const DAMAGE = 1\nconst Damage = 2'));
  assert.throws(() => read('const DAMAGE = 1', '../data.gd'));
  assert.throws(() => read('const DAMAGE = 1', 'program.bin'));
  assert.throws(() => read('1'.repeat(530000)));
});
test('the game package fits the existing validated delivery and both fixed starters read identical typed data', async () => {
  const { plan, id, store, revision } = setup(),
    plugin = guardSpec.id;
  for (const engine of ['godot', 'three', 'unity', 'unreal', 'custom']) {
    const profile = defaultEngine(engine);
    plan.delivery = profile;
    const zip = await packageProject(
      store,
      id,
      { revision, plugins: [plugin], assets: [], characters: [], story: false, mix: false, hud: false },
      new AbortController().signal,
    );
    const files = unzipSync(zip);
    const packet = await checkPackage(id, profile, files);
    assert.equal(packet.meta.files.length, 1);
    const file = profile.folders.story + '/studio-values-' + plugin + '.json';
    const settings = JSON.parse(Buffer.from(files[file]).toString());
    assert.deepEqual(settings, guardValues(plan, id, engine));
    if (['godot', 'three'].includes(engine)) {
      const kit = unzipSync(guardBundle(store, id, { revision, plugin, engine }));
      assert.deepEqual(kit[file], files[file]);
      assert.deepEqual(kit[packet.manifest], files[packet.manifest]);
      assert.ok(kit[engine === 'godot' ? 'addons/studio_values/plugin.gd' : 'trial.mjs']);
    }
  }
  assert.throws(() => guardBundle(store, id, { revision: uid(), plugin, engine: 'three' }));
  assert.throws(() => guardBundle(store, id, { revision, plugin, engine: 'godot' }, true));
  assert.throws(() => guardBundle(store, id, { revision, plugin: 'wrong', engine: 'godot' }));
});
test('guard and recovery use one event clock, including half-open edges and repeated presses', () => {
  const { plan, id } = setup();
  const v = guardValues(plan, id, 'three').values;
  for (const speed of [1, 0.5, 0.25]) {
    const g = trial(v);
    const start = () => {
      g.reset();
      g.press('guard', 100, speed);
    };
    const at = (t) => 650 + t / speed;
    start();
    g.press('guard', at(439));
    g.press('guard', at(440));
    assert.equal(g.state(at(600)).phase, 'block');
    for (const time of [440, 599]) {
      start();
      g.press('guard', at(time));
      assert.equal(g.state(at(600)).phase, 'impact');
      assert.equal(g.state(at(648)).phase, 'counter');
      g.press('counter', at(1067));
      assert.equal(g.state(at(1068)).phase, 'won');
    }
    start();
    g.press('guard', at(440));
    g.press('counter', at(1068));
    assert.equal(g.state(at(1070)).phase, 'deflect');
    start();
    g.press('guard', at(600));
    assert.equal(g.state(at(650)).phase, 'miss');
  }
});
