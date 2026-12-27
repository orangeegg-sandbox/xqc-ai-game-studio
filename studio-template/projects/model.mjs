import { connectors, externalTools } from './connectors.mjs';
import { resolveValues, timeBinding, textBinding, reviewSchema } from './values.mjs';
import { audienceItems } from './audience.mjs';
import { sectionImages } from './markdown-images.mjs';
import { assignments, checkTags, tagSchema } from './tags.mjs';
import { boardChain, feedback, attachment, attachmentLimit } from './board-data.mjs';
import { objectSchema, checksSchema, boardKind, timing } from './objects.mjs';
import { roomSchema } from './world.mjs';
import { intelligenceSchema, assetSchema, storyboardSchema, engineSchema, assetBlobs } from './design.mjs';
import { taskSchema } from './targets.mjs';
import { soundsSchema } from './sounds.mjs';
import { creativeSchema, validateCreative } from './creative.mjs';
import { z } from 'zod';
import { hudScreen, hudWidth, hudWorkspace } from './hud.mjs';
import { layerLimit, screenLayout, screenImages } from './screen-layout.mjs';

export const id = z.uuid();
export const hash = z.string().regex(/^[a-f0-9]{64}$/);
const title = z.string().max(160);
const text = z.string().max(8192);
const position = { x: z.number().min(-100000).max(100000), y: z.number().min(-100000).max(100000) };
const card = z.strictObject({
  id,
  ...feedback,
  attachments: z.array(attachment).max(attachmentLimit).optional(),
  title,
  text,
  ...position,
  image: hash.nullable(),
  reference: id.optional(),
  timing: timing.optional(),
  bindings: timeBinding.optional(),
  color: z.enum(['ink', 'lilac', 'mint', 'apricot', 'rose']),
  kind: z.enum(['idea_card', 'sticky_note', 'image_ref']).optional(),
  picked: z.boolean().optional(),
  crossed: z.boolean().optional(),
  width: z.number().min(80).max(1400).optional(),
});
const edge = z.strictObject({ id, from: id, to: id });
const point = z.strictObject(position);
const stroke = z.strictObject({
  id,
  kind: z.enum(['pencil', 'circle', 'rect', 'arrow', 'pin']),
  points: z.array(point).min(1).max(20000),
  color: z.literal('#e11d74'),
  pinIndex: z.number().int().positive().optional(),
});
const board = z.strictObject({
  id,
  parent: id.optional(),
  ...feedback,
  kind: boardKind.optional(),
  lanes: z.array(z.string().max(60)).max(16).optional(),
  title,
  sections: z.array(id).max(200).optional(),
  cards: z.array(card).max(500),
  edges: z
    .array(
      edge.extend({
        route: id.optional(),
        label: title.optional(),
        tone: z.enum(['human', 'ai', 'sync']).optional(),
      }),
    )
    .max(2000),
  strokes: z.array(stroke).max(2000).optional(),
  camera: z.strictObject({ pan: point, scale: z.number().min(0.01).max(12) }).optional(),
});
const section = z.strictObject({
  id,
  comments: feedback.comments,
  object: objectSchema.optional(),
  layout: screenLayout.optional(),
  title,
  text: z.string().max(65536),
  document: id.optional(),
  rich: z.boolean().optional(),
  bullets: z
    .array(z.strictObject({ id: title, lead: title.optional(), text }))
    .max(500)
    .optional(),
  table: z
    .strictObject({
      headers: z.array(title).max(12),
      alignments: z.array(z.enum(['left', 'right'])).max(12),
      rows: z
        .array(
          z.strictObject({
            id: title,
            cells: z.array(text).max(12),
            statusColumnIndex: z.number().int().min(0).max(11).optional(),
          }),
        )
        .max(500),
    })
    .optional(),
  media: z
    .array(z.strictObject({ id, name: title, blob: hash, size: title }))
    .max(100)
    .optional(),
});
const scene = z.strictObject({
  id,
  title,
  ...position,
  kind: z.enum(['story', 'choice', 'combat', 'explore', 'rest', 'ending']),
  action: text,
  intent: text,
  outcome: text,
  grants: title,
  room: roomSchema.optional(),
  chapter: title.optional(),
  image: hash.nullable(),
});
const link = edge.extend({
  label: title,
  requires: title,
  both: z.boolean(),
  port: z.enum(['right', 'bottom']).optional(),
});
const rule = z.strictObject({
  id,
  when: text,
  then: text,
  chapter: title.optional(),
  whenBinding: textBinding.optional(),
  thenBinding: textBinding.optional(),
});
const imageVersion = z.strictObject({
  id,
  blob: hash,
  side: z.enum(['A', 'B']),
  label: title,
  source: z.enum(['reference', 'manual', 'capture']),
  // A composed UI draft remembers its image inputs for Human only filtering.
  layoutInputs: z.array(hash).max(layerLimit).optional(),
  captureId: id.nullable(),
  created: z.number().int().nonnegative(),
});
const unit = z.number().min(0).max(1);
const note = z.strictObject({
  id,
  version: id,
  number: z.number().int().positive(),
  shape: z.enum(['circle', 'pin', 'text']),
  x: unit,
  y: unit,
  rx: unit,
  ry: unit,
  comment: text,
  status: z.enum(['open', 'verify', 'resolved']),
  pair: id.nullable(),
  author: title,
});
const review = z.strictObject({
  id,
  hudScreen: hudScreen.optional(),
  hudWidth: hudWidth.optional(),
  name: title,
  route: z.enum(['arrival', 'return']),
  sections: z.array(id).max(200),
  scenes: z.array(id).max(500),
  versions: z.array(imageVersion).max(300),
  target: id.nullable(),
  approved: id.nullable().default(null),
  active: id.nullable(),
  notes: z.array(note).max(1000),
});
export const slotSchema = z.enum(['traveler', 'keeper']);
const dye = z
  .string()
  .regex(/^[a-fA-F0-9]{6}$/)
  .nullable();
