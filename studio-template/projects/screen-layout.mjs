import { z } from 'zod';

// Engine-independent interface designs. Coordinates are logical pixels in the
// chosen frame. Array order is paint order, back to front. No game file paths.
export const layerLimit = 64;
export const minLayer = 8;
export const minFrame = 240;
export const maxFrame = 1920;
const dimension = z.int().min(minFrame).max(maxFrame);
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const axis = z.enum(['scale', 'start', 'center', 'end', 'stretch']);
const inset = z.int().min(0).max(25);
// Only the inserted root owns the optional link. Source and local child IDs
// survive renames and reordering. Never match a replacement by name or index.
const styleLink = z.strictObject({
  screen: z.uuid(),
  layer: z.uuid(),
  children: z.array(z.strictObject({ source: z.uuid(), copy: z.uuid() })).max(layerLimit - 1),
});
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
  horizontal: axis.optional(),
  vertical: axis.optional(),
  safe: z.boolean().optional(),
  parent: z.uuid().optional(),
  component: z.boolean().optional(),
  // A component copy can be edited independently. Remember its source
  // screen so later privacy changes also cover copied text and artwork.
  originScreen: z.uuid().optional(),
  styleLink: styleLink.optional(),
});
const label = {
  text: z.string().max(500),
  color,
  fontSize: z.int().min(8).max(200),
  align: z.enum(['left', 'center', 'right']),
  bold: z.boolean(),
  autoFit: z.boolean().optional(),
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
    insets: z.strictObject({ top: inset, right: inset, bottom: inset, left: inset }).optional(),
    layers: z.array(layer).max(layerLimit),
  })
  .refine((frame) => {
    const byId = new Map(frame.layers.map((l) => [l.id, l]));
    if (byId.size !== frame.layers.length) return false;
    for (const layer of frame.layers) {
      if (layer.styleLink) {
        const { layer: original, children } = layer.styleLink;
        const sources = new Set([original]),
          copies = new Set([layer.id]);
        for (const { source, copy } of children) {
          if (sources.has(source) || copies.has(copy)) return false;
          sources.add(source);
          copies.add(copy);
        }
      }
      if (layer.parent && (byId.get(layer.parent)?.kind !== 'panel' || layer.safe)) return false;
      if (!inside(layer, boundsFor(frame, layer, byId))) return false;
      let parent = layer.parent;
      for (let i = 0; parent; i++) {
        if (i >= frame.layers.length || parent === layer.id) return false;
        parent = byId.get(parent)?.parent;
      }
    }
    return true;
  }, 'Keep each layer inside its frame or parent panel. Panels cannot contain themselves.');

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
  const frame = section.layout ?? emptyScreen();
  const { width, height, insets } = frame;
  const visible = paintedLayers(frame);
  const chosen = visible.find((l) => l.id === selected);
  const offered = chosen ? [chosen, ...visible.filter((l) => l !== chosen)] : visible;
  return {
    width,
    height,
    insets,
    selected: chosen?.id,
    count: visible.length,
    layers: offered
      .slice(0, 16)
      .map(
        ({ id, kind, name, x, y, width, height, locked, parent, horizontal, vertical, safe, autoFit }) => ({
          id,
          kind,
          name,
          x,
          y,
          width,
          height,
          locked,
          parent,
          horizontal,
          vertical,
          safe,
          autoFit,
        }),
      ),
  };
}
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function fitLayer(frame, item) {
  return fitInside(boundsFor(frame, item), item);
}
function fitInside(area, item, clipped) {
  const width = clamp(item.width, minLayer, area.width);
  const height = clamp(item.height, minLayer, area.height);
  const x = clamp(item.x, area.x, area.x + area.width - width);
  const y = clamp(item.y, area.y, area.y + area.height - height);
  if (
    clipped &&
    [x, y, width, height].some((v, i) => v !== Math.round([item.x, item.y, item.width, item.height][i]))
  )
    clipped.add(item.id);
  return {
    ...item,
    width,
    height,
    x,
    y,
  };
}

