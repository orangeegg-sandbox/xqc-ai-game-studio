import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID as uid } from 'node:crypto';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { versionChanges, restoredPlan } from '../projects/version-diff.mjs';
import { newClip, newEvent } from '../projects/creative.mjs';
import { projectVersions } from '../projects/versions.mjs';

const section = (title) => ({ id: uid(), title, text: 'Prior text' });
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'version-check-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const store = createStore(base),
    plan = emptyPlan('Ebb and Flow');
  plan.sections = [section('Combat'), section('Equipment')];
  const item = store.make(plan);
  const run = (data) => projectVersions(store, item.id, data);
  return { base, store, run, item };
}

test('named versions survive service restarts, selectively restore and create their own recovery point', (t) => {
  const { store, base, item, run } = fixture(t);
  const first = run({ action: 'save', label: 'Before testing', revision: item.revision }).versions[0];
  assert.equal(store.get(item.id).revision, item.revision);
  assert.equal(
    projectVersions(createStore(base), item.id, { action: 'list' }).versions[0].label,
    first.label,
  );
  const plan = structuredClone(item.plan);
  plan.core = 'Dodge';
  plan.sections[1].text = 'Boots';
  plan.sections[0].text = 'Parry';
  plan.humanOnly = [plan.sections[0].id];
  plan.disabledTools = ['codex'];
  const newer = store.save(item.id, item.revision, plan);
  const delta = versionChanges(newer.plan, run({ action: 'read', id: first.id }).plan);
  assert.equal(delta.length, 3);
  const restore = {
    action: 'restore',
    id: first.id,
    digest: first.digest,
    revision: newer.revision,
    keys: ['sections/' + plan.sections[0].id],
  };
  const revived = run(restore);
  assert.equal(revived.item.plan.core, 'Dodge');
  assert.equal(revived.item.plan.sections[0].text, 'Prior text');
  assert.equal(revived.item.plan.sections[1].text, 'Boots');
  assert.deepEqual(revived.item.plan.humanOnly, plan.humanOnly);
  assert.equal(revived.versions.length, 2);
  const saved = revived.versions[0];
  assert.ok(saved.automatic);
  assert.deepEqual(run({ action: 'read', id: saved.id }).plan, newer.plan);
  assert.throws(() => run(restore), /version changed/);
  const all = run({ ...restore, keys: null, revision: revived.item.revision });
  assert.deepEqual(all.item.plan, { ...item.plan, humanOnly: plan.humanOnly, disabledTools: ['codex'] });
  assert.equal(run({ action: 'delete', id: first.id, digest: first.digest }).versions.length, 2);
  assert.throws(() => run({ action: 'read', id: first.id }));
  assert.equal(store.get(item.id).revision, all.item.revision);
  assert.deepEqual(Object.keys(store.backup(item.id, all.item.plan)).sort(), ['format', 'images', 'plan']);
});

test('dependency errors never silently remove links, external edits and tampered snapshots block writes', (t) => {
  const { store, item, run } = fixture(t);
  const snap = run({ action: 'save', label: 'α', revision: item.revision }).versions[0];
  const doc = { id: uid(), slug: 'movement', title: 'Movement' };
  const later = structuredClone(item.plan);
  later.documents = [doc];
  later.sections[0].document = doc.id;
  const current = store.save(item.id, item.revision, later);
  const request = {
    action: 'restore',
    id: snap.id,
    digest: snap.digest,
    revision: current.revision,
    keys: ['documents/' + doc.id],
  };
  assert.throws(() => run(request), /depend on/);
  assert.equal(run({ action: 'list' }).versions.length, 1);
  assert.equal(store.get(item.id).revision, current.revision);
  const root = store.folder(item.id);
  const work = join(root, '.gamestudio', 'game-bible');
  const page = join(
    work,
    readdirSync(work).find((file) => file.includes('Movement')),
  );
  writeFileSync(page, readFileSync(page, 'utf8') + 'external');
  assert.throws(() => run({ ...request, keys: null }), /external Markdown/);
  assert.ok(readFileSync(page, 'utf8').endsWith('external'));
  assert.throws(() => run({ action: 'read', id: '../project' }));
  writeFileSync(join(root, 'work', 'versions', snap.id + '.json'), '{}');
  assert.throws(() => run({ action: 'read', id: snap.id }), /version changed/);
});

test('restore of a child from a private document and changed row order are independent', () => {
  const a = emptyPlan('Test'),
    doc = { id: uid(), slug: 'a', title: 'A' };
  a.documents = [doc];
  a.sections = [section('One'), section('Two'), section('Three')];
  const b = structuredClone(a);
  b.sections[1].document = doc.id;
  b.sections.reverse();
  b.humanOnly = [doc.id];
  const key = a.sections[1].id;
  const next = restoredPlan(a, b, ['sections/' + key]);
  assert.deepEqual(next.humanOnly, [key]);
  assert.deepEqual(
    next.sections.map((s) => s.title),
    ['One', 'Two', 'Three'],
  );
  const moved = restoredPlan(a, b, ['sections/order']);
  assert.deepEqual(
    moved.sections.map((s) => s.title),
    ['Three', 'Two', 'One'],
  );
  assert.equal(moved.sections[1].document, undefined);
});

test('restore one clip or event by identity, preserving private versions and unrelated event edits', () => {
  const current = emptyPlan('Timing study');
  const lantern = newClip('Lantern', null, 4, 1),
    other = newEvent('Step');
  current.creative = { clips: [lantern], events: [other] };
  const saved = structuredClone(current);
  saved.creative.clips[0].times[2] = 500;
  saved.creative.events[0].master = 55;
  const flash = newEvent('Flash', lantern.id);
  saved.creative.events.push(flash);
  saved.humanOnly = [lantern.id];
  const clipKey = 'clips/' + lantern.id,
    eventKey = 'events/' + flash.id;
  assert.deepEqual(
    versionChanges(current, saved).map((r) => r.key),
    [clipKey, 'events/' + other.id, eventKey],
  );
  const selected = restoredPlan(current, saved, [clipKey]);
  assert.equal(selected.creative.clips[0].times[2], 500);
  assert.deepEqual(selected.humanOnly, [lantern.id]);
  assert.deepEqual(selected.creative.events, current.creative.events);
  const eventOnly = restoredPlan(current, saved, [eventKey]);
  assert.ok(eventOnly.humanOnly.includes(flash.id));
  assert.deepEqual(eventOnly.creative.clips, current.creative.clips);
  assert.throws(() => restoredPlan(emptyPlan('Without clip'), saved, [eventKey]), /depend/);
  assert.equal(
    restoredPlan(emptyPlan('Before'), saved, [clipKey, eventKey]).creative.events[0].clip,
    lantern.id,
  );
});
