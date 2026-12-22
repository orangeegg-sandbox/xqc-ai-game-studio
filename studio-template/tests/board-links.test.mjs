import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStore } from '../projects/store.mjs';

test('board references are project-scoped, unique and stable across renames and backup import', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const first = store.create('Example');
  const other = store.create('Example');
  assert.equal(first.plan.boards[0].sections, undefined);
  const a = randomUUID(),
    b = randomUUID();
  first.plan.sections = [
    { id: a, title: 'Same name', text: 'Keep the gate visible' },
    { id: b, title: 'Same name', text: 'Explore' },
  ];
  first.plan.boards[0].sections = [b, a];
  const saved = store.save(first.id, first.revision, first.plan);
  const renamed = structuredClone(saved.plan);
  renamed.sections[0].title = 'Arrival';
  renamed.boards[0].title = 'Composition';
  const latest = store.save(first.id, saved.revision, renamed);
  const archive = store.backup(first.id, latest.plan);
  const copy = store.copy(archive);
  assert.deepEqual(copy.plan.boards[0].sections, [b, a]);
  assert.equal(copy.plan.sections[0].title, 'Arrival');
  assert.notEqual(copy.id, first.id);
  assert.deepEqual(store.get(first.id, true), saved);
  for (const invalid of [
    [a, a],
    [a, other.plan.boards[0].id],
    [randomUUID()],
    [a, first.plan.boards[0].id],
  ]) {
    const bad = structuredClone(archive);
    bad.plan.boards[0].sections = invalid;
    assert.throws(() => store.copy(bad), /Invalid board references/);
  }
  const bad = structuredClone(latest.plan);
  bad.sections.pop();
  assert.throws(() => store.save(first.id, latest.revision, bad), /Invalid board references/);
  assert.deepEqual(store.get(first.id), latest);
  assert.deepEqual(store.get(other.id), other);
});
