import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sources } from '../library/catalog.mjs';

const read = (path) =>
  readFileSync(new URL(path, import.meta.url), 'utf8')
    .replaceAll('\r\n', '\n')
    .trim();
const credits = read('../../CREDITS.md');

test('credits identify the exact offline collections, their licences and the material included', () => {
  assert.ok(credits.includes('https://creativecommons.org/licenses/by/4.0/'));
  for (const [id, source] of Object.entries(sources)) {
    const { revision, entries } = JSON.parse(read('../library/snapshots/' + id + '.json'));
    const row = credits.split('\n').find((line) => line.includes('[' + source.name + ']'));
    assert.ok(
      row?.includes('https://github.com/' + source.repo + '/blob/' + revision + '/' + source.license),
      id,
    );
    const packs = entries.filter((entry) => entry.path.startsWith('content/packs/')).length;
    assert.ok(row.includes(String(entries.length - packs)), source.name);
    if (packs) assert.ok(row.includes(packs + ' packs'));
  }
});

test('local notices include each locked runtime package and its installed licence text', () => {
  const { packages } = JSON.parse(read('../package-lock.json'));
  const notices = ['third-party-licenses.txt', 'editor-licenses.txt'].flatMap((name) => {
    assert.ok(credits.includes('studio-template/public/' + name));
    return read('../public/' + name)
      .split(/^={20,}$/m)
      .slice(1);
  });
  for (const [path, pkg] of Object.entries(packages)) {
    // These two development dependencies also supply ZIP handling and CSS in the application.
    if (!path || (pkg.dev && !['node_modules/fflate', 'node_modules/tailwindcss'].includes(path))) continue;
    const name = path.split('node_modules/').at(-1) + ' ' + pkg.version;
    const dir = new URL('../' + path + '/', import.meta.url);
    const file = readdirSync(dir).find((entry) => /^licen[cs]e(?:\.(md|txt))?$/i.test(entry));
    assert.ok(file, 'Review licence files for ' + name);
    const licence = read(new URL(file, dir));
    assert.ok(
      notices.some(
        (section) =>
          section.split('\n').some((line) => line.split(' (')[0] === name) && section.includes(licence),
      ),
      'Missing or outdated notice for ' + name,
    );
  }
  const decoder = read('../node_modules/three/examples/jsm/libs/meshopt_decoder.module.js');
  const [version] = decoder.match(/meshoptimizer [\d.]+/);
  assert.ok(notices.some((section) => section.includes(version) && section.includes('Arseny Kapoulkine')));
  assert.ok(
    notices.some((section) => section.includes('Feather (original') && section.includes('Cole Bemis')),
  );
});
