import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { createReport } from '../engines/capture/capture.mjs';
import { digest } from '../projects/files.mjs';
import { createEngineBridge } from '../projects/engine-bridge.mjs';
import { createStore } from '../projects/store.mjs';
import { createGames } from '../projects/games.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { agentPlan } from '../projects/audience.mjs';
import { compareValues } from '../projects/connectors.mjs';

const names = { custom: 'Board.level.json', unity: 'Assets/Board.unity', unreal: 'Content/Board.umap' };
const image = PNG.sync.write(new PNG({ width: 128, height: 96, fill: true }));
const observed = { price: 47, window_ms: 120, key_light: '#ffddaa', dock: 'South pier' };
const values = Object.entries(observed).map(([key, value]) => ({ key, value: String(value) }));

async function fixture(t, kind = 'custom') {
  const temp = mkdtempSync(join(tmpdir(), 'studio-kit-'));
  const root = join(temp, 'Fare');
  const store = createStore(join(temp, 'studio'));
  const games = createGames(store);
  const bridge = createEngineBridge(store, {
    games,
    runGodot: () => assert.fail('Never launch an editor for a kit'),
  });
  t.after(() => {
    bridge.dispose();
    games.dispose();
    rmSync(temp, { force: true, recursive: true, maxRetries: 2 });
  });
  for (const name of ['Assets', 'Content', 'ProjectSettings'])
    mkdirSync(join(root, name), { recursive: true });
  writeFileSync(join(root, 'Fare.uproject'), '{"Modules":[{"Name":"Fare"}]}');
  writeFileSync(join(root, 'ProjectSettings', 'ProjectVersion.txt'), 'm_EditorVersion: 6000.3.28f1');
  writeFileSync(join(root, names.custom), JSON.stringify({ nodes: [{ name: 'Board' }] }));
  writeFileSync(join(root, names.unity), '%YAML 1.1\n--- !u!1 &12\nGameObject:\n  m_Name: Board\n');
  writeFileSync(join(root, names.unreal), Buffer.from([1, 2, 3, 0xff, 0, 0, 0, 6]));
  const path = names[kind];
  const section = uid(),
    privatePage = uid(),
    properties = uid();
  const plan = emptyPlan('Ferries');
  const fields = [
    { key: 'price', label: 'Price', type: 'number', unit: 'coins' },
    { key: 'window_ms', label: 'Time', type: 'ms' },
    { key: 'key_light', label: 'Light', type: 'colour' },
    { key: 'dock', label: 'Pier', type: 'text' },
  ];
  const entries = fields.map((f, i) => ({
    id: uid(),
    name: f.label,
    value: ['55 coins', '120 ms', '#FFDDAA', 'South pier'][i],
  }));
  plan.sections = [
    { id: section, title: 'Arrival', text: 'Check ticket prices in the harbor.' },
    {
      id: properties,
      title: 'Tickets',
      text: '',
      object: { kind: 'item', asset: null, properties: entries },
    },
    { id: privatePage, title: 'Off limits', text: 'Deleted plan' },
  ];
  plan.humanOnly = [privatePage];
  plan.connectors = [
    {
      manifest: {
        format: 'studio-values-plugin-1',
        id: 'ferry-ticket',
        version: 2,
        name: 'Ticket',
        engines: ['custom', 'unity', 'unreal'],
        fields,
      },
      enabled: true,
      links: Object.fromEntries(fields.map((f, i) => [f.key, entries[i].id])),
      checks: [],
    },
  ];
  const project = store.make(plan);
  const session = {};
  const call = (action, body, signal) => bridge.request(session, project.id, action, body, signal);
  const { token } = await call('connect', { root, revision: project.revision, kind });
  const scene = await call('inspect', { path, token });
  const base = { revision: project.revision, token };
  const input = { ...base, section, path, hash: scene.hash, plugin: 'ferry-ticket' };
  const entriesZip = unzipSync(await call('kit', input));
  const request = JSON.parse(Buffer.from(entriesZip['request.json']));
  const report = {
    format: 'studio-scene-report-1',
    request: request.id,
    engine: kind,
    scene: path,
    source: kind === 'unreal' ? 'editor' : 'runtime',
    sha256: digest(image),
    values,
  };
  const check = { ...input, imageHash: report.sha256, report };
  const preview = (overrides = {}) => call('check-return', { ...check, ...overrides });
  const apply = (ticket, overrides = {}) =>
    call('import-return', { ...base, ticket, approve: true, png: image.toString('base64'), ...overrides });
  const current = () => store.get(project.id);
  const change = (patch) => store.save(project.id, current().revision, { ...current().plan, ...patch });
  return {
    root,
    store,
    call,
    current,
    change,
    preview,
    apply,
    project,
    check,
    properties,
    privatePage,
    section,
    token,
    input,
    entriesZip,
    request,
    report,
  };
}

