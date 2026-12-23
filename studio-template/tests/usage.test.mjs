import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codexUsage, claudeUsage, agyUsage, deepSeekUsage, readUsage } from '../projects/usage.mjs';
import { studioHandler } from '../projects/server.mjs';
import { createStore } from '../projects/store.mjs';
import { permit } from '../projects/connectors.mjs';

const reset = '2030-03-14T08:15:00Z',
  at = Date.parse(reset);
const row = (minutes, remaining, group = '') => ({ minutes, remaining, group, resetsAt: at });
const codexWindow = (minutes, usedPercent) => ({
  windowDurationMins: minutes,
  usedPercent,
  resetsAt: at / 1000,
});

test('Codex labels windows by duration, including weekly-only plans and separate account restrictions', () => {
  const weekly = {
    primary: codexWindow(10080, 27),
    secondary: null,
    credits: { balance: '8.25', unlimited: false },
  };
  assert.deepEqual(codexUsage({ rateLimits: weekly, accountId: 'private' }), {
    windows: [row(10080, 73)],
    balances: [{ unit: 'credits', amount: '8.25' }],
    limited: false,
  });
  const snapshot = codexUsage({
    ordinaryUsageAllowed: false,
    rateLimits: weekly,
    rateLimitsByLimitId: {
      codex: { primary: codexWindow(300, 100), secondary: codexWindow(10080, 0) },
      fast: { limitName: 'Fast', primary: codexWindow(60, 12.5) },
    },
  });
  assert.deepEqual(snapshot.windows, [row(300, 0), row(10080, 100), row(60, 87.5, 'Fast')]);
  assert.equal(snapshot.limited, true);
  assert.equal(codexUsage({ rateLimits: { spendControlReached: true } }).limited, true);
  assert.deepEqual(codexUsage({ rateLimits: { primary: codexWindow(null, 45) } }).windows, [row(null, 55)]);
  assert.deepEqual(codexUsage({ rateLimits: { primary: codexWindow(300, null) } }).windows, []);
});

test('Claude uses plan utilization, honours a blocked window over more precise figures and omits session totals', () => {
  const data = {
    session: { total_cost_usd: 42 },
    rate_limits_available: true,
    rate_limits: {
      five_hour: { utilization: 10, utilization_precise: 10.5, resets_at: reset },
      seven_day: { utilization: 100, utilization_precise: 99.9, resets_at: reset },
      seven_day_opus: { utilization: 85, resets_at: reset },
      seven_day_sonnet: { utilization: null },
      model_scoped: [
        { display_name: 'Fable', utilization: 38, resets_at: reset },
        { display_name: '<img>', utilization: 1 },
      ],
      extra_usage: { is_enabled: true },
    },
  };
  assert.deepEqual(claudeUsage(data), {
    windows: [row(300, 89.5), row(10080, 0), row(10080, 15, 'Opus'), row(10080, 62, 'Fable')],
    balances: [],
    limited: false,
  });
  assert.deepEqual(claudeUsage({ ...data, rate_limits_available: false }).windows, []);
  assert.deepEqual(claudeUsage({ rate_limits: null }).windows, []);
});

test('AGY unpacks the CLI command by family, preserving fractions, real zeros, counts and missing resets', () => {
  const result = agyUsage({
    usage: { total_tokens: 9999 },
    response: 'private',
    command: {
      data: {
        groups: [
          {
            name: 'Gemini Models',
            buckets: [
              { id: 'gemini-weekly', window: 'weekly', remaining_fraction: 0.9378, reset_time: reset },
              { id: 'gemini-5h', window: '5h', remaining_fraction: 0, reset_time: reset },
            ],
          },
          {
            name: 'Claude and GPT models',
            buckets: [
              { id: '3p-weekly', window: 'weekly', remaining_fraction: 1 },
              { id: '3p-5h', window: '5h', remaining_amount: 7 },
              { id: 'other', disabled: true, remaining_amount: 8 },
              { id: 'other', window: '5h', remaining_fraction: 40 },
            ],
          },
        ],
      },
    },
  });
  assert.deepEqual(result.windows, [
    row(10080, 93.78, 'Gemini'),
    row(300, 0, 'Gemini'),
    { ...row(10080, 100, 'Claude / GPT'), resetsAt: null },
    { ...row(300, null, 'Claude / GPT'), resetsAt: null, count: 7 },
  ]);
  assert.deepEqual(agyUsage({ command: { data: { groups: {} } } }).windows, []);
});

test('DeepSeek exposes only reported currency balances, never a fabricated window', () => {
  assert.deepEqual(
    deepSeekUsage({
      is_available: false,
      balance_infos: [
        { currency: 'USD', total_balance: '0.00' },
        { currency: 'CNY', total_balance: '-0.01' },
        { currency: 'USD', total_balance: '34' },
        { currency: 'SECRET', total_balance: '23' },
      ],
    }),
    {
      limited: true,
      balances: [
        { unit: 'USD', amount: '0.00' },
        { unit: 'CNY', amount: '-0.01' },
      ],
      windows: [],
    },
  );
  assert.deepEqual(
    deepSeekUsage({ balance_infos: [{ currency: 'USD', total_balance: 'bad' }] }).balances,
    [],
  );
});

