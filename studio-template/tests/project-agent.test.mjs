import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID as uid } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { createStore } from '../projects/store.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { focusedIds, sources, projectContext } from '../projects/project-context.mjs';
import { selectedText, selectionContext } from '../projects/selection.mjs';
import { projectAnswer, proposeProject } from '../projects/project-tools.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { implementationRows, briefText } from '../projects/brief.mjs';
import { defaultEngine } from '../projects/design.mjs';
import { projectOutputSchema } from '../projects/codex.mjs';
import { soundView } from '../projects/sounds.mjs';

test('a new project never inherits sample UI, event cues or sound actions from an unconnected game', () => {
  const plan = emptyPlan('Blank game');
  const before = structuredClone(plan);
  const target = { kind: 'sound', id: 'talk' };
  const ctx = projectContext(plan, 'Suggest an effect for combat');
  assert.equal(sources(plan).filter((row) => row.kind === 'sound' || row.kind === 'hud').length, 0);
  assert.equal(selectionContext(plan, target), undefined);
  assert.doesNotMatch(
    JSON.stringify(ctx),
    /Keeper greeting|At the teahouse|Lantern ignition|Offering a wish|Crossing at dusk/,
  );
  assert.throws(
    () => proposeProject(plan, ctx, [{ tool: 'sound', event: 'talk', gain: 70, pitch: 0, delay: 0 }]),
    /Choose a sound/,
  );
  const game = soundView(plan, { sound: true });
  assert.equal(sources(game).filter((row) => row.kind === 'sound').length, 7);
  assert.equal(selectionContext(game, target).title, 'Keeper greeting');
  assert.equal(soundView(game, undefined), game);
  assert.equal(soundView(plan, { sound: false }), plan);
  assert.deepEqual(plan, before);
});

test('a highlighted HUD screen cannot pull the sound with the same key into a brief or vice versa', () => {
  const p = soundView(emptyPlan('Separate sources'), { sound: true });
  p.hud = { draft: JSON.parse(readFileSync(new URL('../../examples/hotaru-ui/ui.json', import.meta.url))) };
  const hud = { kind: 'hud', screen: 'wish', layer: 'objective' };
  const sound = { kind: 'sound', id: 'wish' };
  p.tasks = [hud, sound].map((target) => ({
    id: uid(),
    title: target.kind,
    target,
    status: 'queued',
    note: '',
    criteria: '',
  }));
  const items = sources(p);
  assert.equal(new Set(items.map((r) => r.id)).size, items.length);
  for (const target of [hud, sound]) {
    const selected = focusedIds(target);
    const matches = items.filter((r) => selected.includes(r.id));
    assert.deepEqual(
      matches.map((r) => r.kind),
      [target.kind],
    );
    assert.deepEqual(matches[0].related, [p.tasks.find((t) => t.target === target).id]);
    assert.deepEqual(projectContext(p, 'wish', target).selected, selected);
  }
});

const prompt = 'I want to add a new scene after the player walks into the temple.';
function scene(title, kind, x) {
  return {
    id: uid(),
    title,
    kind,
    x,
    y: 0,
    action: 'Look around',
    intent: '',
    outcome: '',
    grants: '',
    image: null,
  };
}
function seed() {
  const plan = emptyPlan('Mountain road');
  const start = scene('Bridge', 'explore', 0),
    end = scene('鳥居許願', 'ending', 330);
  start.grants = '火';
  plan.start = start.id;
  plan.scenes = [start, end];
  plan.links = [
    { id: uid(), from: start.id, to: end.id, label: 'Light the lantern', both: false, requires: '火' },
  ];
  plan.sections = [{ id: uid(), title: 'Combat', text: 'Only for later.' }];
  return plan;
}
function setup(t, run) {
  const root = mkdtempSync(join(tmpdir(), 'studio-planner-'));
  const store = createStore(root);
  const item = store.make(seed());
  const plan = item.plan,
    target = { kind: 'board', id: plan.boards[0].id };
  const scope = selectionContext(plan, target);
  const reviewed = JSON.stringify(
    selectedText(plan, undefined, undefined, false, null, scope, { prompt, target }),
  );
  let count = 0;
  const jobs = createJobs(
    store,
    { status: () => ({}) },
    {
      agent: {
        id: 'codex',
        run: async (input) => {
          count++;
          if (!run) throw Error('No model authorised');
          return run(input);
        },
      },
    },
  );
  t.after(() => {
    jobs.dispose();
    rmSync(root, { recursive: true, force: true });
  });
  const body = {
    id: uid(),
    revision: item.revision,
    agent: run ? 'codex' : 'local',
    mode: 'Plan',
    consent: true,
    edit: false,
    prompt,
    images: [],
    projectScope: true,
    target,
    textOnly: true,
    reviewed,
  };
  async function latest() {
    for (let i = 0; i < 100 && jobs.active.has(item.id); i++) await setImmediate();
    assert.ok(!jobs.active.has(item.id));
    return jobs.projectJobs(item.id).at(-1);
  }
  return {
    jobs,
    body,
    item,
    count: () => count,
    store,
    start: () => jobs.start(item.id, body),
    latest,
    get: () => store.get(item.id),
    act: (action, fields = {}) =>
      jobs.control(item.id, body.id, action, { revision: store.get(item.id).revision, ...fields }),
  };
}

