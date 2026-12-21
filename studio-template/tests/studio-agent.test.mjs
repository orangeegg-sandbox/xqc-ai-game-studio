import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomUUID as uid } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { digest, StudioError } from '../projects/files.mjs';
import { createStore } from '../projects/store.mjs';
import { createGames } from '../projects/games.mjs';
import { engineRevision, parseLevel, moved, original } from '../projects/ferry-render.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { parseEvent } from '../projects/codex.mjs';
import { selectedText } from '../projects/selection.mjs';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const reply = {
  reply: 'Move the cargo crate to the right.',
  decision: 'move',
  nextX: 6.37,
  checks: ['check the lamp'],
};
const capture = async (bytes) => {
  const scene = parseLevel(bytes);
  const x = scene.prop.crate_02.x;
  const clear = x > 5;
  return {
    png,
    proof: {
      scene: 'ferry-gate',
      engineRevision,
      build: digest(bytes),
      paths: { east: { won: true }, west: { won: true } },
      time: 1.25,
      camera: scene.cameras.arrival,
      seed: 2417,
      player: { x: 0, z: 3.35 },
      view: 'arrival',
      size: [1600, 900],
      crate: x,
      light: {
        total: 15,
        visible: clear ? 15 : 0,
        lit: clear ? 15 : 0,
        crateBounds: [0.66, 0.41, 0.76, 0.59],
      },
    },
  };
};
async function setup(t, overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'studio-job-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const ferry = createGames(store, { render: overrides.render || capture });
  const agent = {
    id: 'codex',
    available: () => true,
    check: async () => ({ version: 'test' }),
    run:
      overrides.run ||
      async function () {
        return structuredClone(reply);
      },
  };
  const jobs = createJobs(store, ferry, { agent });
  const p = ferry.example();
  const state = await ferry.capture(p.id, { revision: p.revision, reviewId: p.plan.reviews[0].id });
  const r = state.plan.reviews[0];
  const mark = {
    id: uid(),
    version: r.active,
    number: 1,
    shape: 'circle',
    x: 0.708,
    y: 0.51,
    rx: 0.05,
    ry: 0.12,
    comment: 'Move this crate right',
    author: 'owner',
    pair: null,
    status: 'open',
  };
  r.notes = [mark, { ...mark, id: uid(), number: 2, comment: 'other issue' }];
  const item = store.save(p.id, state.revision, state.plan);
  const path = ferry.scenePath(p.id);
  const body = {
    id: uid(),
    revision: item.revision,
    agent: 'codex',
    mode: 'Plan',
    prompt: 'Move crate right',
    edit: true,
    textOnly: true,
    consent: true,
    reviewed: JSON.stringify(
      selectedText(item.plan, r, { review: r.id, mark: mark.id, left: r.target, right: r.active }, false),
    ),
    reference: { review: r.id, mark: mark.id, left: r.target, right: r.active },
    images: [],
  };
  const wait = async () => {
    for (let n = 0; n < 100 && jobs.active.has(p.id); n++) await setImmediate();
    assert.ok(!jobs.active.has(p.id));
    return jobs.projectJobs(p.id).at(-1);
  };
  const act = (action, data = {}) =>
    jobs.control(p.id, body.id, action, { revision: item.revision, ...data });
  return {
    root,
    store,
    ferry,
    agent,
    jobs,
    item,
    path,
    body,
    wait,
    act,
    start: () => jobs.start(p.id, body),
  };
}

test('Plan is read-only until a versioned approval; undo restores exact bytes, preserving unrelated edits', async (t) => {
  const { store, item, jobs, agent, ferry, path, body, start, wait, act } = await setup(t);
  const unrelated = join(store.folder(item.id), 'notes.txt');
  writeFileSync(unrelated, 'mine');
  start();
  const plan = await wait();
  assert.equal(plan.status, 'waiting');
  assert.deepEqual(readFileSync(path), original);
  assert.equal(store.get(item.id).revision, item.revision);
  assert.ok(!existsSync(join(store.folder(item.id), 'work', plan.id, 'before.json')));
  assert.throws(() => start(), /already exists/);
  assert.throws(() => act('approve', { planHash: 'wrong' }), /計劃/);
  const reopened = createJobs(store, ferry, { agent });
  assert.equal(reopened.projectJobs(item.id)[0].status, 'waiting');
  assert.throws(() =>
    jobs.control(store.create('another').id, body.id, 'approve', {
      revision: item.revision,
      planHash: plan.planHash,
    }),
  );
  act('approve', { planHash: plan.planHash });
  const applied = await wait();
  assert.equal(applied.status, 'applied', applied.error);
  assert.throws(() => act('approve', { planHash: plan.planHash }));
  const next = store.get(item.id);
  const active = next.plan.reviews[0];
  assert.equal(active.active, applied.resultVersion);
  assert.equal(active.notes[0].status, 'verify');
  assert.equal(active.notes[1].status, 'open');
  assert.equal(active.versions.length, 3);
  assert.equal(parseLevel(readFileSync(path)).prop.crate_02.x, 6.37);
  assert.deepEqual(readFileSync(path), moved(original, 6.37));
  writeFileSync(unrelated, 'manual');
  act('restore', { revision: next.revision, applied: applied.applied });
  const restored = await wait();
  assert.equal(restored.status, 'restored', restored.error);
  assert.deepEqual(readFileSync(path), original);
  assert.equal(readFileSync(unrelated, 'utf8'), 'manual');
  assert.equal(store.get(item.id).plan.reviews[0].notes[0].status, 'open');
});

