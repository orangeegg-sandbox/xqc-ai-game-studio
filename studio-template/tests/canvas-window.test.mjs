import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import {
  boardWindow,
  inWindow,
  keepCardInView,
  dragPositions,
  placeCards,
} from '../projects/canvas-window.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { mergePlans } from '../projects/shared-plan.mjs';

test('narrowing the board keeps the selected card readable without undoing a manual pan', () => {
  const wide = { w: 1200, h: 720 },
    dock = { w: 600, h: 480 };
  const card = { x: 670, y: 380, w: 260, h: 185 };
  assert.deepEqual(keepCardInView(wide, dock, card), { x: -346, y: -149 });
  assert.deepEqual(keepCardInView(wide, { w: 240, h: 250 }, card), { x: -604, y: -284 });
  assert.equal(keepCardInView(wide, dock, { ...card, x: 60, y: 70 }), undefined);
  assert.equal(keepCardInView(wide, dock, { ...card, x: 1250 }), undefined);
  assert.equal(keepCardInView(wide, dock, { ...card, y: -150 }), undefined);
  assert.equal(keepCardInView(wide, wide, card), undefined);
});

test('the canvas includes intersecting cards and routes across zoom levels and negative coordinates', () => {
  for (const scale of [0.35, 0.5, 0.94, 1, 1.6]) {
    const area = boardWindow({ x: 120, y: 84 }, scale, { w: 800, h: 480 });
    assert.ok(inWindow(area, 0, 0, 200, 160));
    assert.ok(inWindow(area, area.left - 240, area.top - 100, 256, 106));
    assert.ok(!inWindow(area, area.right + 2, 100, 80, 88));
    assert.ok(!inWindow(area, area.left - 124, area.top - 202, 123, 210));
    assert.ok(
      inWindow(area, -4000, 150, 7000, 0),
      'a connection can cross the viewport with both ends offscreen',
    );
  }
});

test('a drag uses the latest version, preserves edits, is reversible and rejects stale positions as a group', () => {
  const plan = emptyPlan('Harbour');
  const page = plan.boards[0];
  page.cards = [0, 1, 2].map((i) => ({
    id: id(),
    title: 'Idea ' + i,
    text: 'Before',
    color: 'mint',
    x: i * 250,
    y: 10,
    image: null,
  }));
  const [a, b, last] = page.cards;
  const origins = { [a.id]: { x: a.x, y: a.y }, [b.id]: { x: b.x, y: b.y } };
  const targets = dragPositions(origins, 6.4, -3.1);
  assert.equal(placeCards(plan, page.id, origins, dragPositions(origins, 0, 0)), plan);
  const shared = structuredClone(plan);
  const section = shared.boards[0].cards[0];
  section.text = 'Another editor';
  const moved = placeCards(shared, page.id, origins, targets);
  assert.ok(planSchema.safeParse(moved).success);
  assert.equal(moved.boards[0].cards[2], shared.boards[0].cards[2]);
  assert.equal(moved.boards[0].cards[0].text, 'Another editor');
  assert.deepEqual(
    moved.boards[0].cards.map((c) => [c.x, c.y]),
    [
      [6, 7],
      [256, 7],
      [last.x, last.y],
    ],
  );
  assert.deepEqual(mergePlans(moved, shared, moved).plan, shared);
  section.x++;
  assert.equal(placeCards(shared, page.id, origins, targets), undefined);
  section.x--;
  shared.boards[0].cards.splice(1, 1);
  assert.equal(placeCards(shared, page.id, origins, targets), undefined);
  assert.equal(placeCards(plan, id(), origins, targets), undefined);
  assert.deepEqual(dragPositions(origins, 120000, -130000).get(b.id), { x: 100000, y: -100000 });
});
