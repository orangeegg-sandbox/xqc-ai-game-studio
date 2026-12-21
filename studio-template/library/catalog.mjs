import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
import { texel } from './texel.mjs';
import { blueprint } from './blueprint.mjs';
import { web } from './web.mjs';

// These paths are code-reviewed. A browser request cannot supply a URL or an archive path.
export const sources = {
  texel: {
    name: 'TexelAtlas',
    repo: 'wrong-nebula/texelatlas',
    format: texel,
    match: /^data\/(?:(?:techniques|sources)\/[^/]+|taxonomy)\.json$/,
    license: 'README.md',
    credit: 'Texel by wrong-nebula and cited authors. Selected text, metadata and source credits.',
  },
  blueprint: {
    name: 'Blueprint Bin',
    repo: 'portons/blueprintbin',
    format: blueprint,
    match:
      /^content\/(?:upstream|packs\/[^/]+|techniques\/[^/]+\/(?:technique|implementations\/[^/]+))\.json$/,
    license: 'CONTENT-LICENSE.md',
    credit:
      'Blueprint Bin contributors. Guide text and packs reformatted for offline use. Upstream code retains its own licence.',
  },
  web: {
    name: 'Modern Web Guidance',
    repo: 'GoogleChrome/modern-web-guidance',
    format: web,
    match: /^skills\/modern-web-guidance\/guides\/[^/]+\/[^/]+\.md$/,
    license: 'README.md',
    credit:
      'Modern Web Guidance contributors. Includes material derived from MDN Web Docs by Mozilla Contributors and from W3C, WHATWG and IETF. Deduplicated guides with extracted summaries.',
  },
};

export function source(id) {
  if (!Object.hasOwn(sources, id)) throw Error('Unknown collection.');
  return sources[id];
}

export function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function snapshot(id, revision, entries) {
  const config = source(id);
  if (!/^[a-f0-9]{40}$/.test(revision) || !Array.isArray(entries) || !entries.length || entries.length > 3000)
    throw Error('Invalid catalogue version or size.');
  const seen = new Set();
  for (const entry of entries) {
    if (
      !entry ||
      ['title', 'path', 'id', 'summary', 'body', 'category'].some(
        (k) =>
          typeof entry[k] !== 'string' ||
          !entry[k].trim() ||
          entry[k].length > 256_000 ||
          entry[k].includes('\0'),
      ) ||
      !config.match.test(entry.path) ||
      seen.has(entry.id)
    )
      throw Error('Invalid or duplicate document in ' + id + ': ' + entry?.id);
    seen.add(entry.id);
  }
  return { id, revision, entries, hash: digest({ id, revision, entries }) };
}

export function unpack(id, revision, bytes) {
  const config = source(id);
  const prefix = config.repo.split('/')[1] + '-' + revision + '/';
  const paths = new Set();
  let size = 0;
  const selected = unzipSync(bytes, {
    filter(file) {
      if (!file.name.startsWith(prefix)) throw Error('The archive does not match the requested version.');
      const relative = file.name.slice(prefix.length);
      if (relative !== config.license && !config.match.test(relative)) return false;
      size += file.originalSize;
      if (
        !/^[a-zA-Z0-9._/-]+$/.test(relative) ||
        relative.includes('..') ||
        paths.has(relative) ||
        paths.size >= 5000 ||
        file.originalSize > 512_000 ||
        size > 18_000_000
      )
        throw Error('Unexpected archive contents.');
      paths.add(relative);
      return true;
    },
  });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const files = new Map();
  for (const path of paths) files.set(path, decoder.decode(selected[prefix + path]));
  const notice = files.get(config.license) || '';
  if (!/creativecommons\.org\/licenses\/by\/4\.0|CC[- ]BY[- ]4\.0/i.test(notice))
    throw Error('Review upstream licensing before updating.');
  files.delete(config.license);
  const entries = config.format(files);
  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return snapshot(id, revision, entries);
}

async function download(url, limit, accept, request) {
  const response = await request(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(120_000),
    headers: { 'User-Agent': 'Studio-Offline-Library', Accept: accept },
  });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw Error('Source download unavailable or too large (HTTP ' + response.status + ').');
  }
  const pieces = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > limit) throw Error('Source download exceeded size limit.');
    pieces.push(chunk);
  }
  return Buffer.concat(pieces, length);
}

export async function latest(id, request = fetch) {
  const repo = source(id).repo;
  const bytes = await download(
    'https://api.github.com/repos/' + repo + '/commits/main',
    128,
    'application/vnd.github.sha',
    request,
  );
  const revision = bytes.toString('ascii').trim();
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('No valid revision returned.');
  return revision;
}

export async function loadRevision(id, revision, request = fetch) {
  const repo = source(id).repo;
  if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Invalid revision.');
  const bytes = await download(
    'https://codeload.github.com/' + repo + '/zip/' + revision,
    70_000_000,
    'application/zip',
    request,
  );
  return unpack(id, revision, bytes);
}