test('decline and cancellation cannot cause writes or submit across projects', async (t) => {
  const a = await setup(t);
  a.start();
  const plan = await a.wait();
  a.act('decline', { planHash: plan.planHash });
  assert.throws(() => a.act('approve', { planHash: plan.planHash }));
  assert.deepEqual(readFileSync(a.path), original);
  const b = await setup(t, {
    run: (_, args) =>
      new Promise((_, reject) => args.signal.addEventListener('abort', () => reject(new Error('Stopped')))),
  });
  b.body.mode = 'Auto';
  b.start();
  b.act('cancel');
  assert.equal((await b.wait()).status, 'cancelled');
  assert.deepEqual(readFileSync(b.path), original);
});

test('Auto applies once with no plan gate. New manual edits block undo', async (t) => {
  const a = await setup(t);
  a.body.mode = 'Auto';
  a.start();
  const applied = await a.wait();
  assert.equal(applied.status, 'applied');
  assert.equal(applied.planHash, undefined);
  const manual = moved(original, 5.99);
  writeFileSync(a.path, manual);
  a.act('restore', { revision: a.store.get(a.item.id).revision, applied: applied.applied });
  const latest = await a.wait();
  assert.match(latest.error, /保留手動/);
  assert.deepEqual(readFileSync(a.path), manual);
});

test('updated project, game bytes or mismatched mark invalidates approval', async (t) => {
  const a = await setup(t);
  a.start();
  const plan = await a.wait();
  a.store.save(a.item.id, a.item.revision, { ...a.item.plan, pitch: 'changed' });
  assert.throws(() => a.act('approve', { planHash: plan.planHash }), /已變更/);
  const b = await setup(t);
  b.start();
  const pending = await b.wait();
  const manual = moved(original, 4.25);
  writeFileSync(b.path, manual);
  assert.throws(() => b.act('approve', { planHash: pending.planHash }), /已變更/);
  assert.deepEqual(readFileSync(b.path), manual);
  const c = await setup(t);
  c.item.plan.reviews[0].notes[0].x = 0.25;
  c.body.revision = c.store.save(c.item.id, c.item.revision, c.item.plan).revision;
  const review = c.item.plan.reviews[0];
  c.body.reviewed = JSON.stringify(selectedText(c.item.plan, review, c.body.reference, false));
  assert.throws(() => c.start(), /木箱/);
});

test('unreviewed changes to a selected excerpt never reach the model', async (t) => {
  let calls = 0;
  const a = await setup(t, {
    run: async () => {
      calls++;
      return reply;
    },
  });
  const plan = a.item.plan;
  const review = plan.reviews[0];
  a.body.edit = false;
  a.body.design = true;
  a.body.reviewed = JSON.stringify(selectedText(plan, review, a.body.reference, true));
  plan.sections[0].text = 'A later private note';
  writeFileSync(join(a.store.folder(a.item.id), 'project.json'), JSON.stringify(a.item));
  assert.throws(() => a.start(), /未送出/);
  assert.equal(calls, 0);
  assert.equal(a.jobs.projectJobs(a.item.id).length, 0);
});

