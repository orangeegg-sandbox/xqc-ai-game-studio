import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { agentPlan, visibility } from './audience.mjs';
import { cardCover, linkedImage, maxComments } from './board-data.mjs';
import { requireThat } from './files.mjs';
import { sectionImages } from './markdown-images.mjs';
import { objectInfo, sectionText } from './objects.mjs';

// This is deliberately a presentation payload, never a plan to patch or export.
// New plan fields (e.g. asset prompts or engine settings) stay private by default.
export function sharedView(item) {
  const policy = visibility(item.plan);
  const plan = agentPlan(item.plan, policy);
  const hiddenLinks = new Set(
    (item.plan.documents ?? [])
      .filter((d) => policy.hidden.has(d.id))
      .flatMap((d) => [d.slug, d.title, d.id])
      .map((s) => s.trim().toLowerCase()),
  );
  const prose = (text) =>
    text
      .replace(/\[\[([^\[\]\n|]+)(?:\|[^\[\]\n]*)?\]\]/g, (raw, link) =>
        hiddenLinks.has(link.split('#')[0].trim().toLowerCase()) ? '[…]' : raw,
      )
      .replace(/[a-f0-9]{64}/g, (key) => (policy.media.has(key) ? '[…]' : key));
  const images = new Set();
  const entries = [];
  function add(kind, source, group, title, text, pictures = []) {
    const comments = (source.comments ?? []).map((c) => ({
      id: c.id,
      text: prose(c.text),
      resolved: c.resolved,
      author: c.reviewer ?? c.author,
    }));
    const seen = new Set();
    const media = [];
    for (const picture of pictures) {
      const key = picture?.blob;
      if (!key || policy.media.has(key) || seen.has(picture.id ?? key)) continue;
      images.add(key);
      seen.add(picture.id ?? key);
      media.push({ blob: key, name: prose(picture.name ?? ''), id: picture.id, side: picture.side });
    }
    entries.push({
      kind,
      id: source.id,
      group: prose(group),
      title: prose(title),
      text: prose(text),
      comments,
      images: media,
    });
  }
  for (const s of plan.sections) {
    const group = plan.documents?.find((d) => d.id === s.document)?.title ?? 'Overview & Core Loop';
    add('section', s, group, s.title, sectionText(s), [
      ...sectionImages(s).map(({ blob, name }) => ({ blob, name })),
      { blob: linkedImage(plan, s.id) },
    ]);
  }
  for (const board of plan.boards) {
    add('board', board, '', board.title, '');
    for (const c of board.cards) {
      const src = c.reference && objectInfo(plan, c.reference);
      add(
        'card',
        c,
        board.title,
        src?.title ?? c.title,
        // Avoid repeating whole chapters or the source asset's generation brief.
        src && src.kind !== 'asset' ? src.body.slice(0, 1200) : c.text,
        [
          { blob: cardCover(plan, c) },
          ...(c.attachments ?? []).map((a) => ({ blob: a.blob, name: a.title })),
        ],
      );
    }
  }
  for (const r of plan.reviews) {
    const pictures = [r.target, r.active].flatMap((id) => {
      const v = r.versions.find((v) => v.id === id);
      return v ? [{ id: v.id, blob: v.blob, side: v.side, name: v.label }] : [];
    });
    if (!pictures.length) continue;
    add('review', r, '', r.name, '', pictures);
    const entry = entries.at(-1);
    entry.comments = r.notes
      .filter((n) => entry.images.some((im) => im.id === n.version))
      .map((n) => ({
        id: n.id,
        text: prose(n.comment),
        author: n.author,
        resolved: n.status === 'resolved',
        version: n.version,
        number: n.number,
        x: n.x,
        y: n.y,
      }));
  }
  return { space: { revision: item.revision, entries }, images };
}

const unit = z.number().min(0).max(1);
const base = z.strictObject({
  revision: z.uuid(),
  id: z.uuid(),
  text: z.string().trim().min(1).max(2000),
});
const feedback = z.union([
  base.extend({ kind: z.enum(['section', 'board', 'card']) }),
  base.extend({ kind: z.literal('review'), version: z.uuid(), x: unit, y: unit }),
]);

// Only append to an exact, still-visible subject. Never merge client-provided
// records, identities, status flags, timestamps or image paths into the plan.
export function appendFeedback(store, project, member, input) {
  const request = feedback.parse(input);
  const { revision, plan } = store.get(project);
  requireThat(revision === request.revision, 'The design changed. Review it before posting again.', 409);
  const published = sharedView({ revision, plan }).space.entries.find(
    (entry) => entry.kind === request.kind && entry.id === request.id,
  );
  requireThat(published, 'This item is not available for review.', 403);
  const id = randomUUID();
  if (request.kind === 'review') {
    const review = plan.reviews.find((r) => r.id === request.id);
    requireThat(
      published.images.some((v) => v.id === request.version),
      'This item is not available for review.',
      403,
    );
    requireThat(review.notes.length < 1000, 'The discussion is full.', 409);
    review.notes.push({
      id,
      version: request.version,
      number: 1 + Math.max(0, ...review.notes.map((n) => n.number)),
      x: request.x,
      y: request.y,
      rx: 0,
      ry: 0,
      shape: 'pin',
      comment: request.text,
      author: member.name,
      status: 'open',
      pair: null,
    });
  } else {
    const rows =
      request.kind === 'section'
        ? plan.sections
        : request.kind === 'board'
          ? plan.boards
          : plan.boards.flatMap((b) => b.cards);
    const subject = rows.find((row) => row.id === request.id);
    const comments = (subject.comments ??= []);
    requireThat(comments.length < maxComments, 'The discussion is full.', 409);
    comments.push({
      id,
      text: request.text,
      author: 'user',
      reviewer: member.name,
      created: Date.now(),
      resolved: false,
    });
  }
  const saved = store.save(project, revision, plan);
  return { revision: saved.revision, id };
}
