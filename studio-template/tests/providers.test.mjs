import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomUUID as uid } from 'node:crypto';
import { join } from 'node:path';
import { codexModels, codexOptions } from '../projects/codex.mjs';
import { agyModels, cliTurn, cliResult } from '../projects/cli-agents.mjs';
import { deepSeek } from '../projects/deepseek.mjs';
import { builtInModels, forModel, findModel } from '../projects/chat-models.mjs';
import { createStore } from '../projects/store.mjs';
import { enabled, permit } from '../projects/connectors.mjs';
import { studioHandler } from '../projects/server.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { selectedText, selectionContext } from '../projects/selection.mjs';
import { createJobs, planDigest } from '../projects/jobs.mjs';
import { assetService } from '../projects/asset-service.mjs';
import { characterService } from '../projects/characters.mjs';

const reply = { decision: 'answer', reply: 'Try a shorter wind-up.', nextX: null, checks: [] };
const input = { prompt: 'How should the guard move?', mode: 'Plan', context: {}, images: [], history: [] };
const stubKey = 'sk-' + 'test-only'.repeat(3);
const control = { signal: new AbortController().signal, emit() {} };
const replyJson = (content) =>
  Response.json({
    choices: [
      { finish_reason: 'stop', message: { content: JSON.stringify(content), reasoning_content: 'omitted' } },
    ],
  });
function storeFor(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-providers-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const store = createStore(root);
  const item = store.create('Private studio');
  return { store, root, item };
}
const bodyFor = (item) => ({
  id: uid(),
  revision: item.revision,
  agent: 'codex',
  mode: 'Plan',
  prompt: input.prompt,
  consent: true,
  edit: false,
  textOnly: true,
  images: [],
  reviewed: JSON.stringify(selectedText(item.plan)),
});

