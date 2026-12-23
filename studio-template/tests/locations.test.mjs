import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { studioHandler } from '../projects/server.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-location-'));
  const storage = join(root, 'private'),
    parent = join(root, '遊戲 & Design');
  mkdirSync(parent);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, storage, parent, store: createStore(storage) };
}
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('custom project data and media stay together across restarts, renames and a disconnected drive', (t) => {
  const { storage, parent, store } = fixture(t);
  const folder = 'Night Train 夜行',
    path = join(parent, folder);
  const item = store.create('First name', { parent, folder });
  assert.equal(store.folder(item.id), path);
  assert.equal(existsSync(join(store.base, item.id)), false);
  const { blob } = store.putImage(item.id, pixel);
  assert.ok(existsSync(join(path, 'media', blob + '.png')));
  const stored = store.save(item.id, item.revision, { ...item.plan, name: 'Second name' });
  const next = createStore(storage);
  assert.deepEqual(next.get(item.id), stored);
  assert.equal(next.list()[0].path, path);
  assert.equal(next.get(item.id, true).plan.name, 'First name');
  assert.deepEqual(next.image(item.id, blob), pixel);
  assert.throws(() => store.save(item.id, item.revision, item.plan), /newer revision/);
  const archive = next.backup(item.id, stored.plan);
  assert.ok(!JSON.stringify(archive).includes(folder));
  const imported = next.copy(archive);
  assert.equal(next.folder(imported.id), join(store.base, imported.id));
  assert.equal(next.list().length, 2);
  const away = join(parent, 'temporarily away');
  renameSync(path, away);
  assert.throws(() => next.get(item.id), /unavailable/);
  assert.throws(() => next.putImage(item.id, pixel), /unavailable/);
  assert.equal(existsSync(path), false);
  const offline = next.list().find((v) => v.id === item.id);
  assert.ok(offline.unavailable);
  assert.equal(offline.path, path);
  assert.equal(offline.name, folder);
  mkdirSync(path);
  assert.throws(() => next.save(item.id, stored.revision, stored.plan), /unavailable/);
  assert.deepEqual(readdirSync(path), []);
  rmdirSync(path);
  renameSync(away, path);
  assert.equal(next.get(item.id).revision, stored.revision);
});

test('a location is a fresh child directory, never traversal, a symlink, a served file or an overwrite', (t) => {
  const { store, root, parent } = fixture(t);
  const name = 'kept';
  const kept = join(parent, name);
  mkdirSync(kept);
  writeFileSync(join(kept, 'project.json'), 'untouched');
  const alias = join(root, 'alias');
  symlinkSync(parent, alias, 'junction');
  for (const folder of [
    '..',
    '.',
    'test/child',
    'a\\b',
    'c:',
    'CON',
    'nul.json',
    'com1',
    'n.',
    'n ',
    'bad\n',
    name,
  ])
    assert.throws(() => store.create('Test', { parent, folder }));
  for (const home of [
    '.',
    alias,
    join(root, 'missing'),
    store.base,
    resolve('public'),
    kept,
    '\\\\server\\share',
  ])
    assert.throws(() => store.create('Test', { parent: home, folder: 'child' }));
  assert.equal(readFileSync(join(kept, 'project.json'), 'utf8'), 'untouched');
  assert.deepEqual(store.list(), []);
  assert.deepEqual(readdirSync(parent), [name]);
  const item = store.create('First', { parent, folder: 'Unique' });
  assert.throws(() => store.create('Second', { parent, folder: 'Unique' }), /already exists/);
  assert.equal(store.get(item.id).plan.name, 'First');
});

test('only the local session can choose or reveal a registered project, and imports cannot bind a path', async (t) => {
  const { store, storage, parent } = fixture(t);
  const opened = [];
  const service = studioHandler(storage, {
    desktop: { choose: async () => parent, reveal: async (path) => opened.push(path) },
  });
  const server = createServer(service);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => {
    server.close();
    service.dispose();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + '/api/studio/';
  const headers = { 'X-Studio-Client': 'local', origin, 'Content-Type': 'application/json' };
  const { token } = await (await fetch(url + 'session', { headers })).json();
  const call = (path, body, extra = {}) =>
    fetch(url + path, {
      headers: { ...headers, 'X-Studio-Session': token, ...extra },
      method: body === undefined ? 'GET' : 'POST',
      body: JSON.stringify(body),
    });
  assert.equal((await call('locations/browse', {}, { origin: 'http://localhost:11' })).status, 403);
  assert.deepEqual(await (await call('locations/browse', {})).json(), { parent });
  const create = await call('projects', { name: 'Pilot', location: { parent, folder: 'Test (two)' } });
  assert.equal(create.status, 201);
  const { id, plan } = await create.json();
  const target = 'projects/' + id + '/open-folder';
  assert.equal((await call(target)).status, 404);
  assert.equal((await call(target, { path: parent })).status, 422);
  assert.equal((await call(target, {}, { 'X-Studio-Session': 'invalid' })).status, 401);
  assert.equal((await call('projects/' + crypto.randomUUID() + '/open-folder', {})).status, 404);
  assert.deepEqual(opened, []);
  assert.equal((await call(target, {})).status, 200);
  assert.deepEqual(opened, [join(parent, 'Test (two)')]);
  assert.deepEqual(await (await call('projects/' + id + '/location')).json(), { path: opened[0] });
  assert.equal(
    (await call('import', { ...store.backup(id, plan), location: { parent, folder: 'copy' } })).status,
    422,
  );
  assert.equal(existsSync(join(parent, 'copy')), false);
});
