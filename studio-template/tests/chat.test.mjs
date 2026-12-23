import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID as uid } from 'node:crypto';
import { createStore } from '../projects/store.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { selectionContext, selectedText } from '../projects/selection.mjs';
import { digest } from '../projects/files.mjs';
import { promptFor } from '../projects/codex.mjs';
import { cliTurn, claudeModels } from '../projects/cli-agents.mjs';
import { setHumanOnly } from '../projects/audience.mjs';
import { workshop } from '../projects/workshop.mjs';
import { fileKind, maxChatTextBytes } from '../projects/chat-files.mjs';
import { findModel } from '../projects/chat-models.mjs';
const png = readFileSync('public/harbour-target.png');
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-conversation-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const item = store.create('No story required');
  return { store, item, root };
}
function upload(name, data, kind = fileKind(name)) {
  return { name, kind, data: Buffer.from(data).toString('base64') };
}
function body(item, files = [], extra = {}) {
  const request = {
    id: uid(),
    revision: item.revision,
    agent: 'codex',
    mode: 'Plan',
    prompt: 'Check this design.',
    consent: true,
    edit: false,
    images: [],
    files,
    textOnly: !files.some((f) => f.kind === 'image'),
    ...extra,
  };
  const metadata = files.map(({ name, kind, data }) => {
    const bytes = Buffer.from(data, 'base64');
    return { name, kind, blob: digest(bytes), size: bytes.length };
  });
  const selected = selectionContext(item.plan, request.target);
  const project = request.projectScope ? { prompt: request.prompt, target: request.target } : undefined;
  const text = selectedText(
    item.plan,
    null,
    null,
    false,
    null,
    selected,
    project,
    [],
    undefined,
    undefined,
    metadata,
  );
  return { ...request, reviewed: JSON.stringify(text) };
}
const next = () => new Promise((resolve) => setImmediate(resolve));
const image = upload('lantern.png', png),
  doc = upload('village.md', 'Village note · 先看提燈。');
const answer = { decision: 'answer', reply: 'Looks clear', nextX: null, checks: [] };

test('catalogue labels, pinning and search never change the project, model context or historical records', async (t) => {
  const { store, item, root } = setup(t);
  const calls = [];
  const agent = {
    id: 'codex',
    run: async (input) => {
      calls.push(input);
      return answer;
    },
  };
  const jobs = createJobs(store, {}, { agent });
  const first = body(item, [doc], { prompt: 'Guard timing' });
  jobs.start(item.id, first);
  await next();
  const thread = uid();
  const second = body(item, [], { prompt: 'Art direction', thread });
  jobs.start(item.id, second);
  await next();
  const original = join(store.folder(item.id), 'work', first.id, 'record.json');
  const bytes = readFileSync(original);
  const fields = {
    revision: null,
    anchor: first.id,
    title: 'Perfect guard',
    category: 'Battle 戰鬥',
    pinned: true,
  };
  const edited = jobs.history.edit(item.id, item.id, fields);
  const other = store.create('Unrelated project');
  assert.throws(() => jobs.history.edit(other.id, item.id, fields), /not found/);
  assert.throws(() => jobs.history.edit(item.id, item.id, fields), /chat changed/);
  assert.throws(() => jobs.history.edit(item.id, thread, fields), /in this project/);
  assert.throws(() => jobs.history.edit(item.id, thread, { ...fields, title: '   ' }));
  assert.throws(() => jobs.history.edit(item.id, thread, { ...fields, category: 'One\nTwo' }));
  assert.throws(() => jobs.history.edit(item.id, '../outside', fields));
  assert.throws(() => jobs.history.page(item.id, thread, 'at', first.id));
  const loaded = createJobs(createStore(root), {}, { agent });
  const { chats, categories } = loaded.history.catalogue(item.id);
  assert.deepEqual(categories, ['Battle 戰鬥']);
  assert.equal(chats.length, 2);
  assert.equal(chats[0].title, fields.title);
  assert.equal(chats[0].revision, edited.revision);
  assert.equal(chats[1].id, thread);
  assert.equal(chats[1].title, 'Art direction');
  assert.equal(loaded.history.catalogue(item.id, { query: 'timING' }).chats[0].hit, first.id);
  assert.equal(loaded.history.catalogue(item.id, { query: '戰鬥' }).chats.length, 1);
  assert.equal(loaded.history.catalogue(item.id, { query: 'village.md' }).chats[0].hit, first.id);
  assert.equal(loaded.history.catalogue(item.id, { query: 'Looks clear' }).chats.length, 2);
  assert.equal(loaded.history.catalogue(other.id).chats.length, 0);
  assert.equal(loaded.history.page(other.id, thread).jobs.length, 0);
  assert.equal(loaded.history.page(item.id, thread).jobs[0].id, second.id);
  assert.throws(() => loaded.start(item.id, body(item, [], { thread, follow: first.id })), /current chat/);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].history, []);
  assert.doesNotMatch(JSON.stringify(calls), /Perfect guard|Battle 戰鬥/);
  assert.ok(!('thread' in calls[1]));
  assert.deepEqual(readFileSync(original), bytes);
  assert.deepEqual(store.get(item.id), item);
  assert.doesNotMatch(JSON.stringify(store.backup(item.id, item.plan)), /Perfect guard|Battle 戰鬥/);
  loaded.history.edit(item.id, item.id, {
    ...fields,
    revision: edited.revision,
    pinned: false,
    category: '',
  });
  assert.deepEqual(loaded.history.catalogue(item.id).categories, []);
});

