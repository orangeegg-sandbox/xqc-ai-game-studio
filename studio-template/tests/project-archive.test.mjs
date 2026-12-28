import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { zipSync, unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { digest } from '../projects/files.mjs';
import { projectVersions } from '../projects/versions.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { createCollaboration } from '../projects/collaboration.mjs';
import { prepareArchive, readArchive } from '../projects/project-archive.mjs';
import { studioHandler } from '../projects/server.mjs';

function image(value, width = 2, height = 1) {
  const data = Buffer.alloc(width * height * 4, value);
  return PNG.sync.write({ width, height, data }, { deflateLevel: 0, filterType: 0 });
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-archive-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const plan = emptyPlan('Firefly village');
  const prior = image(17);
  const key = digest(prior),
    captured = randomUUID();
  plan.sections = [{ id: randomUUID(), title: 'Gate', text: 'A wooden door.' }];
  plan.reviews = [
    {
      id: randomUUID(),
      name: 'At the gate',
      route: 'arrival',
      sections: [plan.sections[0].id],
      scenes: [],
      versions: [
        {
          id: captured,
          blob: key,
          side: 'B',
          label: 'Live',
          source: 'capture',
          captureId: randomUUID(),
          created: 5,
        },
      ],
      active: captured,
      target: null,
      notes: [],
    },
  ];
  const origin = store.make(plan, new Map([[key, prior]]));
  const { id } = origin;
  const snap = projectVersions(store, id, {
    action: 'save',
    label: 'Before the bridge',
    revision: origin.revision,
  }).versions[0];
  const current = image(32);
  const { blob } = store.putImage(id, current);
  const section = {
    id: randomUUID(),
    title: 'Private',
    text: 'Keep this draft.',
    media: [{ id: randomUUID(), name: 'arrival.png', size: '1 KB', blob }],
  };
  const latest = store.save(id, origin.revision, {
    ...origin.plan,
    reviews: [],
    sections: [section],
    humanOnly: [section.id],
  });
  const work = join(store.folder(id), 'work');
  const msg = randomUUID(),
    thread = randomUUID(),
    folder = join(work, msg);
  mkdirSync(folder);
  const data = Buffer.from('Use one lantern.');
  writeFileSync(join(folder, 'attachment-0'), data);
  writeFileSync(
    join(folder, 'record.json'),
    JSON.stringify({
      id: msg,
      project: id,
      thread,
      agent: 'claude',
      workspace: 'bible',
      created: 25,
      updated: 26,
      prompt: 'What lights the road?',
      reply: 'A **lantern**.',
      status: 'waiting',
      mode: 'Auto',
      owner: 'never-export',
      planHash: 'never-export',
      proposal: { ops: [{ tool: 'remove' }] },
      claudeSession: { id: randomUUID(), name: 'never-export' },
      error: 'never-export',
      context: {
        project: { rows: ['never-export'] },
        files: [{ name: 'light.md', size: data.length, blob: digest(data), kind: 'text' }],
      },
    }),
  );
  writeFileSync(
    join(work, thread + '.chat.json'),
    JSON.stringify({
      project: id,
      revision: randomUUID(),
      thread,
      title: 'Lantern cues',
      pinned: true,
      category: 'Visuals',
    }),
  );
  writeFileSync(join(store.folder(id), 'settings.json'), 'never-export');
  mkdirSync(join(store.folder(id), '.agents', 'skills', 'private'), { recursive: true });
  writeFileSync(join(store.folder(id), '.agents', 'skills', 'private', 'SKILL.md'), 'never-export');
  const options = { revision: latest.revision, versions: true, chats: true };
  const build = (settings = options) => {
    const preview = prepareArchive(store, id, settings);
    const result = prepareArchive(store, id, settings, preview.fingerprint);
    assert.equal(result.bytes.length, preview.summary.bytes);
    return result;
  };
  return {
    root,
    store,
    id,
    options,
    build,
    latest,
    key,
    current,
    blob,
    prior,
    snap,
    data,
    work,
    msg,
    thread,
  };
}

test('a full archive restores into a fresh project, including older media and inert chat attachments', (t) => {
  const { store, id, build, latest, key, prior, data, thread, current, blob, msg, snap } = fixture(t);
  const { bytes, summary } = build();
  assert.deepEqual(summary, {
    name: 'Firefly village',
    documents: 1,
    boards: 1,
    media: 2,
    versions: 1,
    chats: 1,
    messages: 1,
    attachments: 1,
    hidden: true,
    bytes: bytes.length,
  });
  const content = Buffer.from(bytes).toString('utf8');
  for (const value of ['never-export', thread, msg, id, snap.id, 'captureId":"'])
    assert.ok(!content.includes(value));
  const review = readArchive(store, bytes);
  assert.deepEqual(review.summary, summary);
  assert.equal(store.list().length, 1);
  const copy = readArchive(store, bytes, review.fingerprint);
  assert.notEqual(copy.id, id);
  const copied = store.get(copy.id);
  assert.notEqual(copied.revision, latest.revision);
  assert.deepEqual(copied.plan, latest.plan);
  assert.deepEqual(store.image(copy.id, blob), current);
  const jobs = createJobs(store, {});
  const [chat] = jobs.history.catalogue(copy.id).chats;
  assert.equal(chat.title, 'Lantern cues');
  assert.equal(chat.pinned, true);
  assert.equal(chat.category, 'Visuals');
  assert.notEqual(chat.id, thread);
  const [row] = jobs.history.page(copy.id, chat.id).jobs;
  assert.equal(row.status, 'archived');
  assert.equal(row.reply, 'A **lantern**.');
  assert.equal(row.proposal, undefined);
  assert.equal(row.claudeSession, undefined);
  assert.notEqual(row.id, msg);
  assert.deepEqual(jobs.attachment(copy.id, row.id, 0).bytes, data);
  assert.throws(() => jobs.control(copy.id, row.id, 'approve', {}), /read-only/);
  const [saved] = projectVersions(store, copy.id, { action: 'list' }).versions;
  assert.equal(saved.label, snap.label);
  assert.notEqual(saved.id, snap.id);
  const restored = projectVersions(store, copy.id, {
    action: 'restore',
    revision: copied.revision,
    id: saved.id,
    digest: saved.digest,
    keys: null,
  });
  const capture = restored.item.plan.reviews[0].versions[0];
  assert.equal(capture.source, 'manual');
  assert.equal(capture.captureId, null);
  assert.deepEqual(store.image(copy.id, key), prior);
  assert.deepEqual(store.get(id), latest);
  assert.deepEqual(store.list().length, 2);
  jobs.dispose();
});

test('opted-out histories cannot leak unreferenced media, chat text, settings or attachments', (t) => {
  const { store, id, build, options, key, work, msg } = fixture(t);
  const { bytes, summary } = build({ ...options, chats: false, versions: false });
  assert.equal(summary.chats, 0);
  assert.equal(summary.versions, 0);
  assert.equal(summary.media, 1);
  assert.doesNotMatch(Buffer.from(bytes).toString('utf8'), /lantern|Visuals|never-export/i);
  const copy = readArchive(store, bytes, readArchive(store, bytes).fingerprint);
  assert.throws(() => store.image(copy.id, key));
  assert.equal(projectVersions(store, copy.id, { action: 'list' }).versions.length, 0);
  writeFileSync(join(work, msg, 'attachment-0'), 'unreviewed');
  assert.throws(() => build(), /archive|Unexpected/);
  assert.doesNotThrow(() => build({ ...options, chats: false }));
  assert.deepEqual(Object.keys(store.backup(id, store.get(id).plan)).sort(), ['format', 'images', 'plan']);
});

test('unknown paths, corrupt and compressed entries fail safely, staged failures leave no visible project', (t) => {
  const { store, build, latest, blob } = fixture(t);
  const { bytes } = build();
  const unpack = () => unzipSync(bytes);
  const malformed = (mutate, level = 0) => {
    const files = unpack();
    mutate(files);
    return zipSync(files, { level });
  };
  const bad = [
    malformed((f) => {
      f['../unexpected'] = Buffer.from('x');
    }),
    malformed((f) => {
      f['settings.json'] = Buffer.from('x');
    }),
    malformed((f) => {
      f['design.json'][6] ^= 12;
    }),
    malformed((f) => {
      delete f['versions/0.json'];
    }),
    malformed((f) => {
      f['media/' + blob + '.png'][10] ^= 1;
    }),
    malformed((f) => {
      f['chats/0/0/0'][0] ^= 1;
    }),
    malformed((f) => {
      f['chats/0/0.json'] = Buffer.from('{}');
    }),
    malformed(() => {}, 5),
    bytes.slice(0, -1),
    Buffer.from('Not an archive.'),
  ];
  for (const input of bad) assert.throws(() => readArchive(store, input));
  const before = readdirSync(store.base);
  assert.throws(() => readArchive(store, bad[1], digest(bad[1])));
  assert.throws(
    () =>
      store.restore(
        { ...latest.plan, sections: [], humanOnly: [] },
        () => {},
        () => {
          throw Error('disk failure');
        },
      ),
    /disk failure/,
  );
  assert.deepEqual(readdirSync(store.base), before);
  assert.deepEqual(store.get(latest.id), latest);
});

test('archive exports stop at pending Markdown, changed versions and linked input folders', (t) => {
  const { store, id, options, work, build, root } = fixture(t);
  const preview = prepareArchive(store, id, options);
  projectVersions(store, id, { action: 'save', revision: options.revision, label: 'Another milestone' });
  assert.throws(() => prepareArchive(store, id, options, preview.fingerprint), /changed/);
  const extra = join(store.folder(id), '.gamestudio', 'game-bible', 'Later.md');
  writeFileSync(extra, '# Later');
  assert.throws(() => build(), /external Markdown/);
  rmSync(extra);
  symlinkSync(root, join(work, randomUUID()), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => build(), /incomplete/);
  assert.doesNotThrow(() => build({ ...options, chats: false }));
});

test('guest roles cannot export private history, review an archive or create a copy', (t) => {
  const { store, id } = fixture(t);
  const session = createCollaboration({ store });
  const room = { project: id, thread: randomUUID(), turns: new Set() };
  const project = 'projects/' + id;
  for (const role of ['viewer', 'reviewer', 'editor']) {
    for (const path of [project + '/archive', 'archive/review', 'archive/import/' + randomUUID()])
      assert.equal(session.allowed(room, { role }, path, 'POST'), false);
    assert.equal(session.allowed(room, { role }, project + '/backup', 'POST'), role === 'editor');
  }
  session.close();
});

async function host(t, root) {
  const handler = studioHandler(root);
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    handler.dispose();
    server.closeAllConnections();
    server.close();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const base = origin + '/api/studio/';
  const headers = { 'x-studio-client': 'local', origin };
  const { token } = await (await fetch(base + 'session', { headers })).json();
  return (path, data) =>
    fetch(base + path, {
      method: 'POST',
      headers: {
        ...headers,
        'x-studio-session': token,
        'content-type': data instanceof Uint8Array ? 'application/zip' : 'application/json',
      },
      body: data instanceof Uint8Array ? data : JSON.stringify(data),
    });
}

test('host-only ZIP reviews bind once to the session, exact source revision and exact import bytes', async (t) => {
  const { store, root, id, options, latest } = fixture(t);
  const call = await host(t, root),
    other = await host(t, root);
  const path = 'projects/' + id + '/archive';
  const inspect = () => call(path, { action: 'review', ...options }).then((r) => r.json());
  const { ticket, bytes: size } = await inspect();
  assert.ok(ticket);
  const request = { action: 'download', ticket };
  assert.equal((await other(path, request)).status, 409);
  const res = await call(path, request);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/zip');
  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.equal(bytes.length, size);
  assert.equal((await call(path, request)).status, 409);
  const ticket2 = (await inspect()).ticket;
  store.save(id, latest.revision, { ...latest.plan, pitch: 'Revised.' });
  assert.equal((await call(path, { action: 'download', ticket: ticket2 })).status, 409);
  const preview = await (await call('archive/review', bytes)).json();
  assert.ok(preview.ticket);
  assert.equal(store.list().length, 1);
  const approve = 'archive/import/' + preview.ticket;
  assert.equal((await other(approve, bytes)).status, 409);
  const changed = bytes.slice();
  changed[70] ^= 4;
  assert.equal((await call(approve, changed)).status, 409);
  assert.equal((await call(approve, bytes)).status, 409);
  const approved = 'archive/import/' + (await (await call('archive/review', bytes)).json()).ticket;
  const confirmed = await call(approved, bytes);
  assert.equal(confirmed.status, 201);
  const copy = await confirmed.json();
  assert.deepEqual(store.get(copy.id).plan, latest.plan);
  assert.equal((await call(approved, bytes)).status, 409);
  assert.equal(store.list().length, 2);
  assert.equal((await call('archive/review', {})).status, 415);
});

if (process.env.STUDIO_TEST_LARGE_ARCHIVE === '1')
  test('large active designs: save, full archive, design-only draft, version restore and recovery', async (t) => {
    const start = performance.now();
    const { store, root } = fixture(t);
    const large = emptyPlan('Misty mountain');
    large.assets = [];
    const blobs = new Map();
    for (let i = 0; i < 11; i++) {
      const png = image(i + 1, 1536, 1024);
      const blob = digest(png);
      blobs.set(blob, png);
      large.assets.push({
        id: randomUUID(),
        kind: 'image',
        name: 'Mountain ' + i,
        brief: '',
        sections: [],
        scenes: [],
        versions: [],
        selected: null,
        reference: blob,
      });
    }
    const total = [...blobs.values()].reduce((sum, v) => sum + v.length, 0);
    assert.ok(total > 60 * 1024 * 1024);
    const { id, revision, plan } = store.make(large, blobs);
    const snap = projectVersions(store, id, { action: 'save', label: 'All layers', revision }).versions[0];
    const item = store.save(id, revision, { ...plan, pitch: 'Second version' });
    const restore = projectVersions(store, id, {
      action: 'restore',
      id: snap.id,
      revision: item.revision,
      digest: snap.digest,
      keys: null,
    });
    assert.equal(restore.item.plan.pitch, '');
    const recovered = store.recover(id);
    assert.equal(recovered.plan.pitch, 'Second version');
    const call = await host(t, root);
    const path = 'projects/' + id + '/archive';
    const review = await (
      await call(path, { action: 'review', versions: true, chats: false, revision: restore.item.revision })
    ).json();
    assert.equal(review.versions, 2);
    const zip = await call(path, { action: 'download', ticket: review.ticket });
    assert.equal(zip.status, 200);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    assert.equal(bytes.length, review.bytes);
    assert.ok(bytes.length < total + 1024 * 1024);
    const inspect = await (await call('archive/review', bytes)).json();
    const copy = await (await call('archive/import/' + inspect.ticket, bytes)).json();
    assert.deepEqual(store.get(copy.id).plan, large);
    for (const [key, png] of blobs) assert.deepEqual(store.image(copy.id, key), png);
    const draft = await call('projects/' + id + '/backup', {
      plan: { ...large, pitch: 'Unsent project edits' },
    });
    assert.equal(draft.headers.get('content-type'), 'application/zip');
    const backup = new Uint8Array(await draft.arrayBuffer());
    const confirm = readArchive(store, backup);
    assert.equal(confirm.summary.versions, 0);
    const saved = readArchive(store, backup, confirm.fingerprint);
    assert.equal(store.get(saved.id).plan.pitch, 'Unsent project edits');
    console.log({
      bytes: total,
      zip: bytes.length,
      designOnly: backup.length,
      elapsedMs: Math.ceil(performance.now() - start),
    });
  });
