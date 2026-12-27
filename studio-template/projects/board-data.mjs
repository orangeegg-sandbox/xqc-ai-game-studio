import { agentPlan } from './audience.mjs';
import { sectionImages } from './markdown-images.mjs';
import { z } from 'zod';
import { agents } from './chat-models.mjs';
import { objectInfo } from './objects.mjs';
import { candidateFor } from './design.mjs';

const id = z.uuid();
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const progressNames = /** @type {const} */ ({
  todo: 'Not started',
  discuss: 'Needs discussion',
  doing: 'In progress',
  partial: 'Partly implemented',
  done: 'Implemented',
});
export const progress = z.enum(/** @type {(keyof typeof progressNames)[]} */ (Object.keys(progressNames)));
export const comment = z.strictObject({
  id,
  author: z.enum(['user', ...agents.options]),
  reviewer: z.string().trim().min(1).max(32).optional(),
  text: z.string().trim().min(1).max(2000),
  created: z.int().nonnegative().max(8640000000000000),
  resolved: z.boolean(),
  status: progress.optional(),
});
export const maxComments = 100;
export const feedback = {
  status: progress.optional(),
  comments: z.array(comment).max(maxComments).optional(),
};

const size = z.int().min(1).max(1920);
const coord = z.int().min(0).max(1920);
const mark = z.strictObject({
  tool: z.enum(['pen', 'line', 'rect', 'ellipse', 'arrow', 'label']),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  weight: z.int().min(1).max(64),
  points: z
    .array(z.tuple([coord, coord]))
    .min(1)
    .max(4096),
  text: z.string().trim().min(1).max(100).optional(),
});
export const drawing = z
  .strictObject({
    width: size,
    height: size,
    marks: z.array(mark).min(1).max(600),
  })
  .superRefine((doc, ctx) => {
    let total = 0;
    for (const m of doc.marks) {
      total += m.points.length;
      if (
        m.points.some(([x, y]) => x > doc.width || y > doc.height) ||
        (m.tool === 'label'
          ? !m.text || m.points.length !== 1
          : !!m.text || (m.tool !== 'pen' && m.points.length !== 2))
      ) {
        ctx.addIssue({ code: 'custom', message: 'Invalid sketch stroke' });
        break;
      }
    }
    if (total > 32000) ctx.addIssue({ code: 'custom', message: 'Sketch has too many points' });
  });
export const attachment = z
  .strictObject({
    id,
    title: z.string().trim().min(1).max(160),
    blob: hash,
    base: hash.optional(),
    drawing: drawing.optional(),
  })
  .refine((a) => !a.base || !!a.drawing, 'Keep the original with an annotated image.');
export const attachmentLimit = 12;
export const maxCanvasImages = 4;
export const imagePicks = z.array(z.strictObject({ card: id, media: id, blob: hash })).max(maxCanvasImages);

// A board is stored exactly once. Do not infer ancestry from names or positions.
export function boardChain(boards, key) {
  const byId = new Map(boards.map((b) => [b.id, b])),
    seen = new Set(),
    result = [];
  while (key) {
    const board = byId.get(key);
    if (!board || seen.has(key)) throw Error('Invalid board hierarchy');
    result.unshift(board);
    seen.add(key);
    key = board.parent;
  }
  return result;
}
export const boardPath = (boards, key) =>
  boardChain(boards, key)
    .map((b) => b.title)
    .join(' / ');
export function canParent(boards, key, parent) {
  return (
    !parent ||
    (!!boards.find((b) => b.id === parent) && !boardChain(boards, parent).some((b) => b.id === key))
  );
}
export function treeRows(boards) {
  const children = new Map();
  for (const b of boards) {
    const key = b.parent ?? null;
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(b);
  }
  const rows = [];
  function walk(parent, depth) {
    for (const board of children.get(parent) ?? []) {
      rows.push({ board, depth, children: children.get(board.id)?.length ?? 0 });
      walk(board.id, depth + 1);
    }
  }
  walk(null, 0);
  return rows;
}
export function moveBoard(boards, id, parent, order = 0) {
  const old = boards.find((b) => b.id === id);
  if (!old || !canParent(boards, id, parent)) throw Error('Choose a parent outside this branch.');
  const copy = boards.slice();
  if (parent !== (old.parent ?? null)) {
    const { parent: unused, ...rest } = old;
    copy[copy.indexOf(old)] = parent ? { ...rest, parent } : rest;
  } else if (order) {
    const siblings = boards.filter((b) => (b.parent ?? null) === parent);
    const adjacent = siblings[siblings.indexOf(old) + Math.sign(order)];
    if (!adjacent) return boards;
    const a = boards.indexOf(old),
      b = boards.indexOf(adjacent);
    copy[a] = adjacent;
    copy[b] = old;
  } else return boards;
  return copy;
}
export function removeBoard(boards, id) {
  const board = boards.find((b) => b.id === id);
  if (!board || boards.length <= 1) throw Error('Keep at least one board.');
  return boards
    .filter((b) => b.id !== id)
    .map((b) => {
      if (b.parent !== id) return b;
      const { parent, ...rest } = b;
      return board.parent ? { ...rest, parent: board.parent } : rest;
    });
}
export function openComments(item) {
  return item?.comments?.filter((c) => !c.resolved) ?? [];
}
export function canvasSummary(item) {
  const notes = openComments(item);
  return {
    status: item.status ?? 'todo',
    ...(notes.length
      ? {
          open: notes.length,
          comments: notes.slice(-4).map((c) => ({ author: c.author, text: c.text.slice(0, 420) })),
        }
      : {}),
    ...(item.attachments?.length ? { referenceCount: item.attachments.length } : {}),
  };
}
export function linkedImage(plan, id) {
  const source = objectInfo(plan, id);
  const asset = plan.assets?.find((a) => a.id === source?.asset);
  const selected = candidateFor(asset);
  return selected?.format === 'png'
    ? selected.blob
    : (sectionImages(plan.sections.find((s) => s.id === id))[0]?.blob ??
        (source?.kind === 'scene' ? plan.scenes.find((s) => s.id === id)?.image : undefined));
}
export function cardCover(plan, card) {
  return card.image ?? (card.reference ? linkedImage(plan, card.reference) : undefined);
}
// The attachment ID is scoped to a selected card, not to a filesystem path.
// A sketch replaces its base in the outgoing list, never in the saved artwork.
export function canvasImages(plan, target) {
  if (target?.kind !== 'cards') return [];
  plan = agentPlan(plan);
  const board = plan.boards.find((b) => b.id === target.id);
  if (!board) return [];
  const refs = [],
    seen = new Set();
  for (const id of target.cards) {
    const c = board.cards.find((c) => c.id === id);
    if (!c) continue;
    const cover = cardCover(plan, c);
    const src = c.reference && objectInfo(plan, c.reference);
    function add(media, blob, title, sketch) {
      if (!blob || seen.has(blob)) return;
      refs.push({ card: id, media, blob, title: title || 'Image', sketch });
      seen.add(blob);
    }
    if (cover && !c.attachments?.some((a) => a.base === cover))
      add(c.id, cover, src?.title || c.title, false);
    for (const a of c.attachments ?? []) add(a.id, a.blob, a.title, !!a.drawing);
  }
  return refs;
}
export function selectedImages(plan, target, picks) {
  const offered = canvasImages(plan, target);
  return picks.map(({ card, media, blob }) =>
    offered.find((i) => i.card === card && i.media === media && i.blob === blob),
  );
}
