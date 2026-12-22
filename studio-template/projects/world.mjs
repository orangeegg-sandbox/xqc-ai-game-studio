import { resolvedFeature } from './objects.mjs';
import { z } from 'zod';

// Coordinates are integer floor tiles. The map and the story graph deliberately
// keep separate positions. Routes, grants, and the start are owned by the story.
export const palettes = /** @type {const} */ (['grove', 'river', 'clay', 'slate', 'night']);
export const propKinds = /** @type {const} */ ([
  'character',
  'encounter',
  'objective',
  'prop',
  'camera',
  'wall',
]);
const coordinate = z.int().nonnegative().max(63);
const tile = z.strictObject({ x: coordinate, y: coordinate });
export const feature = tile.extend({
  id: z.uuid(),
  kind: z.enum(propKinds),
  title: z.string().max(160),
  note: z.string().max(1200),
  w: z.int().min(1).max(64),
  h: z.int().min(1).max(48),
  required: z.boolean(),
  asset: z.uuid().nullable(),
  object: z.uuid().optional(),
  rule: z.uuid().nullable(),
});
const location = z.int().min(-10000).max(10000);
export const roomSchema = z
  .strictObject({
    x: location,
    y: location,
    width: z.int().min(6).max(64),
    height: z.int().min(5).max(48),
    palette: z.enum(palettes),
    spawn: tile,
    features: z.array(feature).max(128),
    doors: z.array(tile.extend({ link: z.uuid() })).max(500),
  })
  .superRefine((r, ctx) => {
    const issue = (message) => ctx.addIssue({ code: 'custom', message });
    if (![r.spawn, ...r.doors, ...r.features].every((p) => inside(r, p))) issue('Outside the room');
    if (
      r.features.some(
        (f) => (!area(f.kind) && (f.w !== 1 || f.h !== 1)) || (f.required && !interactable(f.kind)),
      )
    )
      issue('Invalid footprint');
    if (new Set(r.doors.map((d) => d.link)).size !== r.doors.length) issue('Duplicate exit');
  });

export const interactable = (kind) => ['character', 'encounter', 'objective'].includes(kind);
export const area = (kind) => kind === 'wall' || kind === 'camera';
export const inside = (r, p) =>
  p.x >= 0 && p.y >= 0 && p.x + (p.w ?? 1) <= r.width && p.y + (p.h ?? 1) <= r.height;
export const contains = (rect, p) =>
  p.x >= rect.x && p.x < rect.x + (rect.w ?? 1) && p.y >= rect.y && p.y < rect.y + (rect.h ?? 1);
export function tileIn(room, point) {
  return {
    x: Math.max(0, Math.min(Math.round(point.x), room.width - (point.w ?? 1))),
    y: Math.max(0, Math.min(Math.round(point.y), room.height - (point.h ?? 1))),
  };
}
export function defaultRoom(index = 0) {
  return {
    x: (index % 4) * 26,
    y: Math.floor(index / 4) * 19,
    width: 20,
    height: 12,
    palette: palettes[index % palettes.length],
    spawn: { x: 2, y: 6 },
    features: [],
    doors: [],
  };
}
export function makeFeature(kind, title, x, y, id = crypto.randomUUID()) {
  return {
    id,
    kind,
    title,
    x,
    y,
    w: kind === 'camera' ? 6 : kind === 'wall' ? 3 : 1,
    h: kind === 'camera' ? 4 : 1,
    required: kind === 'objective',
    asset: null,
    rule: null,
    note: '',
  };
}
export function outgoing(plan, key) {
  return plan.links.flatMap((l) =>
    l.from === key ? [l] : l.both && l.to === key ? [{ ...l, from: l.to, to: l.from }] : [],
  );
}
export function exitsFor(plan, key, room) {
  const exits = outgoing(plan, key);
  return exits.map((edge, i) => {
    const saved = room.doors.find((d) => d.link === edge.id);
    const y = Math.floor(((i + 1) * room.height) / (exits.length + 1));
    return { edge, x: saved?.x ?? room.width - 1, y: saved?.y ?? y };
  });
}

