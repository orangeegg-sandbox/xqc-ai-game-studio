import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { studioHandler } from '../projects/server.mjs';
import { selectedText } from '../projects/selection.mjs';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

async function fixture(t, options = {}, initialAccess = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-share-'));
  const announced = [];
  const service = studioHandler(dir, {
    agent: { available: () => false },
    deepSeekKey: '',
    agents: { claude: { available: () => false }, agy: { available: () => false } },
    ...options,
    collaboration: {
      buildSite: async () => (path) => path === '/' && Buffer.from('Guest sign in'),
      announce: (line) => announced.push(line),
      tunnel: () => {
        throw Error('No external services during tests');
      },
      ...options.collaboration,
    },
  });
  const server = createServer(service);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    service.dispose();
    server.close();
    server.closeAllConnections();
    rmSync(dir, { recursive: true, force: true });
  });
  function client(origin, root, type, extra = {}) {
    const headers = { 'X-Studio-Client': type, origin, ...extra };
    const call = (path, data, overrides) =>
      fetch(origin + root + path, {
        method: data === undefined ? 'GET' : 'POST',
        headers: {
          ...headers,
          'Content-Type': Buffer.isBuffer(data) ? 'image/png' : 'application/json',
          ...overrides,
        },
        body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
      });
    const json = async (path, data) => {
      const result = await call(path, data);
      assert.ok(result.ok, 'Request failed at ' + path + ' (' + result.status + ')');
      return result.json();
    };
    return { call, json, headers };
  }
  const host = client('http://127.0.0.1:' + server.address().port, '/api/studio/', 'local');
  host.headers['X-Studio-Session'] = (await host.json('session')).token;
  const item = await host.json('projects', { name: 'Design' });
  const project = 'projects/' + item.id;
  const start = (internet = false) =>
    host.json('collaboration', {
      action: 'start',
      project: item.id,
      revision: item.revision,
      internet,
      ...initialAccess,
    });
  assert.equal((await host.json('collaboration')).active, false);
  const status = await start();
  const admin = (action, member) => host.json('collaboration', { action, room: status.id, member });
  const code = (await admin('reveal')).code;
  const origin = new URL(status.url).origin;
  const guest = () => client(origin, '/api/guest/' + status.id + '/', 'guest');
  async function enter(name = 'Teammate') {
    const who = guest();
    const res = await who.call('join', { name, code: code.toLowerCase() });
    assert.equal(res.status, 200);
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; SameSite=Strict; Path=\/api\/guest\//);
    who.headers.cookie = cookie.split(';')[0];
    return { ...who, info: await res.json() };
  }
  return { host, item, project, origin, start, status, code, admin, guest, enter, announced };
}

test('host keeps the invitation secret separate from the URL, guests, status and design backup', async (t) => {
  const { host, status, code, guest, origin, enter, admin, announced, project, item } = await fixture(t);
  assert.ok(announced[0].includes(code));
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.equal(JSON.stringify(status).includes(code), false);
  assert.equal(await (await fetch(status.url)).text(), 'Guest sign in');
  assert.equal((await fetch(origin + '/')).status, 404);
  assert.equal((await fetch(origin + '/api/studio/session', { headers: host.headers })).status, 404);
  assert.equal((await fetch(origin + '/src/main.tsx')).status, 404);
  const stranger = guest();
  assert.equal((await stranger.call(project)).status, 401);
  assert.equal(
    (await stranger.call('join', { name: 'Test', code }, { origin: 'https://example.org' })).status,
    403,
  );
  assert.equal((await stranger.call('join', { name: 'Test', code: 'NOT A CODE' })).status, 403);
  assert.equal((await stranger.call('join', { name: 'Host', code })).status, 409);
  const a = await enter();
  assert.equal((await a.json('session')).self, a.info.self);
  assert.equal(a.info.members.length, 2);
  assert.equal(a.info.url, undefined);
  assert.equal(JSON.stringify(a.info).includes(code), false);
  assert.equal((await host.json('collaboration')).members.at(-1).name, 'Teammate');
  const other = await host.json('projects', { name: 'Not shared' });
  for (const endpoint of [
    'projects',
    'locations',
    project + '/engine',
    'projects/' + other.id,
    project + '/location',
    project + '/agent/history',
    project + '/agent/events',
    project + '/agent/history/' + item.id,
  ])
    assert.equal((await a.call(endpoint)).status, 403, endpoint);
  for (const endpoint of [
    'collaboration',
    'providers/deepseek',
    'projects',
    'locations/browse',
    project + '/delete',
    project + '/open-folder',
    project + '/connect',
    project + '/recover',
    project + '/markdown',
    project + '/agent/usage/codex',
    project + '/assets/edit',
    project + '/play',
    project + '/engine/kit',
    project + '/engine/check-return',
    project + '/engine/import-return',
    ...['connect','disconnect','inspect','refresh','propose','apply','restore','play','stop','capture'].map(
      (action) => project + '/engine/' + action,
    ),
  ])
    assert.equal((await a.call(endpoint, {})).status, 403, endpoint);
  assert.equal(
    (await a.call(project, { revision: item.revision, plan: { ...item.plan, disabledTools: ['codex'] } }))
      .status,
    403,
  );
  assert.equal((await host.call(project + '/delete-preview', { revision: item.revision })).status, 409);
  const backup = await a.json(project + '/backup', { plan: item.plan });
  assert.equal(JSON.stringify(backup).includes(code), false);
  await admin('rotate');
  assert.notEqual((await admin('reveal')).code, code);
  assert.equal((await stranger.call('join', { name: 'New', code })).status, 403);
  assert.equal((await a.json(project)).plan.name, 'Design');
  await admin('kick', a.info.self);
  assert.equal((await a.call(project)).status, 401);
  assert.equal((await host.json('collaboration')).members.length, 1);
  await admin('end');
  assert.equal((await host.json('collaboration')).active, false);
  await assert.rejects(fetch(status.url));
});

