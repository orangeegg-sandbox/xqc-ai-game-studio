import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { id } from './model.mjs';
import { chatLabel } from './chat-label.mjs';
import { locked, readFile, requireThat, writeAtomic } from './files.mjs';

const line = z
  .string()
  .trim()
  .regex(/^[^\x00-\x1f]*$/);
const changes = z.strictObject({
  revision: id.nullable(),
  title: line.min(1).max(120),
  category: line.max(48),
  pinned: z.boolean(),
});
const meta = changes.extend({ revision: id, thread: id, project: id });
const search = z.strictObject({ query: z.string().trim().max(160) });
const short = (value, length) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, length);
const order = (a, b) => a.created - b.created || a.id.localeCompare(b.id);
const turnThread = (job) => job.thread ?? job.project;
const pageSize = 80;
// A screen may be a Bible section and a sound may be a shared audio asset.
// Record where the author worked separately from the agent's selection.
const tabKinds = {
  canvas: 'board',
  bible: 'section',
  gallery: 'asset',
  'ui-hud': 'hud',
  'anim-mocap': 'animation',
  kanban: 'task',
  sounds: 'sound',
  review: 'review',
  general: 'general',
};

// The work log remains authoritative. Old projects have one continuous chat
// under their project ID. No job, attachment or approval is rewritten.
export function chatHistory(directoryFor, records, read) {
  const location = (project, thread) => join(directoryFor(project), id.parse(thread) + '.chat.json');
  function settings(project, thread) {
    const file = location(project, thread);
    if (!existsSync(file)) return { title: '', category: '', pinned: false, revision: null };
    const info = meta.parse(JSON.parse(readFile(file, 8192)));
    requireThat(info.project === project && info.thread === thread, 'Chat identity changed.', 409);
    return info;
  }
  function edit(project, thread, input) {
    const { anchor, ...fields } = changes.extend({ anchor: id }).parse(input);
    requireThat(turnThread(read(project, anchor)) === thread, 'Choose a chat in this project.', 409);
    return locked(directoryFor(project), () => {
      const current = settings(project, thread);
      requireThat(
        current.revision === fields.revision,
        'This chat changed. Reopen history and try again.',
        409,
      );
      const next = { ...fields, project, thread, revision: randomUUID() };
      writeAtomic(location(project, thread), JSON.stringify(next));
      return next;
    });
  }
  function catalogue(project, input = { query: '' }) {
    const query = search.parse(input).query.toLowerCase();
    const rows = new Map();
    for (const job of records(project)) {
      const key = turnThread(job);
      let row = rows.get(key);
      if (!row) {
        row = {
          ...settings(project, key),
          id: key,
          count: 0,
          pending: 0,
          kinds: [],
          created: job.created,
          first: job.id,
          lastTime: -1,
          updated: 0,
        };
        rows.set(key, row);
      }
      const selected = job.context?.selection;
      const kind = tabKinds[job.workspace] ?? selected?.kind ?? (job.reference ? 'review' : 'general');
      const subject = short(selected?.title || job.context?.review?.title, 160);
      if (!row.kinds.includes(kind)) row.kinds.push(kind);
      row.count++;
      if (job.status === 'waiting') row.pending++;
      row.updated = Math.max(row.updated, job.updated ?? job.created);
      if (order(job, { created: row.created, id: row.first }) <= 0) {
        row.first = job.id;
        row.created = job.created;
        row.auto = chatLabel(job.prompt);
      }
      if (job.created >= row.lastTime) {
        row.lastTime = job.created;
        row.agent = job.agent;
        row.subject = subject;
        row.kind = kind;
        row.preview = chatLabel(job.reply || job.prompt, 150);
      }
      if (!query || job.created < (row.hitTime ?? 0)) continue;
      for (const value of [
        job.prompt,
        job.reply,
        subject,
        selected?.detail,
        job.reportedModel,
        job.generation?.model,
        ...(job.context?.files ?? []).map((f) => f.name),
      ]) {
        if (typeof value !== 'string') continue;
        const pos = value.toLowerCase().indexOf(query);
        if (pos < 0) continue;
        row.hit = job.id;
        row.hitTime = job.created;
        row.snippet = (pos > 40 ? '…' : '') + short(value.slice(Math.max(pos - 40, 0)), 200);
        break;
      }
    }
    const chats = [];
    const categories = new Set();
    for (const row of rows.values()) {
      if (row.category) categories.add(row.category);
      if (
        query &&
        !row.hit &&
        ![row.title || row.auto, row.category, row.agent].some((s) => s.toLowerCase().includes(query))
      )
        continue;
      const { auto, lastTime, hitTime, ...item } = row;
      chats.push({ ...item, title: item.title || auto });
    }
    chats.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
    return { chats, categories: [...categories].sort((a, b) => a.localeCompare(b)) };
  }
  function page(project, thread, direction, anchor) {
    id.parse(thread);
    const turns = [];
    for (const job of records(project))
      if (turnThread(job) === thread) turns.push({ id: job.id, created: job.created });
    turns.sort(order);
    let end = turns.length;
    if (anchor) {
      const i = turns.findIndex((v) => v.id === anchor);
      requireThat(i >= 0, 'Choose a chat in this project.', 404);
      if (direction === 'before') end = i;
      if (direction === 'at') end = Math.min(end, Math.max(pageSize, i + pageSize / 2));
    }
    const start = Math.max(0, end - pageSize);
    const info = settings(project, thread);
    const root = directoryFor(project);
    const title = info.title || (turns.length ? chatLabel(read(project, turns[0].id, root).prompt) : '');
    return {
      id: thread,
      title,
      category: info.category,
      earlier: start > 0,
      newer: end < turns.length,
      jobs: turns.slice(start, end).map(({ id }) => read(project, id, root)),
    };
  }
  return { catalogue, page, edit };
}
