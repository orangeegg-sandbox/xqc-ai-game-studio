import { z } from 'zod';
import { eventKey } from './sounds.mjs';
import { hudScreen } from './hud.mjs';
const id = z.uuid();
const screen = z.strictObject({
  kind: z.literal('hud'),
  screen: hudScreen,
  layer: z.string().min(1).max(40),
});
const library = [
  z.strictObject({ kind: z.enum(['clip','cue']), id }),
  z.strictObject({ kind: z.literal('section'), id, layer: id.optional() }),
  z.strictObject({ kind: z.literal('sound'), id: eventKey }),
  z
    .strictObject({
      kind: z.literal('animation'),
      id,
      clip: z.int().min(0).max(15),
      from: z.int().min(0).max(7),
      to: z.int().min(0).max(7),
    })
    .refine((v) => v.from <= v.to),
  z.strictObject({
    kind: z.enum(['scene', 'board', 'character', 'rule', 'asset', 'feature', 'decision']),
    id,
  }),
];
export const selectionSchema = z.union([
  ...library,
  z.strictObject({ kind: z.literal('document'), id: z.union([id, z.literal('overview')]) }),
  z.strictObject({ kind: z.literal('cards'), id, cards: z.array(id).min(1).max(12) }),
  screen.extend({ view: z.enum(['draft', 'game']), build: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ kind: z.literal('task'), id }),
]);
const taskTarget = z.union([
  ...library,
  screen,
  z.strictObject({
    kind: z.literal('review'),
    id,
    left: id.optional(),
    right: id.optional(),
    mark: id.optional(),
  }),
]);
export const taskSchema = z.strictObject({
  id,
  title: z.string().max(160),
  note: z.string().max(12000),
  criteria: z.string().max(3000),
  status: z.enum(['queued', 'progress', 'review', 'done']),
  target: taskTarget.optional(),
  sourceCards: z.array(id).max(12).optional(),
});
