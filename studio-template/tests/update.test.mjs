import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { snapshot } from '../library/catalog.mjs';
import { libraryHandler } from '../library/server.mjs';

const pack = (letter) =>
  snapshot('blueprint', letter.repeat(40), [
    {
      id: 'lights',
      title: 'Lights',
      path: 'content/packs/lights.json',
      category: 'Lighting',
      summary: 'Scene lighting',
      body: 'Revision ' + letter,
    },
  ]);
const original = pack('a'),
  update = pack('b');
const base = (hash) => ({ 'x-library-base': hash });
const target = (hash) => ({ 'x-library-target': hash });
const preview = { ...base(original.hash), ...target(update.revision) };
const apply = { ...base(original.hash), ...target(update.hash) };
const rollback = { ...base(update.hash), ...target(original.hash) };

function fixture(t) {
  // The cache is a sibling of the Vite root. Isolate both under one fresh directory.
  const parent = resolve(tmpdir());
  const temp = mkdtempSync(join(parent, 'studio-library-test-'));
  t.after(() => {
    assert.equal(dirname(temp), parent);
    rmSync(temp, { recursive: true, force: true });
  });
  const root = join(temp, 'app');
  const folder = join(root, 'library', 'snapshots');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'blueprint.json'), JSON.stringify(original));
  return root;
}

// Exercise the middleware with an in-memory request. No server or network needed.
function client(root, remote = {}) {
  const handle = libraryHandler(root, {
    check: async () => update.revision,
    fetchPack: async () => update,
    ...remote,
  });
  return async (action = '', headers = {}, expected = 200, method = action ? 'POST' : 'GET') => {
    const host = '127.0.0.1:5173';
    let status, data;
    await handle(
      {
        method,
        url: '/api/library/blueprint' + (action ? '/' + action : ''),
        socket: { localPort: 5173 },
        headers: {
          host,
          ...(action && { origin: 'http://' + host, 'x-library-action': action }),
          ...headers,
        },
      },
      {
        writeHead(code) {
          status = code;
        },
        end(body) {
          data = JSON.parse(body);
        },
      },
      () => assert.fail('Unexpected middleware fallthrough'),
    );
    assert.equal(status, expected, data?.error);
    return data;
  };
}

test('GET is offline and only an explicit same-origin POST can check a source', async (t) => {
  const calls = [];
  const request = client(fixture(t), {
    check: async (id) => {
      calls.push(id);
      return update.revision;
    },
    fetchPack: async () => {
      calls.push('download');
      return update;
    },
  });
  const current = await request();
  assert.deepEqual(current.entries, original.entries);
  assert.equal(current.previous, null);
  await request('', { host: 'localhost:5173' }, 403);
  await request('', { origin: 'http://127.0.0.1:5174' }, 403);
  await request('check', { origin: undefined }, 403);
  await request('check', { 'x-library-action': 'preview' }, 403);
  await request('check', { 'content-length': '1' }, 400);
  await request('check', {}, 405, 'GET');
  await request('preview', preview, 409);
  assert.deepEqual(calls, []);
  assert.deepEqual(await request('check'), { revision: update.revision });
  await request('preview', { ...preview, ...target(original.revision) }, 409);
  assert.deepEqual(calls, ['blueprint']);
});

test('preview is read-only, apply needs its exact hash, rollback survives reopening', async (t) => {
  const root = fixture(t);
  const fetchPack = t.mock.fn(async () => update);
  const request = client(root, { fetchPack });
  await request('check');
  await request('apply', apply, 409);
  assert.deepEqual(await request('preview', preview), update);
  assert.deepEqual(fetchPack.mock.calls[0].arguments, ['blueprint', update.revision]);
  await request('apply', { ...apply, ...target(original.hash) }, 409);
  assert.equal((await request()).hash, original.hash);
  const saved = await request('apply', apply);
  assert.equal(saved.hash, update.hash);
  assert.deepEqual(saved.previous, { revision: original.revision, hash: original.hash });
  const reopen = client(root);
  assert.deepEqual(await reopen(), saved);
  const restored = await reopen('rollback', rollback);
  assert.equal(restored.hash, original.hash);
  assert.equal(restored.previous.hash, update.hash);
  assert.deepEqual(await client(root)(), restored);
});

test('failed downloads and invalid snapshots preserve both saved revisions', async (t) => {
  const root = fixture(t);
  const request = client(root);
  await request('check');
  await request('preview', preview);
  const saved = await request('apply', apply);
  const broken = pack('c');
  broken.entries[0].body = 'Changed after the hash was computed';
  const fail = async () => {
    throw Error('unavailable');
  };
  await client(root, { check: fail })('check', {}, 502);
  const retry = client(root, { check: async () => broken.revision, fetchPack: fail });
  await retry('check');
  await retry('preview', { ...base(saved.hash), ...target(broken.revision) }, 502);
  const invalid = client(root, { check: async () => broken.revision, fetchPack: async () => broken });
  await invalid('check');
  await invalid('preview', { ...base(saved.hash), ...target(broken.revision) });
  await invalid('apply', { ...base(saved.hash), ...target(broken.hash) }, 409);
  assert.deepEqual(await client(root)(), saved);
});

test('a stale preview cannot overwrite another process’s accepted change', async (t) => {
  const root = fixture(t);
  const first = client(root);
  const competing = pack('c');
  const second = client(root, { check: async () => competing.revision, fetchPack: async () => competing });
  await first('check');
  await first('preview', preview);
  await second('check');
  await second('preview', { ...preview, ...target(competing.revision) });
  const winner = await second('apply', { ...apply, ...target(competing.hash) });
  await first('apply', apply, 409);
  await first('rollback', rollback, 409);
  assert.deepEqual(await first(), winner);
});