for (const kind of ['custom', 'unity', 'unreal'])
  test(kind + ' kits check a selected image and observed values before committing together', async (t) => {
    const f = await fixture(t, kind);
    const { entriesZip, input, request, token, call, preview, apply, section, properties, current, report } =
      f;
    const helper = { unity: 'StudioCapture.cs', unreal: 'studio_capture.py', custom: 'capture.mjs' }[kind];
    assert.deepEqual(
      Buffer.from(entriesZip[helper]),
      readFileSync(new URL('../engines/capture/' + helper, import.meta.url)),
    );
    assert.equal(request.engine, kind);
    assert.equal(request.project, f.project.id);
    assert.deepEqual(
      request.fields.map((f) => f.key),
      Object.keys(observed),
    );
    assert.equal(JSON.parse(Buffer.from(entriesZip['design-values.json'])).values.price, 55);
    assert.doesNotMatch(JSON.stringify(request), /Deleted plan|Off limits|Check ticket prices/);
    assert.ok(!JSON.stringify(request).includes(token));
    const bare = unzipSync(await call('kit', { ...input, plugin: undefined }));
    assert.ok(!bare['design-values.json']);
    const plain = JSON.parse(Buffer.from(bare['request.json']));
    assert.deepEqual(plain.fields, []);
    if (kind === 'custom') {
      assert.deepEqual(await createReport(request, names.custom, image, { ...observed, ignored: 7 }), report);
      await assert.rejects(createReport(request, names.custom, image, { price: 47 }), /Missing/);
      await assert.rejects(createReport(request, 'Other.level.json', image, observed), /requested/);
    }
    const source = readFileSync(join(f.root, names[kind]));
    const check = await preview();
    assert.equal(check.rows.filter((r) => r.design === r.actual).length, 3);
    assert.equal(current().revision, input.revision);
    await assert.rejects(apply(check.ticket, { approve: false }));
    await assert.rejects(apply(uid()), /again/);
    await assert.rejects(apply(check.ticket, { png: Buffer.from('changed').toString('base64') }), /matching/);
    const result = await apply(check.ticket);
    const saved = current();
    const review = saved.plan.reviews[0],
      plugin = saved.plan.connectors[0],
      receipt = plugin.checks[0];
    assert.equal(review.id, result.review);
    assert.equal(review.id, plugin.review);
    assert.deepEqual(review.sections, [section, properties]);
    assert.equal(review.versions[0].source, 'manual');
    assert.equal(review.versions[0].captureId, null);
    assert.deepEqual(result.item.proofs, {});
    assert.equal(receipt.engine, kind);
    assert.equal(receipt.kind, kind === 'unreal' ? 'data' : 'runtime');
    assert.deepEqual(receipt.values, { ...observed, key_light: '#FFDDAA' });
    assert.equal(saved.plan.sections[1].object.properties[0].value, '55 coins');
    assert.equal(
      compareValues(saved.plan, plugin, receipt).filter((row) => row.state === 'changed').length,
      1,
    );
    const copy = f.store.copy(f.store.backup(saved.id, saved.plan));
    assert.equal(copy.plan.reviews[0].versions[0].source, 'manual');
    // Backup copies keep external images and mappings, but discard game
    // checks because a new project must establish its own provenance.
    assert.deepEqual(copy.plan.connectors[0].checks, []);
    assert.deepEqual(copy.plan.connectors[0].links, plugin.links);
    await assert.rejects(apply(check.ticket, { revision: saved.revision }), /again/);
    const next = await preview({ revision: saved.revision, review: review.id });
    const again = await apply(next.ticket, { revision: saved.revision });
    assert.equal(again.item.plan.reviews.length, 1);
    assert.equal(again.item.plan.reviews[0].versions.length, 2);
    assert.equal(again.item.plan.connectors[0].checks.length, 1);
    assert.deepEqual(readFileSync(join(f.root, names[kind])), source);
    const hidden = f.change({ humanOnly: [properties] });
    assert.equal(agentPlan(hidden.plan).reviews.length, 0);
    await assert.rejects(call('kit', { ...input, revision: hidden.revision }), /visible, mapped/);
  });

