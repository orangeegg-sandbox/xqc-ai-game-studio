import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStore } from '../projects/store.mjs';
import { screenInfo } from '../projects/hud-screens.mjs';
import { filled, hudDesign, hudScreen, hudRenderRequest } from '../projects/hud.mjs';
import { serveBundle } from '../projects/preview-host.mjs';
import { studioHandler } from '../projects/server.mjs';

const defaults = hudDesign.parse(
  JSON.parse(readFileSync(new URL('../../examples/hotaru-ui/ui.json', import.meta.url))),
);
const make = (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-ui-data-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, store: createStore(root) };
};

test('UI layout accepts only the fixed game format, safe coordinates and bounded text', () => {
  assert.deepEqual(Object.keys(screenInfo), hudScreen.options);
  assert.ok(filled(defaults));
  const caption = {
    id: randomUUID(),
    screen: 'keeper',
    x: 4,
    y: 8,
    scale: 110,
    text: '身在山驛',
    style: 'seal',
  };
  const edited = { ...defaults, labels: [caption] };
  assert.deepEqual(hudDesign.parse(edited), edited);
  for (const tamper of [
    (d) => (d.widgets.tools.x = 101),
    (d) => (d.widgets.title.scale = 40),
    (d) => (d.textScale = 999),
    (d) => (d.copy.subtitle = 'a'.repeat(47)),
    (d) => (d.copy.keeperLine = '\x01'),
    (d) => (d.copy.begin = null),
    (d) => (d.widgets.action.hidden = true),
    (d) => (d.widgets.missing = {}),
    (d) => (d.style = 'untrusted'),
    (d) => (d.labels[0].screen = 'other'),
    (d) => d.labels.push(caption),
    (d) => (d.labels[0].url = '/other'),
    (d) => d.placements.push(...Array(2).fill({ screen: 'lit', widget: 'dialogue', x: 1, y: 2, scale: 100 })),
    (d) => d.placements.push({ screen: 'keeper', widget: 'start', x: 1, y: 2, scale: 100 }),
    (d) => d.placements.push({ screen: 'pause', widget: 'dialogue', x: 1, y: 2, scale: 100 }),
  ]) {
    const bad = structuredClone(edited);
    tamper(bad);
    assert.equal(hudDesign.safeParse(bad).success, false);
  }
  const unfinished = structuredClone(edited);
  unfinished.copy.begin = '  ';
  assert.equal(
    filled(hudDesign.parse(unfinished)),
    false,
    'An unfinished draft can be saved, but cannot be applied',
  );
  const job = { revision: randomUUID(), screen: 'keeper', width: 1280, build: '1'.repeat(64) };
  assert.deepEqual(hudRenderRequest.parse(job), job);
  assert.throws(() => hudRenderRequest.parse({ ...job, width: 4 }));
  assert.throws(() => hudRenderRequest.parse({ ...job, path: 'another game' }));
});

test('unlinked projects retain UI drafts and backups without gaining executable connections', (t) => {
  const { store } = make(t);
  const old = store.create('Legacy');
  assert.equal(old.plan.hud, undefined);
  const item = store.save(old.id, old.revision, {
    ...old.plan,
    hud: { draft: defaults, applied: defaults, previous: defaults },
  });
  const archive = store.backup(item.id, item.plan);
  const copy = store.copy(archive);
  assert.deepEqual(copy.plan.hud, item.plan.hud);
  assert.notEqual(copy.id, item.id);
  assert.equal(copy.connection, undefined);
  const review = {
    id: randomUUID(),
    name: 'UI · Pause',
    hudScreen: 'pause',
    hudWidth: 1280,
    route: 'arrival',
    sections: [],
    scenes: [],
    versions: [],
    notes: [],
    target: null,
    approved: null,
    active: null,
  };
  archive.plan.reviews = [review];
  assert.equal(store.copy(archive).plan.reviews[0].hudScreen, 'pause');
  archive.plan.reviews.push({ ...review, id: randomUUID() });
  assert.throws(() => store.copy(archive), /Invalid UI review/);
  assert.throws(() => store.save(old.id, old.revision, old.plan), /newer revision/);
  assert.deepEqual(store.get(old.id), item);
});

test('a draft can use the ordinary save path, but only a verified render can change Play', async (t) => {
  const { store, root } = make(t);
  const item = store.create('Disconnected');
  const handler = studioHandler(root, { externalRoot: join(root, 'none') });
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    handler.dispose();
    server.closeAllConnections();
    server.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const headers = { 'X-Studio-Client': 'local' };
  const api = origin + '/api/studio/';
  const session = await (await fetch(api + 'session', { headers })).json();
  const post = (path, data) =>
    fetch(api + 'projects/' + item.id + path, {
      method: 'POST',
      headers: { ...headers, 'X-Studio-Session': session.token, origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  const save = (project, hud) => post('', { revision: project.revision, plan: { ...project.plan, hud } });
  assert.equal((await save(item, { draft: defaults })).status, 200);
  const saved = store.get(item.id);
  assert.equal((await save(saved, { draft: defaults, applied: defaults })).status, 409);
  assert.equal((await save(saved, { draft: defaults, previous: defaults })).status, 409);
  assert.equal((await post('/hud/open', {})).status, 409);
  assert.equal(
    (
      await post('/hud/apply', {
        revision: saved.revision,
        build: '1'.repeat(64),
        width: 1280,
        screen: 'title',
      })
    ).status,
    409,
  );
  assert.deepEqual(store.get(item.id), saved);
});

test('only the editing view can be embedded by its own Studio, with no frame receiver', async () => {
  const files = new Map([
    ['index.html', Buffer.from('preview')],
    ['hud.mjs', Buffer.from('export {}')],
  ]);
  for (const [editorPort, callback, allowed] of [
    [undefined, undefined, false],
    [5173, undefined, true],
    [5173, async () => {}, false],
  ]) {
    const host = await serveBundle(files, callback, editorPort);
    try {
      const response = await fetch(host.url);
      const csp = response.headers.get('content-security-policy');
      assert.ok(csp.includes(allowed ? 'frame-ancestors http://127.0.0.1:5173;' : "frame-ancestors 'none';"));
      assert.ok(csp.includes("connect-src 'self'"));
      assert.equal((await fetch(host.url + 'project.json')).status, 404);
      assert.equal((await fetch(host.url + 'frame', { method: 'POST', body: 'ignored' })).status, 404);
    } finally {
      host.close();
    }
  }
});