test('Codex exposes only catalog choices and maps default or explicit reasoning effort without shell fragments', () => {
  const desc = {
    visibility: 'list',
    slug: 'test-model',
    display_name: 'Test model',
    input_modalities: ['text', 'image'],
    default_reasoning_level: 'high',
    base_instructions: 'hidden prompt',
    supported_reasoning_levels: ['low', 'high', 'xhigh', 'persistent', 'invented'].map((effort) => ({
      effort,
      description: 'not for sharing',
    })),
  };
  const rows = codexModels({
    models: [
      desc,
      { ...desc },
      null,
      { ...desc, slug: 'x', visibility: 'hide' },
      { ...desc, slug: '--url' },
      { ...desc, slug: 'pictures', input_modalities: ['image'] },
    ],
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].name, 'Test model');
  assert.deepEqual(rows[1].efforts, ['default', 'low', 'high', 'xhigh']);
  assert.doesNotMatch(JSON.stringify(rows), /sharing|hidden prompt|--url|invented/);
  const pick = forModel(rows[1], 'ultra');
  assert.deepEqual(pick, { model: 'test-model', effort: 'high' });
  assert.deepEqual(codexOptions(pick), ['--model', 'test-model', '-c', 'model_reasoning_effort="high"']);
  assert.deepEqual(codexOptions({ model: 'default', effort: 'default' }), []);
  assert.deepEqual(codexOptions(pick, true), ['-c', 'model_reasoning_effort="low"']);
  assert.throws(() => codexOptions({ model: '-c', effort: 'medium' }));
  assert.throws(() => codexOptions({ model: 'alpha', effort: 'high"\n[tool]' }));
});
test('Claude and Antigravity use a fresh structured turn, bounded model choices and no executable tools', () => {
  const agy = agyModels(
    'Fetching available models...\r\ngemini-demo-high\tGemini Demo (High)\r\ngemini-demo-low\tGemini Demo (Low)\r\nfake/foo\tInvalid\r\nother\tOther\n',
  );
  assert.equal(agy.length, 3);
  assert.deepEqual(agy[1].efforts, ['low', 'high']);
  assert.equal(findModel(agy, { model: 'gemini-demo', effort: 'medium' }), undefined);
  assert.equal(agy[1].name, 'Gemini Demo');
  const run = cliTurn('agy', { ...input, model: 'gemini-demo', effort: 'low' }, agy);
  assert.equal(run.args[run.args.indexOf('--model') + 1], 'gemini-demo-low');
  assert.ok(run.args.includes('--sandbox') && run.args.includes('plan') && !run.args.includes('--continue'));
  assert.match(run.message.message.content, /How should the guard move/);
  assert.doesNotMatch(run.args.join(' '), /How should the guard move/);
  const permissions = JSON.parse(run.args[run.args.indexOf('--settings') + 1]).permissions;
  assert.ok(
    ['read_file(*)', 'write_file(*)', 'command(*)', 'mcp(*)', 'execute_url(*)'].every((v) =>
      permissions.deny.includes(v),
    ),
  );
  assert.throws(() => cliTurn('agy', { ...input, model: 'gemini-demo', effort: 'low', images: [{}] }, agy));
  const claude = cliTurn('claude', {
    ...input,
    model: 'opus',
    effort: 'max',
    images: [{ kind: 'canvas', bytes: Buffer.from('photo') }],
  });
  assert.equal(claude.args[claude.args.indexOf('--tools') + 1], '');
  assert.ok(
    [
      '--safe-mode',
      '--restricted',
      '--strict-mcp-config',
      '--no-session-persistence',
      '--disable-slash-commands',
      '--json-schema',
      'opus',
      'max',
    ].every((s) => claude.args.includes(s)),
  );
  assert.equal(claude.message.message.content[1].source.data, Buffer.from('photo').toString('base64'));
  assert.doesNotMatch(claude.args.join(' '), /How should the guard move/);
  assert.throws(() => cliTurn('claude', { ...input, model: '--help', effort: 'max' }));
  assert.deepEqual(
    cliResult('claude', { type: 'result', subtype: 'success', structured_output: reply }),
    reply,
  );
  assert.deepEqual(
    cliResult('agy', { event: 'result', result: { status: 'SUCCESS', response: JSON.stringify(reply) } }),
    reply,
  );
  assert.throws(() => cliResult('agy', { event: 'step_update', step_update: { step_type: 'tool' } }));
  assert.throws(() =>
    cliResult('claude', { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }),
  );
  assert.throws(() =>
    cliResult('claude', { type: 'result', is_error: true, result: 'unsafe raw exception' }),
  );
});
test('DeepSeek Flash and Pro map effort and vision to the official endpoint and ignore reasoning or API diagnostics', async () => {
  const calls = [];
  const provider = deepSeek(stubKey, async (url, init) => {
    calls.push({ url, init });
    return url.endsWith('/models') ? Response.json({ data: [{ id: 'deepseek-flash' }] }) : replyJson(reply);
  });
  await provider.check();
  assert.equal(calls[0].url, 'https://api.deepseek.com/models');
  assert.equal(calls[0].init.body, undefined);
  for (const effort of ['none', 'high', 'max', 'default']) {
    const result = await provider.run(
      {
        ...input,
        effort,
        model: 'deepseek-flash',
        images: [{ kind: 'canvas', bytes: Buffer.from('photo') }],
      },
      control,
    );
    assert.deepEqual(result, reply);
    const { url, init } = calls.at(-1),
      data = JSON.parse(init.body);
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bearer ' + stubKey);
    assert.equal(data.tools, undefined);
    assert.equal(data.messages[1].content[1].image_url.url, 'data:image/png;base64,cGhvdG8=');
    assert.equal(data.reasoning_effort, ['max', 'high'].includes(effort) ? effort : undefined);
    assert.equal(
      data.thinking?.type,
      effort === 'default' ? undefined : effort === 'none' ? 'disabled' : 'enabled',
    );
    assert.ok(!init.body.includes(stubKey));
  }
  const pro = { ...input, model: 'deepseek-v4-pro', effort: 'low' };
  await provider.run(pro, control);
  assert.equal(typeof JSON.parse(calls.at(-1).init.body).messages[1].content, 'string');
  await assert.rejects(provider.run({ ...pro, images: [{}] }, control));
  await assert.rejects(provider.run({ ...pro, effort: 'ultra' }, control));
  assert.equal(calls.length, 6);
  const rejected = deepSeek(
    stubKey,
    async () => new Response('unsafe raw error ' + stubKey, { status: 401 }),
  );
  await assert.rejects(
    rejected.check(),
    (e) => e.status === 502 && !e.message.includes(stubKey) && !e.message.includes('unsafe'),
  );
  assert.equal(deepSeek('secret\r\nheader').available(), false);
});
test('incoming settings cannot change endpoint, grant models, override project permissions or carry mismatched images', () => {
  const item = { revision: uid(), plan: { disabledTools: [] } },
    store = { get: () => item };
  const read = (b) => parseRequest(store, {}, uid(), { ...bodyFor(item), ...b });
  const ok = read({ agent: 'claude', generation: { model: 'opus', effort: 'high' } });
  assert.equal(ok.input.model, 'opus');
  assert.equal(ok.input.effort, 'high');
  assert.equal(ok.record.generation.effort, 'high');
  assert.equal(read({}).input.effort, 'low');
  assert.notEqual(
    planDigest(ok.record),
    planDigest({ ...ok.record, generation: { model: 'opus', effort: 'low' } }),
  );
  for (const bad of [
    { url: 'http://example.invalid' },
    { token: 'secret' },
    { agent: 'unknown' },
    { generation: { model: 'unlisted', effort: 'low' } },
    { agent: 'deepseek', generation: { model: 'deepseek-v4-pro', effort: 'low' }, textOnly: false },
    { agent: 'local', projectScope: true, generation: { model: 'default', effort: 'low' } },
  ])
    assert.throws(() => read(bad));
  for (const agent of ['codex', 'claude', 'agy', 'deepseek']) {
    item.plan.disabledTools = [agent];
    assert.throws(() => read({ agent }), /disabled/);
  }
  assert.equal(builtInModels.deepseek.length, 2);
});
test('legacy tool restrictions protect both channels. Chat and images can be enabled separately', async (t) => {
  const { item, store } = storeFor(t);
  let plan = { ...item.plan, disabledTools: ['agy', 'codex'] };
  const jobs = createJobs(
    store,
    {},
    {
      agent: {
        id: 'codex',
        available: () => true,
        artwork: async () => {
          throw Error('Unexpected image dispatch');
        },
      },
    },
  );
  const assets = assetService(store, jobs);
  for (const id of ['agy', 'codex']) {
    assert.equal(enabled(plan, id), false);
    assert.equal(enabled(plan, id, 'image'), false);
    plan = permit(plan, id, 'chat', true);
    assert.equal(enabled(plan, id), true);
    assert.equal(enabled(plan, id, 'image'), false);
    plan = permit(plan, id, 'image', true);
    plan = permit(plan, id, 'chat', false);
    assert.equal(enabled(plan, id), false);
    assert.equal(enabled(plan, id, 'image'), true);
    assert.throws(
      () => parseRequest({ get: () => ({ ...item, plan }) }, {}, item.id, { ...bodyFor(item), agent: id }),
      /disabled/,
    );
    plan = permit(plan, id, 'image', false);
    assert.ok(plan.disabledTools.includes(id));
    plan = permit(plan, id, 'all', true);
    assert.ok(enabled(plan, id, 'chat') && enabled(plan, id, 'image'));
  }
  const saved = store.save(item.id, item.revision, permit(plan, 'codex', 'image', false));
  assert.equal(assets.status(saved.id).codex, false);
  assert.equal(parseRequest(store, {}, saved.id, bodyFor(saved)).record.agent, 'codex');
  await assert.rejects(
    assets.image(
      saved.id,
      { provider: 'codex', revision: saved.revision, requestId: uid() },
      { images: [] },
      'hud:arrival',
      control.signal,
    ),
    /Turn on/,
  );
});

