import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { selectedText } from '../projects/selection.mjs';
import { createStore } from '../projects/store.mjs';
import { createGames } from '../projects/games.mjs';

test('new projects never connect to the ferry implicitly. Explicit examples and saved scenes remain usable', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-unconnected-'));
  const store = createStore(root),
    games = createGames(store);
  t.after(() => {
    games.dispose();
    rmSync(root, { recursive: true, force: true });
  });
  const project = store.create('A blank game');
  assert.deepEqual(games.status(project.id, project.plan), { connected: false });
  assert.throws(() => games.connect(project.id, true), /compatible scene file/);
  assert.equal(existsSync(games.scenePath(project.id)), false);
  const example = games.example();
  assert.ok(games.status(example.id, example.plan).connected);
  assert.equal(games.connect(example.id, false).savedScene, true);
  assert.ok(games.connect(example.id, true).connected);
  assert.equal(existsSync(games.scenePath(project.id)), false);
});

test('only open numbers from the displayed pair are shared, even when comparing two game frames', () => {
  const note = (version, number, status = 'open') => ({
    id: String(number),
    version,
    status,
    number,
    comment: 'Note ' + number,
    shape: 'pin',
    x: 0.5,
    y: 0.7,
  });
  const review = {
    name: 'Night',
    route: 'arrival',
    notes: [
      note('current', 7),
      note('reference', 1),
      note('previous', 6),
      note('archived', 2),
      note('current', 3, 'resolved'),
      note('current', 5, 'verify'),
    ],
  };
  review.notes[0].pair = '1';
  review.notes[1].pair = '7';
  const compare = (left, right) => selectedText({}, review, { left, right, mark: '7' }, false).context;
  const selected = compare('reference', 'current');
  assert.deepEqual(
    selected.marks.map((m) => [m.number, m.side, m.pair]),
    [
      [1, 'A', 7],
      [5, 'B', undefined],
      [7, 'B', 1],
    ],
  );
  assert.equal(selected.focus, 7);
  assert.deepEqual(
    compare('previous', 'current').marks.map((n) => [n.number, n.side]),
    [
      [5, 'B'],
      [6, 'A'],
      [7, 'B'],
    ],
  );
  assert.equal(compare('previous', 'current').marks[2].pair, undefined);
  assert.deepEqual(
    compare('reference', undefined).marks.map((m) => m.number),
    [1],
  );
  assert.equal(compare('reference', undefined).focus, undefined);
  assert.deepEqual(compare(undefined, undefined).marks, []);
});

test('missing or unreviewed sibling content cannot create an executable project', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const externalRoot = join(dir, 'missing');
  const store = createStore(join(dir, 'private'));
  const games = createGames(store, { externalRoot });
  t.after(() => games.dispose());
  assert.throws(() => games.rpg(), /HotaruCrossing/);
  assert.equal(existsSync(externalRoot), false);
  mkdirSync(join(externalRoot, 'vendor'), { recursive: true });
  for (const name of [
    'index.html',
    'style.css',
    'main.mjs',
    'paint.mjs',
    'world.mjs',
    'actors.mjs',
    'water.mjs',
    'story.mjs',
    'vendor/three.module.min.js',
    'vendor/three.core.min.js',
  ]) {
    writeFileSync(join(externalRoot, name), 'unreviewed placeholder');
  }
  assert.throws(() => games.rpg(), /版本不符/);
  assert.equal(store.list().length, 0);
});
