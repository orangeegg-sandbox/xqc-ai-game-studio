import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import { generatedPng } from '../projects/codex.mjs';
import { extension } from '../projects/aseprite.mjs';
import { characterService } from '../projects/characters.mjs';
import { checkAtlas, checkMeta, nativeFile, retimeSource, verifySource } from '../projects/sprite-files.mjs';
import { sheetMeta } from '../projects/sprite-sheet.mjs';
import { createStore } from '../projects/store.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { createGames } from '../projects/games.mjs';
import { digest } from '../projects/files.mjs';

// Small structural fixtures keep the normal test suite independent of the
// external game, native applications, AI, or any account on this machine.
function png(width = 512, height = 64) {
  const chunk = (type, data) => {
    const bytes = Buffer.alloc(data.length + 12);
    bytes.writeUInt32BE(data.length);
    bytes.write(type, 4);
    data.copy(bytes, 8);
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
    return bytes;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc(height * (1 + 4 * width)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function native() {
  const doc = Buffer.alloc(128 + 8 * 16);
  doc.writeUInt32LE(doc.length);
  doc.writeUInt16LE(0xa5e0, 4);
  doc.writeUInt16LE(8, 6);
  doc.writeUInt16LE(64, 8);
  doc.writeUInt16LE(64, 10);
  doc.writeUInt16LE(32, 12);
  for (let i = 128; i < doc.length; i += 16) {
    doc.writeUInt32LE(16, i);
    doc.writeUInt16LE(0xf1fa, i + 4);
    doc.writeUInt16LE(120, i + 8);
  }
  return doc;
}
const sprite = () => ({ sheet: png(), source: native(), times: Array(8).fill(120), layers: ['Body'] });
const seed = (revision) => ({ name: 'Keeper', slot: 'keeper', revision });
function fixture(t, agent = { id: 'offline', available: () => false }) {
  const root = mkdtempSync(join(tmpdir(), 'studio-actors-'));
  const store = createStore(root);
  const games = createGames(store, { externalRoot: join(root, 'not-a-game') });
  const jobs = createJobs(store, games, { agent });
  t.after(() => {
    jobs.dispose();
    games.dispose();
    rmSync(root, { recursive: true, force: true });
  });
  const opened = [];
  const spriteTool = { convert: async () => sprite(), open: async (path) => opened.push(path) };
  const actors = characterService(store, games, jobs, { spriteTool });
  const project = store.create('RPG');
  const op = (action, body, signal = new AbortController().signal) =>
    actors.operate(project.id, action, body, signal);
  return { root, store, jobs, opened, actors, spriteTool, project, op };
}

test('published extension matches its reviewed scripts without Aseprite installed', () => {
  const bytes = extension();
  assert.deepEqual(
    readFileSync(new URL('../aseprite/Studio-Characters.aseprite-extension', import.meta.url)),
    bytes,
  );
  const contents = unzipSync(bytes);
  assert.deepEqual(Object.keys(contents).sort(), ['package.json', 'studio.lua']);
  assert.equal(JSON.parse(Buffer.from(contents['package.json'])).contributes.scripts[0].path, './studio.lua');
});

test('retiming edits only the little-endian durations and protects the source bytes', () => {
  const original = native(),
    changed = retimeSource(original, 'keeper', [40, 80, 120, 180, 240, 320, 500, 2000]);
  assert.deepEqual(original, native());
  assert.equal(changed.readUInt16LE(128 + 16 * 7 + 8), 2000);
  assert.deepEqual(retimeSource(changed, 'keeper', Array(8).fill(120)), original);
  for (const ms of [39, 2001, 80.4, NaN])
    assert.throws(() => retimeSource(original, 'keeper', Array(8).fill(ms)));
  assert.throws(() => retimeSource(original, 'keeper', [95]));
  assert.throws(() => retimeSource(original, 'traveler', Array(128).fill(180)));
});
test('sprite sources, metadata, timing, pivots and frame counts are validated before use', () => {
  const { sheet, source, times, layers } = sprite();
  const meta = sheetMeta('keeper', times, layers);
  assert.deepEqual(checkMeta(meta, 'keeper'), { times, layers });
  checkAtlas(sheet, 'keeper');
  verifySource(source, 'keeper');
  assert.throws(() => checkAtlas(png(511), 'keeper'));
  assert.throws(() => checkAtlas(sheet, 'traveler'));
  assert.throws(() => verifySource(source, 'traveler'));
  for (const at of [0, 4, 6, 8, 10, 12, 128, 132, 240]) {
    const damaged = Buffer.from(source);
    damaged[at] ^= 128;
    assert.throws(() => verifySource(damaged, 'keeper'));
  }
  for (const tamper of [
    (m) => m.meta.pivot.y++,
    (m) => m.meta.frameTags[0].from++,
    (m) => m.frames.shift(),
    (m) => (m.frames[0].duration = 39),
    (m) => (m.frames[0].duration = 2001),
    (m) => (m.meta.layers = [null]),
    (m) => (m.meta.image = '../other.png'),
    (m) => (m.frames[7].frame.x = 0),
  ]) {
    const bad = structuredClone(meta);
    tamper(bad);
    assert.throws(() => checkMeta(bad, 'keeper'));
  }
});

test('a second tab, cancellation and bad conversion data cannot overwrite a saved plan', async (t) => {
  const { store, project, op, spriteTool } = fixture(t);
  const early = new AbortController();
  early.abort();
  await assert.rejects(op('generate', seed(project.revision), early.signal));
  spriteTool.convert = async () => ({ ...sprite(), sheet: png(512, 1024) });
  await assert.rejects(op('generate', seed(project.revision)), /圖集/);
  assert.deepEqual(store.get(project.id), project);
  const pending = Promise.withResolvers();
  spriteTool.convert = () => pending.promise;
  const first = op('generate', seed(project.revision));
  await assert.rejects(op('generate', seed(project.revision)), /正在處理/);
  const changed = store.save(project.id, project.revision, {
    ...project.plan,
    pitch: 'Keep this second edit',
  });
  pending.resolve(sprite());
  await assert.rejects(first, /企劃已更新/);
  await assert.rejects(op('generate', seed(project.revision)), /企劃已更新/);
  assert.deepEqual(store.get(project.id), changed);
  assert.equal(existsSync(join(store.folder(project.id), 'sprite-sources')), false);
});

test('backup copies native layers, rejects unowned sources and never restores a working folder or executable', async (t) => {
  const { store, project, op, actors } = fixture(t);
  const saved = await op('generate', seed(project.revision));
  const current = store.get(project.id);
  const actor = current.plan.sprites.characters[0],
    v = actor.versions[0];
  const archive = store.backup(project.id, current.plan);
  const copy = store.copy(archive);
  assert.deepEqual(actors.download(copy.id, saved.version, 'aseprite'), native());
  assert.equal(existsSync(join(store.folder(copy.id), 'aseprite')), false);
  assert.throws(() => actors.download(store.create('Other').id, v.id, 'aseprite'));
  await assert.rejects(op('generate', { ...seed(current.revision), slot: 'traveler', character: actor.id }));
  await assert.rejects(
    op('apply', { revision: current.revision, version: v.id, reviewId: randomUUID(), slot: 'keeper' }),
  );
  for (const tamper of [
    (a) => delete a.sources[v.native],
    (a) => (a.sources[v.native] = 'AA=='),
    (a) => (a.plan.sprites.equipped.traveler = v.id),
    (a) => (a.plan.sprites.equipped.keeper = randomUUID()),
    (a) => a.plan.sprites.characters[0].versions[0].times.pop(),
    (a) => (a.plan.sprites.characters[0].versions[0].atlas = v.art),
    (a) => (a.plan.sprites.characters[0].file = 'elsewhere'),
    (a) => a.plan.sprites.characters[0].versions.push(structuredClone(v)),
  ]) {
    const bad = structuredClone(archive);
    tamper(bad);
    const count = store.list().length;
    assert.throws(() => store.copy(bad));
    assert.equal(store.list().length, count);
  }
  const damaged = native();
  damaged[136]++;
  writeFileSync(nativeFile(store.folder(project.id), v.native), damaged);
  assert.throws(() => actors.download(project.id, v.id, 'zip'), /原稿/);
  assert.throws(() => store.backup(project.id, current.plan), /原稿/);
  assert.deepEqual(store.get(project.id), current);
  assert.deepEqual(actors.download(copy.id, v.id, 'aseprite'), native());
});

test('working copies never replace unsynced edits and a save during conversion is retriable', async (t) => {
  const { store, project, op, actors, spriteTool, opened } = fixture(t);
  const saved = await op('generate', seed(project.revision));
  const request = { revision: saved.project.revision, version: saved.version };
  await op('edit', request);
  await assert.rejects(op('sync', request), /尚未有/);
  const edit = native();
  edit[136]++;
  writeFileSync(opened[0], edit);
  await op('edit', request);
  assert.deepEqual(readFileSync(opened[0]), edit);
  const newer = Buffer.from(edit);
  newer[136]++;
  spriteTool.convert = async () => {
    writeFileSync(opened[0], newer);
    return sprite();
  };
  await assert.rejects(op('sync', request), /工作副本已更新/);
  assert.equal(store.get(project.id).revision, request.revision);
  assert.equal(actors.inspect(project.id, saved.version).edited, true);
  spriteTool.convert = async ({ document }) => ({ ...sprite(), source: document });
  const result = await op('sync', request);
  assert.deepEqual(actors.download(project.id, saved.version, 'aseprite'), native());
  assert.deepEqual(actors.download(project.id, result.version, 'aseprite'), newer);
  assert.equal(actors.inspect(project.id, result.version).edited, false);
});

test('only one fresh PNG in the current generated_images turn is accepted', (t) => {
  const { root } = fixture(t);
  const home = join(root, 'test-provider'),
    thread = randomUUID(),
    started = Date.now();
  const output = join(home, 'generated_images', thread);
  mkdirSync(output, { recursive: true });
  const file = join(output, 'result.png');
  writeFileSync(file, png());
  assert.deepEqual(generatedPng(home, thread, started), png());
  assert.throws(() => generatedPng(home, '../other', started));
  assert.throws(() => generatedPng(home, randomUUID(), started));
  const extra = join(output, 'extra.png');
  writeFileSync(extra, png());
  assert.throws(() => generatedPng(home, thread, started));
  rmSync(extra);
  writeFileSync(file, 'invalid PNG');
  assert.throws(() => generatedPng(home, thread, started));
  writeFileSync(file, png());
  utimesSync(file, 1, 1);
  assert.throws(() => generatedPng(home, thread, started));
  const other = randomUUID();
  symlinkSync(
    output,
    join(home, 'generated_images', other),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  assert.throws(() => generatedPng(home, other, 0));
});

test('only the selected image may leave the project and a failed request cannot be replayed', async (t) => {
  const calls = [];
  const { project, store, op, jobs } = fixture(t, {
    id: 'local-fake',
    available: () => true,
    async artwork(input) {
      calls.push(input);
      throw Error('No image tool');
    },
  });
  const requestId = randomUUID();
  const body = { revision: project.revision, requestId, slot: 'keeper', prompt: 'Test only' };
  await assert.rejects(op('art', body));
  const reference = store.putImage(store.create('Private').id, png()).blob;
  await assert.rejects(op('art', { ...body, reference, consent: true }));
  assert.equal(calls.length, 0);
  store.putImage(project.id, png());
  const approved = { ...body, reference, consent: true };
  await assert.rejects(op('art', approved), /No image tool/);
  await assert.rejects(op('art', approved), /沒有再次/);
  assert.equal(jobs.active.has(project.id), false);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { prompt: 'Test only', slot: 'keeper', images: [{ bytes: png() }] });
  assert.equal(digest(calls[0].images[0].bytes), reference);
  assert.deepEqual(store.get(project.id), project);
});
