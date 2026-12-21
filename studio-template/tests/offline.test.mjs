import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { zipSync, strToU8 } from 'fflate';
import { sources, unpack, latest, loadRevision } from '../library/catalog.mjs';
import { readCurrent } from '../library/store.mjs';

test('the three pinned, attributed collections can be read offline', () => {
  for (const key of Object.keys(sources)) {
    const pack = readCurrent(key);
    assert.equal(pack.id, key);
    assert.ok(pack.entries.length > 0);
    assert.match(pack.hash, /^[0-9a-f]{64}$/);
  }
});

test('remote endpoints are fixed, bounded and reject invalid revisions', async () => {
  const revision = 'd'.repeat(40);
  const fake = async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(url, 'https://api.github.com/repos/GoogleChrome/modern-web-guidance/commits/main');
    return new Response(revision);
  };
  assert.equal(await latest('web', fake), revision);
  await assert.rejects(latest('unknown', fake));
  await assert.rejects(latest('web', async () => new Response('x'.repeat(200))));
  await assert.rejects(loadRevision('web', 'not-a-revision', fake));
  const prefix = 'modern-web-guidance-' + revision + '/';
  const archive = zipSync({
    [prefix + 'README.md']: strToU8('CC BY 4.0'),
    [prefix + 'skills/modern-web-guidance/guides/css/flex.md']: strToU8('# Example\n\nLayout example'),
    [prefix + 'skills/modern-web-guidance/SKILL.md']: strToU8('excluded skill'),
    [prefix + 'scripts/installer.js']: strToU8('excluded tool'),
  });
  const pack = await loadRevision('web', revision, async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(url, 'https://codeload.github.com/GoogleChrome/modern-web-guidance/zip/' + revision);
    return new Response(archive);
  });
  assert.equal(pack.entries.length, 1);
  assert.equal(pack.entries[0].title, 'Example');
  assert.doesNotMatch(JSON.stringify(pack), /excluded/);
  assert.throws(
    () => unpack('web', revision, zipSync({ [prefix + 'README.md']: strToU8('No reuse terms') })),
    /licens/,
  );
});

test('stdio client can search and read but cannot initiate a network update', () => {
  const requests = [
    { method: 'initialize', params: { protocolVersion: '2025-11-25' } },
    { method: 'notifications/initialized' },
    { method: 'tools/list' },
    {
      method: 'tools/call',
      params: { name: 'search_guides', arguments: { collection: 'blueprint', query: '鏡頭震動' } },
    },
    {
      method: 'tools/call',
      params: { name: 'read_guide', arguments: { collection: 'texel', id: 'screen-space-reflections' } },
    },
    { method: 'tools/call', params: { name: 'update', arguments: {} } },
    {
      method: 'tools/call',
      params: { name: 'search_guides', arguments: { collection: 'other', query: 'example' } },
    },
  ];
  const input =
    requests.map((r, i) => JSON.stringify({ ...r, jsonrpc: '2.0', id: i === 1 ? undefined : i })).join('\n') +
    '\n';
  const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/library-mcp.mjs'], {
    input,
    encoding: 'utf8',
    timeout: 10000,
  });
  assert.equal(status, 0, stderr);
  const rows = stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    rows.map((r) => r.id),
    [0, 2, 3, 4, 5, 6],
  );
  assert.equal(rows[1].result.tools.length, 2);
  assert.match(rows[2].result.content[0].text, /Camera shake/i);
  assert.match(rows[3].result.content[0].text, /## How it works/);
  assert.equal(rows[4].error.code, -32602);
  assert.equal(rows[5].error.code, -32602);
});
