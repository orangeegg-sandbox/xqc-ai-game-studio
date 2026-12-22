import { z } from 'zod';
import { contentKeys, layerIds } from './hud-screens.mjs';
import { hudDesign, filled } from './hud.mjs';

// Structured suggestions are a small set of design edits, never a replacement
// document. Build the schema for Codex from the same type the server accepts.
const placement = { x: z.int().min(0).max(100), y: z.int().min(0).max(100), scale: z.int().min(80).max(140) };
const edits = z.strictObject({
  theme: hudDesign.shape.theme.nullable(),
  accent: hudDesign.shape.accent.nullable(),
  textScale: hudDesign.shape.textScale.nullable(),
  positions: z.array(z.strictObject({ id: z.string().min(1).max(40), ...placement })).max(28),
  copy: z
    .array(z.strictObject({ key: z.string().min(1).max(40), text: z.string().trim().min(1).max(110) }))
    .max(16),
  add: z
    .array(
      z.strictObject({
        text: z.string().trim().min(1).max(72),
        style: z.enum(['plain', 'plate', 'seal']),
        icon: z.enum(['traveler', 'keeper', 'lantern']).nullable(),
        ...placement,
      }),
    )
    .max(6),
});
export const hudAnswer = z.strictObject({
  reply: z.string().trim().min(1).max(6000),
  decision: z.enum(['answer', 'clarify', 'draft']),
  checks: z.array(z.string().max(320)).max(6),
  edits: edits.nullable(),
});
export function proposalFor(design, selection, input, makeId = () => crypto.randomUUID()) {
  const patch = edits.parse(input);
  const next = structuredClone(design);
  const screen = selection.screen;
  const available = new Set(layerIds(next, screen));
  const keys = new Set(
    [...available].flatMap((id) => (Object.hasOwn(next.widgets, id) ? contentKeys(screen, id) : [id])),
  );
  for (const key of ['theme', 'accent', 'textScale']) if (patch[key] !== null) next[key] = patch[key];
  for (const { id, x, y, scale } of patch.positions) {
    if (!available.delete(id)) throw Error('Unknown or duplicate layer');
    const local = next.labels.find((l) => l.id === id);
    if (local) Object.assign(local, { x, y, scale });
    else if (['tools', 'objective', 'dialogue', 'action'].includes(id)) {
      const old = next.placements.find((p) => p.widget === id && p.screen === screen);
      const base = old ?? next.widgets[id];
      if (base.x === x && base.y === y && base.scale === scale) continue;
      if (old) Object.assign(old, { x, y, scale });
      else next.placements.push({ screen, widget: id, x, y, scale });
    } else Object.assign(next.widgets[id], { x, y, scale });
  }
  for (const { key, text } of patch.copy) {
    if (!keys.delete(key)) throw Error('Unknown or duplicate field');
    const label = next.labels.find((l) => l.id === key);
    if (label) label.text = text;
    else next.copy[key] = text;
  }
  for (const { icon, ...label } of patch.add) {
    if (icon && !selection.icons.includes(icon)) throw Error('Unknown asset');
    next.labels.push({ ...label, id: makeId(), screen, ...(icon ? { icon } : {}) });
  }
  const result = hudDesign.parse(next);
  if (!filled(result)) throw Error('Incomplete proposal');
  return result;
}