test('each remote provider uses the same approval, actor attribution, replay protection and undo', async (t) => {
  const { store, item } = storeFor(t);
  const jobs = createJobs(
    store,
    {},
    {
      agent: {
        id: 'codex',
        run: () => {
          throw Error('Unexpected default agent');
        },
      },
    },
  );
  const target = { kind: 'board', id: item.plan.boards[0].id };
  const prompt = 'Leave a question about the bridge.';
  for (const [index, id] of ['codex', 'claude', 'agy', 'deepseek'].entries()) {
    const current = store.get(item.id);
    const mode = index % 2 ? 'Auto' : 'Plan';
    const body = {
      ...bodyFor(current),
      prompt,
      mode,
      agent: id,
      target,
      projectScope: true,
      reviewed: JSON.stringify(
        selectedText(current.plan, null, null, false, null, selectionContext(current.plan, target), {
          prompt,
          target,
        }),
      ),
    };
    let calls = 0;
    const provider = {
      id,
      run: async (input) => {
        ++calls;
        assert.equal(input.prompt, prompt);
        return {
          decision: 'project',
          reply: 'Bridge note',
          checks: [],
          operations: [
            { tool: 'feedback', subject: target.id, status: 'discuss', comment: 'Is the lantern visible?' },
          ],
        };
      },
    };
    const record = jobs.start(item.id, body, provider);
    await new Promise(setImmediate);
    if (mode === 'Plan') {
      assert.equal(record.status, 'waiting');
      assert.deepEqual(store.get(item.id).plan, item.plan);
      assert.throws(() =>
        jobs.control(item.id, record.id, 'approve', { revision: current.revision, planHash: 'unreviewed' }),
      );
      jobs.control(item.id, record.id, 'approve', { revision: current.revision, planHash: record.planHash });
      await new Promise(setImmediate);
    }
    const saved = store.get(item.id);
    const updated = jobs.projectJobs(item.id).find((j) => j.id === body.id);
    assert.equal(updated.status, 'updated');
    assert.equal(saved.plan.boards[0].comments.at(-1).author, id);
    assert.equal(calls, 1);
    assert.throws(() => jobs.start(item.id, body, provider));
    jobs.control(item.id, body.id, 'restore', { revision: saved.revision, applied: updated.applied });
    await new Promise(setImmediate);
    assert.deepEqual(store.get(item.id).plan, item.plan);
    assert.equal(calls, 1);
  }
});

