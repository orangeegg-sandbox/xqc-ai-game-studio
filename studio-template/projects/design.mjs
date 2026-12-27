import { reviewMemory } from './recall.mjs';
import { retainTags } from './tags.mjs';
import { resolveValues, reviewValues } from './values.mjs';
import { retainAudience } from './audience.mjs';
import { retainCreative } from './creative.mjs';
import { objectInfo, syncStoryboard } from './objects.mjs';
import { z } from 'zod';

const id = z.uuid(),
  hash = z.string().regex(/^[a-f0-9]{64}$/);
export const assetKind = z.enum(['image', 'model', 'sprite', 'audio']);
export const engineKind = z.enum(['three', 'godot', 'unity', 'unreal', 'custom']);
export const assetProvider = z.enum(['manual', 'agy', 'gemini', 'codex', 'blender', 'aseprite', 'local', 'meshy']);
const text = z.string().max(8192);
const version = z.strictObject({
  id,
  created: z.int().nonnegative(),
  source: assetProvider,
  blob: hash,
  format: z.enum(['png', 'glb', 'wav']),
  name: z.string().max(160),
  prompt: text,
  credit: z.string().max(500),
  reference: hash.optional(),
});
// A brief has a stable identity even before it has pixels or geometry.
// Candidates live in Studio. Only an explicitly chosen version can ship.
export const assetSchema = z
  .strictObject({
    id,
    name: z.string().max(160),
    kind: assetKind,
    fileStem: z.string().max(160).optional(),
    brief: text,
    generationPrompt: text.optional(),
    scenes: z.array(id).max(500),
    sections: z.array(id).max(200),
    reference: hash.optional(),
    versions: z.array(version).max(48),
    selected: id.nullable(),
  })
  .superRefine((asset, ctx) => {
    const format = asset.kind === 'audio' ? 'wav' : asset.kind === 'model' ? 'glb' : 'png';
    if (
      asset.versions.some((v) => v.format !== format) ||
      (asset.selected && !asset.versions.some((v) => v.id === asset.selected))
    )
      ctx.addIssue({ code: 'custom', message: 'Invalid asset candidate' });
  });
export const storyboardSchema = z.strictObject({ scene: id, section: id, card: id });
// Project files never store absolute roots, filesystem handles or credentials.
export const folderName = z
  .string()
  .max(160)
  .refine(
    (path) =>
      path
        .split('/')
        .every(
          (part) =>
            /^[\p{L}\p{N}_-][\p{L}\p{N}_ -]{0,47}$/u.test(part) &&
            !part.endsWith(' ') &&
            !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(part),
        ),
    'Choose a relative asset folder',
  );
export const engineSchema = z
  .strictObject({
    kind: engineKind,
    folders: z.strictObject({
      image: folderName,
      model: folderName,
      sprite: folderName,
      audio: folderName,
      story: folderName,
    }),
  })
  .refine(
    (engine) =>
      Object.values(engine.folders).every((path) => {
        const root = path.split('/')[0];
        return engine.kind === 'unity'
          ? root === 'Assets'
          : engine.kind === 'unreal'
            ? root === 'Content'
            : true;
      }),
    'The selected engine requires a different asset root',
  );
export const engineNames = /** @type {const} */ ({
  three: 'Three.js',
  godot: 'Godot',
  unity: 'Unity',
  unreal: 'Unreal Engine',
  custom: 'Custom',
});
export function defaultEngine(kind) {
  const base = {
    unity: 'Assets/',
    godot: 'assets/',
    three: 'public/assets/',
    unreal: 'Content/SourceAssets/',
    custom: 'assets/',
  }[kind];
  const folders = { image: 'Textures', model: 'Models', sprite: 'Sprites', audio: 'Audio', story: 'Story' };
  return engineSchema.parse({
    kind,
    folders: Object.fromEntries(Object.entries(folders).map(([key, name]) => [key, base + name])),
  });
}
export function assetOf(plan, key) {
  return plan.assets?.find((a) => a.id === key);
}
export function candidateFor(asset) {
  return asset?.versions.find((v) => v.id === asset.selected);
}
export function assetBlobs(plan, format) {
  return new Set(
    (plan.assets ?? []).flatMap((a) => a.versions.filter((v) => v.format === format).map((v) => v.blob)),
  );
}