export function layoutOf(plan) {
  return plan.scenes.map((scene, i) => {
    const stored = scene.room ?? defaultRoom(i);
    const room = stored.features.some((f) => f.object)
      ? { ...stored, features: stored.features.map((f) => resolvedFeature(plan, f)) }
      : stored;
    return { scene, room, exits: exitsFor(plan, scene.id, room) };
  });
}
// A new neighbouring scene should not cover an already authored room.
export function newRoom(plan, anchor, position) {
  const existing = plan.scenes.map((s, i) => s.room ?? defaultRoom(i));
  const proposed = defaultRoom(existing.length);
  const base = anchor && existing[plan.scenes.findIndex((s) => s.id === anchor)];
  if (base) {
    proposed.x = position === 'before' ? base.x - proposed.width - 6 : base.x + base.width + 6;
    proposed.y = base.y + (position === 'branch' ? base.height + 7 : 0);
  }
  if (Math.abs(proposed.x) > 9900 || Math.abs(proposed.y) > 9000) return defaultRoom(existing.length);
  while (
    existing.some(
      (r) =>
        proposed.x < r.x + r.width + 2 &&
        proposed.x + proposed.width + 2 > r.x &&
        proposed.y < r.y + r.height + 3 &&
        proposed.y + proposed.height + 3 > r.y,
    )
  ) {
    proposed.y += 19;
    if (proposed.y > 10000) return defaultRoom(existing.length);
  }
  return proposed;
}
export function setRoom(plan, scene, room) {
  return { ...plan, scenes: plan.scenes.map((s) => (s.id === scene ? { ...s, room } : s)) };
}

// Walk and the checker use exactly the same obstacle grid. A feature is
// activated from its tile or a neighbouring tile. Walls never allow interaction
// through them. Doors and spawns must themselves be walkable.
const adjacent = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export function floorOf(room) {
  const { width, height } = room;
  const tiles = new Uint8Array(width * height);
  const index = (p) => p.y * width + p.x;
  for (const f of room.features)
    if (f.kind === 'wall')
      for (let y = f.y; y < f.y + f.h; y++) tiles.fill(1, y * width + f.x, y * width + f.x + f.w);
  const walkable = (p) => p.x >= 0 && p.x < width && p.y >= 0 && p.y < height && !tiles[index(p)];
  const point = (n) => ({ x: n % width, y: Math.floor(n / width) });
  function flood(start) {
    const back = new Int32Array(tiles.length).fill(-1);
    const queue = [];
    if (walkable(start)) {
      const a = index(start);
      queue.push(a);
      back[a] = a;
    }
    for (let i = 0; i < queue.length; i++) {
      const cell = point(queue[i]);
      for (const [dx, dy] of adjacent) {
        const next = { x: cell.x + dx, y: cell.y + dy };
        const n = index(next);
        if (walkable(next) && back[n] === -1) {
          back[n] = queue[i];
          queue.push(n);
        }
      }
    }
    return back;
  }
  const reached = flood(room.spawn);
  const reachable = (p) => walkable(p) && reached[index(p)] >= 0;
  function path(start, end) {
    if (!walkable(start) || !walkable(end)) return [];
    const prev = flood(start);
    let n = index(end);
    if (prev[n] < 0) return [];
    const route = [];
    while (n !== prev[n]) {
      route.push(point(n));
      n = prev[n];
    }
    return route.reverse();
  }
  return { walkable, reachable, path };
}
export const near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 1;
export function routeState(steps, byId) {
  const items = new Set(),
    done = new Set();
  for (const step of steps) {
    const gift = byId.get(step.scene)?.scene.grants.trim();
    if (gift) items.add(gift);
    for (const k of step.done) done.add(k);
  }
  const last = steps.at(-1),
    stage = byId.get(last.scene);
  const remaining = stage.room.features.filter((f) => f.required && !done.has(f.id));
  return { stage, last, items, done, remaining, ending: stage.scene.kind === 'ending' && !remaining.length };
}
export function stepInto(stage) {
  return { scene: stage.scene.id, x: stage.room.spawn.x, y: stage.room.spawn.y, done: [] };
}
export function crossExit(steps, byId, link) {
  const { stage, last, items, remaining } = routeState(steps, byId);
  const exit = stage.exits.find((e) => e.edge.id === link);
  if (
    !exit ||
    stage.scene.kind === 'ending' ||
    !near(last, exit) ||
    remaining.length ||
    !floorOf(stage.room).walkable(exit)
  )
    return steps;
  const token = exit.edge.requires.trim();
  const target = byId.get(exit.edge.to);
  if (!target || (token && !items.has(token)) || !floorOf(target.room).walkable(target.room.spawn))
    return steps;
  return [...steps, stepInto(target)];
}