test('DeepSeek setup is restricted to a single session. A provider connection only authorises that provider and project', async (t) => {
  const { root, item, store } = storeFor(t);
  const other = store.create('Another project');
  let hits = 0;
  const api = studioHandler(root, {
    deepSeekKey: '',
    deepSeekRequest: async (url, opts) => {
      hits++;
      assert.equal(opts.headers.Authorization, 'Bearer ' + stubKey);
      return url.endsWith('/models') ? Response.json({ data: [{ id: 'deepseek-flash' }] }) : replyJson(reply);
    },
    agent: { id: 'codex', available: () => false },
  });
  const server = createServer(api);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => {
    api.dispose();
    server.closeAllConnections();
    server.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, token, body) => {
    const response = await fetch(origin + '/api/studio/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-Studio-Client': 'local',
        Origin: origin,
        'Content-Type': 'application/json',
        ...(token ? { 'X-Studio-Session': token } : {}),
      },
      body: body && JSON.stringify(body),
    });
    const data = await response.json();
    assert.ok(!JSON.stringify(data).includes(stubKey));
    return { status: response.status, data };
  };
  const a = (await call('session')).data.token,
    b = (await call('session')).data.token;
  const key = 'providers/deepseek',
    path = 'projects/' + item.id + '/agent';
  const set = { key: stubKey };
  assert.equal((await call(key, undefined, set)).status, 401);
  assert.equal((await call(key, a, { ...set, endpoint: 'https://example.invalid' })).status, 422);
  assert.equal((await call(key, a, set)).status, 200);
  assert.equal((await call('providers', a)).data.keySource, 'session');
  assert.notEqual((await call('providers', b)).data.keySource, 'session');
  assert.equal(hits, 0);
  assert.equal((await call(path + '/connect', a, { agent: 'deepseek', enabled: true })).status, 200);
  const request = {
    ...bodyFor(item),
    agent: 'deepseek',
    generation: { model: 'deepseek-flash', effort: 'none' },
  };
  assert.equal((await call(path + '/tasks', b, request)).status, 403);
  assert.equal((await call(path + '/tasks', a, { ...request, agent: 'codex' })).status, 403);
  assert.equal((await call('projects/' + other.id + '/agent/tasks', a, request)).status, 403);
  assert.equal(hits, 1);
  assert.equal((await call(path + '/tasks', a, request)).status, 202);
  const sent = (await call(path, a)).data.jobs[0];
  assert.deepEqual(sent.generation, request.generation);
  assert.equal(sent.reply, reply.reply);
  assert.equal((await call(path + '/tasks', a, request)).status, 409);
  assert.equal(hits, 2);
  assert.equal((await call(key, a, { key: null })).status, 200);
  assert.equal((await call(path, a)).data.connected, null);
  assert.equal((await call(path + '/tasks', a, { ...request, id: uid() })).status, 403);
  assert.ok(!JSON.stringify(store.backup(item.id, item.plan)).includes(stubKey));
  assert.ok(
    !readFileSync(join(store.folder(item.id), 'work', request.id, 'record.json'), 'utf8').includes(stubKey),
  );
});
test('character and UI image choices use the selected source. AGY tickets cannot cross subjects or projects', async (t) => {
  const { store, item } = storeFor(t),
    calls = [];
  const png = readFileSync('public/harbour-target.png');
  const jobs = createJobs(
    store,
    {},
    {
      agent: {
        id: 'codex',
        available: () => true,
        artwork: async () => {
          throw Error('no Codex fallback');
        },
      },
    },
  );
  const assets = assetService(store, jobs, {
    gemini: {
      model: 'gemini-test-image',
      available: () => true,
      artwork: async (input) => {
        calls.push(input);
        return png;
      },
    },
    launcher: async (root) => {
      t.after(() => rmSync(root, { recursive: true, force: true }));
      assert.match(readFileSync(join(root, 'BRIEF.md'), 'utf8'), /standing character/);
      writeFileSync(join(root, 'candidate.png'), png);
    },
  });
  const actor = characterService(store, {}, jobs, { assets });
  const request = {
    revision: item.revision,
    requestId: uid(),
    consent: true,
    provider: 'gemini',
    slot: 'keeper',
    prompt: 'Keeper in a red coat',
  };
  const art = await actor.operate(item.id, 'art', request, control.signal);
  assert.match(calls[0].prompt, /Keeper in a red coat/);
  assert.ok(art.art);
  const next = { ...request, provider: 'agy', requestId: uid() };
  const ticket = await actor.operate(item.id, 'art', next, control.signal);
  await assert.rejects(
    actor.operate(item.id, 'art', { ...next, ticket: ticket.ticket, slot: 'traveler' }, control.signal),
    /original asset/,
  );
  const collected = await actor.operate(item.id, 'art', { ...next, ticket: ticket.ticket }, control.signal);
  assert.equal(collected.art, art.art);
  const copy = store.create('Copy');
  await assert.rejects(
    actor.operate(
      copy.id,
      'art',
      { ...next, revision: copy.revision, ticket: ticket.ticket },
      control.signal,
    ),
  );
  const image = await assets.image(
    item.id,
    { ...request, requestId: uid() },
    { screen: 'Arrival', prompt: 'Use teal', images: [{ bytes: png }] },
    'hud:arrival:1',
    control.signal,
  );
  assert.equal(image.blob, art.art);
  assert.match(calls[1].prompt, /Arrival.+\nUse teal/);
  assert.deepEqual(calls[1].images[0].bytes, png);
  const saved = store.save(item.id, item.revision, {
    ...item.plan,
    disabledTools: ['gemini', 'agy', 'codex', 'deepseek', 'claude', 'blender', 'aseprite'],
  });
  await assert.rejects(
    actor.operate(item.id, 'art', { ...request, revision: saved.revision, requestId: uid() }, control.signal),
    /Turn on/,
  );
  assert.equal(calls.length, 2);
});
