import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { harbourSprint } from '../projects/harbour.mjs';
import { lanternPaths } from '../projects/lantern-paths.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';
import {
  objectInfo,
  createObject,
  placeReference,
  promoteCard,
  syncStoryboard,
  checksFor,
} from '../projects/objects.mjs';
import { layoutOf } from '../projects/world.mjs';
import { retainLinks } from '../projects/design.mjs';
import { checkDesign } from '../projects/intelligence.mjs';
import { sources, projectContext } from '../projects/project-context.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { selectionContext } from '../projects/selection.mjs';
import { boardBriefIds, implementationRows } from '../projects/brief.mjs';

test('design checks adapt to a blank brief, a racing game, open play and goal-based games independently', () => {
  const blank = emptyPlan('Blank');
  assert.equal(checksFor(blank).progression, 'none');
  assert.deepEqual(
    checkDesign(blank).issues.map((i) => i.code),
    ['audience', 'question'],
  );
  blank.checks = { progression: 'story', rooms: 'off' };
  assert.ok(checkDesign(blank).issues.some((i) => i.code === 'start'));
  const { plan } = harbourSprint();
  assert.equal(plan.scenes.length, 0);
  assert.equal(plan.boards.length, 7);
  assert.deepEqual(checkDesign(plan).issues, []);
  const p = lanternPaths();
  for (const s of p.scenes) if (s.kind === 'ending') s.kind = 'explore';
  p.scenes[0].room.spawn = { x: 0, y: 0 };
  assert.equal(checksFor(p).progression, 'open');
  assert.ok(checkDesign(p).issues.some((i) => i.code === 'spawn'));
  p.checks = { progression: 'open', rooms: 'off' };
  const run = checkDesign(p);
  assert.equal(run.routes.reached.size, 6);
  assert.ok(run.issues.every((i) => !['spawn', 'ending', 'deadEnd', 'noRoute', 'trapped'].includes(i.code)));
});

test('the same design record survives backup and rename without copying values into its board instances', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-object-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const { plan, images } = harbourSprint();
  const entry = store.make(plan, images);
  const original = structuredClone(plan.boards);
  const boat = plan.sections[0];
  const board = plan.boards[0];
  boat.title = 'Pilot';
  boat.object.properties[1].value = '66';
  const saved = store.save(entry.id, entry.revision, plan);
  assert.deepEqual(saved.plan.boards, original);
  const restored = store.copy(store.backup(entry.id, plan));
  assert.notEqual(restored.id, entry.id);
  assert.deepEqual(restored.plan, plan);
  const cards = sources(restored.plan).filter((r) => r.reference === boat.id);
  assert.equal(cards.length, 4);
  for (const c of cards) assert.equal(c.title, 'Pilot');
  assert.match(
    selectionContext(plan, { kind: 'cards', id: board.id, cards: [board.cards[0].id] }).cards[0].summary,
    /Grip — 66/,
  );
  assert.ok(
    checkDesign(plan)
      .index.impact(boat.id)
      .some((r) => r.id === plan.tasks[0].id),
  );
  const invalid = structuredClone(plan);
  invalid.boards[0].cards[0].reference = uid();
  assert.throws(() => planSchema.parse(invalid));
  invalid.boards[0].cards[0].reference = boat.id;
  invalid.sections[0].object.properties.push({ name: 'GRIP', value: 'covert extra' });
  assert.throws(() => planSchema.parse(invalid));
  assert.equal(objectInfo(plan, boat.id).title, 'Pilot');
});

