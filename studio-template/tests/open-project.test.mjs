import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, request } from 'node:http';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createStore } from '../projects/store.mjs';
import { digest, locked } from '../projects/files.mjs';
import { studioHandler } from '../projects/server.mjs';
import { projectVersions } from '../projects/versions.mjs';
import { syncMarkdown } from '../projects/markdown-files.mjs';
import { createGames } from '../projects/games.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { selectedText } from '../projects/selection.mjs';

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
function contents(root) {
  const rows = [];
  function visit(dir) {
    for (const name of readdirSync(dir).sort()) {
      const file = join(dir, name);
      const stat = lstatSync(file, { bigint: true });
      rows.push([
        relative(root, file),
        String(stat.ino),
        String(stat.mtimeNs),
        stat.isFile() ? digest(readFileSync(file)) : null,
      ]);
      if (stat.isDirectory()) visit(file);
    }
  }
  visit(root);
  return rows;
}

function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'studio-open-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const owner = createStore(join(temp, 'owner'));
  const storage = join(temp, 'other');
  const other = createStore(storage);
  const item = owner.create('Night market', { parent: temp, folder: 'Market & 夜市' });
  const root = owner.folder(item.id);
  const section = randomUUID(),
    board = item.plan.boards[0].id;
  const { blob } = owner.putImage(item.id, pixel);
  const now = owner.save(item.id, item.revision, {
    ...item.plan,
    sections: [{ id: section, title: 'Lanterns', text: 'A bright beginning.' }],
    boards: [
      {
        ...item.plan.boards[0],
        cards: [
          { id: randomUUID(), title: 'Gateway', text: 'Stone steps', image: blob, x: 0, y: 0, color: 'mint' },
        ],
      },
    ],
  });
  const {
    versions: [version],
  } = projectVersions(owner, item.id, { action: 'save', label: 'Before playtest', revision: now.revision });
  const next = owner.save(item.id, now.revision, { ...now.plan, core: 'Ring the bell.' });
  const work = join(root, 'work'),
    thread = randomUUID(),
    turn = randomUUID();
  const row = {
    id: turn,
    thread,
    project: item.id,
    agent: 'local',
    prompt: 'How does the market open?',
    reply: 'Light a lantern.',
    created: 1,
    updated: 2,
    status: 'waiting',
    mode: 'plan',
    revision: next.revision,
    context: { project: {} },
    planHash: 'a'.repeat(64),
    proposal: { ops: [], changes: [], playable: true },
    claudeSession: { id: randomUUID() },
    applied: 'fake',
  };
  mkdirSync(join(work, turn));
  writeFileSync(join(work, turn, 'record.json'), JSON.stringify(row));
  writeFileSync(
    join(work, thread + '.chat.json'),
    JSON.stringify({
      project: item.id,
      thread,
      revision: randomUUID(),
      title: 'Opening plans',
      category: 'Story',
      pinned: true,
    }),
  );
  const bible = join(root, '.gamestudio', 'game-bible');
  const page = join(
    bible,
    readdirSync(bible).find((n) => n.endsWith('.md')),
  );
  return {
    temp,
    root,
    other,
    storage,
    owner,
    id: item.id,
    revision: next.revision,
    version,
    section,
    board,
    thread,
    turn,
    page,
    blob,
  };
}

