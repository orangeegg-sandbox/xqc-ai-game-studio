import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { parseRequest } from '../projects/requests.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { proposeProject, projectAnswer } from '../projects/project-tools.mjs';
import { selectedText } from '../projects/selection.mjs';
import { promptFor } from '../projects/codex.mjs';
import { claudeSession } from '../projects/claude-sessions.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { digest } from '../projects/files.mjs';
import { PNG } from 'pngjs';
const bytes = readFileSync('public/harbour-target.png');
const image = { kind: 'image', name: 'lamp.png', data: bytes.toString('base64') };
const next = () => new Promise((resolve) => setImmediate(resolve));
const makeCard = (title, text, x) => ({
  id: uid(),
  title,
  text,
  x,
  y: 0,
  color: 'mint',
  image: null,
  kind: 'idea_card',
});
const draft = { tool: 'asset', kind: 'image', title: 'Gate lamp', brief: 'A warm beacon', scene: null };
function design() {
  const p = emptyPlan('Lantern pier');
  const board = p.boards[0];
  board.title = 'Perfect guard';
  board.cards.push(
    makeCard('Timing', '160 ms', 0),
    makeCard('Warning', 'A golden flash', 357),
    makeCard('Retired', 'SECRET-DESIGN', 700),
  );
  p.humanOnly = [board.cards[2].id];
  return p;
}
function setup(t, ops = [draft]) {
  const root = mkdtempSync(join(tmpdir(), 'studio-access-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const item = store.make(design());
  const calls = [],
    paid = [];
  const agent = {
    id: 'codex',
    available: () => true,
    artwork: async () => {
      paid.push(1);
      return bytes;
    },
    async run(input) {
      calls.push(input);
      return {
        reply: 'Proposal',
        checks: [],
        decision: 'project',
        operations: typeof ops === 'function' ? ops(input.context.project) : ops,
      };
    },
  };
  const jobs = createJobs(store, {}, { agent });
  t.after(() => jobs.dispose());
  const current = () => store.get(item.id);
  const latest = () => jobs.projectJobs(item.id).at(-1);
  const approve = async (r) => {
    jobs.control(item.id, r.id, 'approve', { revision: r.revision, planHash: r.planHash });
    await next();
  };
  return { store, item, calls, paid, jobs, current, latest, approve };
}
function body(item, mode, access, files = []) {
  const prompt = 'Prepare the agreed design.';
  const metadata = files.map(({ name, kind, data }) => {
    const b = Buffer.from(data, 'base64');
    return { name, kind, blob: digest(b), size: b.length };
  });
  const reviewed = JSON.stringify(
    selectedText(
      item.plan,
      null,
      null,
      false,
      null,
      null,
      { prompt, access },
      [],
      undefined,
      undefined,
      metadata,
    ),
  );
  return {
    id: uid(),
    agent: 'codex',
    prompt,
    revision: item.revision,
    mode,
    projectScope: true,
    projectAccess: access,
    consent: true,
    edit: false,
    images: [],
    textOnly: files.length === 0,
    files,
    reviewed,
  };
}

test('different chats run at once, cancel independently and keep the project busy until the last finishes', async (t) => {
  const { item, jobs } = setup(t);
  const waiters = [];
  const agent = { id: 'codex', run: (_input, {signal}) => new Promise((resolve) => {
    const done = () => resolve({decision:'answer', reply:'Research', checks:[], operations:null});
    waiters.push(done);
    signal.addEventListener('abort', done, {once:true});
  }) };
  const start = (thread) => jobs.start(item.id, {...body(item, 'Ask', 'read'), thread}, agent);
  const a = start(item.id), b = start(uid()), c = start(uid());
  assert.throws(() => start(a.thread), /already has a running turn/);
  assert.throws(() => start(undefined), /already has a running turn/);
  assert.equal(waiters.length, 3);
  for (const job of [a,b,c]) {
    assert.equal(jobs.readTurn(item.id, job.id).status, 'thinking');
    assert.equal(jobs.history.page(item.id, job.thread).jobs[0].id, job.id);
  }
  jobs.control(item.id, b.id, 'cancel', {});
  await next();
  assert.equal(b.status, 'cancelled');
  assert.equal(a.status, 'thinking');
  assert.equal(c.status, 'thinking');
  assert.throws(() => jobs.control(item.id, b.id, 'cancel', {}));
  waiters[2]();
  await next();
  assert.equal(c.status, 'answered');
  assert.ok(jobs.active.has(item.id));
  jobs.dispose();
  await next();
  assert.equal(a.status, 'cancelled');
  assert.equal(jobs.active.size, 0);
});

test('a separately requested generation and a chat run together, with independent cancellation and no replay',async t=>{
  const {jobs,item}=setup(t);
  const art=Promise.withResolvers(), chat=Promise.withResolvers();
  const id=uid(), key=uid();
  let calls=0;
  const provider={id:'codex',available:()=>true,run:()=>chat.promise,artwork:()=>{
    calls++;return art.promise;
  }};
  const startArt=()=>jobs.artwork(item.id,key,{},new AbortController().signal,provider);
  const turn=jobs.start(item.id,{...body(item,'Ask','read'),thread:id},provider);
  const pending=startArt();
  await assert.rejects(startArt());
  jobs.control(item.id,turn.id,'cancel',{});
  chat.resolve({});
  await next();
  assert.equal(turn.status,'cancelled');
  assert.ok(jobs.active.has(item.id));
  art.resolve(bytes);
  assert.equal(await pending,bytes);
  await assert.rejects(startArt());
  assert.equal(calls,1);
  assert.equal(jobs.active.has(item.id),false);
});

test('two concurrent Auto proposals merge independent design edits but never overwrite the same field', async (t) => {
  const { item, jobs, current } = setup(t);
  const launch = (base, op) => jobs.start(base.id, {...body(base,'Auto','edit'), thread:uid()}, {
    id: 'codex', run: async () => ({decision:'project', reply:'Done', checks:[], operations:[op]}),
  });
  const a = launch(item, draft);
  const b = launch(item, {tool:'section', title:'Prototype', text:'One lap'});
  await next();
  assert.equal(a.status, 'updated', a.error);
  assert.equal(b.status, 'updated', b.error);
  assert.equal(b.saveFrom, a.lastRevision);
  const after = current();
  assert.equal(after.plan.sections.at(-1).text, 'One lap');
  assert.equal(after.plan.assets.at(-1).name, draft.title);
  const same = (value) => ({tool:'edit', subject:after.plan.sections.at(-1).id, field:'text', value, append:false});
  const first = launch(after, same('Two laps'));
  const last = launch(after, same('Three laps'));
  await next();
  assert.equal(first.status,'updated',first.error);
  assert.equal(last.status,'blocked');
  assert.equal(current().plan.sections.at(-1).text,'Two laps');
});

for (const mode of ['Ask', 'Plan', 'Auto']) {
  test(
    mode + ' keeps a readable blocked reply when the project changes before the agent finishes',
    async (t) => {
      const { store, item, jobs, current, latest, calls } = setup(t);
      const request = body(item, mode, 'edit');
      jobs.start(item.id, request);
      // The provider has received the old revision and its promise has not resolved yet.
      const newer = store.save(item.id, item.revision, { ...item.plan, pitch: 'A newer human edit' });
      await next();
      const file = join(store.folder(item.id), 'work', request.id, 'record.json');
      const record = JSON.parse(readFileSync(file));
      assert.equal(record.status, 'blocked');
      assert.match(record.error, /project changed/);
      assert.equal(record.reply, 'Proposal');
      assert.equal(record.proposal, undefined);
      assert.equal(record.applied, undefined);
      assert.equal(record.planHash, undefined);
      assert.deepEqual(latest(), record);
      assert.deepEqual(current(), newer);

      // Older builds wrote the unfinished operation list before checking the revision.
      const legacy = JSON.stringify({ ...record, proposal: { ops: [draft], ids: [] } });
      writeFileSync(file, legacy);
      assert.deepEqual(latest(), record);
      assert.deepEqual(jobs.history.page(item.id, item.id).jobs, [record]);
      assert.throws(() => jobs.control(item.id, request.id, 'approve', { revision: newer.revision }));
      assert.equal(readFileSync(file, 'utf8'), legacy);
      assert.equal(calls.length, 1);
      assert.deepEqual(current(), newer);
    },
  );

  test(mode + ' respects read-only project access even when a provider sends a write', async (t) => {
    const { item, jobs, latest, current, calls } = setup(t);
    jobs.start(item.id, body(item, mode, 'read'));
    await next();
    assert.equal(latest().status, 'answered');
    assert.equal(latest().proposal, undefined);
    assert.deepEqual(current(), item);
    assert.match(promptFor(calls[0]), /Read-only conversation/);
    assert.throws(() => jobs.control(item.id, latest().id, 'approve', { revision: item.revision }));
  });
  test(mode + ' can edit a shared project without a target only under its approval policy', async (t) => {
    const { item, jobs, latest, current, calls, approve } = setup(t);
    jobs.start(item.id, body(item, mode, 'edit'));
    await next();
    assert.equal(calls[0].context.project.access, 'edit');
    assert.doesNotMatch(JSON.stringify(calls[0]), /SECRET-DESIGN|Retired/);
    assert.doesNotMatch(promptFor(calls[0]), /Read-only conversation/);
    assert.match(promptFor(calls[0]), /prepareImage/);
    if (mode !== 'Auto') {
      const plan = latest();
      assert.equal(plan.status, 'waiting');
      assert.deepEqual(current(), item);
      assert.throws(() =>
        jobs.control(item.id, plan.id, 'approve', { revision: item.revision, planHash: 'wrong' }),
      );
      await approve(plan);
    }
    assert.equal(latest().status, 'updated');
    assert.equal(current().plan.assets[0].name, 'Gate lamp');
    jobs.control(item.id, latest().id, 'restore', {
      revision: current().revision,
      applied: latest().applied,
    });
    await next();
    assert.deepEqual(current().plan, item.plan);
  });
}

test('The reviewed message binds the project grant and cannot authorize an engine edit or generation', (t) => {
  const { store, item } = setup(t);
  const req = body(item, 'Ask', 'read');
  for (const extra of [
    { projectAccess: 'edit' },
    { projectScope: false },
    { edit: true },
    { allowGeneration: true },
    { projectAccess: 'admin' },
  ]) {
    assert.throws(() => parseRequest(store, {}, item.id, { ...req, ...extra }));
  }
  assert.throws(() => proposeProject(item.plan, projectContext(item.plan, '', null, null, 'read'), [draft]));
  for (const op of [
    { tool: 'generate', provider: 'codex' },
    { tool: 'prepareImage', asset: '@asset', prompt: 'sky', consent: true },
    { ...draft, provider: 'agy' },
  ]) {
    assert.equal(
      projectAnswer.safeParse({ decision: 'project', reply: 'Bad', checks: [], operations: [op] }).success,
      false,
    );
  }
});

test('Ask with edit permission can be declined and stale proposals cannot be approved', async (t) => {
  const { store, item, jobs, latest, current, approve } = setup(t);
  jobs.start(item.id, body(item, 'Ask', 'edit'));
  await next();
  const one = latest();
  jobs.control(item.id, one.id, 'decline', { planHash: one.planHash });
  assert.equal(latest().status, 'declined');
  assert.deepEqual(current(), item);
  jobs.start(item.id, body(item, 'Ask', 'edit'));
  await next();
  const two = latest();
  store.save(item.id, item.revision, { ...item.plan, pitch: 'Newer human edit' });
  await assert.rejects(approve(two));
  assert.equal(current().plan.pitch, 'Newer human edit');
});

test('Offline planner can collect a named board from another workspace and link the new Bible section', () => {
  for (const prompt of [
    'Collect board "Perfect guard" into Game Bible "Combat"',
    '整理白板「Perfect guard」到遊戲設計文件「Combat」',
  ]) {
    const p = design();
    const project = projectContext(p, prompt, undefined, undefined, 'edit');
    const answer = localPlan({ prompt, context: { project } });
    assert.equal(answer.decision, 'project', answer.reply);
    const result = proposeProject(p, project, answer.operations).plan;
    const section = result.sections.find((s) => s.document === result.documents[0].id);
    assert.match(section.text, /160 ms/);
    assert.match(section.text, /golden flash/);
    assert.doesNotMatch(section.text, /SECRET-DESIGN|Retired/);
    assert.ok(result.boards[0].sections.includes(section.id));
    assert.deepEqual(result.boards[0].cards, p.boards[0].cards);
    assert.ok(result.sections.some((s) => s.text.includes('[[Combat]]')));
  }
});

test('Uploaded media, export selection and prompt are one reversible change with zero artwork calls', async (t) => {
  const { item, store, jobs, latest, current, paid, approve } = setup(t, (project) => [
    draft,
    { tool: 'writeSection', document: 'overview', title: 'Arrival', text: 'Follow the glow.' },
    { tool: 'linkAsset', asset: '@asset', subject: '@section', enabled: true },
    { tool: 'useMedia', asset: '@asset', source: '@upload1', version: null, purpose: 'candidate' },
    { tool: 'chooseVersion', asset: '@asset', version: '@version' },
    { tool: 'useMedia', asset: '@asset', source: '@upload1', version: null, purpose: 'reference' },
    { tool: 'prepareImage', asset: '@asset', prompt: 'A single amber lamp on a jetty.' },
    { tool: 'pin', board: project.rows.find((r) => r.kind === 'board').id, source: '@asset' },
  ]);
  const req = body(item, 'Ask', 'edit', [image]);
  jobs.start(item.id, req);
  await next();
  assert.equal(latest().status, 'waiting', latest().error);
  assert.deepEqual(current(), item);
  assert.ok(!existsSync(join(store.folder(item.id), 'media', digest(bytes) + '.png')));
  await approve(latest());
  assert.equal(latest().status, 'updated', latest().error);
  const plan = current().plan,
    asset = plan.assets[0];
  assert.equal(asset.selected, asset.versions[0].id);
  assert.equal(asset.reference, digest(bytes));
  assert.equal(asset.generationPrompt, 'A single amber lamp on a jetty.');
  assert.deepEqual(store.image(item.id, asset.reference), bytes);
  assert.equal(plan.boards[0].cards.at(-1).reference, asset.id);
  assert.equal(asset.sections[0], plan.sections.at(-1).id);
  assert.equal(paid.length, 0);
  jobs.control(item.id, latest().id, 'restore', { revision: current().revision, applied: latest().applied });
  await next();
  assert.deepEqual(current().plan, item.plan);
});

test('an explicit grant prioritises a named board in a large project without pretending to include missing cards', () => {
  const p = design(),
    board = p.boards[0];
  p.sections = Array.from({ length: 170 }, (_, i) => ({
    id: uid(),
    title: 'Chapter ' + i,
    text: '資料甲'.repeat(650),
  }));
  board.cards = Array.from({ length: 20 }, (_, i) => makeCard('Rule ' + i, 'Watch lantern ' + i, i * 10));
  delete p.humanOnly;
  const prompt = 'Collect board "Perfect guard" into Game Bible "Combat"';
  const project = projectContext(p, prompt, null, null, 'edit');
  assert.ok(project.truncated);
  assert.equal(project.rows.filter((r) => r.board === board.id).length, 20);
  assert.ok(Buffer.byteLength(JSON.stringify(project)) < 100000);
  assert.equal(localPlan({ prompt, context: { project } }).decision, 'project');
  project.rows = project.rows.filter((r) => r.id !== board.cards[0].id);
  assert.equal(localPlan({ prompt, context: { project } }).decision, 'clarify');
});
test('asset candidate links require matching formats, reviewed IDs and shareable data', () => {
  const p = design();
  const v = {
    id: uid(),
    name: 'Shared',
    blob: digest(bytes),
    source: 'manual',
    format: 'png',
    credit: 'Studio',
    created: 1,
    prompt: 'not in context',
  };
  const a = {
    id: uid(),
    kind: 'sprite',
    name: 'Lantern',
    versions: [v],
    selected: v.id,
    brief: 'Notice me',
    sections: [],
    scenes: [],
  };
  p.assets = [a];
  const scope = projectContext(p, 'Lantern', null, null, 'edit');
  const reuse = { tool: 'useMedia', asset: '@asset', source: a.id, version: v.id, purpose: 'candidate' };
  const updated = proposeProject(p, scope, [
    draft,
    reuse,
    { tool: 'chooseVersion', asset: '@asset', version: '@version' },
  ]).plan;
  assert.equal(updated.assets[1].versions[0].credit, 'Studio');
  assert.notEqual(updated.assets[1].selected, v.id);
  assert.throws(() => proposeProject(p, scope, [{ ...draft, kind: 'model' }, reuse]));
  assert.throws(() => proposeProject(p, scope, [draft, { ...reuse, version: uid() }]));
  assert.throws(() => proposeProject(p, scope, [draft, { ...reuse, source: '@upload1', version: null }]));
  const hidden = { ...p, humanOnly: [a.id] };
  assert.throws(() => proposeProject(hidden, scope, [draft, reuse]));
  const other = structuredClone(p);
  other.boards[0].cards[2].image = v.blob;
  assert.throws(() => proposeProject(other, scope, [draft, reuse]));
  assert.doesNotMatch(JSON.stringify(projectContext(other, 'Lantern', null, null, 'edit')), new RegExp(v.id));
});
test('switching from expanded access back to Smart isolates Claude history', (t) => {
  const { store, item } = setup(t);
  const job = { project: item.id, thread: uid(), context: { project: { access: 'edit' } } };
  const first = claudeSession(store, job, true);
  first.confirm(first.id);
  const shared = claudeSession(store, { ...job, context: { project: { access: 'read' } } }, true);
  assert.ok(shared.resume);
  const smart = claudeSession(store, { ...job, context: { project: {} } }, true);
  assert.ok(!smart.resume);
  assert.notEqual(smart.id, first.id);
});

test('offline asset commands target named versions without a selection or paid artwork', () => {
  const p = design(),
    blob = digest(bytes);
  const version = {
    id: uid(),
    source: 'manual',
    name: 'Lantern',
    format: 'png',
    created: 1,
    credit: '',
    prompt: '',
    blob,
  };
  p.assets = [
    {
      id: uid(),
      name: 'Gate lamp',
      kind: 'image',
      brief: 'Old',
      scenes: [],
      sections: [],
      selected: null,
      versions: [version],
    },
  ];
  for (const [prompt, tool] of [
    ['Update asset brief "Gate lamp": A warm beacon', 'edit'],
    ['Rename asset "Gate lamp" to "Jetty light"', 'edit'],
    ['Prepare image for "Gate lamp": A copper light', 'prepareImage'],
    ['Select version 1 of asset "Gate lamp"', 'chooseVersion'],
    ['Resize asset "Gate lamp" v1 to 64x36', 'editMedia'],
    ['調整素材「Gate lamp」版本 1 為 64×36', 'editMedia'],
  ]) {
    const project = projectContext(p, prompt, undefined, undefined, 'edit');
    const result = localPlan({ prompt, context: { project } });
    assert.equal(result.operations?.[0]?.tool, tool, prompt);
    projectAnswer.parse(result);
    if (tool !== 'editMedia') proposeProject(p, project, result.operations);
  }
});
test('A replaced attachment cannot enter an approved asset', async (t) => {
  const { item, store, jobs, latest, current, approve } = setup(t, [
    draft,
    { tool: 'useMedia', asset: '@asset', source: '@upload1', version: null, purpose: 'candidate' },
  ]);
  const req = body(item, 'Plan', 'edit', [image]);
  jobs.start(item.id, req);
  await next();
  writeFileSync(join(store.folder(item.id), 'work', req.id, 'attachment-0'), 'other');
  await assert.rejects(approve(latest()), /attachment changed/);
  assert.deepEqual(current(), item);
});
test('local candidate edits protect alpha, scope, original selection and unknown types', async (t) => {
  const ops = [];
  const { store, item, current, jobs, latest, paid } = setup(t, ops);
  const png = PNG.sync.write({ width: 2, height: 1, data: Buffer.from([1, 2, 3, 28, 11, 12, 13, 99]) });
  const version = {
    id: uid(),
    source: 'manual',
    name: 'Beacon',
    format: 'png',
    created: 1,
    credit: 'Keep author',
    prompt: '',
    blob: store.putImage(item.id, png).blob,
  };
  const asset = {
    id: uid(),
    name: 'Guard lamp',
    kind: 'sprite',
    brief: 'test',
    scenes: [],
    sections: [],
    versions: [version],
    selected: version.id,
  };
  const saved = store.save(item.id, item.revision, { ...item.plan, assets: [asset] });
  const edit = (change) => ({ tool: 'editMedia', asset: asset.id, version: version.id, change });
  ops.push(
    edit({ kind: 'mirror', axis: 'horizontal' }),
    edit({ kind: 'tint', color: '#ffc000', percent: 100 }),
  );
  jobs.start(item.id, body(saved, 'Auto', 'edit'));
  await next();
  assert.equal(latest().status, 'updated', latest().error);
  const result = current().plan.assets[0];
  assert.equal(result.selected, version.id);
  const pixels = (i) => [...PNG.sync.read(store.image(item.id, result.versions[i].blob)).data];
  assert.deepEqual(pixels(1), [11, 12, 13, 99, 1, 2, 3, 28]);
  assert.deepEqual(pixels(2), [255, 192, 0, 28, 255, 192, 0, 99]);
  assert.equal(paid.length, 0);
  for (const bad of [
    edit({ kind: 'volume', percent: 35 }),
    edit({ kind: 'crop', x: 0, y: 0, width: 10, height: 12 }),
    { ...ops[0], version: uid() },
  ]) {
    ops.splice(0, ops.length, bad);
    jobs.start(item.id, body(current(), 'Auto', 'edit'));
    await next();
    assert.equal(latest().status, 'blocked');
    assert.deepEqual(current().plan.assets[0], result);
  }
});
