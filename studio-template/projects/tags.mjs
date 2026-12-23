import { z } from 'zod';

export const tagName = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^\x00-\x1f\x7f#,\[\]<>]+$/u);
export const tagColor = z.string().regex(/^#[0-9a-f]{6}$/i);
export const tagKey = (name) => name.normalize('NFKC').trim().toLowerCase();
export const tagSchema = z.strictObject({ id: z.uuid(), name: tagName, color: tagColor });
export const assignments = z.record(
  z.union([z.uuid(), z.literal('overview')]),
  z
    .array(z.uuid())
    .min(1)
    .max(16)
    .refine((ids) => new Set(ids).size === ids.length),
);

export function tagSubjects(p) {
  return new Set([
    'overview',
    ...(p.documents ?? []).map((d) => d.id),
    ...p.sections.map((s) => s.id),
    ...p.boards.flatMap((b) => [b.id, ...b.cards.map((c) => c.id)]),
  ]);
}

export function checkTags(p, check) {
  if (!p.tags && !p.tagged) return;
  const ids = new Set((p.tags ?? []).map((t) => t.id));
  const subjects = tagSubjects(p);
  check(new Set((p.tags ?? []).map((t) => tagKey(t.name))).size === ids.size, 'Tag names must be unique.');
  for (const [key, tags] of Object.entries(p.tagged ?? {}))
    check(subjects.has(key) && tags.every((id) => ids.has(id)), 'Invalid tag assignment.');
}

export function tagsOf(p, subject) {
  const ids = p.tagged?.[subject];
  return ids ? (p.tags ?? []).filter((tag) => ids.includes(tag.id)) : [];
}

export function setTag(p, tag) {
  const next = tagSchema.parse(tag);
  const tags = p.tags ?? [];
  if (tags.some((t) => t.id !== next.id && tagKey(t.name) === tagKey(next.name)))
    throw Error('Tag names must be unique.');
  const found = tags.some((t) => t.id === next.id);
  if (!found && tags.length >= 100) throw Error('This project has 100 tags.');
  return { ...p, tags: found ? tags.map((t) => (t.id === next.id ? next : t)) : [...tags, next] };
}

export function assignTag(p, subjects, tag, enabled) {
  if (!p.tags?.some((t) => t.id === tag)) throw Error('Choose an existing tag.');
  const valid = tagSubjects(p);
  const tagged = { ...p.tagged };
  for (const key of subjects) {
    if (!valid.has(key)) throw Error('Choose an existing document, section, board or card.');
    const ids = new Set(tagged[key]);
    if (enabled) ids.add(tag);
    else ids.delete(tag);
    if (ids.size > 16) throw Error('Choose up to 16 tags per item.');
    if (ids.size) tagged[key] = [...ids];
    else delete tagged[key];
  }
  return { ...p, tagged };
}

export function deleteTag(p, id) {
  const targets = Object.keys(p.tagged ?? {}).filter((s) => p.tagged[s].includes(id));
  return { ...assignTag(p, targets, id, false), tags: p.tags.filter((t) => t.id !== id) };
}

// Clean up only assignments when their target is deleted. Old plans must not
// acquire optional fields just by being opened, saved or shown to a model.
export function retainTags(p) {
  if (!p.tagged) return p;
  const live = tagSubjects(p);
  const rows = Object.entries(p.tagged);
  if (rows.every(([id]) => live.has(id))) return p;
  return { ...p, tagged: Object.fromEntries(rows.filter(([id]) => live.has(id))) };
}

export function visibleTags(p, hidden) {
  if (!p.tags) return {};
  const pairs = Object.entries(p.tagged ?? {});
  const visible = pairs.filter(([key]) => !hidden.has(key));
  const used = new Set(pairs.flatMap(([, ids]) => ids));
  const shared = new Set(visible.flatMap(([, ids]) => ids));
  return {
    tags: p.tags.filter((t) => !used.has(t.id) || shared.has(t.id)),
    ...(p.tagged ? { tagged: Object.fromEntries(visible) } : {}),
  };
}

// The same #name notation works in search, local planning and cloud context.
// Longest first so #Core Art cannot also select #Core.
export function tagQuery(p, query) {
  let text = query;
  const tags = [];
  for (const tag of [...(p.tags ?? [])].sort((a, b) => b.name.length - a.name.length)) {
    const safe = tag.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = new RegExp('(^|\\s)#' + safe + '(?=$|[\\s.,!?，。！？、:：])', 'giu');
    if (!text.match(match)) continue;
    text = text.replace(match, ' ');
    tags.push(tag);
  }
  return { text: text.trim(), tags, matches: (id) => tags.every((t) => p.tagged?.[id]?.includes(t.id)) };
}
