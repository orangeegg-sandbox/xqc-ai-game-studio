import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texel } from '../library/texel.mjs';

const path = 'data/techniques/rim-light.json';
const source = 'data/sources/paper_2.0-ef01.json';
const technique = {
  id: 'rim-light',
  title: 'Rim Light',
  aliases: ['Edge light'],
  domain: 'lighting',
  summary: 'Light a silhouette.',
  when_to_use: 'Try it against dark backgrounds.',
  how_it_works: 'Boost the light near grazing angles.',
  cost: { class: 'cheap', notes: 'One extra pass.' },
  platforms: ['webgl2', 'godot'],
  failure_modes: ['Overexposed edges', 'Flicker on hair'],
  related: ['fill-light'],
  sources: [{ role: 'primary', key: 'paper:2' }],
  presets: [{ code: 'EXCLUDED_SHADER' }],
};

function fixture() {
  return new Map([
    [path, JSON.stringify(technique)],
    [
      'data/techniques/fill-light.json',
      JSON.stringify({
        ...technique,
        id: 'fill-light',
        title: 'Fill Light',
        aliases: [],
        failure_modes: [],
        related: [],
      }),
    ],
    [
      source,
      JSON.stringify({
        key: 'paper:2',
        title: 'Light Study',
        authors: ['Lee', 'Wong'],
        year: 2024,
        extra: 'EXCLUDED_METADATA',
      }),
    ],
    ['data/taxonomy.json', JSON.stringify({ domains: [{ id: 'lighting', title: 'Lighting & shadows' }] })],
    ['data/submissions/unrelated.json', '{'],
    ['scripts/build.mjs', 'EXCLUDED_SCRIPT'],
  ]);
}

test('TexelAtlas joins editorial prose with taxonomy, related titles and primary author credit', () => {
  const files = fixture();
  const cards = texel(files);
  assert.deepEqual(texel(new Map([...files].reverse())), cards);
  assert.deepEqual(
    cards.map((card) => card.id),
    ['fill-light', 'rim-light'],
  );
  const { body, ...meta } = cards[1];
  assert.deepEqual(meta, {
    id: technique.id,
    title: technique.title,
    category: 'Lighting & shadows',
    summary: technique.summary,
    path,
  });
  for (const phrase of [
    ...technique.aliases,
    technique.when_to_use,
    technique.how_it_works,
    technique.cost.class,
    technique.cost.notes,
    ...technique.platforms,
    ...technique.failure_modes,
    'Fill Light',
    'Lee',
    'Wong',
    '2024',
    'Light Study',
    'CC BY 4.0',
  ])
    assert.ok(body.includes(phrase), phrase);
  assert.doesNotMatch(JSON.stringify(cards), /EXCLUDED/);
  assert.doesNotMatch(cards[0].body, /Common pitfalls|Related techniques/);
});

test('TexelAtlas rejects malformed records and lost attribution', () => {
  assert.throws(() => texel({}), TypeError);
  assert.throws(() => texel(fixture().set(path, '{')), /JSON/);
  assert.throws(() => texel(fixture().set(path, 'null')), /record/);
  assert.throws(() => texel(fixture().set('data/techniques/../other.json', '{}')), /ID/);
  for (const fields of [{ id: 'different' }, { platforms: [null] }, { domain: 'missing' }, { cost: null }]) {
    assert.throws(
      () => texel(fixture().set(path, JSON.stringify({ ...technique, ...fields }))),
      /rim-light.json/,
    );
  }
  const files = fixture();
  files.delete(source);
  assert.throws(() => texel(files), /primary source/);
});
