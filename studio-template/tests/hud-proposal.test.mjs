import { test } from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { randomUUID as uid } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { createJobs } from '../projects/jobs.mjs';
import { createStore } from '../projects/store.mjs';
import { selectionContext, selectedText } from '../projects/selection.mjs';
import { hudAnswer, proposalFor } from '../projects/hud-proposal.mjs';
import { hudWorkspace, hudDesign } from '../projects/hud.mjs';

const hud = hudDesign.parse(
  JSON.parse(readFileSync(new URL('../../examples/hotaru-ui/ui.json', import.meta.url))),
);
const status = { build: '7'.repeat(64), hud, hudIcons: true };
const target = { kind: 'hud', layer: 'objective', screen: 'arrival', view: 'draft', build: status.build };
const scope = selectionContext({}, target, status);
const edits = {
  theme: 'cedar',
  accent: null,
  textScale: null,
  positions: [{ id: 'objective', x: 2, y: 1, scale: 115 }],
  copy: [{ key: 'arrival', text: '取一盞燈' }],
  add: [{ x: 55, y: 0, scale: 100, style: 'seal', text: '茶', icon: 'keeper' }],
};
const answer = { decision: 'draft', edits, reply: 'Try a cedar plaque.', checks: [] };

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-ui-job-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const { id, revision, plan } = store.create('Hidden personal title');
  const connection = structuredClone(status);
  const input = [];
  const agent = {
    id: 'codex',
    run: async (body) => {
      input.push(body);
      return answer;
    },
  };
  const jobs = createJobs(store, { status: () => connection }, { agent });
  const body = {
    id: uid(),
    revision,
    agent: 'codex',
    mode: 'Plan',
    target,
    consent: true,
    prompt: 'Study this screen',
    edit: false,
    textOnly: true,
    images: [],
    reviewed: JSON.stringify(selectedText(plan, undefined, undefined, false, undefined, scope)),
  };
  const wait = async () => {
    for (let i = 0; i < 50 && jobs.active.has(id); i++) await setImmediate();
    assert.equal(jobs.active.size, 0);
    return jobs.projectJobs(id).at(-1);
  };
  const start = () => jobs.start(id, body);
  const act = (key, action, args) =>
    jobs.control(id, key, action, { revision: store.get(id).revision, ...args });
  return { input, connection, body, start, wait, act, store, id };
}
test('new catalog membership and sprite layers round trip without duplicating a screen', () => {
  const a = { name: 'Teahouse', id: uid(), screens: ['keeper', 'arrival'] };
  const draft = proposalFor(hud, scope, edits);
  assert.deepEqual(hudWorkspace.parse({ draft, catalogs: [a] }), { draft, catalogs: [a] });
  assert.throws(() => hudWorkspace.parse({ draft, catalogs: [a, { ...a, id: uid() }] }));
  assert.throws(() => hudWorkspace.parse({ draft, catalogs: [{ ...a, name: '  ' }] }));
  assert.throws(() => hudWorkspace.parse({ draft, catalogs: [{ ...a, screens: ['invented'] }] }));
  assert.deepEqual(draft.widgets.objective, hud.widgets.objective);
  assert.ok(draft.placements.some((row) => row.screen === 'arrival' && row.scale === 115));
  assert.equal(draft.copy.arrival, '取一盞燈');
  assert.equal(draft.copy.crossing, hud.copy.crossing);
  assert.equal(draft.labels.at(-1).icon, 'keeper');
});
test('a UI suggestion cannot replace unrelated text, hidden game states, scripts, paths or assets', () => {
  const invalid = [
    (e) => (e.positions[0].id = 'dialogue'),
    (e) => (e.positions[0].id = '__proto__'),
    (e) => (e.positions[0].x = 101),
    (e) => e.positions.push(e.positions[0]),
    (e) => (e.add[0].css = 'style'),
    (e) => (e.add[0].icon = '../art.png'),
    (e) => (e.copy[0].key = 'keeperLine'),
    (e) => (e.copy[0].key = 'constructor'),
    (e) => (e.copy[0].text = 'x'.repeat(47)),
    (e) => (e.copy[0].text = ' '),
    (e) => e.copy.push(e.copy[0]),
    (e) => (e.add[0].text = '\x00hidden'),
    (e) => (e.add[0].url = 'https://example.invalid'),
    (e) => (e.accent = 'custom'),
    (e) => (e.theme = '__proto__'),
  ];
  for (const bad of invalid) {
    const patch = structuredClone(edits);
    bad(patch);
    assert.throws(() => proposalFor(hud, scope, patch), String(bad));
  }
  assert.throws(() => proposalFor(hud, { ...scope, icons: [] }, edits));
  assert.throws(() => hudAnswer.parse({ ...answer, command: 'open' }));
  assert.equal(scope.layers.length, 4);
  assert.ok(!JSON.stringify(scope).includes(hud.copy.keeperLine));
});
test('stale, detached and fabricated screen selections never reach an agent', (t) => {
  for (const change of [
    (r) => (r.target = { ...target, screen: 'keeper' }),
    (r) => (r.target = { ...target, layer: 'action' }),
    (r) => (r.target = { ...target, layer: uid() }),
    (r) => (r.target = { ...target, build: '9'.repeat(64) }),
    (r) => (r.target = { ...target, extra: 'untrusted' }),
    (r) => (r.edit = true),
    (r) => (r.reviewed = '{}'),
    (r) => (r.target = undefined),
  ]) {
    const s = setup(t);
    change(s.body);
    assert.throws(s.start);
    assert.equal(s.input.length, 0);
  }
});
test('Plan binds the exact screen and build, and a manual draft edit prevents undo', async (t) => {
  const s = setup(t);
  s.start();
  const job = await s.wait();
  assert.equal(job.status, 'waiting');
  assert.equal(s.store.get(s.id).plan.hud, undefined);
  assert.ok(!JSON.stringify(s.input).includes('Hidden personal title'));
  assert.throws(() => s.act(job.id, 'approve', { planHash: 'invalid' }));
  s.connection.build = '8'.repeat(64);
  assert.throws(() => s.act(job.id, 'approve', { planHash: job.planHash }));
  s.connection.build = status.build;
  s.act(job.id, 'approve', { planHash: job.planHash });
  const done = await s.wait();
  assert.equal(done.status, 'drafted', done.error);
  const saved = s.store.get(s.id);
  assert.equal(saved.plan.hud.draft.theme, 'cedar');
  assert.equal(saved.plan.hud.applied, undefined);
  saved.plan.hud.draft.copy.title = 'Hand edited';
  s.store.save(s.id, saved.revision, saved.plan);
  s.act(job.id, 'restore', { applied: done.applied });
  assert.equal((await s.wait()).status, 'drafted');
  assert.equal(s.store.get(s.id).plan.hud.draft.copy.title, 'Hand edited');
});
test('Auto changes the editable draft only and restores without touching other fields', async (t) => {
  const s = setup(t);
  s.body.mode = 'Auto';
  s.start();
  const job = await s.wait();
  assert.equal(job.status, 'drafted', job.error);
  const saved = s.store.get(s.id);
  assert.equal(saved.plan.hud.applied, undefined);
  assert.throws(s.start);
  saved.plan.pitch = 'Other work';
  s.store.save(s.id, saved.revision, saved.plan);
  s.act(job.id, 'restore', { applied: job.applied });
  assert.equal((await s.wait()).status, 'restored');
  const { plan } = s.store.get(s.id);
  assert.equal(plan.pitch, 'Other work');
  assert.deepEqual(plan.hud.draft, hud);
  assert.equal(s.input.length, 1);
});