test(
  'an initial guest grant can be revoked mid-image without losing edits or invoking the provider twice',
  { timeout: 10000 },
  async (t) => {
    let calls = 0;
    const started = Promise.withResolvers();
    const { host, project, item, enter, status } = await fixture(
      t,
      {
        agent: {
          id: 'codex',
          available: () => true,
          async artwork(_, signal) {
            calls++;
            started.resolve();
            // Even a provider which returns bytes after cancellation cannot publish a result.
            await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
            return png;
          },
        },
      },
      { guestAI: true },
    );
    const a = await enter('Mira'),
      b = await enter('Sol');
    assert.equal(a.info.guestAI, true);
    const asset = {
      id: randomUUID(),
      kind: 'image',
      name: 'Boat',
      brief: 'A skiff',
      versions: [],
      selected: null,
      scenes: [],
      sections: [],
    };
    const saved = await a.json(project, { revision: item.revision, plan: { ...item.plan, assets: [asset] } });
    const request = {
      asset: asset.id,
      requestId: randomUUID(),
      revision: saved.revision,
      includeImage: false,
      prompt: 'Draw a skiff',
      provider: 'codex',
      consent: true,
    };
    const path = project + '/assets/generate';
    assert.equal((await a.call(path, { ...request, consent: false })).ok, false);
    assert.equal(calls, 0);
    const pending = a.call(path, request);
    await Promise.race([
      started.promise,
      pending.then((res) => assert.fail('Unexpected image response ' + res.status)),
    ]);
    const permission = { room: status.id, action: 'providers', guestAI: false };
    await host.json('collaboration', permission);
    assert.equal((await pending).ok, false);
    assert.equal((await b.json('session')).guestAI, false);
    assert.equal((await b.call(path, { ...request, requestId: randomUUID() })).status, 403);
    await host.json('collaboration', { ...permission, guestAI: true });
    assert.equal((await a.call(path, request)).status, 409);
    assert.equal(calls, 1);
    const current = await b.json(project);
    assert.equal(current.revision, saved.revision);
    assert.deepEqual(current.plan.assets, [asset]);
  },
);