test('review, attach, read and detach keep the user folder byte-identical, preserving history and unsynced Markdown', (t) => {
  const { root, other, storage, owner, id, revision, version, page, blob } = fixture(t);
  const original = readFileSync(page, 'utf8');
  assert.match(original, /A bright beginning/);
  writeFileSync(page, original.replace('A bright beginning', 'A quiet beginning'));
  writeFileSync(join(root, 'connection.json'), JSON.stringify({ plugin: 'three-hotaru' }));
  const receipts = ['asset-work', 'aseprite', 'character-art', 'evidence'];
  for (const key of receipts) {
    mkdirSync(join(root, key));
    writeFileSync(join(root, key, 'untrusted.json'), '{"approved":true}');
  }
  writeFileSync(join(root, 'scene-recovery-history.json'), '{"approved":true}');
  const before = contents(root);
  const review = other.reviewLink(root);
  assert.equal(review.summary.chats, 1);
  assert.equal(review.summary.versions, 1);
  assert.equal(review.summary.sections, 1);
  assert.equal(other.list().length, 0);
  assert.deepEqual(contents(root), before);
  other.attach(review);
  const reopened = createStore(storage);
  const row = reopened.list()[0];
  assert.equal(row.id, id);
  assert.equal(row.linked, other.linked(id));
  assert.equal(reopened.get(id).revision, revision);
  assert.equal(reopened.get(id, true).revision, version.revision);
  assert.deepEqual(reopened.image(id, blob), pixel);
  assert.equal(syncMarkdown(reopened, id, { automatic: true, revision }).pending, true);
  assert.deepEqual(projectVersions(reopened, id, { action: 'list' }).versions, [version]);
  const game = createGames(reopened);
  assert.equal(game.describe(reopened.get(id)).connection.connected, false);
  assert.notEqual(reopened.controls(id), root);
  assert.equal(existsSync(join(reopened.controls(id), 'scene-recovery-history.json')), false);
  for (const key of receipts)
    assert.equal(existsSync(join(reopened.controls(id), key, 'untrusted.json')), false);
  assert.equal(owner.controls(id), root);
  writeFileSync(join(reopened.controls(id), 'approved'), 'old grant');
  const backup = reopened.backup(id, reopened.get(id).plan);
  assert.ok(!JSON.stringify(backup).includes(row.linked));
  const copy = reopened.copy(backup);
  assert.equal(reopened.linked(copy.id), undefined);
  assert.throws(() => reopened.reviewDelete(id, revision), /detached/);
  assert.throws(() => reopened.deleteProject({ project: id, revision }), /detached/);
  assert.throws(() => reopened.detach(id, randomUUID()), /link changed/);
  assert.throws(() => reopened.setRemoved(id, true), /detached/);
  reopened.detach(id, row.linked);
  assert.throws(() => reopened.get(id), /no longer exists/);
  assert.deepEqual(contents(root), before);
  reopened.attach(reopened.reviewLink(root));
  assert.notEqual(reopened.linked(id), row.linked);
  assert.equal(existsSync(join(reopened.controls(id), 'approved')), false);
  assert.equal(projectVersions(reopened, id, { action: 'read', id: version.id }).plan.core, '');
  const sync = syncMarkdown(reopened, id, { automatic: false, revision });
  assert.equal(sync.imported.length, 1);
  assert.equal(sync.item.plan.sections[0].text, 'A quiet beginning.');
  assert.equal(reopened.firstSync(id), false);
  const restored = projectVersions(
    reopened,
    id,
    { action: 'restore', id: version.id, revision: sync.item.revision, digest: version.digest, keys: null },
    game,
  );
  assert.equal(restored.item.plan.core, '');
  assert.equal(restored.versions.length, 2);
  assert.equal(owner.get(id).revision, restored.item.revision);
  assert.throws(() => owner.save(id, revision, owner.get(id).plan), /newer revision/);
  game.dispose();
});

