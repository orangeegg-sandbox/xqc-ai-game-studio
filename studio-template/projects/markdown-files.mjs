import { lstatSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { directory, readFile, locked, requireThat, digest, writeAtomic, StudioError } from './files.mjs';
import { imagesOf, planSchema } from './model.mjs';
import { addedBibleImages } from './markdown-images.mjs';
import { retainLinks } from './design.mjs';
import { visibility } from './audience.mjs';
import { markdownPages, importPage, instructions } from './markdown-pages.mjs';

const limit = 8 * 1024 * 1024;
const conflict = 'Markdown changed again. Refresh the list before choosing a version.';
const unsafe = 'Use a local Markdown workspace without links or reserved names.';
const stat = (path) => lstatSync(path, { throwIfNoEntry: false });
const key = (name) => name.normalize('NFC').toLowerCase();
const validFile = (name) =>
  name.length <= 170 &&
  /^[^\\/:*?"<>|\x00-\x1f]+\.md$/iu.test(name) &&
  !/^(con|nul|aux|prn|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(name) &&
  !name.startsWith('.');
const validPath = (path) => {
  const [folder, name, ...extra] = path.split('/');
  return (
    path === 'README.md' ||
    (['canvas', 'game-bible'].includes(folder) && !extra.length && !!name && validFile(name))
  );
};
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const index = z.strictObject({
  format: z.literal(1),
  project: z.uuid(),
  privacy: hash,
  pages: z
    .array(
      z.strictObject({
        id: z.union([z.uuid(), z.literal('overview'), z.literal('index')]),
        path: z.string().refine(validPath),
        hash,
        parts: z.array(hash).max(201).optional(),
      }),
    )
    .max(262),
});

// A base hash for each section lets two writers edit unrelated sections on
// the same page without a prompt. Never store a second copy of private text.
const blocks = (text) => text.replace(/\r\n?/g, '\n').split(/(?=^<!-- studio:section )/m);
function mergePage(old, studio, file) {
  if (!old?.parts) return;
  const a = blocks(studio),
    b = blocks(file);
  if (a.length !== b.length || a.length !== old.parts.length) return;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i] || digest(a[i]) === old.parts[i]) continue;
    if (digest(b[i]) !== old.parts[i]) return;
    b[i] = a[i];
  }
  return b.join('');
}

function comparison(studio, file) {
  const clean = (text) =>
    text
      ?.replace(/^<!-- studio:(?:section|document|board) [^\n]* -->\r?\n/gm, '')
      .replace(/^<!-- studio:tags \[\] -->\r?\n/gm, '')
      .replace(/^<!-- studio:tags (.+) -->$/gm, 'Tags $1');
  const a = clean(studio),
    b = clean(file);
  let i = 0;
  while (a?.[i] !== undefined && a[i] === b?.[i]) i++;
  const start = Math.max(0, i - 480);
  const part = (s) =>
    s === undefined
      ? undefined
      : (start ? '…\n' : '') + s.slice(start, start + 5000) + (s.length > start + 5000 ? '\n…' : '');
  return { studio: part(a), file: part(b) };
}

export const syncRequest = z.strictObject({
  revision: z.uuid(),
  automatic: z.boolean().optional(),
  resolve: z.strictObject({ ticket: hash, choice: z.enum(['studio', 'file']) }).optional(),
});

// An idle tab should not read and render a whole project every five seconds.
// Cache only a clean check and only while all the file identities match.
// The manual Sync button always does a full scan.
const lastCheck = new WeakMap();
function stamp(root) {
  const entries = [];
  function add(path, folder = false) {
    const s = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    if (!s || s.isSymbolicLink() || (folder ? !s.isDirectory() : !s.isFile() || s.nlink !== 1n)) return false;
    entries.push([path, s.ino, s.mtimeNs, s.ctimeNs, s.size].join(':'));
    return true;
  }
  const dir = join(root, '.gamestudio');
  if (
    !add(dir, true) ||
    !add(join(root, 'project.json')) ||
    !add(join(dir, '.state.json')) ||
    !add(join(dir, 'README.md')) ||
    !add(join(root, 'AGENTS.md')) ||
    !add(join(root, 'CLAUDE.md'))
  )
    return;
  for (const folder of ['game-bible', 'canvas']) {
    const path = join(dir, folder);
    if (!add(path, true)) return;
    const names = readdirSync(path);
    if (names.length > 400) return;
    for (const name of names) if (!add(join(path, name))) return;
  }
  return digest(JSON.stringify(entries));
}