// Body and attribution only. Native destinations and installation receipts
// belong to the local service and cannot be supplied by a design or backup.
const singleLine = (limit) => z.string().trim().max(limit).regex(/^[^\r\n\0]*$/u);
export const skillName = z.string().max(63).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((s) => !/^(?:con|aux|prn|nul|com[1-9]|lpt[1-9])$/.test(s));
export const projectSkill = z.strictObject({
  id,
  name: skillName,
  description: singleLine(500).min(1),
  triggers: singleLine(240),
  body: z.string().trim().min(1).max(24000).regex(/^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]*$/u),
  source: singleLine(1024).refine((s) => {
    if (!s) return true;
    try {
      const u = new URL(s);
      return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash;
    } catch { return false; }
  }),
  mode: z.enum(['auto', 'manual', 'off']),
});
export const projectStandard = z.strictObject({
  key: singleLine(74).min(1),
  value: singleLine(80).min(1),
  aliases: singleLine(240),
});
// A decision keeps its previous wording, scope and rationale even when a
// design changes. Historical references never grant edit access.
const subject = z.union([
  id,
  z.string().regex(/^(?:hud:[a-z]+|music|river|step|talk|light|wish|close|overview)$/),
]);
export const decisionRevision = z
  .strictObject({
    title: z.string().trim().min(1).max(160),
    reason: z.string().max(1600),
    policy: z.enum(['note', 'avoid', 'require']),
    terms: z.string().max(400),
    scene: id.nullable(),
    section: id.nullable(),
    rule: id.nullable(),
    active: z.boolean(),
    remember: z.boolean().optional(),
    standard: projectStandard.optional(),
    sources: z.array(id).max(14).optional(),
    basis: z.string().max(1200).optional(),
    date: z.int().nonnegative().max(8640000000000000),
  })
  .refine(
    (d) => d.standard ? d.remember && d.section && d.policy === 'note' && !d.rule && !d.scene :
      d.policy === 'note' || d.rule || d.terms.split(/[,，、]/).some((t) => t.trim()),
    'Choose a rule or a keyword.',
  );
export const intelligenceSchema = z
  .strictObject({
    skills: z.array(projectSkill).max(40).optional(),
    decisions: z
      .array(
        z.strictObject({
          id,
          pending: z.int().min(1).max(100).optional(),
          revisions: z.array(decisionRevision).min(1).max(100),
        }),
      )
      .max(300),
    dependencies: z
      .array(z.strictObject({ subject, depends: subject, reason: z.string().max(300) }))
      .max(2000),
    estimates: z.array(z.strictObject({ subject, hours: z.number().positive().max(100000) })).max(2000),
    capacity: z.number().min(0).max(1000000),
  })
  .refine(
    (d) =>
      new Set(d.skills?.map((s) => s.name)).size === (d.skills?.length ?? 0) &&
      d.decisions.filter((r) => r.revisions.at(-1)?.standard).length <= 32 &&
      d.dependencies.every((r) => r.subject !== r.depends) &&
      new Set(d.dependencies.map((r) => r.subject + '/' + r.depends)).size === d.dependencies.length &&
      new Set(d.estimates.map((e) => e.subject)).size === d.estimates.length,
    'Invalid dependency or estimate',
  );
export const emptyIntelligence = () => ({ decisions: [], dependencies: [], estimates: [], capacity: 0 });