const frameTimes = z.array(z.number().int().min(40).max(2000)).max(128);
const spriteVersion = z.strictObject({
  id,
  created: z.number().int().nonnegative(),
  art: hash,
  atlas: hash,
  native: hash,
  origin: z.enum(['local', 'aseprite', 'codex','agy','gemini', 'timing']),
  layout: z.enum(['hotaru', 'custom']),
  accent: dye,
  cloth: dye,
  layers: z.array(title).min(1).max(64),
  times: frameTimes,
  reference: hash.optional(),
  prompt: z.string().max(1800).optional(),
});
const sprites = z.strictObject({
  characters: z
    .array(
      z.strictObject({ id, name: title, slot: slotSchema, versions: z.array(spriteVersion).min(1).max(48) }),
    )
    .max(80),
  equipped: z.strictObject({ traveler: id.nullable(), keeper: id.nullable() }),
});
export const planSchema = z
  .strictObject({
    name: title.refine((s) => s.trim().length > 0),
    pitch: text,
    audience: text,
    question: text,
    platform: title,
    budget: title,
    scope: text,
    core: text,
    boards: z.array(board).min(1).max(60),
    documents: z
      .array(z.strictObject({ id, title, slug: title, parentId: z.union([id, z.literal('overview')]).nullable().optional() }))
      .max(200)
      .optional(),
    sections: z.array(section).max(200),
    tags: z.array(tagSchema).max(100).optional(),
    tagged: assignments.optional(),
    artDirection: id.optional(),
    valueReviews: z.array(reviewSchema).max(8000).optional(),
    humanOnly: z.array(id).max(33000).optional(),
    scenes: z.array(scene).max(500),
    start: id.nullable(),
    links: z.array(link).max(2000),
    rules: z.array(rule).max(500),
    reviews: z.array(review).max(500),
    sprites: sprites.optional(),
    sounds: soundsSchema.optional(),
    creative: creativeSchema.optional(),
    assets: z.array(assetSchema).max(300).optional(),
    storyboard: z.array(storyboardSchema).max(500).optional(),
    delivery: engineSchema.optional(),
    connectors: connectors.optional(),
    disabledTools: z
      .array(externalTools)
      .max(externalTools.options.length)
      .refine((v) => new Set(v).size === v.length)
      .optional(),
    intelligence: intelligenceSchema.optional(),
    checks: checksSchema.optional(),
    tasks: z.array(taskSchema).max(500).optional(),
    timings: z
      .array(z.strictObject({ version: id, times: frameTimes }))
      .max(128)
      .optional(),
    hud: hudWorkspace.optional(),
  })
  .superRefine((p, ctx) => {
    const used = new Set();
    const check = (ok, message) => {
      if (!ok) ctx.addIssue({ code: 'custom', message });
    };
    const ids = (rows) => {
      const keys = rows.map((r) => r.id);
      for (const key of keys) {
        check(!used.has(key), 'Duplicate identity');
        used.add(key);
      }
      return new Set(keys);
    };
    const connections = (rows, nodes) => {
      ids(rows);
      for (const e of rows)
        check(e.from !== e.to && nodes.has(e.from) && nodes.has(e.to), 'Invalid connection');
    };
    ids(p.tasks ?? []);
    validateCreative(p, ids, check);
    ids(p.sounds?.takes ?? []);
    const timed = new Set();
    for (const draft of p.timings ?? []) {
      const actor = p.sprites?.characters.find((c) => c.versions.some((v) => v.id === draft.version));
      check(
        actor && !timed.has(draft.version) && draft.times.length === (actor.slot === 'traveler' ? 128 : 8),
        'Invalid animation draft',
      );
      timed.add(draft.version);
    }
    if (p.sprites) {
      ids(p.sprites.characters);
      const slots = new Map();
      for (const c of p.sprites.characters) {
        ids(c.versions);
        for (const v of c.versions) {
          check(v.times.length === (c.slot === 'traveler' ? 128 : 8), 'Incorrect sprite frame count');
          slots.set(v.id, c.slot);
        }
      }
      for (const [slot, value] of Object.entries(p.sprites.equipped))
        check(value === null || slots.get(value) === slot, 'Incorrect equipped character');
    }
    ids(p.boards);
    const depicted = new Set(p.links.map((l) => l.id));
    for (const b of p.boards) {
      try {
        boardChain(p.boards, b.id);
      } catch {
        check(false, 'Boards require a valid, non-circular parent.');
      }
      ids(b.comments ?? []);
      connections(b.edges, ids(b.cards));
      for (const c of b.cards) {
        ids(c.comments ?? []);
        ids(c.attachments ?? []);
      }
      for (const e of b.edges)
        check(!e.route || (e.tone === 'ai' && depicted.has(e.route)), 'Missing managed story route');
      ids(b.strokes ?? []);
    }
    const docs = ids(p.documents ?? []);
    const parents = new Map(p.documents?.map((d) => [d.id, d.parentId]));
    for (const [id, parent] of parents) {
      if (!parent || parent === 'overview') continue;
      check(docs.has(parent), 'Missing parent document');
      const seen = new Set([id]);
      for (let key = parent; key; key = parents.get(key)) {
        if (seen.has(key)) {
          check(false, 'Document hierarchy contains a cycle');
          break;
        }
        seen.add(key);
      }
    }
    ids(p.tags ?? []);
    checkTags(p, check);
    const screens = new Set(p.sections.filter((s) => s.object?.kind === 'interface').map((s) => s.id));
    for (const section of p.sections) {
      check(!section.document || docs.has(section.document), 'Missing document');
      if (section.layout) {
        check(screens.has(section.id), 'A layout requires an interface.');
        ids(section.layout.layers);
        for (const l of section.layout.layers) {
          if (l.originScreen)
            check(l.originScreen !== section.id && screens.has(l.originScreen), 'Missing component source screen.');
          if (l.styleLink)
            check(
              l.styleLink.screen === section.id
                ? l.styleLink.layer !== l.id
                : l.styleLink.screen === l.originScreen,
              'Component styles require the original screen.',
            );
          if (l.target)
            check(l.target !== section.id && screens.has(l.target), 'Missing destination screen.');
        }
      }
      ids(section.media ?? []);
      ids(section.comments ?? []);
      ids(section.object?.properties.filter((f) => f.id) ?? []);
    }
    try {
      check(resolveValues(p) === p, 'A linked value is stale. Recalculate before saving.');
    } catch (e) {
      check(false, e.message);
    }
    const sections = ids(p.sections),
      scenes = ids(p.scenes);
    check(!p.artDirection || sections.has(p.artDirection), 'Missing art direction section');
    if (p.humanOnly) {
      const available = new Set(audienceItems(p).map((item) => item.id));
      check(
        new Set(p.humanOnly).size === p.humanOnly.length && p.humanOnly.every((id) => available.has(id)),
        'Invalid human-only source',
      );
    }
    for (const b of p.boards) {
      const refs = b.sections ?? [];
      check(
        new Set(refs).size === refs.length && refs.every((key) => sections.has(key)),
        'Invalid board references',
      );
    }
    const allCards = new Set(p.boards.flatMap((b) => b.cards.map((c) => c.id)));
    const mapped = new Set();
    for (const row of p.storyboard ?? []) {
      check(
        scenes.has(row.scene) &&
          sections.has(row.section) &&
          allCards.has(row.card) &&
          !mapped.has(row.scene) &&
          !mapped.has(row.card),
        'Invalid storyboard link',
      );
      mapped.add(row.scene);
      mapped.add(row.card);
    }
    const assets = ids(p.assets ?? []);
    ids(p.intelligence?.decisions ?? []);
    ids(p.intelligence?.skills ?? []);
    const ruleIds = new Set(p.rules.map((r) => r.id));
    const objects = new Set(p.sections.filter((s) => s.object).map((s) => s.id));
    const available = new Set([...scenes, ...sections, ...ruleIds, ...assets]);
    for (const s of p.sections)
      check(!s.object?.asset || assets.has(s.object.asset), 'Missing object artwork');
    for (const b of p.boards)
      for (const c of b.cards) {
        check(!c.reference || available.has(c.reference), 'Missing design reference');
        if (c.reference) check(!mapped.has(c.id), 'A storyboard card cannot have a second source');
      }
    const routes = new Set(p.links.flatMap((l) => (l.both ? [l.from + l.id, l.to + l.id] : [l.from + l.id])));
    for (const s of p.scenes)
      if (s.room) {
        ids(s.room.features);
        for (const f of s.room.features)
          check(
            (!f.asset || assets.has(f.asset)) &&
              (!f.rule || ruleIds.has(f.rule)) &&
              (!f.object || objects.has(f.object)),
            'Missing room asset or rule',
          );
        for (const d of s.room.doors) check(routes.has(s.id + d.link), 'Missing room exit');
      }
    for (const a of p.assets ?? []) {
      ids(a.versions);
      for (const [keys, available] of [
        [a.scenes, scenes],
        [a.sections, sections],
      ])
        check(
          new Set(keys).size === keys.length && keys.every((k) => available.has(k)),
          'Invalid asset reference',
        );
    }
    connections(p.links, scenes);
    ids(p.rules);
    check(!p.start || scenes.has(p.start), 'Missing start');
    ids(p.reviews);
    if (p.connectors?.length) {
      const fields = new Set(
        p.sections.flatMap((s) => (s.object?.properties ?? []).flatMap((f) => (f.id ? [f.id] : []))),
      );
      for (const plugin of p.connectors)
        for (const id of Object.values(plugin.links))
          check(fields.has(id), 'Missing property in engine plugin.');
    }
    if (p.valueReviews?.length) {
      const lookup = new Map(
        p.sections.flatMap((s) => (s.object?.properties ?? []).map((f) => [f.id, s.id])),
      );
      const keys = new Set();
      for (const r of p.valueReviews) {
        const pair = r.property + '/' + r.target;
        check(
          !keys.has(pair) && lookup.get(r.property) === r.source && used.has(r.target),
          'Invalid value review',
        );
        keys.add(pair);
      }
    }
    const uiScreens = new Set();
    for (const r of p.reviews) {
      check(!!r.hudScreen === !!r.hudWidth, 'Incomplete UI view');
      if (r.hudScreen) {
        check(r.route === 'arrival' && !uiScreens.has(r.hudScreen), 'Invalid UI review');
        uiScreens.add(r.hudScreen);
      }
      check(
        (r.hudScreen || r.sections.length + r.scenes.length > 0) &&
          r.sections.every((a) => sections.has(a)) &&
          r.scenes.every((a) => scenes.has(a)),
        'Invalid review links',
      );
      ids(r.versions);
      ids(r.notes);
      for (const v of r.versions)
        if (v.layoutInputs)
          check(v.source === 'manual' && v.side === 'B' && !v.captureId, 'Invalid layout preview.');
      const versions = new Map(r.versions.map((v) => [v.id, v]));
      const notes = new Map(r.notes.map((n) => [n.id, n]));
      check(!r.target || versions.get(r.target)?.side === 'A', 'Missing reference');
      check(!r.approved || versions.get(r.approved)?.side === 'A', 'Missing approved reference');
      check(!r.active || versions.get(r.active)?.side === 'B', 'Missing game view');
      check(new Set(r.notes.map((n) => n.number)).size === r.notes.length, 'Duplicate note number');
      for (const n of r.notes) {
        const pair = n.pair && notes.get(n.pair);
        check(versions.has(n.version), 'Missing annotation image');
        check(
          !n.pair ||
            (pair?.pair === n.id && versions.get(pair.version)?.side !== versions.get(n.version)?.side),
          'Invalid paired annotation',
        );
      }
    }
  });

