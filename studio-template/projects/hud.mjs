import { z } from 'zod';
import { screenInfo, screens } from './hud-screens.mjs';

// A placement is a percentage of the space remaining after the widget is
// measured. At either extreme it stays within the game's safe margins.
export const hudScreen = z.enum(screens);
export const layoutLimit = 384 * 1024;
export const hudWidths = [1024, 1280, 1600, 1920];
export const hudWidth = z
  .number()
  .int()
  .refine((v) => hudWidths.includes(v), 'Unsupported preview width');
export const copyLimits = {
  title: 32,
  moveHint: 14,
  useHint: 14,
  resetHint: 14,
  audioHint: 18,
  helpHint: 18,
  captureHint: 18,
  subtitle: 46,
  begin: 20,
  arrival: 46,
  crossing: 46,
  shrine: 46,
  complete: 46,
  approach: 20,
  talk: 20,
  ignite: 20,
  pray: 20,
  next: 20,
  keeperName: 20,
  keeperLine: 110,
  lightLine: 110,
  shrineName: 20,
  wishLine: 110,
  pauseTitle: 20,
  help: 110,
  resume: 20,
  endTitle: 20,
  endLine: 110,
  restart: 20,
  roam: 20,
};
const bounded = (min, max) => z.number().int().min(min).max(max);
const placement = z.strictObject({
  x: bounded(0, 100),
  y: bounded(0, 100),
  scale: bounded(80, 140),
});
const optional = placement.extend({ hidden: z.boolean().optional() });
const text = (limit) =>
  z
    .string()
    .max(limit)
    .regex(/^[^\u0000-\u0008\u000b-\u001f\u007f]*$/u);
const custom = placement
  .extend({
    id: z.uuid(),
    screen: hudScreen,
    text: text(72),
    name: text(60).optional(),
    // One fixed 48 × 48 RGBA cell. An export is self-contained and cannot
    // request a network resource or refer to a filesystem path.
    icon: z
      .union([
        z.enum(['traveler', 'keeper', 'lantern']),
        z.strictObject({
          rgba: z
            .string()
            .length(12288)
            .regex(/^[A-Za-z0-9+/]+$/),
        }),
      ])
      .optional(),
    iconOnly: z.boolean().optional(),
    hidden: z.boolean().optional(),
    style: z.enum(['plate', 'plain', 'seal']),
  })
  .refine((c) => !c.iconOnly || !!c.icon, 'Missing icon');
export const hudDesign = z.strictObject({
  format: z.literal('hotaru-ui-1'),
  theme: z.enum(['indigo', 'cedar', 'paper']),
  accent: z.enum(['amber', 'mint', 'rose', 'sky']),
  textScale: bounded(90, 135),
  showTitle: z.boolean(),
  waypoints: z.boolean(),
  widgets: z.strictObject({
    title: placement,
    start: placement,
    objective: optional,
    tools: placement,
    hint: optional,
    action: placement,
    dialogue: placement,
    pause: placement,
    ending: placement,
  }),
  copy: z.strictObject({
    moveHint: text(copyLimits.moveHint),
    useHint: text(copyLimits.useHint),
    resetHint: text(copyLimits.resetHint),
    audioHint: text(copyLimits.audioHint),
    helpHint: text(copyLimits.helpHint),
    captureHint: text(copyLimits.captureHint),
    title: text(copyLimits.title),
    subtitle: text(copyLimits.subtitle),
    begin: text(copyLimits.begin),
    arrival: text(copyLimits.arrival),
    crossing: text(copyLimits.crossing),
    shrine: text(copyLimits.shrine),
    complete: text(copyLimits.complete),
    approach: text(copyLimits.approach),
    talk: text(copyLimits.talk),
    ignite: text(copyLimits.ignite),
    pray: text(copyLimits.pray),
    next: text(copyLimits.next),
    keeperName: text(copyLimits.keeperName),
    keeperLine: text(copyLimits.keeperLine),
    lightLine: text(copyLimits.lightLine),
    shrineName: text(copyLimits.shrineName),
    wishLine: text(copyLimits.wishLine),
    pauseTitle: text(copyLimits.pauseTitle),
    help: text(copyLimits.help),
    resume: text(copyLimits.resume),
    endTitle: text(copyLimits.endTitle),
    endLine: text(copyLimits.endLine),
    restart: text(copyLimits.restart),
    roam: text(copyLimits.roam),
  }),
  placements: z
    .array(
      placement.extend({
        screen: hudScreen,
        widget: z.enum(['tools', 'objective', 'action', 'dialogue']),
      }),
    )
    .max(16)
    .refine(
      (items) => items.every((p) => screenInfo[p.screen].layers.some((key) => key === p.widget)),
      'Layer not available on screen',
    )
    .refine(
      (items) => new Set(items.map((p) => p.screen + ':' + p.widget)).size === items.length,
      'Duplicate placement',
    ),
  labels: z
    .array(custom)
    .max(24)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, 'Duplicate UI label'),
});
const catalog = z.strictObject({
  id: z.uuid(),
  name: text(60).refine((s) => s.trim().length > 0),
  screens: z.array(hudScreen).max(screens.length),
});
export const hudWorkspace = z.strictObject({
  draft: hudDesign,
  applied: hudDesign.optional(),
  previous: hudDesign.optional(),
  catalogs: z
    .array(catalog)
    .max(32)
    .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length, 'Duplicate catalog')
    .refine((rows) => {
      const keys = rows.flatMap((row) => row.screens);
      return new Set(keys).size === keys.length;
    }, 'Duplicate screen assignment')
    .optional(),
});
export function filled(design) {
  return (
    Object.values(design.copy).every((value) => value.trim().length > 0) &&
    design.labels.every((label) => label.text.trim().length > 0)
  );
}
export const hudRenderRequest = z.strictObject({
  revision: z.uuid(),
  screen: hudScreen,
  width: hudWidth,
  build: z.string().regex(/^[a-f0-9]{64}$/),
  against: z.enum(['reference', 'game']).optional(),
});