test('one natural language request from Canvas adds a playable ending, linked notes and dependencies in one revision', async (t) => {
  const s = setup(t);
  s.start();
  const pending = await s.latest();
  assert.equal(pending.status, 'waiting', pending.error);
  assert.deepEqual(s.get(), s.item);
  assert.equal(s.count(), 0);
  assert.throws(() => s.act('approve', { planHash: 'other' }));
  s.act('approve', { planHash: pending.planHash });
  const result = await s.latest();
  assert.equal(result.status, 'updated', result.error);
  const { plan } = s.get();
  assert.equal(plan.scenes.length, 3);
  const [origin, shrine, room] = plan.scenes;
  assert.equal(shrine.kind, 'story');
  assert.equal(room.kind, 'ending');
  assert.equal(plan.links.at(-1).from, shrine.id);
  assert.equal(plan.links.at(-1).to, room.id);
  assert.equal(plan.links[0].requires, origin.grants);
  const board = plan.boards[0],
    entry = plan.storyboard[0];
  assert.equal(entry.scene, room.id);
  assert.equal(entry.section, plan.sections[1].id);
  assert.ok(board.sections.includes(entry.section));
  assert.equal(board.edges[0].to, entry.card);
  assert.equal(plan.assets[0].scenes[0], room.id);
  assert.equal(plan.assets[0].selected, null);
  assert.equal(plan.tasks[0].target.id, room.id);
  assert.deepEqual(s.store.get(s.item.id, true), s.item);
  assert.throws(() => s.act('approve', { planHash: pending.planHash }));
  s.store.save(s.item.id, s.get().revision, { ...plan, pitch: 'New unrelated edits' });
  s.act('restore', { applied: result.applied });
  assert.equal((await s.latest()).status, 'restored');
  assert.deepEqual(s.get().plan, { ...s.item.plan, pitch: 'New unrelated edits' });
});
test('Auto uses the same validated operation and protects later edits to the graph', async (t) => {
  const s = setup(t, localPlan);
  s.body.mode = 'Auto';
  s.start();
  const result = await s.latest();
  assert.equal(result.status, 'updated', result.error);
  assert.equal(s.count(), 1);
  const current = s.get();
  current.plan.scenes[0].title = 'Later work';
  const changed = s.store.save(current.id, current.revision, current.plan);
  s.act('restore', { applied: result.applied });
  assert.equal((await s.latest()).status, 'updated');
  assert.deepEqual(s.get(), changed);
});
test('proposals fail closed on stale context, approval, extra fields or invalid references', async (t) => {
  const s = setup(t, localPlan);
  const original = s.body.reviewed;
  s.body.reviewed = '{}';
  assert.throws(s.start);
  assert.equal(s.count(), 0);
  s.body.reviewed = original;
  s.start();
  const pending = await s.latest();
  const newer = s.store.save(s.item.id, s.item.revision, { ...s.item.plan, scope: 'new choices' });
  assert.throws(() => s.act('approve', { planHash: pending.planHash }));
  assert.deepEqual(s.get(), newer);
  const plan = seed(),
    ctx = projectContext(plan, prompt);
  assert.ok(!JSON.stringify(ctx).includes('Only for later.'));
  const ops = localPlan({ prompt, context: { project: ctx } }).operations;
  for (const bad of [
    [{ ...ops[0], path: '/extra' }],
    [{ ...ops[0], anchor: uid() }],
    [{ tool: 'remove', subject: plan.start }],
    [...ops, { tool: 'route', from: '@new', to: plan.start, label: 'bad', requires: '' }],
    [...ops, { tool: 'edit', subject: plan.start, field: 'brief', append: false, value: 'wrong' }],
  ]) {
    const snap = structuredClone(plan);
    assert.throws(() => proposeProject(plan, ctx, bad));
    assert.deepEqual(plan, snap);
  }
  assert.throws(() =>
    projectAnswer.parse({ decision: 'project', operations: ops, reply: 'Okay', checks: [], shell: 'exec' }),
  );
  assert.ok(!JSON.stringify(projectOutputSchema()).includes('"oneOf"'));
});
test('insert before an ending preserves gates and no choice is silently stolen', () => {
  const p = seed();
  const ctx = projectContext(p, prompt);
  const [op] = localPlan({ prompt, context: { project: ctx } }).operations;
  const before = proposeProject(p, ctx, [{ ...op, position: 'before' }]).plan;
  assert.equal(before.links[0].requires, '火');
  assert.equal(before.links[0].to, before.scenes[2].id);
  assert.equal(before.links[1].to, p.scenes[1].id);
  const more = scene('Other', 'ending', 446);
  p.scenes.push(more);
  p.links.push({ ...p.links[0], id: uid(), to: more.id });
  assert.throws(() => proposeProject(p, ctx, [{ ...op, anchor: p.start }]), /junction/);
  const branch = proposeProject(p, ctx, [{ ...op, anchor: p.start, position: 'branch' }]).plan;
  assert.deepEqual(branch.links.slice(0, 2), p.links);
  assert.equal(branch.links.length, 3);
});
test('implementation handoff contains only explicitly selected routes, conditions and game file locations', () => {
  const p = seed();
  const asset = uid(),
    version = uid();
  p.assets = [
    {
      id: asset,
      name: 'Shield',
      kind: 'model',
      brief: 'A light shield',
      scenes: [p.start],
      sections: [],
      versions: [{ id: version, format: 'glb', prompt: 'Unpublished sketch prompt' }],
      selected: version,
    },
  ];
  const rows = sources(p);
  const engine = defaultEngine('unity');
  const draft = (ids, engine) =>
    briefText({
      purpose: 'implementation',
      language: 'en',
      goal: 'Implement guard',
      criteria: 'Can block once',
      passage: '',
      engine,
      selected: implementationRows(
        p,
        rows.filter((r) => ids.includes(r.id)),
        engine,
      ),
    });
  const single = draft([p.start, asset]);
  assert.doesNotMatch(
    single,
    /Light the lantern|鳥居許願|Target game file|Unpublished sketch prompt|Only for later/,
  );
  const connected = draft([p.start, p.scenes[1].id, asset], engine);
  assert.match(connected, /→ 鳥居許願 · Light the lantern \[火\]/);
  assert.ok(connected.includes('Assets/Models/studio-Shield-' + asset.slice(0, 8) + '.fbx'));
  assert.doesNotMatch(connected, /Only for later|Unpublished sketch prompt/);
  assert.equal(draft([p.start, asset]), single);
});