function read(path, max = limit) {
  const info = stat(path);
  if (!info) return;
  requireThat(info.isFile() && !info.isSymbolicLink() && info.nlink === 1, unsafe);
  const bytes = readFile(path, max);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new StudioError('Use UTF-8 for Markdown files.');
  }
  return { text, bytes, hash: digest(bytes) };
}

function existingIndex(dir, project) {
  const statePath = join(dir, '.state.json');
  const raw = read(statePath, 256 * 1024);
  if (!raw)
    requireThat(
      !readdirSync(dir).length,
      'An existing .gamestudio folder has no Studio index. Its files were left untouched.',
      409,
    );
  const state = raw ? index.parse(JSON.parse(raw.text)) : { pages: [], project };
  requireThat(
    state.project === project &&
      new Set(state.pages.map((r) => r.id)).size === state.pages.length &&
      new Set(state.pages.map((r) => key(r.path))).size === state.pages.length &&
      state.pages.every((r) => (r.id === 'index') === (r.path === 'README.md')),
    unsafe,
  );
  return {statePath,raw,state};
}
export function validateMarkdownIdentity(root, project) {
  const dir=join(root,'.gamestudio');
  if(stat(dir))existingIndex(dir,project);
}
function workspace(root,item) {
  const dir=directory(join(root,'.gamestudio'));
  const {statePath,raw,state}=existingIndex(dir,item.id);
  const entries = new Map(state.pages.map((r) => [r.id, r]));
  for (const folder of ['game-bible', 'canvas']) directory(join(dir, folder));
  const { hidden, media } = visibility(item.plan);
  const privacy = digest(JSON.stringify([...hidden, ...media].sort()));
  return { dir, statePath, state, entries, privacy, raw };
}

function filename(title) {
  const base = String(title)
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\x00-\x1f]+/gu, '-')
    .trim()
    .slice(0, 96)
    .replace(/[\uD800-\uDBFF]$/u, '')
    .replace(/[ .]+$/u, '');
  return validFile(base + '.md') ? base : 'Untitled';
}

function render(ws, item, approved = new Map(), publishing = false) {
  const used = new Set([...ws.entries.values(), ...approved.values()].map((row) => key(row.path)));
  return markdownPages(item.plan, (entry, folder) => {
    const before = ws.entries.get(entry.id);
    const accept = approved.get(entry.id);
    const known = accept?.path ?? before?.path;
    const title = folder === 'game-bible' ? entry.title.trim().replace(/\.md$/iu, '') : entry.title;
    const base = folder + '/' + filename(title);
    let path = base + '.md';
    if (known) {
      requireThat(known.startsWith(folder + '/') && validPath(known), unsafe);
      // A custom filename chosen outside Studio survives ordinary edits. Only
      // a title change on our last clean export may move an owned page.
      if (!publishing || folder !== 'game-bible' || known !== before?.path || known === path) return known;
      const prior = read(join(ws.dir, known));
      const header = '<!-- studio:document ' + entry.id + ' -->\n# ';
      if (
        !prior ||
        prior.hash !== (accept ? accept.hash : before.hash) ||
        !prior.text.startsWith(header) ||
        prior.text.startsWith(header + entry.title + '\n')
      )
        return known;
    }
    for (let n = 2; used.has(key(path)) || stat(join(ws.dir, path)); n++) {
      if (known && key(known) === key(path)) return path;
      requireThat(n <= 512, 'Too many files with the same name.');
      path = base + ' (' + n + ').md';
    }
    used.add(key(path));
    return path;
  });
}

