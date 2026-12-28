// Portable design data is deliberately separate from Studio's private service
// workspace. Nothing is extracted by name and no operational record is copied.
import { randomUUID } from 'node:crypto';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { z } from 'zod';
import {
  digest,
  directory,
  imageLimit,
  pngInfo,
  readFile,
  requireThat,
  StudioError,
  writeAtomic,
} from './files.mjs';
import { portablePlan } from './store.mjs';
import { hash, id } from './model.mjs';
import { versionCatalogue } from './versions.mjs';
import { verifyMarkdownClean } from './markdown-files.mjs';
import { mediaFromDisk, verifyMedia } from './archive-media.mjs';
import { agents } from './chat-models.mjs';
import { fileKind, maxChatFiles, maxChatTextBytes, safeDocument } from './chat-files.mjs';
import { portableLimit, planLimit } from './archive-limits.mjs';

const tooBig = 'The archive exceeds 384 MiB or 16,000 files. Export less history.';
const invalid = 'This Studio archive is incomplete, damaged or unsupported.';
const stale = 'The project or archive changed. Review it again.';
const messageLimit = 384000;
const decoder = new TextDecoder('utf-8', { fatal: true });
const json = (b) => JSON.parse(decoder.decode(b));
const bytesOf = (data) => Buffer.from(JSON.stringify(data));
const time = z.int().nonnegative().max(8640000000000000);
const label = z
  .string()
  .trim()
  .regex(/^[^\x00-\x1f]*$/u);
const chat = z.strictObject({ title: label.min(1).max(120), category: label.max(48), pinned: z.boolean() });
const file = z
  .strictObject({
    name: z.string().max(160),
    kind: z.enum(['text', 'image']),
    size: z.int().min(1).max(imageLimit),
    blob: hash,
  })
  .refine((f) => fileKind(f.name) === f.kind);
const message = z.strictObject({
  created: time,
  agent: agents,
  prompt: z.string(),
  reply: z.string(),
  workspace: z
    .enum([
      'canvas',
      'bible',
      'gallery',
      'ui-hud',
      'systems',
      'anim-mocap',
      'kanban',
      'sounds',
      'review',
      'general',
    ])
    .optional(),
  files: z.array(file).max(maxChatFiles),
});
const manifest = z.strictObject({
  format: z.literal('studio-project-archive-v1'),
  design: hash,
  versions: z
    .array(
      z.strictObject({
        label: z.string().trim().min(1).max(100),
        created: time,
        automatic: z.boolean(),
        digest: hash,
      }),
    )
    .max(500),
  chats: z
    .array(
      z.strictObject({
        settings: chat.optional(),
        messages: z.array(hash).min(1).max(16000),
      }),
    )
    .max(16000),
});

function attachment(bytes, meta) {
  requireThat(bytes.length === meta.size && digest(bytes) === meta.blob, invalid, 422);
  if (meta.kind === 'image') pngInfo(bytes);
  else requireThat(bytes.length <= maxChatTextBytes && safeDocument(decoder.decode(bytes)), invalid, 422);
}

function local(path, folder) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info) return false;
  requireThat(
    !info.isSymbolicLink() && (folder ? info.isDirectory() : info.isFile() && info.nlink === 1),
    invalid,
    422,
  );
  return true;
}

function source(path, max) {
  requireThat(local(path, false), invalid, 422);
  return readFile(path, max);
}

// Keep the original words and direct message attachments. Omit all execution
// state including targets, prompts assembled from context, sessions and grants.
function collectChats(project, work, add) {
  const threads = new Map();
  for (const name of readdirSync(work).sort()) {
    if (!id.safeParse(name).success) continue;
    const dir = join(work, name);
    requireThat(local(dir, true), invalid, 422);
    const row = json(source(join(dir, 'record.json'), messageLimit));
    requireThat(row.project === project && row.id === name, invalid, 422);
    const thread = id.parse(row.thread ?? project);
    let entry = threads.get(thread);
    if (!entry) {
      entry = { index: threads.size, messages: [] };
      const path = join(work, thread + '.chat.json');
      if (local(path, false)) {
        const data = json(source(path, 8192));
        requireThat(data.project === project && data.thread === thread, invalid, 422);
        entry.settings = chat.parse({ title: data.title, category: data.category, pinned: data.pinned });
      }
      threads.set(thread, entry);
    }
    const turn = message.parse({
      agent: row.agent,
      created: row.created,
      workspace: row.workspace,
      prompt: row.prompt,
      reply: row.reply ?? '',
      files: row.context?.files ?? [],
    });
    const buf = bytesOf(turn);
    requireThat(buf.length <= messageLimit - 1024, invalid, 422);
    const index = entry.messages.length;
    const path = 'chats/' + entry.index + '/' + index;
    entry.messages.push(add(path + '.json', buf));
    turn.files.forEach((meta, n) => {
      const bytes = source(join(dir, 'attachment-' + n), meta.size);
      attachment(bytes, meta);
      add(path + '/' + n, bytes);
    });
  }
  return [...threads.values()].map(({ index, ...row }) => row);
}