test('removal requires Plan approval in Auto and protects reference art without candidates', async (t) => {
  const p = seed();
  const subject = uid();
  p.assets = [
    {
      id: subject,
      name: 'Study',
      kind: 'image',
      brief: 'Concept',
      reference: '1'.repeat(64),
      scenes: [],
      sections: [],
      versions: [],
      selected: null,
    },
  ];
  assert.throws(() => proposeProject(p, projectContext(p, 'Study'), [{ tool: 'remove', subject }]), /media/);
  const s = setup(t, ({ context }) => ({
    decision: 'project',
    reply: 'Remove the empty section',
    checks: [],
    operations: [{ tool: 'remove', subject: context.project.rows.find((r) => r.kind === 'section').id }],
  }));
  s.body.mode = 'Auto';
  s.start();
  const review = await s.latest();
  assert.equal(review.status, 'waiting');
  assert.deepEqual(s.get(), s.item);
  s.act('approve', { planHash: review.planHash });
  const result = await s.latest();
  assert.equal(result.status, 'updated');
  assert.equal(s.get().plan.sections.length, 0);
  s.act('restore', { applied: result.applied });
  assert.equal((await s.latest()).status, 'restored');
  assert.deepEqual(s.get().plan, s.item.plan);
});

test('structured tools update plain fields and drafts, leaving prior rich text and playing settings alone', () => {
  const p = soundView(seed(), { sound: true });
  p.sections[0].rich = true;
  p.sections[0].text = '<strong>Shield</strong>';
  const context = projectContext(p, 'Battle');
  const next = proposeProject(p, context, [
    { tool: 'edit', subject: p.sections[0].id, field: 'text', append: true, value: '<custom>' },
    { tool: 'rule', when: 'Shield raised', then: 'Step to the side.' },
    { tool: 'asset', kind: 'model', title: 'Shield', brief: 'Low poly', scene: p.start },
    { tool: 'sound', event: 'light', gain: 22, pitch: 5, delay: 40 },
  ]).plan;
  assert.equal(next.sections[0].text, '<strong>Shield</strong><br>&lt;custom&gt;');
  assert.equal(next.sounds.draft.events.light.gain, 22);
  assert.equal(next.sounds.applied, undefined);
  assert.equal(next.assets[0].versions.length, 0);
  assert.equal(next.rules[0].when, 'Shield raised');
  assert.throws(() =>
    planSchema.parse({ ...next, storyboard: [{ section: uid(), card: uid(), scene: uid() }] }),
  );
});
test('local commands distinguish the requested item, quoted names, and questions in both languages', () => {
  const p = seed();
  const ask = (prompt) => localPlan({ prompt, context: { project: projectContext(p, prompt) } });
  for (const q of [
    'Add a task to review the temple scene.',
    'Add a task “Review the temple scene”',
    '新增任務「檢查神殿場景」',
  ]) {
    const { operations } = ask(q);
    assert.deepEqual(
      operations.map((o) => o.tool),
      ['task'],
    );
  }
  assert.equal(ask('Add a task to review the temple scene.').operations[0].subject, p.scenes[1].id);
  assert.equal(ask('Create a 3D model “Inner gate” for the temple scene').operations[0].tool, 'asset');
  assert.equal(ask('Create a Game Bible section “Scene planning”').operations[0].tool, 'section');
  for (const [q, label, position] of [
    ['Add a scene after “鳥居許願” called “Inner garden”', 'Inner garden', 'after'],
    ['在「鳥居許願」前新增「內庭」場景', '內庭', 'before'],
    ['Add a scene named Bridge Garden before the temple', 'Bridge Garden', 'before'],
    ['Add a scene “Bridge crossing” after “鳥居許願”', 'Bridge crossing', 'after'],
  ]) {
    const op = ask(q).operations[0];
    assert.equal(op.anchor, p.scenes[1].id);
    assert.equal(op.title, label);
    assert.equal(op.position, position);
  }
  for (const q of [
    'Can I add a new scene after the temple?',
    'Do not add a scene after the temple.',
    '能新增場景嗎？',
    'I like the new scene.',
  ])
    assert.equal(ask(q).decision, 'clarify');
});