test('approval rejects altered review text or missing image integrity even when the revision is unchanged', async (t) => {
  const a = await setup(t);
  a.start();
  const plan = await a.wait();
  const folder = a.store.folder(a.item.id);
  const file = join(folder, 'project.json');
  const prior = readFileSync(file);
  const changed = JSON.parse(prior);
  const review = changed.plan.reviews[0];
  review.notes[0].comment = 'Updated by another editor';
  writeFileSync(file, JSON.stringify(changed));
  assert.throws(() => a.act('approve', { planHash: plan.planHash }), /已變更/);
  assert.deepEqual(readFileSync(a.path), original);
  assert.equal(a.store.get(a.item.id).plan.reviews[0].notes[0].comment, 'Updated by another editor');

  writeFileSync(file, prior);
  const source = review.versions.find((v) => v.id === review.active);
  writeFileSync(join(folder, 'media', source.blob + '.png'), 'corrupted image');
  a.act('approve', { planHash: plan.planHash });
  const blocked = await a.wait();
  assert.equal(blocked.status, 'blocked');
  assert.match(blocked.error, /Image is damaged/);
  assert.deepEqual(readFileSync(a.path), original);
});

test('candidate validation and late conflict both fail closed', async (t) => {
  for (const fault of ['paths', 'camera', 'lamp', 'scene', 'plan', 'reference', 'fail', 'write']) {
    let path;
    const a = await setup(t, {
      render: async (bytes) => {
        const result = await capture(bytes);
        if (!path) return result;
        if (fault === 'paths') result.proof.paths.west.won = false;
        if (fault === 'camera') result.proof.camera.pitch = 56;
        if (fault === 'lamp') result.proof.light.lit = 4;
        if (fault === 'scene') writeFileSync(path, moved(original, 4.4));
        if (fault === 'reference') {
          const review = a.item.plan.reviews[0];
          const target = review.versions.find((v) => v.id === review.target);
          writeFileSync(join(a.store.folder(a.item.id), 'media', target.blob + '.png'), 'damaged');
        }
        if (fault === 'plan') {
          const item = a.store.get(a.item.id);
          item.plan.pitch = 'Manual edit during render';
          writeFileSync(join(a.store.folder(a.item.id), 'project.json'), JSON.stringify(item));
        }
        if (fault === 'fail') throw new StudioError('render failed');
        return result;
      },
    });
    path = a.path;
    if (fault === 'write') {
      const real = a.store.save;
      a.store.save = (id, rev, plan, publish) =>
        real(id, rev, plan, (_, next) =>
          publish(() => {
            throw Error('disk failure');
          }, next),
        );
    }
    a.body.mode = 'Auto';
    a.start();
    const blocked = await a.wait();
    assert.equal(blocked.status, 'blocked', fault);
    assert.deepEqual(readFileSync(path), fault === 'scene' ? moved(original, 4.4) : original);
    assert.equal(a.store.get(a.item.id).revision, a.item.revision);
    if (fault === 'plan') assert.equal(a.store.get(a.item.id).plan.pitch, 'Manual edit during render');
  }
});

test('the selected comparison shares every open number and a read-only chat cannot act', async (t) => {
  let received;
  const a = await setup(t, {
    run: async (input) => {
      received = input;
      return reply;
    },
  });
  a.body.edit = false;
  a.body.mode = 'Auto';
  a.start();
  const job = await a.wait();
  assert.equal(job.status, 'blocked');
  assert.equal(received.context.marks.length, 2);
  assert.equal(received.context.focus, 1);
  assert.equal(received.context.marks[1].comment, 'other issue');
  assert.ok(!received.context.editScope);
  assert.equal(received.images.length, 0);
  assert.deepEqual(readFileSync(a.path), original);
  const b = await setup(t);
  b.body.consent = false;
  assert.throws(() => b.start());
  b.body.consent = true;
  b.body.images.push({
    version: b.body.reference.left,
    kind: 'left',
    data: 'data:image/png;base64,' + png.toString('base64'),
  });
  assert.throws(() => b.start(), /Text only/);
  b.body.textOnly = false;
  assert.throws(() => b.start(), /尚未完整/);
  b.body.images.push({ ...b.body.images[0], kind: 'right' });
  assert.throws(() => b.start(), /image changed/);
  assert.throws(() =>
    parseEvent(JSON.stringify({ type: 'item.started', item: { type: 'command_execution' } }), () => {}),
  );
});

test('gameplay data cannot replace camera, collision, decorative status, or executable content', () => {
  for (const modify of [
    (s) => (s.cameras.arrival.pitch = 0),
    (s) => (s.colliders[0].x = 1),
    (s) => (s.prop.crate_02.decorative = false),
    (s) => (s.script = 'extra'),
  ]) {
    const s = parseLevel(original);
    modify(s);
    assert.throws(() => parseLevel(Buffer.from(JSON.stringify(s))));
  }
});