// Never replace an unrelated destination, even if it appears after allocation.
// On case-insensitive volumes a case-only rename refers to the same file.
function movePage(root, dir, before, page, accept) {
  const destination = join(dir, page.path);
  const { text } = page;
  const source = join(dir, before.path);
  const old = read(source);
  requireThat(
    old &&
      old.hash === (accept ? accept.hash : before.hash) &&
      old.text.startsWith('<!-- studio:document ' + before.id + ' -->\n'),
    conflict,
    409,
  );
  if (accept) recovery(root, old.bytes);
  if (stat(destination)) {
    const a = lstatSync(source, { bigint: true }),
      b = lstatSync(destination, { bigint: true });
    requireThat(
      key(before.path) === key(page.path) &&
        a.ino !== 0n &&
        a.ino === b.ino &&
        a.dev === b.dev &&
        b.nlink === 1n &&
        b.isFile(),
      conflict,
      409,
    );
    renameSync(source, destination);
    writePage(destination, text, old);
    return;
  }
  writePage(destination, text);
  // If the old file changed in the meantime keep the external edit. Remove
  // only the exact new copy we created, so the next sync can resolve it.
  try {
    requireThat(read(source)?.hash === old.hash, conflict, 409);
    unlinkSync(source);
  } catch (error) {
    if (read(destination)?.hash === digest(text)) unlinkSync(destination);
    throw error;
  }
}

function recovery(root, data) {
  const backup = directory(join(directory(join(root, 'work')), 'markdown-recovery'));
  writeFileSync(join(backup, randomUUID() + '.txt'), data, { flag: 'wx', mode: 0o600 });
}

function writePage(path, text, prior) {
  requireThat(Buffer.byteLength(text) <= limit, 'Markdown page exceeds 8 MB.');
  if (!prior) writeFileSync(path, text, { flag: 'wx', mode: 0o600 });
  else {
    requireThat(read(path)?.hash === prior.hash, conflict, 409);
    writeAtomic(path, text);
  }
}

function installGuide(root, name, data) {
  const path = join(root, name);
  if (!stat(path)) writeFileSync(path, data, { flag: 'wx', mode: 0o600 });
}

// Only update owned files whose bytes still match the last export. A newer
// editor copy stays in place until it is imported or the author chooses a side.
export function publishMarkdown(root, item, approved = new Map()) {
  const ws = workspace(root, item);
  const pages = render(ws, item, approved, true);
  const entries = [];
  const privateChange = ws.state.privacy && ws.privacy !== ws.state.privacy;
  for (const [id, page] of pages) {
    const before = ws.entries.get(id),
      accept = approved.get(id);
    const path = join(ws.dir, page.path);
    const disk = read(path);
    const hash = digest(page.text);
    const pieces = page.sections && blocks(page.text);
    const current = {
      id,
      path: page.path,
      hash,
      ...(pieces && pieces.length === page.sections.length + 1
        ? { parts: pieces.map((v) => digest(v)) }
        : {}),
    };
    if (before && page.path !== (accept?.path ?? before.path)) {
      movePage(root, ws.dir, before, page, accept);
    } else if (disk?.hash !== hash) {
      if (accept && disk?.hash !== accept.hash) {
        if (before) entries.push(before);
        continue;
      }
      if (!accept && before && disk?.hash !== before.hash && !(privateChange && hash !== before.hash)) {
        entries.push(before);
        continue;
      }
      if (!before && !accept && disk)
        throw new StudioError('A Markdown file already exists. No file was overwritten.', 409);
      if (disk && (accept || disk.hash !== before?.hash)) recovery(root, disk.bytes);
      writePage(path, page.text, disk);
    }
    entries.push(current);
  }
  for (const [id, old] of ws.entries) {
    if (pages.has(id)) continue;
    const path = join(ws.dir, old.path),
      disk = read(path);
    if (!disk) continue;
    // A removed or newly hidden record cannot remain in the agent view.
    requireThat(
      disk.text.startsWith(
        '<!-- studio:' + (old.path.startsWith('canvas/') ? 'board ' : 'document ') + id + ' -->',
      ),
      'An unrecognised file replaced a Studio page. Move it out of the Markdown folder and sync again.',
      409,
    );
    if (disk.hash !== old.hash) recovery(root, disk.bytes);
    requireThat(read(path)?.hash === disk.hash, conflict, 409);
    unlinkSync(path);
  }
  const next = JSON.stringify({ format: 1, project: item.id, privacy: ws.privacy, pages: entries });
  if (ws.raw?.text !== next) writePage(ws.statePath, next, ws.raw);
  installGuide(root, 'AGENTS.md', instructions);
  installGuide(root, 'CLAUDE.md', instructions);
  return { directory: ws.dir, pages: entries.length - 1 };
}