function stats(plan, info, bytes, media, attachments, hidden) {
  return {
    name: plan.name,
    documents: (plan.documents?.length ?? 0) + 1,
    boards: plan.boards.length,
    media,
    versions: info.versions.length,
    chats: info.chats.length,
    attachments,
    hidden,
    bytes,
    messages: info.chats.reduce((count, row) => count + row.messages.length, 0),
  };
}

// The summary and digest are rebuilt from the saved revision and optional
// logs before download. Source changes invalidate an earlier confirmation.
export function prepareArchive(store, project, options, expected) {
  const root = store.folder(project);
  const current = options.draft ? undefined : store.get(project);
  const check = () => {
    if (!current) return;
    requireThat(current.revision === options.revision, stale, 409);
    requireThat(!store.firstSync(project), 'Sync this linked project before creating an archive.', 409);
    verifyMarkdownClean(root, current);
  };
  check();
  const plan = portablePlan(current?.plan ?? options.draft);
  const files = Object.create(null);
  let count = 0,
    total = 22,
    attachments = 0,
    hidden = !!plan.humanOnly?.length;
  function add(name, data) {
    // Stored entries use 30-byte local and 46-byte central headers and ASCII names.
    total += 76 + 2 * name.length + data.length;
    requireThat(total <= portableLimit && ++count <= 16000, tooBig, 413);
    requireThat(!Object.hasOwn(files, name), invalid, 422);
    files[name] = expected || !current ? data : null;
    return digest(data);
  }
  const media = new Map();
  const disk = mediaFromDisk(root);
  const design = (name, value) => {
    const bytes = bytesOf(value);
    requireThat(bytes.length <= planLimit, tooBig, 413);
    hidden ||= !!value.humanOnly?.length;
    verifyMedia(
      value,
      (spec) => {
        const bytes = disk(spec);
        add(spec.path, bytes);
        return bytes;
      },
      media,
    );
    return add(name, bytes);
  };
  const info = {
    format: 'studio-project-archive-v1',
    design: design('design.json', plan),
    versions: [],
    chats: [],
  };
  const work = join(root, 'work');
  if (current && (options.versions || options.chats) && local(work, true)) {
    const dir = join(work, 'versions');
    const index = join(dir, 'index.json');
    if (options.versions && local(dir, true) && local(index, false)) {
      const saved = versionCatalogue.parse(json(source(index, 768 * 1024)));
      requireThat(saved.project === project, invalid, 422);
      info.versions = saved.versions.map((row, i) => {
        const bytes = source(join(dir, row.id + '.json'), planLimit);
        requireThat(digest(bytes) === row.digest, invalid, 422);
        return {
          label: row.label,
          created: row.created,
          automatic: row.automatic,
          digest: design('versions/' + i + '.json', portablePlan(json(bytes))),
        };
      });
    }
    if (options.chats) {
      info.chats = collectChats(project, work, (name, data) => {
        if (!name.endsWith('.json')) attachments++;
        return add(name, data);
      });
    }
  }
  const index = bytesOf(manifest.parse(info));
  requireThat(index.length <= planLimit, tooBig, 413);
  const fingerprint = digest(index);
  add('archive-' + fingerprint + '.json', index);
  const summary = stats(plan, info, total, media.size, attachments, hidden);
  if (!expected && current) return { summary, fingerprint };
  requireThat(!current || fingerprint === expected, stale, 409);
  const bytes = zipSync(files, { level: 0 });
  requireThat(bytes.length === total, invalid, 422);
  if (current) {
    requireThat(store.get(project).revision === current.revision, stale, 409);
    check();
  }
  return { bytes, summary };
}

