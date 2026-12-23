import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createStore } from '../projects/store.mjs';
import { studioHandler } from '../projects/server.mjs';

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-project-menu-'));
  const storage = join(root, 'private');
  const store = createStore(storage);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, storage, store };
}

test('rename preserves folder, data and revision checks. Removal and restore survive restarts without touching files', (t) => {
  const { root, storage, store } = setup(t);
  const item = store.create('Night market', { parent: root, folder: '燈會 & Signs' });
  const other = store.create('Night market');
  const folder = store.folder(item.id);
  const next = store.rename(item.id, item.revision, 'Market signs');
  assert.notEqual(next.revision, item.revision);
  assert.equal(store.folder(item.id), folder);
  assert.deepEqual(next.plan, { ...item.plan, name: 'Market signs' });
  assert.throws(() => store.rename(item.id, item.revision, 'Stale'), /newer revision/);
  assert.throws(() => store.rename(item.id, next.revision, '    '));
  assert.throws(() => store.setRemoved('../', true));
  const plan = readFileSync(join(folder, 'project.json'));
  store.setRemoved(item.id, true);
  const second = createStore(storage);
  assert.deepEqual(
    second.list().map((p) => p.id),
    [other.id],
  );
  const row = second.list({ includeRemoved: true }).find((p) => p.id === item.id);
  assert.equal(row.removed, true);
  assert.equal(row.path, folder);
  assert.equal(row.name, 'Market signs');
  assert.deepEqual(second.get(item.id), next);
  second.setRemoved(item.id, false);
  assert.equal(store.list().length, 2);
  assert.deepEqual(readFileSync(join(folder, 'project.json')), plan);
  assert.equal(store.get(other.id).plan.name, 'Night market');
  const away = join(root, 'drive disconnected');
  renameSync(folder, away);
  store.setRemoved(item.id, true);
  assert.equal(store.list().length, 1);
  assert.throws(() => store.reviewDelete(item.id, next.revision), /unavailable/);
  store.setRemoved(item.id, false);
  assert.equal(store.list().length, 2);
  assert.equal(existsSync(folder), false);
  assert.deepEqual(readFileSync(join(away, 'project.json')), plan);
});

test('only the reviewed default or custom project is erased. External game outputs and siblings survive', (t) => {
  const { root, storage, store } = setup(t);
  const sibling = store.create('Same');
  const game = join(root, 'game');
  mkdirSync(game);
  writeFileSync(join(game, 'project.godot'), 'External output');
  for (const location of [undefined, { parent: root, folder: 'Custom & 測試' }]) {
    const item = store.create('Same', location);
    const dir = store.folder(item.id);
    mkdirSync(join(dir, 'work'));
    writeFileSync(join(dir, 'work', 'history.json'), 'Earlier messages');
    store.setRemoved(item.id, true);
    const info = store.reviewDelete(item.id, item.revision);
    // The plan and the history file plus the two agent entry points, the
    // Markdown index, its state, Overview and the initial Canvas board.
    assert.equal(info.files, 8);
    assert.equal(info.path, dir);
    assert.equal(info.name, 'Same');
    assert.ok(info.bytes > 0);
    assert.deepEqual(store.deleteProject(info), { deleted: true });
    assert.equal(existsSync(dir), false);
    assert.throws(() => store.get(item.id), /no longer exists/);
    assert.deepEqual(
      createStore(storage)
        .list({ includeRemoved: true })
        .map((p) => p.id),
      [sibling.id],
    );
    assert.equal(
      readdirSync(store.base).some((f) => f.includes(item.id)),
      false,
    );
    assert.deepEqual(store.get(sibling.id), sibling);
    assert.equal(readFileSync(join(game, 'project.godot'), 'utf8'), 'External output');
  }
  assert.deepEqual(readdirSync(root).sort(), ['game', 'private']);
});

test('changed data, locks, folder replacement, nested projects and junctions stop deletion', (t) => {
  const { root, store } = setup(t);
  const item = store.create('One');
  const dir = store.folder(item.id);
  const review = () => store.reviewDelete(item.id, item.revision);
  const snapshot = review();
  const changed = join(dir, 'new-note.txt');
  writeFileSync(changed, 'Later work');
  assert.throws(() => store.deleteProject(snapshot), /changed/);
  assert.equal(readFileSync(changed, 'utf8'), 'Later work');
  const lock = join(dir, '.writing');
  writeFileSync(lock, '');
  assert.throws(review, /in progress/);
  unlinkSync(lock);
  const foreign = join(root, 'outside');
  mkdirSync(foreign);
  writeFileSync(join(foreign, 'keep.txt'), 'outside');
  const link = join(dir, 'shortcut');
  symlinkSync(foreign, link, 'junction');
  assert.throws(review, /links/);
  unlinkSync(link);
  assert.equal(readFileSync(join(foreign, 'keep.txt'), 'utf8'), 'outside');
  const child = join(dir, 'nested');
  mkdirSync(child);
  writeFileSync(join(child, 'project.json'), 'other project');
  assert.throws(review, /another project/);
  unlinkSync(join(child, 'project.json'));
  const before = review();
  const elsewhere = join(root, 'original');
  renameSync(dir, elsewhere);
  mkdirSync(dir);
  writeFileSync(join(dir, 'project.json'), JSON.stringify(item));
  assert.throws(() => store.deleteProject(before), /changed/);
  assert.ok(existsSync(elsewhere));
  assert.ok(existsSync(dir));
  store.rename(item.id, item.revision, 'Renamed');
  assert.throws(review, /changed/);
});