function inspect(root, item) {
  const ws = workspace(root, item);
  const pages = render(ws, item);
  const tracked = new Map([...ws.entries.values()].map((row) => [key(row.path), row]));
  const files = readdirSync(join(ws.dir, 'game-bible')).filter(
    (file) => !file.startsWith('.') && /\.md$/iu.test(file),
  );
  requireThat(files.length <= 300, 'Too many Markdown files. Use up to 300 files.');
  const rows = [];
  let bytes = 0;
  for (const path of new Set(
    [...tracked.values()]
      .map((r) => r.path)
      .concat(files.map((n) => 'game-bible/' + n).filter((n) => !tracked.has(key(n)))),
  )) {
    requireThat(validPath(path), unsafe);
    const old = tracked.get(key(path));
    const disk = read(join(ws.dir, path));
    if (old && old.hash === disk?.hash) continue;
    bytes += disk?.bytes.length ?? 0;
    requireThat(bytes <= 16 * 1024 * 1024, 'Review up to 16 MB of external changes at once.');
    rows.push({ path, old, disk });
  }
  // A rename is safe only when the old file is absent and exactly one file
  // still identifies the same managed page. Moving it never changes its ID.
  for (const removed of rows.filter((r) => r.old && !r.disk && r.path.startsWith('game-bible/'))) {
    const moved = rows.filter(
      (r) => !r.old && r.disk?.text.startsWith('<!-- studio:document ' + removed.old.id + ' -->'),
    );
    if (moved.length === 1) {
      moved[0].old = removed.old;
      rows.splice(rows.indexOf(removed), 1);
    }
  }
  return rows.map(({ path, old, disk }) => {
    const page = pages.get(old?.id);
    const reason = !disk
      ? 'Missing file'
      : !path.startsWith('game-bible/')
        ? 'Generated reference'
        : old && (!page || digest(page.text) !== old.hash)
          ? 'Both versions changed'
          : '';
    return { path, old, disk, page, reason, ticket: ticketFor(item.revision, path, disk, old) };
  });
}
const ticketFor = (revision, path, disk, old) =>
  digest(JSON.stringify([revision, path, disk?.hash, old?.hash]));

export function verifyMarkdownClean(root, item) {
  requireThat(!inspect(root,item).length,'Review external Markdown changes before continuing.',409);
}