test('project icons export as one fixed RGBA cell and never enter chat as encoded pixels', () => {
  const draft = structuredClone(hud);
  const label = {
    id: uid(),
    screen: 'arrival',
    text: 'Teapot',
    icon: { rgba: 'a'.repeat(12288) },
    iconOnly: true,
    style: 'plain',
    x: 62,
    y: 1,
    scale: 100,
  };
  draft.labels.push(label);
  assert.deepEqual(hudDesign.parse(draft), draft);
  const selected = selectionContext({ hud: { draft } }, { ...target, layer: label.id }, status);
  assert.equal(selected.layers.at(-1).icon, 'project icon');
  assert.equal(selected.layers.at(-1).iconOnly, true);
  assert.equal(JSON.stringify(selected).includes(label.icon.rgba), false);
  for (const bad of [
    null,
    undefined,
    { rgba: 'x' },
    { rgba: label.icon.rgba, url: 'art.png' },
    { rgba: '%'.repeat(12288) },
  ]) {
    assert.throws(() => hudDesign.parse({ ...draft, labels: [{ ...label, icon: bad }] }));
  }
});

test('a card selection includes only the chosen card and rejects stale or cross-board keys', () => {
  const id = uid(),
    card = uid(),
    other = uid();
  const plan = {
    boards: [
      {
        id,
        title: 'Journey',
        cards: [
          { id: card, title: 'Teahouse', text: 'UI' },
          { id: other, title: 'Draft', text: 'Unselected note' },
        ],
      },
    ],
  };
  const key = { kind: 'cards', id, cards: [card] };
  const context = selectionContext(plan, key);
  assert.equal(context.detail, 'Teahouse');
  assert.equal(context.cards.length, 1);
  assert.equal(JSON.stringify(context).includes('Unselected note'), false);
  assert.equal(selectionContext(plan, { ...key, id: uid() }), undefined);
  assert.equal(selectionContext(plan, { ...key, cards: [card, uid()] }), undefined);
});
