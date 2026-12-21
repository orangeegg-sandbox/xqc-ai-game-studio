import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { createStore } from '../projects/store.mjs';
import { studioHandler } from '../projects/server.mjs';
import { digest } from '../projects/files.mjs';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-project-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, store: createStore(root) };
}

test('two namesakes, media, independent backup and optimistic saves survive restart', (t) => {
  const { root, store } = fixture(t);
  const a = store.create('霧岸'),
    b = store.create('霧岸');
  const before = structuredClone(a.plan);
  const { blob } = store.putImage(a.id, png);
  const card = { id: crypto.randomUUID(), title: 'Banner', text: 'b', x: 1, y: 2, image: blob, color: 'ink' };
  a.plan.boards[0].cards.push(card);
  const saved = store.save(a.id, a.revision, a.plan);
  const next = createStore(root);
  assert.equal(next.list().length, 2);
  assert.deepEqual(next.get(a.id), saved);
  assert.deepEqual(next.get(b.id), b);
  assert.throws(() => store.save(a.id, a.revision, before), /newer/);
  assert.deepEqual(store.get(a.id).plan, a.plan);
  assert.deepEqual(store.get(a.id, true).plan, before);
  const backup = next.backup(a.id, a.plan);
  const copy = store.copy(backup);
  assert.notEqual(copy.id, a.id);
  assert.deepEqual(copy.plan, saved.plan);
  assert.deepEqual(store.image(copy.id, blob), png);
  assert.throws(() => store.image(b.id, blob));
  backup.images[blob] = 'wrong';
  assert.throws(() => store.copy(backup));
  assert.equal(next.list().length, 3);
});

test('bad input never becomes a project or an authority to read a location', (t) => {
  const { store } = fixture(t);
  const first = store.create('First');
  const { plan } = first;
  assert.throws(() => store.get('../'));
  assert.throws(() => store.copy({ format: 'v2' }));
  assert.throws(() => store.copy({ ...store.backup(first.id, plan), gameRoot: 'not a project' }));
  assert.throws(() => store.putImage(first.id, Buffer.from('not an image')));
  const bad = Buffer.from(png);
  bad[39] = 0;
  assert.throws(() => store.putImage(first.id, bad));
  assert.throws(() =>
    store.save(first.id, first.revision, { ...plan, boards: [...plan.boards, ...plan.boards] }),
  );
  assert.throws(() => store.save(first.id, first.revision, { ...plan, start: crypto.randomUUID() }));
  assert.deepEqual(store.get(first.id), first);
});

test('a truncated or newer file is left intact. Recovery creates a copy of the previous revision', (t) => {
  const { store } = fixture(t);
  const a = store.create('Original');
  const next = store.save(a.id, a.revision, { ...a.plan, pitch: 'updated' });
  const path = join(store.folder(a.id), 'project.json');
  writeFileSync(path, '{"interrupted');
  assert.throws(() => store.get(a.id));
  assert.ok(store.list()[0].recoverable);
  const copy = store.recover(a.id);
  assert.notEqual(copy.id, a.id);
  assert.deepEqual(copy.plan, a.plan);
  assert.equal(readFileSync(path, 'utf8'), '{"interrupted');
  writeFileSync(path, JSON.stringify({ ...next, format: 200 }));
  const sha = digest(readFileSync(path));
  assert.throws(() => store.save(a.id, next.revision, next.plan), /unsupported/);
  assert.equal(digest(readFileSync(path)), sha);
  assert.equal(existsSync(join(store.folder(a.id), '.writing')), false);
});

test('project API validates browser session and same-origin requests before mutations', async (t) => {
  const { root, store } = fixture(t);
  const server = createServer(studioHandler(root));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + '/api/studio/';
  const headers = { 'X-Studio-Client': 'local' };
  assert.equal((await fetch(url + 'session')).status, 403);
  const { token } = await (await fetch(url + 'session', { headers })).json();
  const create = (h) =>
    fetch(url + 'projects', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', origin, ...h },
      body: JSON.stringify({ name: 'New' }),
    });
  assert.equal((await create({})).status, 401);
  assert.equal((await create({ 'X-Studio-Session': token, origin: 'http://127.0.0.1:1234' })).status, 403);
  assert.equal(store.list().length, 0);
  assert.equal((await create({ 'X-Studio-Session': token })).status, 201);
  assert.equal(store.list().length, 1);
});
