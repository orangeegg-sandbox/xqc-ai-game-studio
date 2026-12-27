import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createDesktop } from '../desktop/service.mjs';

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-desktop-'));
  const web = join(root, 'build'),
    storage = join(root, 'private');
  mkdirSync(join(web, 'assets'), { recursive: true });
  writeFileSync(join(web, 'index.html'), '<html lang="en"><head></head></html>');
  writeFileSync(join(web, 'assets', 'app.js'), '/* compiled */');
  writeFileSync(join(web, 'secret.map'), 'never shared');
  writeFileSync(join(web, 'example.png'), 'fixture');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sessions = [];
  t.after(() => {
    for (const active of sessions) active.close();
  });
  return async (port = 0) => {
    const cfg = await createDesktop({
      storage,
      version: '1.0.0',
      web,
      offline: true,
      port,
      choose: async () => root,
    });
    sessions.push(cfg);
    const origin = 'http://127.0.0.1:' + cfg.port;
    const headers = {
      'x-studio-window': cfg.key,
      'x-studio-client': 'local',
      origin,
      'content-type': 'application/json',
      connection: 'close',
    };
    const call = (path, body, overrides) =>
      fetch(origin + path, {
        headers: { ...headers, ...overrides },
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
      });
    const api = async (path, body) => {
      const response = await call('/api/studio/' + path, body);
      assert.ok(response.ok, path + ' ' + response.status);
      return response.json();
    };
    headers['x-studio-session'] = (await api('session')).token;
    return { ...cfg, root, origin, call, api };
  };
}

test('desktop requires a private window key as well as Studio session and origin checks', async (t) => {
  const boot = setup(t);
  const app = await boot();
  assert.equal((await fetch(app.origin)).status, 403);
  for (const path of ['/', '/api/studio/session', '/api/library/texel', '/assets/app.js']) {
    assert.equal((await app.call(path, undefined, { 'x-studio-window': '' })).status, 403);
    assert.equal((await app.call(path, undefined, { origin: 'https://example.org' })).status, 403);
    assert.equal((await app.call(path, undefined, { 'sec-fetch-site': 'same-site' })).status, 403);
  }
  assert.equal((await app.call('/api/studio/projects', undefined, { 'x-studio-session': '' })).status, 401);
  const html = await (await app.call('/?projects=1')).text();
  assert.match(html, /data-studio-desktop="1.0.0"/);
  assert.ok(!html.includes(app.key));
  assert.equal((await app.call('/assets/app.js')).status, 200);
  assert.equal((await app.call('/api/library/texel')).status, 200);
  for (const path of ['/secret.map', '/.studio/projects', '/desktop/boot.mjs', '/assets/%2e%2e%2findex.html'])
    assert.equal((await app.call(path)).status, 404, path);
  assert.equal((await app.api('locations/browse', {})).parent, app.root);
  const item = await app.api('projects', { name: 'Saved sample' });
  const oldKey = app.key;
  app.close();
  const reopened = await boot(app.port);
  assert.notEqual(reopened.key, oldKey);
  assert.equal((await reopened.call('/', undefined, { 'x-studio-window': oldKey })).status, 403);
  assert.equal((await reopened.api('projects'))[0].id, item.id);
});

test('desktop reuses the compiled guest surface without a Vite install and respects the invitation role', async (t) => {
  const boot = setup(t);
  const taken = createServer();
  await new Promise((resolve) => taken.listen(0, '127.0.0.1', resolve));
  t.after(() => taken.close());
  const host = await boot(taken.address().port);
  assert.notEqual(host.port, taken.address().port);
  const item = await host.api('projects', { name: 'New world' });
  const room = await host.api('collaboration', {
    action: 'start',
    project: item.id,
    revision: item.revision,
    internet: false,
    inviteRole: 'viewer',
  });
  const origin = new URL(room.url).origin;
  const html = await (await fetch(room.url)).text();
  assert.match(html, /data-studio-guest/);
  assert.doesNotMatch(html, /data-studio-desktop/);
  assert.ok(!html.includes(host.key));
  assert.equal((await fetch(origin + '/assets/app.js')).status, 200);
  assert.equal((await fetch(origin + '/example.png')).status, 404);
  const { code } = await host.api('collaboration', { action: 'reveal', room: room.id });
  const request = await fetch(origin + '/api/guest/' + room.id + '/join', {
    headers: { origin, 'content-type': 'application/json', 'x-studio-client': 'guest' },
    method: 'POST',
    body: JSON.stringify({ code, name: 'Ivy' }),
  });
  assert.equal((await request.json()).role, 'viewer');
  await host.api('collaboration', { action: 'end', room: room.id });
});