test('Unity camera and Game view returns are identified separately and remain manual evidence', async (t) => {
  const f = await fixture(t, 'unity');
  for (const [capture, label] of [
    ['camera', 'Main Camera'],
    ['game-view', 'Game view'],
  ]) {
    const revision = f.current().revision;
    const stage = await f.preview({ revision, report: { ...f.report, capture } });
    assert.equal(stage.capture, capture);
    const result = await f.apply(stage.ticket, { revision });
    const version = result.item.plan.reviews.at(-1).versions[0];
    assert.ok(version.label.includes(label));
    assert.equal(version.source, 'manual');
    assert.equal(version.captureId, null);
    assert.equal(result.item.plan.connectors[0].checks[0].file, 'unity-' + capture + '.json');
  }
  await assert.rejects(
    f.preview({ revision: f.current().revision, report: { ...f.report, capture: 'unknown' } }),
    /fields/,
  );
  const other = await fixture(t, 'custom');
  await assert.rejects(other.preview({ report: { ...other.report, capture: 'camera' } }), /fields/);
});

test('a screenshot-only kit works without a value connection and cannot import undeclared values', async (t) => {
  const f = await fixture(t);
  const input = { ...f.input, plugin: undefined };
  const { id: request } = JSON.parse(Buffer.from(unzipSync(await f.call('kit', input))['request.json']));
  const report = { ...f.report, request };
  await assert.rejects(f.preview({ plugin: undefined, report }), /fields/);
  const preview = await f.preview({ plugin: undefined, report: { ...report, values: [] } });
  assert.deepEqual(preview.rows, []);
  const result = await f.apply(preview.ticket);
  assert.equal(result.item.plan.connectors[0].checks.length, 0);
  assert.deepEqual(result.item.plan.reviews[0].sections, [f.section]);
});

test('a kit never accepts a different project, caller, scene, requirement, or malformed values', async (t) => {
  const f = await fixture(t);
  for (const override of [
    { section: f.privatePage },
    { token: uid() },
    { path: '../Board.level.json' },
    { plugin: 'disabled' },
  ])
    await assert.rejects(f.call('kit', { ...f.input, ...override }));
  for (const override of [
    { request: 'a'.repeat(64) },
    { source: 'trusted' },
    { scene: 'Bogus' },
    { engine: 'unity' },
    { sha256: 'f'.repeat(64) },
    { values: values.slice(1) },
    { values: [values[1], ...values.slice(1)] },
    { values: values.map((v) => (v.key === 'price' ? { ...v, value: 'NaN' } : v)) },
    { values: values.map((v) => (v.key === 'window_ms' ? { ...v, value: '-1' } : v)) },
    { values: values.map((v) => (v.key === 'key_light' ? { ...v, value: 'dark red' } : v)) },
    { values: values.map((v) => (v.key === 'dock' ? { ...v, value: '' } : v)) },
    { extra: true },
  ])
    await assert.rejects(f.preview({ report: { ...f.report, ...override } }));
  assert.equal(f.current().revision, f.input.revision);
  const { ticket } = await f.preview();
  await f.call('refresh', { token: f.token });
  await assert.rejects(f.apply(ticket), /again/);
  const pending = await f.preview();
  const changed = f.change({
    sections: f
      .current()
      .plan.sections.map((s) => (s.id === f.section ? { ...s, text: 'Revised request' } : s)),
  });
  await assert.rejects(f.apply(pending.ticket), /project changed/);
  await assert.rejects(f.preview({ revision: changed.revision }), /different scene or design/);
  assert.equal(f.current().plan.reviews.length, 0);
});

test('recheck binary map content on approval and reject a changed file with identical size', async (t) => {
  const f = await fixture(t, 'unreal');
  assert.equal(f.input.hash, undefined);
  const { ticket } = await f.preview();
  const path = join(f.root, f.input.path);
  const bytes = readFileSync(path);
  bytes[2] = 22;
  writeFileSync(path, bytes);
  await assert.rejects(f.apply(ticket), /different scene or design/);
  assert.deepEqual(f.current().plan.reviews, []);
});

test('a PNG digest alone is insufficient to accept malformed image data', async (t) => {
  const f = await fixture(t);
  const bad = Buffer.from('not an image');
  const hash = digest(bad);
  const { ticket } = await f.preview({ report: { ...f.report, sha256: hash }, imageHash: hash });
  await assert.rejects(f.apply(ticket, { png: bad.toString('base64') }), /PNG/);
  assert.deepEqual(f.current().plan.reviews, []);
});
