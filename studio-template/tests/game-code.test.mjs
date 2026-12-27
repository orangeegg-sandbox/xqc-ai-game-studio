import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync, linkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomUUID as uid } from 'node:crypto';
import { createStore } from '../projects/store.mjs';
import { gameDirectory } from '../projects/engine-files.mjs';
import { createGameCode } from '../projects/game-code.mjs';
import { schemaFor, promptFor } from '../projects/codex.mjs';

function sample(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-code-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(join(root, 'store')),
    item = store.create('Harbour');
  const section = { id: uid(), title: 'Block', text: 'Guard costs 15 stamina.' };
  const secret = { id: uid(), title: 'Abandoned mechanic', text: 'Do not send' };
  const saved = store.save(item.id, item.revision, {
    ...item.plan,
    sections: [section, secret],
    humanOnly: [secret.id],
  });
  const folder = join(root, 'game');
  mkdirSync(folder);
  const original = '\uFEFFexport const cost = 10;\r\nexport const delay = 30;\r\n';
  const file = join(folder, 'guard.js');
  writeFileSync(file, original);
  const game = { ...gameDirectory(folder, store, item.id), token: uid(), kind: 'three' };
  const engine = { binding: () => game, busy: () => false };
  const calls = [];
  const agent = {
    available: () => true,
    run: async (input) => {
      calls.push(input);
      return {
        summary: 'Change guard cost',
        checks: ['Press block.'],
        edits: [
          { file: 1, find: 'cost = 10', replace: 'cost = 15' },
          { file: 2, find: '', replace: '{"cost":15}' },
        ],
      };
    },
  };
  const service = createGameCode(store, engine, agent);
  const session = {};
  const run = (req, other = session) => service.run(other, item.id, req, new AbortController().signal);
  const base = { token: game.token, section: section.id, revision: saved.revision };
  const read = { action: 'read', ...base, files: ['guard.js'], create: 'guard.json' };
  const propose = (scope) => ({
    ...base,
    action: 'propose',
    scope,
    consent: true,
    prompt: 'Implement guard.',
    generation: { model: 'default', effort: 'low' },
    requestId: uid(),
  });
  const apply = (proposal) => ({ ...base, action: 'apply', proposal, confirmed: true });
  return {
    folder,
    store,
    item: saved,
    game,
    run,
    agent,
    calls,
    section,
    secret,
    file,
    original,
    read,
    propose,
    apply,
  };
}

test('an explicit design and file scope creates an isolated, checked Codex diff, then apply and guarded undo', async (t) => {
  const s = sample(t);
  const scope = await s.run(s.read),
    req = s.propose(scope.id);
  const proposal = await s.run(req);
  assert.equal(readFileSync(s.file, 'utf8'), s.original);
  assert.equal(s.calls.length, 1);
  const input = s.calls[0];
  assert.deepEqual(input.history, []);
  assert.doesNotMatch(JSON.stringify(input), /Abandoned mechanic|Do not send/);
  assert.ok(!JSON.stringify(input).includes(s.folder));
  assert.match(promptFor(input), /Guard costs 15/);
  assert.ok(schemaFor(input.context).properties.edits);
  assert.equal(proposal.files[0].checked, 'JavaScript');
  assert.equal(proposal.files[1].checked, 'JSON');
  await assert.rejects(s.run(s.apply(proposal.id), {}));
  await assert.rejects(s.run({ ...s.apply(proposal.id), confirmed: false }));
  const { receipt } = await s.run(s.apply(proposal.id));
  assert.equal(readFileSync(s.file, 'utf8'), s.original.replace('10', '15'));
  assert.equal(readFileSync(join(s.folder, 'guard.json'), 'utf8'), '{"cost":15}');
  assert.ok(existsSync(join(s.store.folder(s.item.id), 'work', 'code-recovery', receipt.id + '.json')));
  await assert.rejects(s.run(s.apply(proposal.id)));
  const undo = { action: 'undo', token: s.game.token, receipt: receipt.id, confirmed: true };
  await assert.rejects(s.run(undo));
  const review = await s.run({ action: 'review-undo', token: s.game.token, receipt: receipt.id });
  assert.equal(review.files[0].after, s.original);
  assert.equal(review.files[1].remove, true);
  await s.run(undo);
  assert.equal(readFileSync(s.file, 'utf8'), s.original);
  assert.ok(!existsSync(join(s.folder, 'guard.json')));
  assert.equal(s.store.get(s.item.id).revision, s.item.revision);
});

