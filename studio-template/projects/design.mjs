import { z } from 'zod';

const id = z.uuid(),
  hash = z.string().regex(/^[a-f0-9]{64}$/);
export const assetKind = z.enum(['image', 'model', 'sprite', 'audio']);
export const engineKind = z.enum(['three', 'godot', 'unity', 'unreal', 'custom']);
export const assetProvider = z.enum(['manual', 'agy', 'gemini', 'codex', 'blender', 'aseprite', 'local']);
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

// When a manual editor deletes a source, keep the other tabs' content but
// remove only the link to the deleted source. The store validates every link.
export function retainLinks(plan) {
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