export function safeBounds(frame) {
  const insets = frame.insets;
  if (!insets) return { x: 0, y: 0, width: frame.width, height: frame.height };
  const x = Math.round((insets.left * frame.width) / 100),
    y = Math.round((insets.top * frame.height) / 100);
  return {
    x,
    y,
    width: frame.width - x - Math.round((insets.right * frame.width) / 100),
    height: frame.height - y - Math.round((insets.bottom * frame.height) / 100),
  };
}
export function inside(l, area) {
  return (
    l.x >= area.x &&
    l.y >= area.y &&
    l.x + l.width <= area.x + area.width &&
    l.y + l.height <= area.y + area.height
  );
}
export function boundsFor(frame, l, index = undefined) {
  if (l.parent) {
    const parent = index ? index.get(l.parent) : frame.layers.find((s) => s.id === l.parent);
    if (parent) return parent;
  }
  return l.safe ? safeBounds(frame) : { x: 0, y: 0, width: frame.width, height: frame.height };
}
// Storage order remains stable for merging and undo. Group siblings at
// paint time and in the layer list, propagating lock and visibility.
export function layerTree(frame, frontFirst = false) {
  const children = new Map();
  for (const l of frontFirst ? frame.layers.slice().reverse() : frame.layers) {
    if (!children.has(l.parent)) children.set(l.parent, []);
    children.get(l.parent).push(l);
  }
  const list = [],
    seen = new Set();
  function visit(parent, depth, hidden, locked) {
    for (const layer of children.get(parent) ?? []) {
      if (seen.has(layer.id)) continue;
      seen.add(layer.id);
      list.push({ layer, depth, hidden, locked });
      if (layer.kind === 'panel') visit(layer.id, depth + 1, hidden || layer.hidden, locked || layer.locked);
    }
  }
  visit(undefined, 0, false, false);
  return list;
}
export function paintedLayers(frame) {
  if (!frame) return [];
  return layerTree(frame).flatMap(({ layer, hidden, locked }) =>
    hidden || layer.hidden ? [] : [locked ? { ...layer, locked: true } : layer],
  );
}
export function branchOf(frame, id) {
  const ids = new Set([id]);
  for (const { layer } of layerTree(frame)) if (ids.has(layer.parent)) ids.add(layer.id);
  return frame.layers.filter((l) => ids.has(l.id));
}
// Offset is relative to a frame, safe rectangle or enclosing panel. A
// constraint can become impossible on a smaller device. Keep the control
// reachable, record the adjustment and leave the design frame unchanged.
function axisPlacement(anchor, offset, size, before, after) {
  const delta = after - before;
  switch (anchor) {
    case 'start':
      return [offset, size];
    case 'end':
      return [offset + delta, size];
    case 'center':
      return [offset + delta / 2, size];
    case 'stretch':
      return [offset, size + delta];
    default:
      return [(offset * after) / before, (size * after) / before];
  }
}
function place(
  layer,
  from,
  to,
  clipped,
  scale = Math.min(to.width, to.height) / Math.min(from.width, from.height),
) {
  const [dx, width] = axisPlacement(layer.horizontal, layer.x - from.x, layer.width, from.width, to.width);
  const [dy, height] = axisPlacement(layer.vertical, layer.y - from.y, layer.height, from.height, to.height);
  const l = fitInside(to, { ...layer, x: to.x + dx, y: to.y + dy, width, height }, clipped);
  // A pinned panel may keep its exact size even if the device rotates.
  // Its children scale with the panel, independently from the device.
  if (scale === 1 || (l.horizontal && l.horizontal !== 'scale') || (l.vertical && l.vertical !== 'scale'))
    return l;
  return {
    ...l,
    ...('fontSize' in l ? { fontSize: clamp(l.fontSize * scale, 8, 200) } : {}),
    ...('radius' in l ? { radius: clamp(l.radius * scale, 0, 120) } : {}),
  };
}
function reflow(frame, next, changed, clipped) {
  const resolved = new Map(),
    old = new Map(frame.layers.map((l) => [l.id, l]));
  const frameScale = Math.min(next.width, next.height) / Math.min(frame.width, frame.height);
  for (const { layer: l } of layerTree(frame)) {
    if (changed?.id === l.id) resolved.set(l.id, changed);
    else if (l.parent && resolved.has(l.parent)) {
      const parent = old.get(l.parent);
      resolved.set(l.id, place(l, parent, resolved.get(l.parent), clipped));
    } else if (!changed)
      resolved.set(l.id, place(l, boundsFor(frame, l), boundsFor(next, l), clipped, frameScale));
  }
  return frame.layers.map((l) => resolved.get(l.id) ?? l);
}
export function changeLayer(frame, layer, patch) {
  const updated = fitLayer(frame, { ...layer, ...patch });
  return { ...frame, layers: reflow(frame, frame, updated) };
}
/** @param {any} frame @param {number} width @param {number} height @param {any} [insets] @param {Set<string>} [clipped] */
export function resizeScreen(frame, width, height, insets = frame.insets, clipped = undefined) {
  const next = { ...frame, width, height, ...(insets ? { insets } : {}) };
  next.layers = reflow(frame, next, undefined, clipped);
  return next;
}
export function removeLayer(frame, id) {
  const parent = frame.layers.find((l) => l.id === id);
  return {
    ...frame,
    layers: frame.layers
      .filter((l) => l.id !== id)
      .map((l) => (l.parent === id ? { ...l, parent: parent.parent, hidden: l.hidden || parent.hidden } : l)),
  };
}
// Insert a fresh subtree, remapping every child identity. Neither normal
// duplication nor inserting a copy inherits the original's style links.
// Copies preserve button links except links back to the destination itself.
export function copyLayers(source, id, destination, options = {}) {
  const layers = branchOf(source, id);
  const master = layers.find((l) => l.id === id);
  if (!master || layers.length + destination.layers.length > layerLimit) return;
  const ids = new Map(layers.map((l) => [l.id, crypto.randomUUID()]));
  const same = !options.originScreen;
  const link =
    options.linkStyles && !same && master.component
      ? {
          screen: options.originScreen,
          layer: id,
          children: layers.filter((l) => l !== master).map((l) => ({ source: l.id, copy: ids.get(l.id) })),
        }
      : undefined;
  const root = fitLayer(destination, {
    ...master,
    parent: same ? master.parent : undefined,
    name: same ? (master.name + ' 2').slice(0, 100) : master.name,
    x: same ? master.x + 18 : (destination.width - master.width) / 2,
    y: same ? master.y + 18 : (destination.height - master.height) / 2,
    ...(same ? {} : { locked: false, hidden: false }),
  });
  const copied = reflow(source, source, root)
    .filter((l) => ids.has(l.id))
    .map((l) => ({
      ...l,
      id: ids.get(l.id),
      component: undefined,
      styleLink: l.id === id ? link : undefined,
      parent: l.id === id ? root.parent : ids.get(l.parent),
      ...(options.originScreen && options.originScreen !== options.screen
        ? { originScreen: options.originScreen }
        : {}),
      ...(l.target && l.target === options.screen ? { target: null } : {}),
    }));
  return { root: ids.get(id), frame: { ...destination, layers: [...destination.layers, ...copied] } };
}