test('promoting a sketch preserves the card identity, arrows and media. Its references can be removed separately', () => {
  const { plan } = harbourSprint();
  const b = plan.boards[0],
    c = b.cards.at(-1),
    sky = plan.assets[0].versions[0].blob;
  c.image = sky;
  const edges = structuredClone(b.edges),
    before = { id: c.id, x: c.x, y: c.y, body: c.text };
  const record = promoteCard(plan, b, c, 'mechanic');
  assert.equal(record.text, before.body);
  assert.equal(record.media[0].blob, sky);
  assert.equal(c.reference, record.id);
  assert.deepEqual([c.id, c.x, c.y], [before.id, before.x, before.y]);
  assert.deepEqual(b.edges, edges);
  assert.throws(() => promoteCard(plan, b, c, 'item'));
  const other = plan.boards[3];
  const copy = placeReference(plan, other, record.id);
  assert.equal(copy.text, '');
  assert.ok(copy.timing.duration > 0);
  const prior = structuredClone(plan);
  plan.sections = plan.sections.filter((s) => s.id !== record.id);
  const repaired = retainLinks(plan, prior);
  assert.equal(repaired.boards[0].cards.at(-1).text, before.body);
  assert.equal(repaired.boards[0].cards.at(-1).reference, undefined);
  assert.doesNotThrow(() => planSchema.parse(repaired));
});

test('existing linked names synchronize across empty intermediate input, while divergent notes survive', () => {
  const p = lanternPaths();
  const link = p.storyboard[0];
  const sec = p.sections.find((s) => s.id === link.section);
  const card = p.boards[0].cards.find((c) => c.id === link.card);
  card.text = 'Only on Canvas';
  const prev = structuredClone(p);
  let changed = structuredClone(p);
  changed.scenes[0].title = '';
  changed = retainLinks(changed, p);
  assert.equal(changed.sections.find((s) => s.id === sec.id).title, '');
  const next = structuredClone(changed);
  next.boards[0].cards[0].title = 'Welcome';
  next.scenes[0].action = 'Ask for a map';
  const final = retainLinks(next, changed);
  assert.equal(final.scenes[0].title, 'Welcome');
  assert.equal(final.sections.find((s) => s.id === sec.id).title, 'Welcome');
  assert.equal(final.sections.find((s) => s.id === sec.id).text, sec.text);
  assert.equal(final.boards[0].cards[0].text, 'Only on Canvas');
  assert.deepEqual(p, prev);
  assert.deepEqual(syncStoryboard(p, p), p);
  const alt = structuredClone(p);
  alt.sections.find((s) => s.id === sec.id).title = 'Annotated source';
  const newTitle = structuredClone(alt);
  newTitle.scenes[0].title = 'Different name';
  assert.equal(retainLinks(newTitle, alt).sections.find((s) => s.id === sec.id).title, 'Annotated source');
});

test('a room references the same object while position, notes and requirements stay local', () => {
  const p = lanternPaths(),
    f = p.scenes[0].room.features.find((a) => a.kind === 'character');
  const s = createObject(p, {
    kind: 'character',
    title: 'Keeper',
    body: 'A familiar face',
    properties: [{ name: 'HP', value: '40' }],
  });
  f.object = s.id;
  f.title = '';
  const loc = structuredClone(f);
  s.title = 'New keeper';
  s.object.properties[0].value = '70';
  const view = layoutOf(p)[0].room.features.find((a) => a.id === f.id);
  assert.equal(view.title, 'New keeper');
  assert.equal(view.note, f.note);
  assert.equal(view.required, true);
  assert.deepEqual(f, loc);
  assert.equal(selectionContext(p, { kind: 'feature', id: f.id }).title, 'New keeper');
  assert.ok(
    checkDesign(p)
      .index.impact(s.id)
      .some((r) => r.id === f.id),
  );
  f.object = uid();
  assert.throws(() => planSchema.parse(p));
});