test('offline input does not guess at ambiguously named temples and recognises the Traditional Chinese example', () => {
  const p = seed();
  const ask = (prompt) => localPlan({ prompt, context: { project: projectContext(p, prompt) } });
  assert.equal(ask('在玩家走進神殿後加入一個新場景。').decision, 'project');
  assert.equal(ask('在神殿後加一幕').decision, 'project');
  p.scenes.push(scene('Second temple', 'explore', 500));
  assert.equal(ask(prompt).decision, 'clarify');
  assert.equal(ask('List scripts').decision, 'clarify');
});

test('a read-only project check cannot become an Auto edit even if the provider suggests tools', async (t) => {
  const s = setup(t, () => ({
    decision: 'project',
    reply: 'Oops',
    checks: [],
    operations: [{ tool: 'section', title: 'Unexpected edit', text: 'No' }],
  }));
  const { target } = s.body,
    plan = s.item.plan;
  s.body.mode = 'Auto';
  s.body.prompt = 'Check project';
  s.body.reviewed = JSON.stringify(
    selectedText(plan, null, null, false, null, selectionContext(plan, target), {
      prompt: s.body.prompt,
      target,
    }),
  );
  s.start();
  const job = await s.latest();
  assert.equal(job.status, 'blocked');
  assert.equal(job.error, 'A design check is read-only.');
  assert.deepEqual(s.get(), s.item);
});
test('decisions and world objects replay without changing time or IDs. New conflicts are visible before approval', async (t) => {
  const s = setup(t, ({ context }) => {
    const scene = context.project.rows.find((x) => x.kind === 'scene').id;
    return {
      decision: 'project',
      reply: 'Test exclusion',
      checks: [],
      operations: [
        {
          tool: 'decision',
          title: 'Avoid machines',
          policy: 'avoid',
          terms: 'scanner',
          scene,
          section: null,
          rule: null,
          reason: 'Keep it quiet.',
        },
        {
          tool: 'place',
          title: 'Scanner',
          kind: 'prop',
          x: 4,
          y: 5,
          asset: null,
          rule: null,
          scene,
          note: '',
          required: false,
        },
      ],
    };
  });
  s.start();
  const r = await s.latest();
  assert.equal(r.status, 'waiting', r.error);
  assert.equal(r.proposal.alerts[0].code, 'mention');
  assert.deepEqual(s.get(), s.item);
  s.act('approve', { planHash: r.planHash });
  const done = await s.latest();
  assert.equal(done.status, 'updated', done.error);
  const next = s.get().plan;
  assert.equal(next.intelligence.decisions[0].revisions[0].date, r.created);
  assert.equal(next.scenes.find((x) => x.id === r.proposal.world).room.features[0].title, 'Scanner');
  s.act('restore', { applied: done.applied });
  assert.equal((await s.latest()).status, 'restored');
  assert.deepEqual(s.get().plan, s.item.plan);
});