test('approval cannot overwrite new edits, reused requests, stale versions or a different game', async (t) => {
  const s = sample(t);
  const scope = await s.run(s.read);
  const req = s.propose(scope.id);
  const result = await s.run(req);
  await assert.rejects(s.run(req), /already sent/);
  assert.equal(s.calls.length, 1);
  const current = await s.run(s.propose(scope.id));
  writeFileSync(s.file, 'external edit');
  await assert.rejects(s.run(s.apply(current.id)), /changed/);
  assert.equal(readFileSync(s.file, 'utf8'), 'external edit');
  assert.ok(!existsSync(join(s.folder, 'guard.json')));
  writeFileSync(s.file, s.original);
  s.store.save(s.item.id, s.item.revision, { ...s.item.plan, core: 'New' });
  await assert.rejects(s.run(s.apply(current.id)), /changed/);
  s.game.token = uid();
  await assert.rejects(s.run(s.apply(result.id)), /folder/);
});

test('rejects private requirements, credentials, unsafe files, stale originals, unsupported paths and out-of-scope responses', async (t) => {
  const s = sample(t);
  writeFileSync(join(s.folder, 'notes.js'), 'const apiKey="test-value-1234";');
  writeFileSync(join(s.folder, 'also.js'), 'normal');
  linkSync(join(s.folder, 'also.js'), join(s.folder, 'second.js'));
  for (const path of [
    '../guard.js',
    '.git/config.js',
    'node_modules/util.js',
    'guard.js:backup',
    '/source.js',
    'secrets.json',
    'second.js',
    'notes.js',
  ]) {
    await assert.rejects(s.run({ ...s.read, files: [path] }));
  }
  await assert.rejects(s.run({ ...s.read, section: s.secret.id }), /private/);
  await assert.rejects(s.run({ ...s.read, create: 'guard.js' }));
  const scope = await s.run(s.read);
  for (const edit of [
    { file: 3, find: '10', replace: '15' },
    { file: 1, find: 'const', replace: 'let' },
    { file: 1, find: 'cost = 10', replace: 'cost ==' },
    { file: 1, find: '10', replace: '15', path: 'outside.js' },
    { file: 2, find: '', replace: 'not JSON' },
  ]) {
    s.agent.run = async () => ({ summary: 'Bad', checks: [], edits: [edit] });
    await assert.rejects(s.run(s.propose(scope.id)));
  }
  assert.equal(readFileSync(s.file, 'utf8'), s.original);
});

test('manual patch preserves line endings and rollback refuses an edited file', async (t) => {
  const s = sample(t);
  const scope = await s.run(s.read);
  const { id } = await s.run({
    action: 'manual',
    scope: scope.id,
    token: s.game.token,
    section: s.section.id,
    revision: s.item.revision,
    file: 1,
    text: 'export const cost = 18;\n',
  });
  await s.run(s.apply(id));
  assert.equal(readFileSync(s.file, 'utf8'), '\uFEFFexport const cost = 18;\r\n');
  await s.run({ action: 'review-undo', token: s.game.token, receipt: id });
  writeFileSync(s.file, 'updated by someone else');
  await assert.rejects(
    s.run({ action: 'undo', token: s.game.token, receipt: id, confirmed: true }),
    /changed/,
  );
  assert.equal(readFileSync(s.file, 'utf8'), 'updated by someone else');
  assert.equal(s.calls.length, 0);
});

test('a reconnected game offers the last recovery as a new review, and rejects tampering, a different root or stale grant', async (t) => {
  const s = sample(t);
  const scope = await s.run(s.read);
  const pending = await s.run(s.propose(scope.id));
  await s.run(s.apply(pending.id));
  const other = join(s.folder, 'other-game');
  mkdirSync(other);
  const connect = (dir) => {
    const game = { ...gameDirectory(dir, s.store, s.item.id), kind: 'three', token: uid() };
    const service = createGameCode(s.store, { binding: () => game, busy: () => false }, s.agent);
    const session = {};
    return (action) =>
      service.run(
        session,
        s.item.id,
        action === 'list'
          ? { action }
          : {
              action,
              token: game.token,
              receipt: pending.id,
              ...(action === 'undo' ? { confirmed: true } : {}),
            },
        new AbortController().signal,
      );
  };
  const reopened = connect(s.folder);
  assert.equal((await connect(other)('list')).receipt, undefined);
  assert.equal((await reopened('list')).receipt.id, pending.id);
  await assert.rejects(reopened('undo'));
  await reopened('review-undo');
  const recovery = join(s.store.folder(s.item.id), 'work', 'code-recovery', pending.id + '.json');
  const original = readFileSync(recovery);
  writeFileSync(recovery, '{}');
  await assert.rejects(reopened('undo'), /changed/);
  writeFileSync(recovery, original);
  await assert.rejects(connect(s.folder)('undo'));
  await reopened('undo');
  assert.equal(readFileSync(s.file, 'utf8'), s.original);
  assert.equal((await reopened('list')).receipt, undefined);
});