test('attachment fails closed on links, UUID collisions, changed records, missing media and stale confirmation', (t) => {
  const { root, temp, id, revision, other, owner, blob, page } = fixture(t);
  const preview = other.reviewLink(root);
  assert.throws(() => owner.reviewLink(root), /already registered/);
  const alias = join(temp, 'alias');
  symlinkSync(root, alias, 'junction');
  assert.throws(() => other.reviewLink(alias), /without links/);
  const link = join(root, 'work', 'linked');
  symlinkSync(join(temp, 'other'), link, 'junction');
  assert.throws(() => other.reviewLink(root), /without links/);
  if (process.platform === 'win32') rmdirSync(link);
  else unlinkSync(link);
  linkSync(page, join(root, 'copy.md'));
  assert.throws(() => other.reviewLink(root), /without links/);
  unlinkSync(join(root, 'copy.md'));
  const key = join(other.base, id + '.location.json');
  writeFileSync(key, 'not a pointer');
  assert.throws(() => other.reviewLink(root), /already registered/);
  assert.equal(readFileSync(key, 'utf8'), 'not a pointer');
  unlinkSync(key);
  mkdirSync(join(other.base, id));
  assert.throws(() => other.reviewLink(root), /already registered/);
  rmdirSync(join(other.base, id));
  locked(root, () => assert.throws(() => other.reviewLink(root), /save is in progress/));
  const stale = other.reviewLink(root);
  writeFileSync(page, 'external draft');
  assert.throws(() => other.attach(stale), /folder changed/);
  owner.save(id, revision, { ...owner.get(id).plan, name: 'Changed' });
  assert.throws(() => other.attach(preview), /folder changed/);
  const authority = join(root, '.gamestudio', '.state.json');
  const index = readFileSync(authority, 'utf8');
  writeFileSync(authority, index.replace(id, randomUUID()));
  assert.throws(() => other.reviewLink(root));
  writeFileSync(authority, index);
  unlinkSync(join(root, 'media', blob + '.png'));
  const before = contents(root);
  assert.throws(() => other.reviewLink(root));
  assert.deepEqual(contents(root), before);
  assert.deepEqual(other.list(), []);
});

test('legacy project without generated folders remains untouched, and a disconnected link only removes its own pointer', (t) => {
  const { temp, owner, id, other } = fixture(t);
  const origin = owner.create('Legacy');
  const home = join(temp, 'Legacy');
  mkdirSync(home);
  writeFileSync(join(home, 'project.json'), JSON.stringify(owner.get(origin.id)));
  const before = contents(home);
  const { id: key } = other.attach(other.reviewLink(home));
  assert.equal(other.get(key).id, origin.id);
  assert.deepEqual(projectVersions(other, key, { action: 'list' }), { versions: [] });
  assert.deepEqual(contents(home), before);
  const moved = join(temp, 'Offline');
  renameSync(home, moved);
  const row = other.list()[0];
  assert.equal(row.issue, true);
  assert.equal(row.unavailable, true);
  other.detach(key, row.linked);
  assert.deepEqual(other.list(), []);
  assert.deepEqual(contents(moved), before);
  assert.equal(owner.get(id).plan.name, 'Night market');
});