// Read only our bounded, uncompressed ZIP format. Entry names are lookup keys,
// never filesystem paths. Reject duplicate and unreferenced entries, including
// compressed data, before any restoration can become visible.
function unpack(bytes) {
  requireThat(bytes.length <= portableLimit, tooBig, 413);
  const names = new Set();
  let length = 22;
  const files = unzipSync(bytes, {
    filter({ name, size, originalSize, attrs, compression }) {
      length += 76 + name.length * 2 + size;
      requireThat(
        length <= bytes.length &&
          names.size < 16000 &&
          !names.has(name) &&
          /^[a-z0-9./-]{1,128}$/.test(name) &&
          !name.includes('..') &&
          !name.startsWith('/') &&
          !attrs &&
          !compression &&
          size === originalSize &&
          size > 0 &&
          size <= 16 * 1024 * 1024,
        invalid,
        422,
      );
      names.add(name);
      return true;
    },
  });
  requireThat(length === bytes.length, invalid, 422);
  const take = (path, max, checksum) => {
    requireThat(names.delete(path) && Object.hasOwn(files, path), invalid, 422);
    const data = files[path];
    requireThat(data.byteLength <= max && (!checksum || digest(data) === checksum), invalid, 422);
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  };
  const header = [...names].find((name) => /^archive-[a-f0-9]{64}\.json$/.test(name));
  requireThat(header, invalid, 422);
  const info = manifest.parse(json(take(header, planLimit, header.slice(8, -5))));
  return { take, info, names };
}

function writeConversation(dir, project, row, messages) {
  const thread = randomUUID();
  const work = directory(join(dir, 'work'));
  if (row.settings)
    writeAtomic(
      join(work, thread + '.chat.json'),
      bytesOf({ ...row.settings, project, thread, revision: randomUUID() }),
    );
  for (const { turn, files } of messages()) {
    const key = randomUUID();
    const folder = directory(join(work, key));
    const { created, agent, prompt, reply, workspace } = turn;
    const record = bytesOf({
      id: key,
      project,
      thread,
      agent,
      created,
      updated: created,
      workspace,
      mode: 'Ask',
      status: 'archived',
      revision: key,
      prompt,
      reply,
      context: turn.files.length ? { files: turn.files } : {},
      events: [],
      images: [],
    });
    requireThat(record.length <= messageLimit, invalid, 422);
    files.forEach((bytes, i) => writeAtomic(join(folder, 'attachment-' + i), bytes));
    writeAtomic(join(folder, 'record.json'), record);
  }
}

export function readArchive(store, bytes, expected) {
  const fingerprint = digest(bytes);
  requireThat(!expected || fingerprint === expected, stale, 409);
  try {
    const { take, info, names } = unpack(bytes);
    const read = (spec) => take(spec.path, spec.limit);
    const plan = portablePlan(json(take('design.json', planLimit, info.design)));
    let hidden = !!plan.humanOnly?.length,
      attachments = 0;
    // Review runs entirely in memory. Confirmation reruns the same validation
    // against the exact bytes, staging only validated records and hashed media.
    function history(dir, item, verify) {
      const folder =
        dir && info.versions.length ? directory(join(directory(join(dir, 'work')), 'versions')) : null;
      const versions = info.versions.map((row, i) => {
        const saved = portablePlan(json(take('versions/' + i + '.json', planLimit, row.digest)));
        verify(saved);
        hidden ||= !!saved.humanOnly?.length;
        if (!folder) return;
        const id = randomUUID();
        const data = bytesOf(saved);
        requireThat(data.length <= planLimit, invalid, 422);
        writeAtomic(join(folder, id + '.json'), data);
        return { ...row, id, revision: randomUUID(), digest: digest(data) };
      });
      if (folder)
        writeAtomic(
          join(folder, 'index.json'),
          bytesOf(versionCatalogue.parse({ project: item.id, versions })),
        );
      for (const [i, row] of info.chats.entries()) {
        function* messages() {
          for (const [n, hash] of row.messages.entries()) {
            const path = 'chats/' + i + '/' + n;
            const turn = message.parse(json(take(path + '.json', messageLimit - 1024, hash)));
            const files = turn.files.map((meta, j) => {
              const data = take(path + '/' + j, meta.size);
              attachment(data, meta);
              attachments++;
              return data;
            });
            yield { turn, files };
          }
        }
        if (dir) writeConversation(dir, item.id, row, messages);
        else
          for (const _ of messages()) {
            /* Validate each attachment. */
          }
      }
      requireThat(!names.size, invalid, 422);
    }
    if (expected) {
      const { id, markdownWarning } = store.restore(plan, read, history);
      return { id, markdownWarning };
    }
    const cache = new Map();
    const verify = (value) => verifyMedia(value, read, cache);
    verify(plan);
    history(undefined, undefined, verify);
    return { summary: stats(plan, info, bytes.length, cache.size, attachments, hidden), fingerprint };
  } catch (error) {
    if (error instanceof StudioError || error.code === 'ENOSPC') throw error;
    throw new StudioError(invalid, 422);
  }
}
