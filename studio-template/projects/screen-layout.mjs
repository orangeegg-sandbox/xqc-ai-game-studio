import { z } from 'zod';

// Engine-independent interface designs. Coordinates are logical pixels in the
// chosen frame. Array order is paint order, back to front. No game file paths.
export const layerLimit = 64;
export const minLayer = 8;
export const minFrame = 240;
export const maxFrame = 1920;
const dimension = z.int().min(minFrame).max(maxFrame);
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const box = z.strictObject({
  id: z.uuid(),
  name: z.string().max(100),
  x: z.int().min(0).max(maxFrame),
  y: z.int().min(0).max(maxFrame),
  width: z.int().min(minLayer).max(maxFrame),
  height: z.int().min(minLayer).max(maxFrame),
  opacity: z.int().min(0).max(100),
  hidden: z.boolean(),
  locked: z.boolean(),
});
const label = {
  text: z.string().max(500),
  color,
  fontSize: z.int().min(8).max(200),
  align: z.enum(['left', 'center', 'right']),
  bold: z.boolean(),
};
const panel = { fill: color, radius: z.int().min(0).max(120) };
const layer = z.discriminatedUnion('kind', [
  box.extend({ kind: z.literal('panel'), ...panel }),
  box.extend({ kind: z.literal('text'), ...label }),
  box.extend({ kind: z.literal('button'), ...label, ...panel, target: z.uuid().nullable() }),
  box.extend({ kind: z.literal('meter'), ...panel, color, value: z.int().min(0).max(100) }),
  box.extend({
    kind: z.literal('image'),
    blob: z.string().regex(/^[a-f0-9]{64}$/),
    fit: z.enum(['contain', 'cover']),
  }),
]);
export const screenLayout = z
  .strictObject({
    width: dimension,
    height: dimension,
    background: color,
    layers: z.array(layer).max(layerLimit),
  })
  .refine(
    (frame) => frame.layers.every((l) => l.x + l.width <= frame.width && l.y + l.height <= frame.height),
    'Keep every layer inside the screen.',
  );

export function emptyScreen() {
  return { width: 1280, height: 720, background: '#1b1f26', layers: [] };
}
/** @param {any} frame @param {string} kind @param {string} name @param {string | undefined} [blob] @param {boolean} [background] @param {string} [id] */
export function makeLayer(frame, kind, name, blob = undefined, background = false, id = crypto.randomUUID()) {
  const { width: w, height: h } = frame;
  const offset = (frame.layers.length % 8) * 12;
  const width = Math.round(w * { text: 0.42, button: 0.22, meter: 0.28, panel: 0.5, image: 0.35 }[kind]);
  const height = Math.round(h * { text: 0.12, button: 0.11, meter: 0.045, panel: 0.42, image: 0.4 }[kind]);
  const box = fitLayer(frame, {
    id,
    name: name.slice(0, 100),
    opacity: 100,
    locked: false,
    hidden: false,
    width,
    height,
    x: (w - width) / 2 + offset,
    y: (h - height) / 2 + offset,
  });
  const text = {
    text: name.slice(0, 500),
    fontSize: clamp(height * 0.42, 12, 64),
    bold: true,
    align: 'center',
    color: '#ffffff',
  };
  switch (kind) {
    case 'text':
      return layer.parse({ ...box, kind, ...text });
    case 'button':
      return layer.parse({ ...box, kind, ...text, fill: '#594acf', radius: 12, target: null });
    case 'meter':
      return layer.parse({ ...box, kind, fill: '#3e4658', color: '#55d9ae', radius: 10, value: 70 });
    case 'panel':
      return layer.parse({ ...box, kind, fill: '#293044', radius: 18, opacity: 94 });
    case 'image':
      if (!blob) throw Error('Missing image');
      return layer.parse({
        ...box,
        kind,
        blob,
        fit: background ? 'cover' : 'contain',
        ...(background ? { x: 0, y: 0, width: w, height: h, locked: true } : {}),
      });
    default:
      throw Error('Unknown layer type');
  }
}

export function screenImages(frame) {
  return [...new Set((frame?.layers ?? []).filter((l) => l.kind === 'image').map((l) => l.blob))];
}

// Only expose selectable controls and bounded text to the planner. The
// authoritative change is re-checked against this turn's reviewed layer IDs.
export function layoutContext(section, selected) {
  const { width, height, layers } = section.layout ?? emptyScreen();
  const visible = layers.filter((l) => !l.hidden);
  const chosen = visible.find((l) => l.id === selected);
  const offered = chosen ? [chosen, ...visible.filter((l) => l !== chosen)] : visible;
  return {
    width,
    height,
    selected: chosen?.id,
    count: visible.length,
    layers: offered.slice(0, 16).map(({ id, kind, name, x, y, width, height, locked }) => ({
      id,
      kind,
      name,
      x,
      y,
      width,
      height,
      locked,
    })),
  };
}
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function fitLayer(frame, item) {
  const width = clamp(item.width, minLayer, frame.width);
  const height = clamp(item.height, minLayer, frame.height);
  return {
    ...item,
    width,
    height,
    x: clamp(item.x, 0, frame.width - width),
    y: clamp(item.y, 0, frame.height - height),
  };
}

export function resizeScreen(frame, width, height) {
  const next = { ...frame, width, height };
  const sx = width / frame.width,
    sy = height / frame.height;
  // Changing orientation twice must not progressively shrink the type.
  const scale = Math.min(width, height) / Math.min(frame.width, frame.height);
  next.layers = frame.layers.map((l) =>
    fitLayer(next, {
      ...l,
      x: l.x * sx,
      y: l.y * sy,
      width: l.width * sx,
      height: l.height * sy,
      ...('fontSize' in l ? { fontSize: clamp(l.fontSize * scale, 8, 200) } : {}),
      ...('radius' in l ? { radius: clamp(l.radius * scale, 0, 120) } : {}),
    }),
  );
  return next;
}

// Agent context is text only. Use after filtering the plan for Human only
// material. Never include image hashes, file paths or hidden layer content.
export function screenSummary(section, selected) {
  const frame = section.layout;
  if (!frame) return '';
  const rows = ['UI · ' + frame.width + '×' + frame.height + ' · ' + frame.background];
  const chosen = selected && frame.layers.find((l) => l.id === selected);
  // Keep the focused layer in the short Chat excerpt even on a busy HUD.
  const ordered = chosen ? [chosen, ...frame.layers.filter((l) => l !== chosen)] : frame.layers;
  for (const l of ordered) {
    if (l.hidden) continue;
    rows.push(
      [
        l.kind + ' · ' + l.name,
        l.x + ',' + l.y + ' · ' + l.width + '×' + l.height,
        l.text,
        l.kind === 'meter' && l.value + '%',
        l.target && '→ ' + l.target,
      ]
        .filter(Boolean)
        .join(' · ')
        .replace(/[\r\n]+/g, ' '),
    );
  }
  return rows.join('\n');
}
