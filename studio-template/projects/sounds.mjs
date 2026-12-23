import { z } from 'zod';
import { defaultMix, events } from './hotaru-audio.mjs';
const percent = z.int().min(0).max(100);
export const instruments = /** @type {const} */ (['koto', 'chime', 'bell', 'wood', 'water']);
export const eventKey = z.enum(events);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const controls = {
  gain: percent,
  pitch: z.int().min(-12).max(12),
  tempo: z.int().min(50).max(160),
  delay: z.int().min(0).max(600),
};
const recipe = z.union([
  z.strictObject({ instrument: z.enum(instruments), ...controls }),
  z.strictObject({
    instrument: z.literal('sample'),
    name: z.string().trim().min(1).max(120),
    sample: hash,
    ...controls,
    tempo: z.literal(100),
  }),
]);
export const soundMix = z.strictObject({
  format: z.literal('hotaru-sounds-1'),
  master: percent,
  events: z.record(eventKey, recipe),
});
export const starterMix = soundMix.parse(defaultMix);
// Reading a project must never populate it with sample content. A verified
// game can supply a live mix until the author saves their own version.
export function soundView(plan, connection) {
  if (plan.sounds || !connection?.sound) return plan;
  return { ...plan, sounds: { draft: starterMix, favorites: [], takes: [] } };
}
export const soundsSchema = z.strictObject({
  draft: soundMix,
  applied: soundMix.optional(),
  previous: soundMix.optional(),
  favorites: z
    .array(eventKey)
    .max(events.length)
    .refine((v) => new Set(v).size === v.length),
  takes: z
    .array(z.strictObject({ id: z.uuid(), event: eventKey, name: z.string().trim().min(1).max(80), recipe }))
    .max(96)
    .refine((rows) => new Set(rows.map((v) => v.id)).size === rows.length),
});
export const audioPack = soundMix.extend({ samples: z.record(hash, z.string()).optional() });
export function samplesOf(workspace) {
  const ids = new Set();
  for (const mix of [workspace?.draft, workspace?.applied, workspace?.previous])
    if (mix) for (const e of events) if (mix.events[e].sample) ids.add(mix.events[e].sample);
  for (const take of workspace?.takes ?? []) if (take.recipe.sample) ids.add(take.recipe.sample);
  return ids;
}

export const soundInfo = /** @type {const} */ ({
  music: { title: 'Crossing at dusk', category: 'Music', location: 'All scenes' },
  river: { title: 'River current', category: 'Ambience', location: 'All scenes' },
  step: { title: 'Wooden footsteps', category: 'Movement', location: 'All scenes' },
  talk: { title: 'Keeper greeting', category: 'Dialogue', location: 'At the teahouse' },
  light: { title: 'Lantern ignition', category: 'Interaction', location: 'Crossing the bridge' },
  wish: { title: 'Offering a wish', category: 'Interaction', location: 'Shrine path' },
  close: { title: 'Continue', category: 'Dialogue', location: 'All scenes' },
});
