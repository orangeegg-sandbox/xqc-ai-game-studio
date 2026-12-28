import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { randomUUID as uid } from 'node:crypto';
import { createStore } from '../projects/store.mjs';
import { createEngineBridge } from '../projects/engine-bridge.mjs';
import { createGameCode } from '../projects/game-code.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { selectionContext, selectedText } from '../projects/selection.mjs';
import { agentPlan } from '../projects/audience.mjs';
import { schemaFor, promptFor } from '../projects/codex.mjs';

const tick = () => new Promise((resolve) => setImmediate(resolve));
const sample = {
  summary: 'New route',
  checks: ['Check the flap button'],
  edits: [
    { file: 1, find: '', replace: '<!doctype html><button>Flap</button><script src="./game.js"></script>' },
    { file: 2, find: '', replace: 'const laps = 3;' },
  ],
};
async function setup(t) {
  const tmp = mkdtempSync(join(tmpdir(), 'studio-game-chat-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const store = createStore(join(tmp, 'storage'));
  const section = { id: uid(), title: 'Waterfront', text: 'Race past the ferry pier.' };
  const secret = { id: uid(), title: 'Private map', text: 'SECRET-AREA' };
  const start = store.create('Flight course');
  const item = store.save(start.id, start.revision, {
    ...start.plan,
    sections: [section, secret],
    humanOnly: [secret.id],
  });
  const { id, revision } = item;
  const current = () => store.get(id);
  const folder = join(tmp, 'external');
  mkdirSync(folder);
  const engine = createEngineBridge(store);
  const code = createGameCode(store, engine);
  const session = {},
    other = {};
  const jobs = createJobs(store, {});
  t.after(() => {
    jobs.dispose();
    engine.dispose();
  });
  const link = { kind: 'three', root: folder, revision };
  const call = (op, data, client = session) => engine.request(client, id, op, data);
  await assert.rejects(call('connect', link), /index.html/);
  const game = await call('connect', { ...link, allowEmptyWeb: true });
  assert.ok(game.emptyWeb);
  assert.deepEqual(readdirSync(folder), []);
  const run = (body, client = session) => code.run(client, id, body, new AbortController().signal);
  const review = async (thread, files = [], create = ['index.html', 'game.js'], provider = 'codex') =>
    run({
      action: 'read-chat',
      revision: current().revision,
      thread,
      token: game.token,
      files,
      create,
      provider,
    });
  const allow = async (thread, auto, files, create, provider) => {
    const selected = await review(thread, files, create, provider);
    return (
      await run({
        action: 'allow-chat',
        token: game.token,
        review: selected.id,
        thread,
        auto,
        confirmed: true,
      })
    ).scope;
  };
  const inputs = [];
  function send(thread, scope, mode = 'Auto', reply = sample, client = session, provider = 'codex') {
    const agent = {
      id: provider,
      run: async (input, control) => {
        inputs.push(input);
        return typeof reply === 'function' ? reply(input, control) : reply;
      },
    };
    const target = { kind: 'section', id: section.id };
    const plan = agentPlan(current().plan);
    const prompt = 'Build a playable web prototype.';
    const context = selectedText(plan, null, null, false, null, selectionContext(plan, target), {
      prompt,
      target,
      access: 'edit',
    });
    return jobs.start(
      id,
      {
        id: uid(),
        thread,
        revision: current().revision,
        mode,
        prompt,
        target,
        projectAccess: 'edit',
        projectScope: true,
        agent: provider,
        edit: false,
        consent: true,
        images: [],
        textOnly: true,
        reviewed: JSON.stringify(context),
        gameScope: scope,
      },
      agent,
      undefined,
      code.forChat(client, id),
    );
  }
  const diff = (r, client = session) =>
    run({ action: 'chat-diff', thread: r.thread, turn: r.id, token: game.token }, client);
  const apply = (r, ticket, client = session) =>
    jobs.control(
      id,
      r.id,
      'approve',
      { confirmed: true, revision: r.revision, planHash: r.planHash, ticket },
      undefined,
      code.forChat(client, id),
    );
  const decide = (job, action, body) =>
    jobs.control(id, job.id, action, body, undefined, code.forChat(session, id));
  return {
    item,
    folder,
    current,
    game,
    session,
    other,
    run,
    call,
    jobs,
    inputs,
    review,
    allow,
    send,
    diff,
    apply,
    store,
    decide,
  };
}

for (const mode of ['Plan', 'Ask'])
  test(
    mode + ' code chat checks scope, waits for a reviewed diff, writes only the selected files and restores',
    async (t) => {
      const s = await setup(t),
        thread = uid();
      const scope = await s.allow(thread, false);
      assert.throws(() => s.send(uid(), scope, mode), /access changed/);
      assert.throws(() => s.send(thread, scope, 'Auto'), /access changed/);
      assert.throws(() => s.send(thread, scope, mode, sample, s.other), /folder/);
      assert.throws(() => s.send(thread, scope, mode, sample, s.session, 'claude'), /access changed/);
      assert.equal(s.inputs.length, 0);
      const job = s.send(thread, scope, mode);
      await tick();
      assert.equal(job.status, 'waiting', job.error);
      assert.equal(s.inputs.length, 1);
      assert.ok(schemaFor(s.inputs[0].context).properties.edits);
      assert.match(promptFor(s.inputs[0]), /ferry pier/i);
      assert.ok(!JSON.stringify(s.inputs[0]).includes('SECRET-AREA'));
      assert.ok(!JSON.stringify(s.inputs[0]).includes(JSON.stringify(s.folder).slice(1, -1)));
      assert.deepEqual(readdirSync(s.folder), []);
      assert.throws(() => s.apply(job), /access changed/);
      const diff = await s.diff(job);
      assert.equal(diff.files.length, 2);
      assert.equal(diff.files[1].checked, 'JavaScript');
      assert.throws(() => s.apply(job, uid()), /access changed/);
      assert.throws(() => s.apply(job, diff.ticket, s.other), /folder/);
      s.apply(job, diff.ticket);
      assert.equal(s.jobs.readTurn(s.item.id, job.id).status, 'implemented');
      assert.throws(() => s.apply(job, diff.ticket));
      assert.equal(readFileSync(join(s.folder, 'game.js'), 'utf8'), 'const laps = 3;');
      const stored = JSON.stringify(s.jobs.readTurn(s.item.id, job.id));
      for (const secret of [scope, s.game.token, diff.ticket, 'SECRET-AREA', 'const laps', '<!doctype'])
        assert.ok(!stored.includes(secret));
      assert.deepEqual(s.current(), s.item);
      const receipt = s.jobs.readTurn(s.item.id, job.id).code.receipt;
      await s.run({ action: 'review-undo', token: s.game.token, receipt });
      await s.run({ action: 'undo', token: s.game.token, receipt, confirmed: true });
      assert.deepEqual(readdirSync(s.folder), []);
    },
  );
test('Auto chat can implement and iterate a web game in an empty folder, rejecting stale or escaped scopes', async (t) => {
  const s = await setup(t),
    thread = uid();
  await assert.rejects(s.review(thread, [], ['../escape.js']));
  await assert.rejects(s.review(thread, [], ['secret.js']));
  const draft = await s.review(thread);
  assert.throws(() => s.send(thread, draft.id), /access changed/);
  const grant = await s.allow(thread, true, undefined, undefined, 'claude');
  const send = (reply) => s.send(thread, grant, 'Auto', reply, s.session, 'claude');
  const first = send(sample);
  await tick();
  assert.equal(first.status, 'implemented', first.error);
  const path = join(s.folder, 'game.js');
  assert.equal(readFileSync(path, 'utf8'), 'const laps = 3;');
  const next = send({ ...sample, edits: [{ file: 2, find: '3', replace: '4' }] });
  await tick();
  assert.equal(next.status, 'implemented', next.error);
  assert.equal(readFileSync(path, 'utf8'), 'const laps = 4;');
  const bad = send({ ...sample, edits: [{ file: 3, find: '', replace: 'bad' }] });
  await tick();
  assert.equal(bad.status, 'blocked');
  const invalid = send({ ...sample, edits: [{ file: 2, find: '4', replace: '{' }] });
  await tick();
  assert.equal(invalid.status, 'blocked');
  const slow = send({ ...sample, edits: [{ file: 2, find: '4', replace: '5' }] });
  writeFileSync(path, '// Human edit');
  await tick();
  assert.equal(slow.status, 'blocked');
  assert.equal(readFileSync(path, 'utf8'), '// Human edit');
  assert.throws(() => send(sample), /changed/);
  assert.equal(s.inputs.length, 5);
  const refresh = await s.call('refresh', { token: s.game.token });
  assert.ok(refresh.scenes.includes('index.html'));
});
test('overlapping Auto chats can run together, but cannot overwrite one another or continue after revocation', async (t) => {
  const s = await setup(t),
    a = uid(),
    b = uid();
  const one = await s.allow(a, true),
    two = await s.allow(b, true);
  const first = s.send(a, one),
    second = s.send(b, two);
  await tick();
  assert.equal(s.inputs.length, 2);
  assert.equal(first.status, 'implemented', first.error);
  assert.equal(second.status, 'blocked');
  const change = { ...sample, edits: [{ file: 2, find: '3', replace: '99' }] };
  let finish;
  const during = s.send(a, one, 'Auto', () => new Promise((resolve) => (finish = resolve)));
  await s.run({ action: 'revoke-chat', scope: one, thread: a, token: s.game.token });
  finish(change);
  await tick();
  assert.equal(during.status, 'blocked');
  assert.equal(readFileSync(join(s.folder, 'game.js'), 'utf8'), 'const laps = 3;');
  assert.throws(() => s.send(a, one), /access changed/);
  assert.equal(existsSync(join(s.folder, 'other.js')), false);
});

test('independent chat reviews and writes share one folder without sharing permission or restore tickets', async (t) => {
  const s = await setup(t),
    a = uid(),
    b = uid(),
    token = s.game.token;
  const left = await s.review(a, [], ['index.html']),
    right = await s.review(b, [], ['game.js']);
  const allow = async (thread, review) =>
    (await s.run({ action: 'allow-chat', thread, token, review, confirmed: true, auto: true })).scope;
  await assert.rejects(allow(a, right.id));
  const one = await allow(a, left.id),
    two = await allow(b, right.id);
  await assert.rejects(allow(a, left.id));
  const first = s.send(a, one, 'Auto', { ...sample, edits: [sample.edits[0]] });
  const second = s.send(b, two, 'Auto', { ...sample, edits: [{ ...sample.edits[1], file: 1 }] });
  await tick();
  assert.equal(first.status, 'implemented', first.error);
  assert.equal(second.status, 'implemented', second.error);
  assert.deepEqual(readdirSync(s.folder).sort(), ['game.js', 'index.html']);
  const receipt = second.code.receipt;
  const undo = (job, changes = {}) =>
    s.decide(job, 'restore', { token, receipt, confirmed: true, ...changes });
  assert.throws(() => undo(second));
  await assert.rejects(s.run({ action: 'review-undo', token, receipt: first.code.receipt }));
  await s.run({ action: 'review-undo', token, receipt });
  assert.throws(() => undo(first));
  assert.throws(() => undo(second, { confirmed: false }));
  assert.throws(() => undo(second, { token: uid() }));
  assert.equal(undo(second).status, 'restored');
  assert.deepEqual(readdirSync(s.folder), ['index.html']);
  assert.throws(() => undo(second));
  assert.throws(() => s.send(b, two), /access changed/);
  const next = s.send(a, one, 'Auto', { ...sample, edits: [] });
  await tick();
  assert.equal(next.status, 'answered', next.error);
});

test('cancelled game plans and stopped coding turns cannot replay or retain a pending write', async (t) => {
  const s = await setup(t),
    thread = uid(),
    token = s.game.token;
  const scope = await s.allow(thread, true);
  const job = s.send(thread, scope, 'Plan');
  await tick();
  assert.equal(job.status, 'waiting', job.error);
  assert.throws(() => s.send(thread, scope), /pending game changes/);
  const shown = await s.diff(job);
  s.decide(job, 'decline', { planHash: job.planHash });
  assert.throws(() => s.apply(job, shown.ticket));
  assert.equal((await s.run({ action: 'chat-status', thread, token })).pending, undefined);
  const hold = Promise.withResolvers();
  const active = s.send(thread, scope, 'Auto', () => hold.promise);
  s.decide(active, 'cancel', {});
  hold.resolve(sample);
  await tick();
  assert.equal(active.status, 'cancelled');
  assert.deepEqual(readdirSync(s.folder), []);
  const next = s.send(thread, scope);
  await tick();
  assert.equal(next.status, 'implemented', next.error);
  await s.call('refresh', { token });
  await s.run({ action: 'review-undo', token, receipt: next.code.receipt });
  s.decide(next, 'restore', { confirmed: true, token, receipt: next.code.receipt });
  assert.equal((await s.call('refresh', { token })).emptyWeb, true);
  assert.deepEqual(readdirSync(s.folder), []);
});