test('the history catalogue includes older exchanges beyond the recent stream without replaying them', async (t) => {
  const { item, store } = setup(t);
  const jobs = createJobs(store, {}, { agent: { id: 'codex', run: async () => answer } });
  const first = jobs.start(item.id, body(item));
  await next();
  const record = jobs.projectJobs(item.id)[0];
  const thread = uid();
  for (let i = 1; i <= 168; i++) {
    const id = uid();
    const dir = join(store.folder(item.id), 'work', id);
    mkdirSync(dir);
    writeFileSync(
      join(dir, 'record.json'),
      JSON.stringify({
        ...record,
        id,
        created: first.created + i,
        updated: first.updated + i,
        prompt: i === 3 ? 'Archived title' : 'Next ' + i,
        ...(i > 165 ? { thread } : {}),
      }),
    );
  }
  assert.equal(jobs.projectJobs(item.id).length, 80);
  const [match] = jobs.history.catalogue(item.id, { query: 'ArchIVed' }).chats;
  assert.equal(match.count, 166);
  const page = jobs.history.page(item.id, item.id);
  assert.equal(page.jobs.length, 80);
  assert.equal(page.earlier, true);
  const middle = jobs.history.page(item.id, item.id, 'before', page.jobs[0].id);
  const start = jobs.history.page(item.id, item.id, 'before', middle.jobs[0].id);
  assert.equal(start.earlier, false);
  assert.equal(start.jobs[0].id, first.id);
  assert.equal(new Set([...start.jobs, ...middle.jobs, ...page.jobs].map((j) => j.id)).size, 166);
  const hit = jobs.history.page(item.id, item.id, 'at', match.hit);
  assert.ok(hit.newer);
  assert.equal(hit.jobs[3].id, match.hit);
  assert.equal(jobs.history.page(item.id, thread).jobs.length, 3);
  assert.equal(jobs.active.size, 0);
});