export function syncMarkdown(store, id, payload) {
  const { revision, resolve, automatic } = syncRequest.parse(payload);
  const root = store.folder(id);
  if (automatic && store.firstSync?.(id)) return {
    directory:join(root,'.gamestudio'),pages:0,imported:[],conflicts:[],pending:true,
  };
  const signature = stamp(root);
  const prior = lastCheck.get(store);
  if (
    automatic &&
    !resolve &&
    signature &&
    prior?.id === id &&
    prior.revision === revision &&
    prior.signature === signature
  )
    return prior.status;
  let item = store.get(id);
  requireThat(revision === item.revision, 'Project changed. Refresh before importing Markdown.', 409);
  const status = locked(root, () => {
    requireThat(store.get(id).revision === revision, conflict, 409);
    return publishMarkdown(root, item);
  });
  const changes = inspect(root, item);
  if (resolve)
    requireThat(
      changes.some((row) => row.ticket === resolve.ticket),
      conflict,
      409,
    );
  const accepted = new Map(),
    conflicts = [];
  let plan = item.plan;
  let available;
  for (const row of changes) {
    const { path, old, disk, page, ticket } = row;
    const action = resolve?.ticket === ticket ? resolve.choice : undefined;
    if (action === 'studio') {
      requireThat(old && page && old.path === path, conflict, 409);
      accepted.set(old.id, { path, hash: disk?.hash });
      continue;
    }
    let reason = row.reason,
      candidate;
    if (disk && path.startsWith('game-bible/')) {
      try {
        const merged =
          reason === 'Both versions changed' && page && !action
            ? mergePage(old, page.text, disk.text)
            : undefined;
        if (merged !== undefined) reason = '';
        const parsed = importPage(plan, path, merged ?? disk.text, old?.id);
        const next = retainLinks(parsed.plan, plan);
        const valid = planSchema.parse(next);
        for (const key of addedBibleImages(plan, valid)) {
          if (!available) {
            available = imagesOf(item.plan);
            for (const blob of visibility(item.plan).media) available.delete(blob);
          }
          requireThat(available.has(key), 'Use a shared project image or paste the image in Studio.');
        }
        requireThat(
          Buffer.byteLength(JSON.stringify(valid)) < 6 * 1024 * 1024 - 256,
          'The resulting project exceeds its size limit.',
        );
        candidate = { plan: valid, id: parsed.id };
      } catch (error) {
        reason =
          error instanceof StudioError
            ? error.message
            : 'Check the Markdown format, tag names and project limits.';
      }
    }
    if (action === 'file') requireThat(candidate, conflict, 409);
    if (candidate && (!reason || action === 'file')) {
      plan = candidate.plan;
      accepted.set(candidate.id, { path, hash: disk.hash });
    } else {
      conflicts.push({
        path,
        ticket,
        reason,
        canUse: !!candidate,
        canRestore: !!page && old.path === path,
        ...comparison(page?.text, disk?.text),
      });
    }
  }
  const verify = () => {
    for (const entry of accepted.values())
      requireThat(read(join(status.directory, entry.path))?.hash === entry.hash, conflict, 409);
  };
  const imported = [];
  for (const value of accepted.values()) imported.push(value.path);
  const changed = JSON.stringify(plan) !== JSON.stringify(item.plan);
  if (changed)
    item = store.save(
      id,
      revision,
      plan,
      (commit) => {
        verify();
        commit();
      },
      accepted,
    );
  else if (accepted.size)
    locked(root, () => {
      requireThat(store.get(id).revision === revision, conflict, 409);
      verify();
      publishMarkdown(root, item, accepted);
    });
  const published = workspace(root, item);
  const modified = {};
  for (const [key, entry] of published.entries) {
    if (!entry.path.startsWith('game-bible/')) continue;
    const info = stat(join(published.dir, entry.path));
    if (info?.isFile()) modified[key] = info.mtimeMs;
  }
  if (changed) {
    for (const entry of conflicts) {
      const row = changes.find((r) => r.ticket === entry.ticket);
      entry.ticket = ticketFor(item.revision, row.path, row.disk, row.old);
    }
    status.pages = published.entries.size - 1;
  }
  const result = { ...status, modified, imported, conflicts, ...(changed ? { item } : {}) };
  if(!automatic)store.enableSync?.(id);
  if (!changed && !imported.length && !conflicts.length && signature && stamp(root) === signature)
    lastCheck.set(store, { id, revision, signature, status: result });
  return result;
}