test('project management requires the local session, exact name and fresh one-use confirmation for the same project', async (t) => {
  const { storage, store } = setup(t);
  const item = store.create('Project A'),
    other = store.create('Project B');
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const agent = {
    id: 'codex',
    available: () => true,
    check: async () => ({ name: 'Stub', images: false }),
    run: async () => {
      await pending;
      return { decision: 'answer', reply: 'Done', checks: [], nextX: null };
    },
  };
  const service = studioHandler(storage, { agent });
  const server = createServer(service);
  await new Promise((go) => server.listen(0, '127.0.0.1', go));
  t.after(() => {
    server.close();
    service.dispose();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const base = origin + '/api/studio/';
  const common = { 'X-Studio-Client': 'local', origin, 'Content-Type': 'application/json' };
  const login = async () => (await (await fetch(base + 'session', { headers: common })).json()).token;
  const owner = await login(),
    stranger = await login();
  const call = async (id, action, data, token = owner) => {
    const res = await fetch(base + 'projects/' + id + '/' + action, {
      method: 'POST',
      headers: { ...common, 'X-Studio-Session': token },
      body: JSON.stringify(data),
    });
    return { status: res.status, body: await res.json() };
  };
  const revision = { revision: item.revision };
  assert.equal((await call(item.id, 'visibility', { removed: true }, 'bad')).status, 401);
  assert.equal((await call(item.id, 'visibility', { removed: true, path: store.base })).status, 422);
  assert.equal((await call(item.id, 'delete-preview', { ...revision, path: store.base })).status, 422);
  const { body: preview } = await call(item.id, 'delete-preview', revision);
  const body = { ticket: preview.ticket, name: preview.name };
  assert.equal(preview.path, store.folder(item.id));
  assert.equal((await call(item.id, 'delete', body, stranger)).status, 409);
  assert.equal((await call(other.id, 'delete', body)).status, 409);
  assert.equal((await call(item.id, 'delete', { ...body, name: 'Project B' })).status, 409);
  assert.equal((await call(item.id, 'delete', { ...body, path: store.folder(other.id) })).status, 422);
  assert.deepEqual(store.get(item.id), item);
  const renamed = await call(item.id, 'rename', { ...revision, name: 'Project C' });
  assert.equal(renamed.status, 200);
  assert.equal((await call(item.id, 'delete', body)).status, 409);
  const next = { revision: renamed.body.revision };
  const { body: prior } = await call(item.id, 'delete-preview', next);
  assert.equal((await call(item.id, 'agent/connect', { enabled: true })).status, 200);
  const req = {
    ...next,
    id: crypto.randomUUID(),
    agent: 'codex',
    mode: 'Ask',
    consent: true,
    edit: false,
    images: [],
    textOnly: true,
    prompt: 'Can we discuss this?',
    reviewed: JSON.stringify({ context: {}, history: [] }),
  };
  assert.equal((await call(item.id, 'agent/tasks', req)).status, 202);
  const whileRunning = await call(item.id, 'delete', { ticket: prior.ticket, name: prior.name });
  assert.equal(whileRunning.status, 409);
  assert.match(whileRunning.body.error, /in progress/);
  assert.equal((await call(item.id, 'delete-preview', next)).status, 409);
  finish();
  await new Promise((ok) => setImmediate(ok));
  assert.equal((await call(item.id, 'delete', { ticket: prior.ticket, name: prior.name })).status, 409);
  const { body: updated } = await call(item.id, 'delete-preview', next);
  const approved = { ticket: updated.ticket, name: 'Project C' };
  assert.equal((await call(item.id, 'delete', approved)).status, 200);
  assert.equal((await call(item.id, 'delete', approved)).status, 409);
  assert.deepEqual(store.get(other.id), other);
  assert.equal((await call(item.id, 'agent/tasks', { ...req, id: crypto.randomUUID() })).status, 403);
});
