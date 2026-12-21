import assert from 'node:assert/strict';
import test from 'node:test';
import { search } from '../library/search.mjs';

function guide(id, title, fields = {}) {
  return { id, title, category: 'General', summary: '', body: '', ...fields };
}

test('all terms must match, across fields and without regard to case', () => {
  const camera = guide('camera', 'Camera', {
    category: 'Effects',
    summary: 'Impulse',
    body: 'Shake on impact.',
  });
  const other = guide('other', 'Camera motion', { body: 'Shake on impact.' });
  assert.deepEqual(search([other, camera], '  CAMERA  effects\nimpulse  IMPACT  '), [camera]);
  assert.deepEqual(search([other, camera], 'camera snow'), []);
});

test('prioritizes exact ID and title, then metadata over body, preserving ties and originals', () => {
  const entries = Object.freeze([
    guide('a', 'Sky', { body: 'water' }),
    guide('b', 'Light', { summary: 'Water' }),
    guide('c', 'Flowing water'),
    guide('d', 'Water'),
    guide('water', 'Liquid', { source: 'test' }),
    guide('e', 'Caustics', { body: 'Water' }),
  ]);
  const results = search(entries, 'WATER');
  assert.deepEqual(
    results.map((e) => e.id),
    ['water', 'd', 'c', 'b', 'a', 'e'],
  );
  assert.equal(results[0], entries[4]);
  assert.deepEqual(search(entries, '  '), entries);
});

test('Traditional Chinese aliases also allow literal terms and mixed-language searches', () => {
  const scene = guide('camera-shake', 'Impact', { body: 'Combat performance' });
  const other = guide('plain', '鏡頭震動');
  assert.deepEqual(search([scene, other], '鏡頭震動 戰鬥 效能'), [scene]);
  assert.deepEqual(search([other], '鏡頭震動'), [other]);
  assert.equal(search([guide('a', 'Accessible controls')], '無障礙').length, 1);
  assert.equal(search([guide('a', 'Water ripples')], '水面 ripples').length, 1);
  const overview = guide('performance/performance', 'Performance');
  assert.equal(search([guide('performance/images', 'Images'), overview], '效能')[0], overview);
});

test('punctuation is a literal search string', () => {
  const example = guide('c', 'CSS', { body: 'Look for [.*] in text.' });
  assert.deepEqual(search([example], '[.*]'), [example]);
  assert.deepEqual(search([example], '(.+)'), []);
});
