import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentPlan, setHumanOnly } from '../projects/audience.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { retainLinks } from '../projects/design.mjs';
import { createStore } from '../projects/store.mjs';
import { sources } from '../projects/project-context.mjs';
import { linkReference, referenceIndex } from '../projects/workspace-references.mjs';

function scene() {
  const draft = emptyPlan('Lantern procession');
  const section = id(),
    asset = id(),
    card = id(),
    board = draft.boards[0].id;
  draft.sections = [{ id: section, title: 'Lighting cue', text: 'Use a warm lantern.' }];
  draft.assets = [
    {
      id: asset,
      name: 'Lamp sprite',
      brief: 'Brass lantern',
      kind: 'sprite',
      versions: [],
      sections: [],
      scenes: [],
      selected: null,
    },
  ];
  draft.boards[0].cards = [
    {
      id: card,
      title: 'Night market',
      text: 'Preserve this draft.',
      image: null,
      color: 'ink',
      x: 128,
      y: 96,
    },
  ];
  return { plan: planSchema.parse(draft), card, asset, board, section };
}

test('manual dependencies, primary artwork, unrelated tasks and storyboard links retain their own editors', () => {
  const { plan, card, section, asset } = scene();
  const custom = linkReference(plan, card, section).plan;
  custom.intelligence.dependencies[0].reason = 'Use this cue for the exit.';
  custom.intelligence.dependencies.push({ subject: section, depends: id(), reason: '' });
  custom.sections[0].object = { kind: 'custom', properties: [], asset };
  const links = referenceIndex(custom);
  assert.equal(links.get(section).size, 2);
  assert.equal(links.get(section).get(card), 'source');
  assert.equal(links.get(section).get(asset), 'source');
  assert.throws(() => linkReference(custom, card, section, undefined, true), /missing/);
  assert.throws(() => linkReference(custom, asset, section, undefined, true), /missing/);
  custom.intelligence.dependencies = [];
  custom.storyboard = [{ section, card, scene: id() }];
  assert.equal(linkReference(custom, section, card).plan, custom);
});

test('a live pin preserves its source and position, reuses an existing board pin and supports intentional repeats', () => {
  const { plan, section, asset, board } = scene();
  const p = linkReference(plan, section, board, { x: 12, y: 24 });
  assert.equal(p.state, 'pin');
  assert.equal(plan.boards[0].cards.length, 1);
  assert.equal(p.plan.sections, plan.sections);
  const pin = p.plan.boards[0].cards.at(-1);
  assert.equal(pin.reference, section);
  assert.deepEqual([pin.x, pin.y, pin.title, pin.text], [12, 24, '', '']);
  assert.equal(referenceIndex(p.plan).get(pin.id).get(section), 'pin');
  assert.equal(linkReference(p.plan, pin.id, section).plan, p.plan);
  assert.throws(() => linkReference(p.plan, section, pin.id, undefined, true));
  const same = linkReference(p.plan, section, board);
  assert.equal(same.plan, p.plan);
  assert.equal(same.pin, pin.id);
  const repeat = linkReference(p.plan, section, board, { x: 40, y: 50 });
  assert.notEqual(repeat.pin, pin.id);
  const timeline = { ...plan, boards: [{ ...plan.boards[0], kind: 'timeline' }] };
  const a = linkReference(timeline, asset, board);
  assert.equal(a.plan.boards[0].cards.at(-1).timing.lane, 1);
  assert.ok(planSchema.safeParse(a.plan).success);
});

test('cross-workspace links update Impact in both drag directions, retain card text and round-trip in backups', (t) => {
  const { plan, section, card, asset } = scene();
  let next = linkReference(plan, card, section).plan;
  next = linkReference(next, asset, card).plan;
  next = linkReference(next, section, asset).plan;
  assert.equal(linkReference(next, section, card).plan, next);
  assert.equal(linkReference(next, asset, section).plan, next);
  assert.deepEqual(next.assets[0].sections, [section]);
  assert.equal(next.boards, plan.boards);
  assert.deepEqual(next.intelligence.dependencies, [
    { subject: card, depends: section, reason: '' },
    { subject: card, depends: asset, reason: '' },
  ]);
  assert.deepEqual(new Set(sources(next).find((r) => r.id === card).depends), new Set([section, asset]));
  const path = mkdtempSync(join(tmpdir(), 'studio-links-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const store = createStore(path);
  const item = store.make(next);
  const copy = store.copy(store.backup(item.id, item.plan)).plan;
  assert.equal(referenceIndex(copy).get(asset).get(card), 'dependency');
  assert.equal(referenceIndex(copy).get(section).get(asset), 'asset');
  const removed = linkReference(
    linkReference(copy, card, section, undefined, true).plan,
    asset,
    section,
    undefined,
    true,
  ).plan;
  assert.equal(removed.intelligence.dependencies.length, 1);
  assert.deepEqual(removed.assets[0].sections, []);
  assert.deepEqual(removed.boards[0].cards, plan.boards[0].cards);
});

test('Human only sources remain private through links, pins, deletion and generated context', () => {
  const { plan, section, asset, board, card } = scene();
  const hidden = setHumanOnly(plan, section, true);
  let next = linkReference(hidden, asset, section).plan;
  next = linkReference(next, card, section).plan;
  const pinned = linkReference(next, section, board);
  const visible = agentPlan(pinned.plan);
  assert.equal(visible.sections.length, 0);
  assert.deepEqual(visible.intelligence.dependencies, []);
  assert.deepEqual(visible.assets[0].sections, []);
  assert.equal(visible.boards[0].cards.length, 1);
  assert.doesNotMatch(JSON.stringify(sources(visible)), /Lighting cue|warm lantern/);
  const deleted = retainLinks({ ...pinned.plan, sections: [] }, pinned.plan);
  assert.doesNotMatch(JSON.stringify(agentPlan(deleted)), /Lighting cue|warm lantern/);
});

test('missing sources, unsupported targets, stale removals and bounds cannot mutate the plan', () => {
  const { plan, section, board, asset, card } = scene();
  const before = structuredClone(plan);
  for (const [from, to] of [
    [section, id()],
    [section, section],
    [board, card],
    [card, id()],
    [asset, id()],
  ])
    assert.throws(() => linkReference(plan, from, to), /missing/);
  assert.throws(() => linkReference(plan, section, asset, undefined, true), /missing/);
  assert.throws(() => linkReference(plan, section, board, { x: 100001, y: 0 }), /bounds/);
  assert.deepEqual(plan, before);
});