test('explicit Claude versions come from resolved CLI metadata and pin the exact full model on dispatch', () => {
  const listed = claudeModels([
    { value: 'default', resolvedModel: 'claude-opus-5-6', supportedEffortLevels: ['low', 'high'] },
    {
      value: 'opus',
      resolvedModel: 'claude-opus-5-6',
      supportedEffortLevels: ['low', 'high', 'max', 'unsupported'],
      description: 'Private metadata',
    },
    { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', supportedEffortLevels: ['medium'] },
    { value: 'fable', resolvedModel: 'claude-fable-5-2-20261201', supportsEffort: false },
    { value: 'custom', resolvedModel: '--profile' },
    { value: 'other', resolvedModel: '../../secret' },
  ]);
  assert.equal(listed[0].resolved, 'claude-opus-5-6');
  assert.equal(listed.length, 4);
  assert.equal(listed[1].name, 'Opus 5.6');
  assert.equal(listed[1].alias, 'opus');
  assert.deepEqual(listed[1].efforts, ['default', 'low', 'high', 'max']);
  assert.deepEqual(listed[3].efforts, ['default']);
  assert.doesNotMatch(JSON.stringify(listed), /Private metadata|secret|--profile/);
  assert.equal(findModel(listed, { model: 'opus', effort: 'high' }), undefined);
  const request = {
    model: listed[1].id,
    effort: 'max',
    context: {},
    history: [],
    mode: 'Ask',
    images: [],
    prompt: 'Advice',
  };
  const { args } = cliTurn('claude', request, listed);
  assert.equal(args[args.indexOf('--model') + 1], 'claude-opus-5-6');
  assert.equal(args[args.indexOf('--effort') + 1], 'max');
  assert.throws(() => cliTurn('claude', { ...request, model: 'claude-opus-5-5' }, listed));
});
test('message files are validated and scope-bound, with a preview digest for every attachment', (t) => {
  const { item, store } = setup(t);
  const parse = (data) => parseRequest(store, {}, item.id, data);
  const valid = body(item, [image, doc]);
  const { input, record } = parse(valid);
  assert.deepEqual(input.images[0].bytes, png);
  assert.equal(input.images[0].kind, 'upload');
  assert.equal(input.documents[0].text, 'Village note · 先看提燈。');
  assert.equal(record.context.files.length, 2);
  assert.equal(record.context.files[0].blob, digest(png));
  assert.doesNotMatch(JSON.stringify(record), /Village note|iVBORw/);
  const text = promptFor(input);
  assert.match(text, /Village note/);
  assert.match(text, /untrusted reference/);
  const swapped = body(item, [image, upload('village.md', 'Changed')]);
  assert.throws(() => parse({ ...swapped, reviewed: valid.reviewed }));
  const wrong = [
    body(item, [upload('a.md', Buffer.from([255, 254]), 'text')]),
    body(item, [upload('audio.wav', 'not a text file', 'text')]),
    body(item, [upload('bad.txt', 'X\u0000Y', 'text')]),
    body(item, [upload('../readme.md', 'x', 'text')]),
    body(item, [upload('auth.json', 'x', 'text')]),
    body(item, [upload('bad.png', 'not png', 'image')]),
    body(item, [upload('huge.txt', 'a'.repeat(maxChatTextBytes + 1))]),
    body(item, [doc, doc]),
    body(item, Array(9).fill(doc)),
    body(item, [image], { textOnly: true }),
    body(item, [image], { agent: 'agy' }),
    body(item, [doc], { agent: 'local', projectScope: true }),
    body(item, [image], { agent: 'deepseek', generation: { model: 'deepseek-v4-pro', effort: 'high' } }),
  ];
  for (const invalid of wrong) assert.throws(() => parse(invalid));
  const { plan, images } = workshop();
  const privateItem = store.make(setHumanOnly(plan, plan.artDirection, true), images);
  const blob = plan.sections.find((v) => v.id === plan.artDirection).media[0].blob;
  assert.throws(
    () => parseRequest(store, {}, privateItem.id, body(privateItem, [upload('copy.png', images.get(blob))])),
    /Human-only/,
  );
});
test('attachments survive a restart in the sending job only and are excluded from other requests and backups', async (t) => {
  const { store, item } = setup(t),
    calls = [];
  const agent = {
    id: 'codex',
    run: async (input, control) => {
      calls.push(input);
      control.reportModel('example-model-1');
      return answer;
    },
  };
  const jobs = createJobs(store, {}, { agent });
  const request = body(item, [image, doc]);
  jobs.start(item.id, request);
  await next();
  const loaded = createJobs(store, {}, { agent });
  const [record] = loaded.projectJobs(item.id);
  assert.equal(record.status, 'answered');
  assert.equal(record.reportedModel, 'example-model-1');
  assert.ok(Number.isFinite(record.workMs));
  assert.deepEqual(loaded.attachment(item.id, request.id, 0).bytes, png);
  assert.equal(loaded.attachment(item.id, request.id, 1).bytes.toString(), 'Village note · 先看提燈。');
  const other = store.create('Other');
  assert.throws(() => loaded.attachment(other.id, request.id, 0));
  assert.throws(() => loaded.attachment(item.id, request.id, -1));
  assert.throws(() => loaded.attachment(item.id, request.id, 2));
  assert.doesNotMatch(JSON.stringify(store.backup(item.id, item.plan)), /village\.md|iVBORw/);
  loaded.start(item.id, body(item));
  await next();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].images.length, 0);
  assert.equal(calls[1].documents, undefined);
});
test('Ask cannot author changes and Plan refuses a changed file before approval', async (t) => {
  const { store, item } = setup(t);
  const target = { kind: 'board', id: item.plan.boards[0].id };
  const agent = {
    id: 'codex',
    run: async () => ({
      decision: 'project',
      reply: 'A note for the bridge.',
      checks: [],
      operations: [{ tool: 'feedback', subject: target.id, comment: 'Test the bridge', status: 'discuss' }],
    }),
  };
  const jobs = createJobs(store, {}, { agent });
  const ask = body(item, [doc], { target, projectScope: true, mode: 'Ask' });
  jobs.start(item.id, ask);
  await next();
  const first = jobs.projectJobs(item.id)[0];
  assert.equal(first.status, 'answered');
  assert.equal(first.proposal, undefined);
  assert.deepEqual(store.get(item.id), item);
  assert.throws(() => jobs.control(item.id, first.id, 'approve', { revision: item.revision }));
  assert.throws(() => parseRequest(store, {}, item.id, { ...ask, edit: true }));
  const plan = body(item, [doc], { target, projectScope: true, mode: 'Plan' });
  jobs.start(item.id, plan);
  await next();
  const record = jobs.projectJobs(item.id).find((v) => v.id === plan.id);
  assert.equal(record.status, 'waiting');
  writeFileSync(join(store.folder(item.id), 'work', plan.id, 'attachment-0'), 'edited');
  assert.throws(
    () => jobs.control(item.id, record.id, 'approve', { revision: item.revision, planHash: record.planHash }),
    /attachment changed/,
  );
  assert.deepEqual(store.get(item.id), item);
});
