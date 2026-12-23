import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID as id } from 'node:crypto';
import { documentRemoval } from '../projects/bible-documents.mjs';
import { agentPlan, setHumanOnly } from '../projects/audience.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { retainLinks } from '../projects/design.mjs';
import { workshop } from '../projects/workshop.mjs';

const make = () => {
  const plan = emptyPlan('Meadow Crossing');
  const first = { id: id(), title: 'Village', slug: 'village' };
  const second = { ...first, id: id() };
  plan.documents = [first, second];
  plan.sections = [
    { id: id(), title: 'Goal', text: 'Cross the river.' },
    { id: id(), document: first.id, title: 'Home', text: 'Tea shop' },
    { id: id(), document: first.id, title: 'Town', text: 'Dock' },
    { id: id(), document: second.id, title: 'Unrelated', text: 'Map' },
  ];
  return plan;
};

test('removal is by ID and guards Overview, other documents and edits after confirmation opened', () => {
  const p = make();
  const [one, two] = p.documents;
  const saved = structuredClone(p);
  assert.equal(documentRemoval(p, 'overview'), undefined);
  assert.equal(documentRemoval(p, id()), undefined);
  const removal = documentRemoval(p, one.id);
  assert.equal(removal.linked, false);
  const changed = structuredClone(p);
  changed.sections.push({ id: id(), document: one.id, title: 'Later', text: 'Keep this.' });
  assert.equal(removal.apply(changed, false), changed);
  const next = planSchema.parse(retainLinks(removal.apply(p, false), p));
  assert.deepEqual(next.documents, [two]);
  assert.deepEqual(next.sections, [p.sections[0], p.sections[3]]);
  assert.deepEqual(p, saved);
  next.sections = [];
  const empty = documentRemoval(next, two.id);
  assert.deepEqual(planSchema.parse(empty.apply(next, false)).documents, []);
});

test('keeping sections retains inherited privacy even after saving and reopening', () => {
  const original = make();
  const doc = original.documents[0].id;
  const p = setHumanOnly(original, doc, true);
  const moved = documentRemoval(p, doc).apply(p, true);
  const reopened = planSchema.parse(JSON.parse(JSON.stringify(retainLinks(moved, p))));
  assert.deepEqual(
    reopened.humanOnly,
    p.sections.slice(1, 3).map((s) => s.id),
  );
  assert.equal(reopened.sections[1].document, undefined);
  assert.equal(reopened.sections[2].document, undefined);
  assert.equal(reopened.sections[1].text, 'Tea shop');
  const outbound = JSON.parse(JSON.stringify(agentPlan(reopened)));
  assert.deepEqual(outbound.sections, [p.sections[0], p.sections[3]]);
  assert.doesNotMatch(JSON.stringify(outbound), /Tea shop|Dock/);
  const deleted = planSchema.parse(retainLinks(documentRemoval(p, doc).apply(p, false), p));
  assert.equal(deleted.humanOnly, undefined);
});

test('linked sections move without breaking board links, formulas, plugins or the active art direction', () => {
  const { plan } = workshop();
  for (const doc of plan.documents) {
    const removal = documentRemoval(plan, doc.id);
    assert.ok(removal.linked);
    assert.equal(removal.apply(plan, false), plan);
    const next = planSchema.parse(retainLinks(removal.apply(plan, true), plan));
    assert.equal(next.documents.length, plan.documents.length - 1);
    assert.deepEqual(
      next.sections.map((s) => s.id),
      plan.sections.map((s) => s.id),
    );
    assert.ok(next.sections.every((s) => s.document !== doc.id));
    for (const name of ['boards', 'connectors', 'rules', 'artDirection', 'assets', 'reviews', 'scenes'])
      assert.deepEqual(next[name], plan[name]);
  }
});