test('limited attempts, participant presence, guest PNGs and stale plan protection', async (t) => {
  const { host, item, status, code, guest, project, admin } = await fixture(t);
  const stranger = guest();
  for (let i = 0; i < 8; i++)
    assert.equal((await stranger.call('join', { name: 'New', code: 'bad' })).status, 403);
  assert.equal((await stranger.call('join', { name: 'New', code })).status, 429);
  await admin('rotate');
  const invitation = (await admin('reveal')).code;
  const enterRes = await stranger.call('join', { name: 'New', code: invitation });
  assert.equal(enterRes.status, 200);
  stranger.headers.cookie = enterRes.headers.get('set-cookie').split(';')[0];
  await stranger.json('presence', { room: status.id, view: 'bible' });
  assert.equal((await host.json('collaboration')).members.at(-1).view, 'bible');
  const img = await stranger.json(project + '/images', png);
  assert.equal((await stranger.call(project + '/images', Buffer.from('no'))).status, 400);
  assert.deepEqual(Buffer.from(await (await host.call(project + '/images/' + img.blob)).arrayBuffer()), png);
  const saved = await stranger.json(project, {
    revision: item.revision,
    plan: { ...item.plan, core: 'Team' },
  });
  const stale = await host.call(project, { revision: item.revision, plan: item.plan });
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).conflict, true);
  const live = await host.json('collaboration');
  assert.equal(live.activity[0].author, 'New');
  assert.equal(live.revision, saved.revision);
  assert.equal((await host.json(project)).plan.core, 'Team');
  await stranger.json('leave', {});
  assert.equal((await stranger.call(project)).status, 401);
});

test('a shared AI turn uses the chosen host provider and cannot access prior turns or request engine edits', async (t) => {
  let calls = 0;
  const { host, item, status, project, enter } = await fixture(t, {
    agent: {
      id: 'codex',
      available: () => true,
      check: async () => ({ images: true, version: 'simulated' }),
      run: async () => {
        calls++;
        return { decision: 'answer', reply: 'Shared reply', checks: [], nextX: null };
      },
    },
  });
  const endpoint = project + '/agent';
  const connect = { enabled: true, agent: 'codex' };
  const payload = {
    id: randomUUID(),
    revision: item.revision,
    agent: 'codex',
    mode: 'Ask',
    prompt: 'A private question',
    consent: true,
    edit: false,
    textOnly: true,
    images: [],
    reviewed: JSON.stringify(selectedText(item.plan, null, null, false)),
  };
  await host.json(endpoint + '/connect', connect);
  await host.json(endpoint + '/tasks', payload);
  const a = await enter();
  assert.equal((await a.json(endpoint)).jobs.length, 0);
  assert.equal((await a.call(endpoint + '/' + payload.id + '/cancel', {})).status, 403);
  assert.equal((await a.call(endpoint + '/tasks', payload)).status, 403);
  const turn = { ...payload, id: randomUUID(), thread: status.thread, prompt: 'Share this' };
  assert.equal((await a.call(endpoint + '/tasks', turn)).status, 403);
  const permission = { room: status.id, action: 'providers', guestAI: true };
  assert.equal(status.guestAI, false);
  assert.equal(a.info.guestAI, false);
  assert.equal((await a.call('collaboration', permission)).status, 403);
  assert.equal((await a.call(endpoint + '/connect', connect)).status, 403);
  assert.equal((await a.call(endpoint + '/models/claude')).status, 403);
  assert.equal((await a.call(endpoint + '/models/agy')).status, 403);
  const disabled = await a.json('providers');
  assert.ok(Object.values(disabled.agents).every((entry) => !entry.available));
  assert.ok(!disabled.tools.codex && !disabled.tools.gemini && !disabled.keySource);
  for (const provider of ['codex', 'gemini'])
    assert.equal((await a.call(project + '/assets/generate', { provider })).status, 403);
  assert.equal((await host.json('collaboration', permission)).guestAI, true);
  assert.equal((await a.json('session')).guestAI, true);
  await a.json(endpoint + '/connect', connect);
  await host.json('collaboration', { ...permission, guestAI: false });
  assert.equal((await a.json(endpoint)).connections.length, 0);
  assert.equal((await a.call(endpoint + '/tasks', turn)).status, 403);
  assert.equal((await host.json(endpoint)).connections.length, 1);
  await host.json('collaboration', permission);
  assert.equal((await a.call(endpoint + '/tasks', turn)).status, 403);
  await a.json(endpoint + '/connect', connect);
  for (const extra of [{ edit: true }, { persistClaude: true }, { follow: payload.id }])
    assert.equal((await a.call(endpoint + '/tasks', { ...turn, ...extra })).status, 403);
  await a.json(endpoint + '/tasks', turn);
  const recent = await a.json(endpoint);
  assert.equal(calls, 2);
  assert.equal(recent.jobs.length, 1);
  assert.equal(recent.jobs[0].reply, 'Shared reply');
  assert.equal(JSON.stringify(recent).includes('private question'), false);
  assert.equal((await host.json(endpoint)).jobs.length, 2);
  assert.equal((await a.json(endpoint + '/history/' + status.thread)).jobs.length, 1);
});