// When a manual editor deletes a source, keep the other tabs' content but
// remove only the link to the deleted source. The store validates every link.
// Only an arrow created for a specific story route follows its label or
// deletion. Never repurpose or discard an unbound, hand-drawn connector.
export function mappedArrow(plan, edge) {
  const start = plan.storyboard?.find((r) => r.scene === edge.from)?.card;
  const end = plan.storyboard?.find((r) => r.scene === edge.to)?.card;
  if (!start || !end) return;
  const board = plan.boards.find(
    (b) => b.cards.some((c) => c.id === start) && b.cards.some((c) => c.id === end),
  );
  if (!board || board.edges.some((e) => e.from === start && e.to === end)) return;
  return { board, from: start, to: end };
}
export function retainLinks(plan, previous) {
  plan = retainTags(plan);
  plan = syncStoryboard(plan, previous);
  if (plan.creative && (plan.creative !== previous?.creative || plan.assets !== previous?.assets || plan.sections !== previous?.sections))
    plan = retainCreative(plan, previous);
  // If an item was explicitly removed elsewhere, its instances become
  // editable notes. A project import with missing IDs is rejected instead.
  if (previous) {
    // A removed or reclassified interface leaves a usable, unlinked button.
    const screens = new Set(plan.sections.filter((s) => s.object?.kind === 'interface').map((s) => s.id));
    const detached = (l) =>
      (l.target && !screens.has(l.target)) || (l.originScreen && !screens.has(l.originScreen));
    if (plan.sections.some((s) => s.layout?.layers.some(detached))) {
      plan = {
        ...plan,
        sections: plan.sections.map((s) =>
          !s.layout?.layers.some(detached)
            ? s
            : {
                ...s,
                layout: {
                  ...s.layout,
                  layers: s.layout.layers.map((l) => {
                    if (!detached(l)) return l;
                    const copy = { ...l };
                    if (l.target && !screens.has(l.target)) copy.target = null;
                    if (l.originScreen && !screens.has(l.originScreen)) {
                      if (l.styleLink?.screen === l.originScreen) delete copy.styleLink;
                      delete copy.originScreen;
                    }
                    return copy;
                  }),
                },
              },
        ),
      };
    }
    const assetIds = new Set(plan.assets?.map((a) => a.id));
    if (plan.sections.some((s) => s.object?.asset && !assetIds.has(s.object.asset))) {
      plan = {
        ...plan,
        sections: plan.sections.map((s) =>
          s.object?.asset && !assetIds.has(s.object.asset)
            ? { ...s, object: { ...s.object, asset: null } }
            : s,
        ),
      };
    }
    const keys = new Set([...plan.sections, ...plan.scenes, ...plan.rules].map((s) => s.id));
    const lost = (c) => c.reference && !keys.has(c.reference) && !assetIds.has(c.reference);
    if (plan.boards.some((b) => b.cards.some(lost)))
      plan = {
        ...plan,
        boards: plan.boards.map((b) =>
          !b.cards.some(lost)
            ? b
            : {
                ...b,
                cards: b.cards.map((c) => {
                  if (!lost(c)) return c;
                  const old = objectInfo(previous, c.reference);
                  const { reference, ...card } = c;
                  return {
                    ...card,
                    title: (old?.title || c.title).slice(0, 160),
                    text: [c.text, old?.body].filter(Boolean).join('\n').slice(0, 8192),
                  };
                }),
              },
        ),
      };
  }
  plan = retainAudience(reviewMemory(reviewValues(resolveValues(plan), previous), previous), previous);
  if (plan.boards.some((b) => b.edges.some((e) => e.route))) {
    const routes = new Map(plan.links.map((l) => [l.id, l]));
    const boards = plan.boards.map((b) => {
      let changed = false;
      const edges = b.edges.flatMap((e) => {
        if (!e.route) return [e];
        const route = routes.get(e.route);
        if (route && route.label === e.label) return [e];
        changed = true;
        return route ? [{ ...e, label: route.label }] : [];
      });
      return changed ? { ...b, edges } : b;
    });
    if (boards.some((b, i) => b !== plan.boards[i])) plan = { ...plan, boards };
  }
  if (
    previous &&
    plan.storyboard?.length &&
    plan.links !== previous.links &&
    previous.links.length < plan.links.length
  ) {
    const known = new Set(previous.links.map((l) => l.id));
    for (const edge of plan.links) {
      if (known.has(edge.id)) continue;
      const pair = mappedArrow(plan, edge);
      if (!pair || pair.board.edges.length >= 2000) continue;
      const drawing = {
        id: crypto.randomUUID(),
        from: pair.from,
        to: pair.to,
        tone: 'ai',
        label: edge.label,
        route: edge.id,
      };
      plan = {
        ...plan,
        boards: plan.boards.map((b) => (b === pair.board ? { ...b, edges: [...b.edges, drawing] } : b)),
      };
    }
  }
  if (plan.scenes.some((s) => s.room)) {
    const rules = new Set(plan.rules.map((r) => r.id)),
      assets = new Set(plan.assets?.map((a) => a.id));
    const routes = new Set(
      plan.links.flatMap((l) => (l.both ? [l.from + l.id, l.to + l.id] : [l.from + l.id])),
    );
    const cleaned = plan.scenes.map((s) => {
      if (!s.room) return s;
      const doors = s.room.doors.filter((d) => routes.has(s.id + d.link));
      const features = s.room.features.map((f) => {
        if (f.object) {
          const target = plan.sections.find((a) => a.id === f.object);
          if (!target?.object) {
            const { object, ...detached } = f;
            const original = previous && objectInfo(previous, object);
            f = { ...detached, title: original?.title ?? f.title, asset: original?.asset ?? f.asset };
          } else if (f.title || f.asset) f = { ...f, title: '', asset: null };
        }
        if ((!f.asset || assets.has(f.asset)) && (!f.rule || rules.has(f.rule))) return f;
        return { ...f, asset: assets.has(f.asset) ? f.asset : null, rule: rules.has(f.rule) ? f.rule : null };
      });
      if (doors.length === s.room.doors.length && features.every((f, i) => f === s.room.features[i]))
        return s;
      return { ...s, room: { ...s.room, doors, features } };
    });
    if (cleaned.some((s, i) => s !== plan.scenes[i])) plan = { ...plan, scenes: cleaned };
  }
  if (!plan.storyboard?.length && !plan.assets?.length) return plan;
  const scenes = new Set(plan.scenes.map((s) => s.id)),
    sections = new Set(plan.sections.map((s) => s.id));
  const cards = new Set(plan.boards.flatMap((b) => b.cards.map((c) => c.id)));
  let next = plan;
  const rows = plan.storyboard?.filter(
    (row) => scenes.has(row.scene) && sections.has(row.section) && cards.has(row.card),
  );
  if (rows && rows.length !== plan.storyboard.length) next = { ...next, storyboard: rows };
  if (
    plan.assets?.some((a) => a.scenes.some((k) => !scenes.has(k)) || a.sections.some((k) => !sections.has(k)))
  )
    next = {
      ...next,
      assets: plan.assets.map((a) => ({
        ...a,
        scenes: a.scenes.filter((k) => scenes.has(k)),
        sections: a.sections.filter((k) => sections.has(k)),
      })),
    };
  return next;
}

export function slug(name) {
  return (
    name
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 48)
      .replace(/[\uD800-\uDBFF]$/u, '') || 'asset'
  );
}
export const fileBase = (id, name) => 'studio-' + slug(name) + '-' + id.slice(0, 8);

export function gameAssetPath(asset, engine) {
  const choice = candidateFor(asset);
  if (!choice || !engine) return;
  const extension =
    choice.format === 'glb' && ['unity', 'unreal'].includes(engine.kind) ? 'fbx' : choice.format;
  return (
    engine.folders[asset.kind] + '/' + fileBase(asset.id, asset.fileStem || asset.name) + '.' + extension
  );
}