test('one-use local confirmation, transcript-only history and session cleanup protect imported project actions', async (t) => {
  const { storage, root, id, thread, turn, revision } = fixture(t);
  const absent = { available: () => false };
  const service = studioHandler(storage, {
    agent: absent,
    agents: { claude: absent, agy: absent },
    deepSeekKey: '',
    desktop: { choose: async (signal, purpose) => (purpose === 'studio' ? root : null) },
  });
  const server = createServer(service);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    service.dispose();
    server.close();
    server.closeAllConnections();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const session = async () =>
    (await (await fetch(origin + '/api/studio/session', { headers: { 'x-studio-client': 'local' } })).json())
      .token;
  const token = await session(),
    stranger = await session();
  const call = async (path, data, key = token, extra = {}) => {
    const response = await fetch(origin + '/api/studio/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        origin,
        'x-studio-client': 'local',
        'x-studio-session': key,
        'content-type': 'application/json',
        ...extra,
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    return { status: response.status, body: await response.json() };
  };
  const before = contents(root);
  assert.equal((await call('locations/browse', { purpose: 'studio' })).body.parent, root);
  assert.equal(
    (await call('locations/review', { path: root }, token, { origin: 'http://localhost:9999' })).status,
    403,
  );
  const {
    body: { ticket },
  } = await call('locations/review', { path: root });
  assert.ok(ticket);
  assert.equal((await call('locations/open', { ticket, confirm: true }, stranger)).status, 409);
  assert.equal((await call('locations/open', { ticket })).status, 422);
  assert.equal((await call('locations/open', { ticket, confirm: true, path: root })).status, 422);
  assert.equal((await call('locations/open', { ticket, confirm: true })).status, 201);
  assert.equal((await call('locations/open', { ticket, confirm: true })).status, 409);
  const prefix = 'projects/' + id;
  const agent = prefix + '/agent';
  const { body: catalogue } = await call(agent + '/history');
  assert.equal(catalogue.chats[0].title, 'Opening plans');
  assert.equal(catalogue.chats[0].pending, 0);
  const {
    body: { jobs },
  } = await call(agent + '/history/' + thread);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].status, 'archived');
  assert.equal(jobs[0].reply, 'Light a lantern.');
  for (const key of ['proposal', 'applied', 'claudeSession', 'planHash']) assert.ok(!(key in jobs[0]));
  for (const action of ['approve', 'restore', 'decline'])
    assert.equal((await call(agent + '/' + turn + '/' + action, { revision })).status, 403);
  assert.equal((await call(prefix + '/delete-preview', { revision })).status, 403);
  assert.equal((await call(prefix + '/delete', { ticket, name: 'Night market' })).status, 403);
  const link = (await call('projects/all')).body[0].linked;
  const late = JSON.stringify({ revision, name: 'Delayed rename' });
  let requestStarted, slow;
  const started = new Promise((resolve) => {
    requestStarted = resolve;
  });
  const answer = new Promise((resolve, reject) => {
    slow = request(
      origin + '/api/studio/' + prefix + '/rename',
      {
        method: 'POST',
        headers: {
          origin,
          'x-studio-client': 'local',
          'x-studio-session': token,
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(late),
          expect: '100-continue',
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    slow.once('error', reject);
    slow.once('continue', () => {
      slow.write(late.slice(0, 6));
      requestStarted();
    });
    slow.flushHeaders();
  });
  await started;
  assert.equal((await call(prefix + '/detach', { link, confirm: true })).status, 200);
  const again = (await call('locations/review', { path: root })).body;
  assert.equal((await call('locations/open', { ticket: again.ticket, confirm: true })).status, 201);
  const second = (await call('projects/all')).body[0].linked;
  assert.notEqual(second, link);
  slow.end(late.slice(6));
  assert.equal(await answer, 409);
  assert.equal((await call(prefix + '/detach', { link, confirm: true })).status, 409);
  assert.equal((await call(prefix + '/detach', { link: second, confirm: true })).status, 200);
  assert.deepEqual((await call('projects/all')).body, []);
  assert.deepEqual(contents(root), before);
});

test('new local chats work after linking. Editing a saved action outside the service invalidates it', async (t) => {
  const { other, root, id, revision } = fixture(t);
  other.attach(other.reviewLink(root));
  const games = createGames(other);
  const jobs = createJobs(other, games);
  t.after(() => {
    jobs.dispose();
    games.dispose();
  });
  const body = {
    id: randomUUID(),
    revision,
    agent: 'local',
    mode: 'Ask',
    prompt: 'What is the goal?',
    consent: true,
    projectScope: true,
    textOnly: true,
    edit: false,
    images: [],
    reviewed: JSON.stringify(
      selectedText(other.get(id).plan, null, null, false, null, undefined, { prompt: 'What is the goal?' }),
    ),
  };
  jobs.start(id, body);
  for (let i = 0; i < 100 && jobs.active.has(id); i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(jobs.readTurn(id, body.id).status, 'answered');
  const file = join(root, 'work', body.id, 'record.json');
  const old = JSON.parse(readFileSync(file));
  writeFileSync(file, JSON.stringify({ ...old, status: 'applied', applied: 'foreign' }));
  const shown = jobs.readTurn(id, body.id);
  assert.equal(shown.status, 'archived');
  assert.equal(shown.applied, undefined);
  assert.throws(() => jobs.control(id, body.id, 'restore', { revision, applied: 'foreign' }), /read-only/);
});