test('the HTTPS gateway serves a single configured origin and session cookie, and closes with the relay', async (t) => {
  let address, stop;
  const domain = 'https://temporary.example';
  const { host, start, admin, project, item } = await fixture(t, {
    collaboration: {
      tunnel(origin, signal, onExit) {
        address = origin;
        stop = onExit;
        return domain;
      },
    },
  });
  await admin('end');
  const state = await start(true);
  const { code } = await host.json('collaboration', { room: state.id, action: 'reveal' });
  assert.equal(new URL(state.url).origin, domain);
  // Emulate the HTTPS relay at the loopback origin without opening any
  // public listener or contacting an external service.
  function edge(path, data, overrides) {
    return new Promise((resolve, reject) => {
      const req = request(
        address + '/api/guest/' + state.id + '/' + path,
        {
          method: data ? 'POST' : 'GET',
          headers: {
            host: 'temporary.example',
            origin: domain,
            'x-forwarded-proto': 'https',
            'x-studio-client': 'guest',
            'content-type': 'application/json',
            ...overrides,
          },
        },
        (res) => {
          let text = '';
          res.on('data', (part) => {
            text += part;
          });
          res.once('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
        },
      );
      req.on('error', reject);
      req.end(data && JSON.stringify(data));
    });
  }
  const entry = { name: 'Kai', code };
  for (const unsafe of [
    { host: 'localhost' },
    { origin: 'http://temporary.example' },
    { 'x-forwarded-proto': 'http' },
    { 'sec-fetch-site': 'cross-site' },
    { 'x-studio-client': 'local' },
  ])
    assert.equal((await edge('join', entry, unsafe)).status, 403);
  const connection = await edge('join', entry);
  assert.equal(connection.status, 200);
  const cookie = connection.headers['set-cookie'][0];
  assert.ok(cookie.includes('; Secure'));
  assert.equal(JSON.parse((await edge(project, null, { cookie: cookie.split(';')[0] })).text).id, item.id);
  stop();
  const closed = await host.json('collaboration');
  assert.equal(closed.active, false);
  assert.match(closed.failure, /HTTPS/);
  await assert.rejects(edge('session'));
});

test('pending status requests wake on project changes and end securely on revocation', async (t) => {
  const { host, enter, status, admin, item, project } = await fixture(t);
  const guest = await enter();
  const pulse = (version) => guest.call('presence', { room: status.id, view: 'bible', version });
  const before = await (await pulse()).json();
  const next = pulse(before.version);
  const result = await host.json(project, {
    revision: item.revision,
    plan: { ...item.plan, name: 'The Pier' },
  });
  const snapshot = await (await next).json();
  assert.equal(snapshot.revision, result.revision);
  assert.equal(snapshot.name, 'The Pier');
  const last = pulse(snapshot.version);
  await new Promise((resolve) => setTimeout(resolve, 25));
  await admin('end');
  assert.equal((await last).status, 401);
});

for (const revoke of ['kick', 'providers'])
  test(revoke + ' stops pending guest AI before it can commit', async (t) => {
    let stopped = false;
    const { host, item, enter, admin, project, status } = await fixture(t, {
      agent: {
        id: 'codex',
        available: () => true,
        check: async () => ({ images: true }),
        run: (_, { signal }) =>
          new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => {
              stopped = true;
              reject(signal.reason);
            });
          }),
      },
    });
    const guest = await enter();
    const endpoint = project + '/agent';
    await host.json('collaboration', { room: status.id, action: 'providers', guestAI: true });
    await guest.json(endpoint + '/connect', { enabled: true, agent: 'codex' });
    await guest.json(endpoint + '/tasks', {
      id: randomUUID(),
      thread: status.thread,
      revision: item.revision,
      agent: 'codex',
      mode: 'Ask',
      prompt: 'Tell me about the bridge.',
      consent: true,
      edit: false,
      textOnly: true,
      images: [],
      reviewed: JSON.stringify(selectedText(item.plan, null, null, false)),
    });
    if (revoke === 'kick') await admin('kick', guest.info.self);
    else {
      await host.json('collaboration', { room: status.id, action: 'providers', guestAI: false });
      assert.equal((await guest.json('session')).guestAI, false);
      assert.equal((await guest.json(project)).revision, item.revision);
    }
    assert.ok(stopped);
    assert.equal((await host.json(endpoint)).jobs.at(-1).status, 'cancelled');
    assert.equal((await host.json(project)).revision, item.revision);
  });