export function imagesOf(plan) {
  return new Set(
    [
      ...(plan.sprites?.characters.flatMap((c) => c.versions.flatMap((v) => [v.art, v.atlas, v.reference])) ??
        []),
      ...assetBlobs(plan, 'png'),
      ...(plan.assets ?? []).flatMap((a) => [a.reference, ...a.versions.map((v) => v.reference)]),
      ...plan.boards.flatMap((b) =>
        b.cards.flatMap((c) => [c.image, ...(c.attachments ?? []).flatMap((a) => [a.blob, a.base])]),
      ),
      ...plan.sections.flatMap((s) => sectionImages(s).map((m) => m.blob)),
      ...plan.sections.flatMap((s) => screenImages(s.layout)),
      ...plan.scenes.map((s) => s.image),
      ...plan.reviews.flatMap((r) => r.versions.map((v) => v.blob)),
    ].filter(Boolean),
  );
}

export function emptyPlan(name) {
  return planSchema.parse({
    name,
    pitch: '',
    audience: '',
    question: '',
    platform: '',
    budget: '',
    scope: '',
    core: '',
    boards: [{ id: crypto.randomUUID(), title: 'Ideas', cards: [], edges: [] }],
    sections: [],
    scenes: [],
    links: [],
    start: null,
    rules: [],
    reviews: [],
  });
}
