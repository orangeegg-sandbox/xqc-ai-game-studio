import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mergePlans } from '../projects/shared-plan.mjs';
import { emptyPlan } from '../projects/model.mjs';

const section = (title) => ({ id: randomUUID(), title, text: 'Reach the gate.' });
const card = (title) => ({ ...section(title), x: 2, y: 3, image: null, color: 'ink' });
function versions() {
  const base = emptyPlan('Game');
  base.sections = [section('Movement'), section('World'), section('UI')];
  base.boards[0].cards = [card('Start'), card('End')];
  return [base, structuredClone(base), structuredClone(base)];
}

test('independent document and card edits converge, and undo keeps remote changes', () => {
  const [base, mine, shared] = versions();
  mine.sections[0].text = 'Sprint to the gate.';
  mine.boards[0].cards[1].x = 100;
  shared.sections[1].text = 'One forest.';
  shared.boards[0].cards[1].title = 'Finish';
  shared.boards[0].cards.unshift(card('Dawn'));
  const { plan, conflicts, valid } = mergePlans(base, mine, shared);
  assert.ok(valid);
  assert.deepEqual(conflicts, []);
  assert.equal(plan.sections[1].text, 'One forest.');
  assert.equal(plan.sections[0].text, 'Sprint to the gate.');
  assert.equal(plan.boards[0].cards[2].title, 'Finish');
  assert.equal(plan.boards[0].cards[2].x, 100);
  assert.deepEqual(mergePlans(mine, base, plan).plan, shared);
  assert.deepEqual(mergePlans(base, mine, shared).plan, mergePlans(base, shared, mine).plan);
});

test('first simultaneous additions and new sections survive single reorder and delete', () => {
  const [base, mine, shared] = versions();
  mine.sections.reverse();
  mine.sections.splice(1, 1);
  shared.sections.push(section('Next'));
  const row = () => ({ id: randomUUID(), title: 'Todo', note: '', criteria: '', status: 'queued' });
  mine.tasks = [row()];
  shared.tasks = [row()];
  const result = mergePlans(base, mine, shared);
  assert.ok(result.valid);
  assert.deepEqual(
    result.plan.sections.map((s) => s.title),
    ['UI', 'Movement', 'Next'],
  );
  assert.equal(result.plan.tasks.length, 2);
  assert.deepEqual(result.conflicts, []);
});

test('separate ranges in plain text merge, competing writes and edit vs deletion need a choice', () => {
  const [base, mine, shared] = versions();
  mine.sections[0].text = 'Quickly reach the gate.';
  shared.sections[0].text = 'Reach the gate. Jump!';
  mine.sections[1].text = 'An ocean.';
  shared.sections[1].text = 'A river.';
  shared.pitch = 'Keep this.';
  mine.sections[2].title = 'Menu';
  shared.sections.pop();
  const result = mergePlans(base, mine, shared);
  assert.equal(result.plan.sections[0].text, 'Quickly reach the gate. Jump!');
  assert.equal(result.conflicts.length, 2);
  assert.equal(result.conflicts[0].label, 'World');
  const accepted = mergePlans(base, mine, shared, ['mine', 'shared']);
  assert.ok(accepted.valid);
  assert.equal(accepted.plan.sections[1].text, 'An ocean.');
  assert.equal(accepted.plan.sections.length, 2);
  assert.equal(accepted.plan.pitch, 'Keep this.');
  assert.equal(shared.sections[1].text, 'A river.');
});

test('overlapping ordering changes and simultaneous inserts at the same point are not silently guessed', () => {
  const [base, mine, shared] = versions();
  mine.sections.unshift(mine.sections.pop());
  shared.sections.reverse();
  shared.sections[0].title = 'New title';
  mine.sections[1].title = 'Local rename';
  assert.equal(mergePlans(base, mine, shared).conflicts.length, 1);
  assert.deepEqual(
    mergePlans(base, mine, shared, ['mine']).plan.sections.map((s) => s.title),
    ['New title', 'Local rename', 'World'],
  );
  mine.sections = structuredClone(base.sections);
  mine.sections[0].text += ' Yes';
  shared.sections[2].text += ' No';
  assert.equal(mergePlans(base, mine, shared).conflicts.length, 1);
});

test('a deletion concurrent with a new child does not silently break the graph', () => {
  const [base, mine, shared] = versions();
  const parent = { id: randomUUID(), title: 'Root', slug: 'root' };
  base.documents = [parent];
  shared.documents = [];
  mine.documents = [parent, { id: randomUUID(), title: 'Leaf', slug: 'leaf', parentId: parent.id }];
  assert.equal(mergePlans(base, mine, shared).valid, false);
});
