import assert from 'node:assert/strict';
import test from 'node:test';
import { blueprint } from '../library/blueprint.mjs';

const folder = 'content/techniques/footsteps/';
const impl = folder + 'implementations/';
const path = impl + 'example-tiles.json';
const pinned = 'a'.repeat(40);
const guide = {
  id: 'footsteps--example-tiles',
  technique: 'footsteps',
  variant: 'Tile contacts',
  repo: 'Example/Tiles',
  sha: pinned,
  tech: 'Godot',
  license: null,
  origin: 'pipeline',
  verified_at: '2026-08-01',
  needs: 'A floor.',
  mechanism: 'Read floor type.',
  differs: 'No ray query.',
  contract: 'One surface per tile.',
  steps: ['1. Tag tile.', 'Select clip.'],
  integration: 'At foot contact.',
  cost: 'One read.',
  risks: 'Missing surface.',
  fixture: 'Metal floor.',
  test: 'Listen for a clang.',
  brief: 'A boot on metal.',
  evidence: [{ path: 'foot.gd', start: 3, end: 6, symbol: 'step' }],
  excerpted: ['foot.gd'],
  upstream: 'changed',
  verify: {
    supported: 5,
    unsupported: 1,
    contradicted: 0,
    flagged: [{ section: 'cost', verdict: 'unsupported', note: 'Measure this.' }],
  },
  source: 'OUTSIDE CONTENT',
  image: 'OUTSIDE CONTENT',
};
function input() {
  return new Map([
    [path, JSON.stringify(guide)],
    [
      folder + 'technique.json',
      JSON.stringify({
        id: 'footsteps',
        title: 'Footsteps',
        category: 'Audio',
        summary: 'Match the floor.',
      }),
    ],
    [
      'content/upstream.json',
      JSON.stringify({
        repos: { 'example/tiles': { checked: '2026-08-07', head: 'b'.repeat(40), license: 'MIT' } },
        held: { [guide.id]: { reason: 'Check new tile formats.', code: 'OUTSIDE CONTENT' } },
      }),
    ],
    [impl + 'example-tiles.jpg', 'OUTSIDE CONTENT'],
    ['lib/other.mjs', 'OUTSIDE CONTENT'],
  ]);
}

test('keeps actionable prose, source references, dates and warnings separate from media and code', () => {
  const files = input();
  const snapshot = new Map(files);
  const [item] = blueprint(files);
  assert.deepEqual(files, snapshot);
  assert.deepEqual(Object.keys(item).sort(), ['body', 'category', 'id', 'path', 'summary', 'title']);
  assert.ok(Object.values(item).every((v) => typeof v === 'string'));
  assert.equal(item.path, path);
  assert.equal(item.summary, 'Match the floor.');
  assert.equal(item.title, 'Footsteps · Tile contacts');
  for (const value of [
    'Example/Tiles',
    pinned,
    'Not reported',
    'MIT',
    '2026-08-07',
    '2026-08-01',
    'Verified draft',
    'Upstream changed',
    'Check new tile formats.',
    '1 unsupported',
    'Measure this.',
    'foot.gd#L3-L6',
    'step',
    '1. Tag tile.\n2. Select clip.',
    guide.needs,
    guide.mechanism,
    guide.differs,
    guide.contract,
    guide.integration,
    guide.cost,
    guide.risks,
    guide.fixture,
    guide.test,
    guide.brief,
  ]) {
    assert.ok(item.body.includes(value), value);
  }
  assert.doesNotMatch(item.body, /OUTSIDE CONTENT|undefined|\[object Object\]|1\. 1\./);
});

test('pack order survives sorted files and the archived guide keeps its own summary', () => {
  const files = input();
  const second = {
    ...guide,
    id: 'footsteps--example-tiles--clay',
    variant: 'Clay',
    origin: 'curated',
    verify: undefined,
    upstream: 'archived',
    summary: 'Hear clay.',
  };
  files.set(impl + 'example-tiles--clay.json', JSON.stringify(second));
  files.set(
    'content/packs/terrain.json',
    JSON.stringify({
      id: 'terrain',
      title: 'Terrain',
      summary: 'Use two contacts.',
      notes: 'Start dry.',
      ids: [guide.id, second.id],
    }),
  );
  const items = blueprint(files);
  assert.equal(items.length, 3);
  const clay = items.find((i) => i.id === second.id);
  assert.match(clay.body, /Engineering guide/);
  assert.match(clay.body, /Upstream archived/);
  assert.equal(clay.summary, 'Hear clay.');
  assert.match(items[2].body, /Start dry\.[\s\S]+1\. Footsteps · Tile contacts.*\n2\. Footsteps · Clay/);
});

test('refuses broken source IDs, incomplete guide data and incompatible metadata', () => {
  for (const patch of [
    { id: 'wrong' },
    { sha: 'bad' },
    { steps: {} },
    { evidence: [] },
    { contract: null },
    { mechanism: { nested: 'text' } },
    { verify: {} },
  ]) {
    assert.throws(
      () => blueprint(input().set(path, JSON.stringify({ ...guide, ...patch }))),
      /example-tiles\.json/,
    );
  }
  assert.throws(() => blueprint(input().set('content/upstream.json', '{}')), /upstream\.json/);
  assert.throws(() => blueprint(input().set(path, 'invalid')), /JSON/);
  assert.throws(
    () =>
      blueprint(
        input().set(
          'content/packs/missing.json',
          JSON.stringify({
            id: 'missing',
            title: 'Lost',
            summary: 'Broken reference.',
            ids: ['forgotten-guide'],
          }),
        ),
      ),
    /guide reference/,
  );
});