// The library and the refresh preview must agree on what can be shared.
// Check before returning the original's title, layer names or appearance.
export function sharedComponent(screen, id, policy) {
  if (!screen?.layout || policy.hidden.has(screen.id)) return;
  const item = layerTree(screen.layout).find(({ layer }) => layer.id === id);
  if (!item?.layer.component || item.hidden) return;
  const layers = branchOf(screen.layout, id);
  if (layers.some((l) => l.hidden || policy.media.has(l.blob) || policy.hidden.has(l.target))) return;
  return { layer: item.layer, layers };
}

const visualKeys = ['fill', 'color', 'opacity', 'radius', 'fontSize', 'align', 'bold', 'autoFit', 'fit'];
// A pure proposal. Only touch the intersection of the two current subtrees
// and the original mapping, including after a child was released or deleted.
export function componentStylePreview(frame, id, source, policy) {
  const root = frame.layers.find((l) => l.id === id);
  const link = root?.styleLink;
  if (!link || source?.id !== link.screen) return;
  const master = sharedComponent(source, link.layer, policy);
  if (!master || master.layer.kind !== root.kind) return;
  const originals = new Map(master.layers.map((l) => [l.id, l]));
  const copies = new Set(branchOf(frame, id).map((l) => l.id));
  const editable = new Set(
    paintedLayers(frame)
      .filter((l) => !l.locked)
      .map((l) => l.id),
  );
  const pairs = new Map(link.children.map(({ source, copy }) => [copy, source]));
  pairs.set(id, link.layer);
  const changes = [];
  let skipped = pairs.size;
  const layers = frame.layers.map((l) => {
    if (!copies.has(l.id) || !editable.has(l.id)) return l;
    const original = originals.get(pairs.get(l.id));
    if (!original || original.kind !== l.kind) return l;
    skipped--;
    const keys = visualKeys.filter((key) => {
      if (key === 'autoFit') return !!original.autoFit !== !!l.autoFit;
      if (key === 'color' || key === 'fill') return original[key]?.toLowerCase() !== l[key]?.toLowerCase();
      return original[key] !== l[key];
    });
    if (!keys.length) return l;
    const next = { ...l };
    for (const key of keys) next[key] = original[key];
    changes.push({ layer: l, keys });
    return next;
  });
  return { original: master.layer, changes, skipped, frame: changes.length ? { ...frame, layers } : frame };
}

export function detachStyles(frame, id) {
  // Preserve originScreen, even after detaching, to protect copied content.
  if (!paintedLayers(frame).some((l) => l.id === id && l.styleLink && !l.locked)) return frame;
  return {
    ...frame,
    layers: frame.layers.map((layer) => {
      if (layer.id !== id) return layer;
      const { styleLink, ...rest } = layer;
      return rest;
    }),
  };
}

// Agent context is text only. Use after filtering the plan for Human only
// material. Never include image hashes, file paths or hidden layer content.
export function screenSummary(section, selected) {
  const frame = section.layout;
  if (!frame) return '';
  const rows = ['UI · ' + frame.width + '×' + frame.height + ' · ' + frame.background];
  const visible = paintedLayers(frame);
  const chosen = selected && visible.find((l) => l.id === selected);
  // Keep the focused layer in the short Chat excerpt even on a busy HUD.
  const ordered = chosen ? [chosen, ...visible.filter((l) => l !== chosen)] : visible;
  for (const l of ordered) {
    if (l.hidden) continue;
    rows.push(
      [
        l.kind + ' · ' + l.name,
        l.x + ',' + l.y + ' · ' + l.width + '×' + l.height,
        l.text,
        l.kind === 'meter' && l.value + '%',
        l.target && '→ ' + l.target,
        l.parent && 'Panel ' + l.parent,
        (l.horizontal || l.vertical) && (l.horizontal ?? 'scale') + '/' + (l.vertical ?? 'scale'),
        l.safe && 'safe area',
        l.autoFit && 'fit text',
      ]
        .filter(Boolean)
        .join(' · ')
        .replace(/[\r\n]+/g, ' '),
    );
  }
  return rows.join('\n');
}