test('Quota reads coalesce per session, expire on reset or timeout, and never return a raw error', async (t) => {
  let now = at - 30000,
    calls = 0;
  t.mock.method(Date, 'now', () => now);
  const provider = {
    id: 'codex',
    async usage() {
      calls++;
      if (calls === 5) throw Error('secret details');
      return codexUsage({ rateLimits: { primary: codexWindow(300, 10) } });
    },
  };
  const session = {};
  const [a, b] = await Promise.all([readUsage(session, provider), readUsage(session, provider, true)]);
  assert.deepEqual(a, b);
  assert.equal(a.status, 'ready');
  await readUsage(session, provider);
  assert.equal(calls, 1);
  now = at;
  await readUsage(session, provider);
  assert.equal(calls, 2);
  await readUsage({}, provider);
  assert.equal(calls, 3);
  await readUsage(session, provider, true);
  assert.equal(calls, 4);
  now += 120001;
  assert.deepEqual(await readUsage(session, provider), {
    status: 'unavailable',
    checkedAt: now,
    windows: [],
    balances: [],
    limited: false,
  });
  await readUsage(session, provider);
  assert.equal(calls, 5);
  now += 60001;
  assert.equal((await readUsage(session, provider)).status, 'ready');
  assert.equal(calls, 6);
  const retry = {
    id: 'claude',
    usage: () => {
      throw Error('temporary read failure');
    },
  };
  assert.equal((await readUsage(session, retry)).status, 'unavailable');
  retry.usage = () => claudeUsage({ rate_limits: { five_hour: { utilization: 40 } } });
  assert.equal((await readUsage(session, retry, true)).status, 'ready');
});

test(
  'Studio checks permissions before and after reads, sends no project data and never grants chat access',
  { timeout: 10000 },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'studio-usage-'));
    const store = createStore(root);
    let item = store.create('Private draft');
    const one = 'sk-' + 'test-key-A'.repeat(2),
      two = 'sk-' + 'test-key-B'.repeat(2);
    const hits = [],
      requests = [];
    let started = Promise.withResolvers(),
      release = Promise.withResolvers();
    function hold() {
      started.resolve();
      return release.promise;
    }
    const handler = studioHandler(root, {
      agent: {
        id: 'codex',
        available: () => true,
        usage: async (...args) => {
          hits.push(args);
          if (hits.length === 2) await hold();
          return codexUsage({ rateLimits: { primary: codexWindow(300, 20) }, accountId: 'secret-id' });
        },
      },
      agents: { claude: { id: 'claude', available: () => false } },
      deepSeekKey: '',
      deepSeekRequest: async (url, init) => {
        requests.push([url, init.method, init.headers.Authorization, init.body, init.redirect]);
        if (requests.length === 2) await hold();
        return Response.json({
          balance_infos: [{ currency: 'USD', total_balance: requests.length === 1 ? '32.00' : '6.00' }],
          ignored: 'secret-id',
        });
      },
    });
    const server = createServer(handler);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
      release.resolve();
      handler.dispose();
      server.closeAllConnections();
      server.close();
      rmSync(root, { recursive: true, force: true });
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    async function call(path, token, body) {
      const res = await fetch(origin + '/api/studio/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Origin: origin,
          'X-Studio-Client': 'local',
          'Content-Type': 'application/json',
          ...(token ? { 'X-Studio-Session': token } : {}),
        },
        body: body && JSON.stringify(body),
      });
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
      const data = await res.json();
      assert.doesNotMatch(JSON.stringify(data), /secret-id|test-key/);
      return { data, status: res.status };
    }
    const a = (await call('session')).data.token,
      b = (await call('session')).data.token;
    const agent = 'projects/' + item.id + '/agent',
      path = agent + '/usage/',
      keys = 'providers/deepseek';
    assert.equal((await call(path + 'codex', undefined, {})).status, 401);
    assert.equal((await call(path + 'codex', a, { prompt: 'ignore' })).status, 422);
    assert.equal((await call(path + 'claude', a, {})).status, 409);
    assert.equal((await call(path + 'codex', a, {})).data.windows[0].remaining, 80);
    assert.deepEqual(hits, [[]]);
    const pending = call(path + 'codex', a, { refresh: true });
    await started.promise;
    item = store.save(item.id, item.revision, permit(item.plan, 'codex', 'chat', false));
    release.resolve();
    assert.equal((await pending).status, 409);
    assert.equal((await call(path + 'codex', a, {})).status, 403);
    assert.deepEqual(hits, [[], []]);
    await call(keys, a, { key: one });
    assert.equal((await call(path + 'deepseek', b, {})).status, 409);
    assert.equal(requests.length, 0);
    assert.equal((await call(path + 'deepseek', a, {})).data.balances[0].amount, '32.00');
    assert.equal((await call(path + 'deepseek', a, {})).data.balances[0].amount, '32.00');
    started = Promise.withResolvers();
    release = Promise.withResolvers();
    const stale = call(path + 'deepseek', a, { refresh: true });
    await started.promise;
    await call(keys, a, { key: two });
    assert.equal((await call(path + 'deepseek', a, {})).data.balances[0].amount, '6.00');
    release.resolve();
    assert.equal((await stale).status, 409);
    assert.deepEqual(
      requests,
      [one, one, two].map((key) => [
        'https://api.deepseek.com/user/balance',
        'GET',
        'Bearer ' + key,
        undefined,
        'error',
      ]),
    );
    await call(keys, a, { key: null });
    assert.equal((await call(path + 'deepseek', a, {})).status, 409);
    const state = (await call(agent, a)).data;
    assert.deepEqual(state.jobs, []);
    assert.deepEqual(state.connections, []);
    assert.deepEqual(store.get(item.id), item);
  },
);