test('board handoff follows only selected sources and arrows with both endpoints selected', () => {
  const { plan: p } = harbourSprint(),
    b = p.boards[0];
  const toBrief = (keys) => {
    const ids = boardBriefIds(p, b, keys);
    const rows = sources(p).filter((r) => ids.includes(r.id));
    return JSON.stringify(implementationRows(p, rows));
  };
  const one = toBrief([b.cards[0].id]);
  assert.match(one, /Grip — 72/);
  assert.doesNotMatch(one, /steer|Cue linked|Turn angle|wake before looking/i);
  const pair = toBrief([b.cards[0].id, b.cards[1].id]);
  assert.match(pair, /→ Clean exit · steer/);
  assert.doesNotMatch(pair, /Cue linked|Compare orange and blue hulls/);
  const view = projectContext(p, 'Explain the board', { kind: 'board', id: b.id });
  assert.ok(view.arrows.some((r) => r.label === 'steer'));
});

test('local and structured planners update one shared object and refuse unreviewed IDs or unsupported fields', () => {
  const target = (p, b) => ({ kind: 'board', id: b.id });
  let p = emptyPlan('Trial');
  const run = (prompt, sel) => {
    const scope = projectContext(p, prompt, sel),
      op = localPlan({ prompt, context: { project: scope } });
    assert.equal(op.decision, 'project');
    return proposeProject(p, scope, op.operations).plan;
  };
  p = run('Create a vehicle object “Wave”', target(p, p.boards[0]));
  const b = p.boards[0],
    card = b.cards[0];
  p = run('設定抓地力為80', { kind: 'cards', id: b.id, cards: [card.id] });
  assert.deepEqual(p.sections[0].object.properties, [{ name: '抓地力', value: '80' }]);
  p = run('Create a system board “Curves”', target(p, b));
  p = run('Pin “Wave” to this board', target(p, p.boards[1]));
  assert.equal(p.boards[1].cards[0].reference, p.sections[0].id);
  const scope = projectContext(p, '', target(p, b));
  for (const operation of [
    { tool: 'pin', source: uid(), board: b.id },
    { tool: 'edit', subject: card.id, field: 'title', value: 'Split identity', append: false },
    { tool: 'remove', subject: p.sections[0].id },
  ])
    assert.throws(() => proposeProject(p, scope, [operation]));
  const next = proposeProject(p, scope, [
    { tool: 'board', kind: 'custom', title: 'Balance' },
    { tool: 'object', kind: 'enemy', board: '@board', asset: null, title: 'Rival', text: 'Wait at buoy 2' },
    { tool: 'property', object: '@object', name: 'HP', value: '45' },
  ]);
  assert.equal(next.plan.boards.at(-1).cards[0].reference, next.plan.sections.at(-1).id);
  assert.equal(next.plan.sections.at(-1).object.properties[0].value, '45');
});

test('the agent can connect and retime real board cards without creating scenes or claiming a dependency', () => {
  const { plan } = harbourSprint(),
    b = plan.boards[3];
  const request = (prompt, card) => {
    const ctx = projectContext(
      plan,
      prompt,
      card ? { kind: 'cards', id: b.id, cards: [card.id] } : { kind: 'board', id: b.id },
    );
    const answer = localPlan({ prompt, context: { project: ctx } });
    assert.equal(answer.decision, 'project');
    return proposeProject(plan, ctx, answer.operations).plan;
  };
  const connected = request('Connect “Clean exit” to “Wake boost” with label “release”');
  assert.equal(connected.boards[3].edges.at(-1).label, 'release');
  assert.deepEqual(connected.intelligence.dependencies, plan.intelligence.dependencies);
  const changed = request('Schedule this card at 160 ms for 980 ms on lane 2', b.cards[0]);
  assert.deepEqual(changed.boards[3].cards[0].timing, { lane: 2, start: 160, duration: 980 });
  assert.equal(changed.scenes.length, 0);
  assert.throws(() => request('Schedule this card at 50 ms for 300 ms on lane 4', b.cards[1]));
  const ctx = projectContext(plan, '', { kind: 'board', id: b.id });
  assert.throws(() =>
    proposeProject(plan, ctx, [
      { tool: 'wire', from: b.cards[0].id, to: plan.boards[1].cards[0].id, label: 'cross' },
    ]),
  );
});
