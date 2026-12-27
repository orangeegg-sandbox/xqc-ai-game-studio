import { z } from 'zod';
import type { Label } from '../language';
import { enabled } from '../../projects/connectors.mjs';
import { artColors, artGuide, artPrompt, artRules } from '../../projects/art-direction.mjs';
import { type DesignAsset } from './api';
import { imageChoice, type Catalog, type ImageProvider } from './ProviderState';
import type { Workspace } from './workspace';

const row = z.strictObject({
  id: z.uuid(),
  provider: z.enum(['local', 'codex', 'gemini', 'meshy']),
  source: z.union([z.literal('none'), z.literal('reference'), z.literal('art'), z.uuid()]),
  side: z.int().min(8).max(128),
  depth: z.int().min(1).max(50),
  colors: z.boolean(),
  direction: z.boolean(),
  triangles: z.int().min(100).max(30000),
  model: z.enum(['nano-banana-2', 'gpt-image-2']),
  done: z.uuid().optional(),
  ticket: z.uuid().optional(),
  task: z
    .string()
    .regex(/^[A-Za-z0-9_-]{8,96}$/)
    .optional(),
  credits: z.number().nonnegative().optional(),
  started: z.boolean().optional(),
});
export type BatchRow = z.infer<typeof row>;
export type Setup = ReturnType<typeof setupBatch>;
export function setupBatch(w: Workspace, tools: Catalog['tools'] | undefined, pref: ImageProvider | 'auto') {
  const { hidden, media } = w.policy;
  const assets = (w.plan.assets ?? []).filter((a) => a.kind !== 'audio' && !hidden.has(a.id));
  const guide = artGuide(w.plan);
  const palette = artColors(guide) as string[];
  const photos = assets.flatMap((a) =>
    a.versions.flatMap((v, index) =>
      v.format === 'png' && !media.has(v.blob) && !media.has(v.reference)
        ? [{ id: v.id, asset: a.id, name: a.name + ' · v' + (index + 1), blob: v.blob, credit: v.credit }]
        : [],
    ),
  );
  const defaultImage = imageChoice(pref, tools, w.plan);
  const available = {
    local: true,
    codex: !!tools?.codex && enabled(w.plan, 'codex', 'image'),
    gemini: !!tools?.gemini && enabled(w.plan, 'gemini'),
    meshy: !!tools?.meshy && enabled(w.plan, 'meshy'),
  };
  function prepare(a: DesignAsset): BatchRow {
    const latest = photos.find((p) => p.id === a.versions.at(-1)?.id);
    const source = a.reference && !media.has(a.reference) ? 'reference' : (latest?.id ?? 'none');
    return {
      id: a.id,
      provider:
        a.kind === 'model' || source !== 'none' || !['codex', 'gemini'].includes(defaultImage)
          ? 'local'
          : (defaultImage as 'codex' | 'gemini'),
      source,
      side: 64,
      depth: 12,
      triangles: 2500,
      direction: !!guide,
      colors: false,
      model: 'gpt-image-2',
    };
  }
  function details(a: DesignAsset, r: BatchRow) {
    const local = r.provider === 'local';
    const model = a.kind === 'model';
    const chosen = photos.find((p) => p.id === r.source);
    const art = r.direction ? guide : undefined;
    const source = r.source === 'reference' ? a.reference : r.source === 'art' ? art?.blob : chosen?.blob;
    const reference = source && !media.has(source) ? source : undefined;
    const text = a.generationPrompt ?? a.brief;
    const constraints = !local && !r.ticket ? artRules(w.plan, text, a.kind + ' ' + a.name) : undefined;
    const prompt = artPrompt(text, art, constraints);
    const limit = r.provider === 'meshy' ? 800 : 8192;
    const valid =
      !!r.ticket ||
      (a.versions.length < 48 &&
        available[r.provider] &&
        (!model || local || r.provider === 'meshy') &&
        (!r.direction || !!art) &&
        (r.source === 'none' || !!reference) &&
        (local
          ? !!reference && (!r.colors || (!!art && !!palette.length))
          : !!text.trim() && prompt.length <= limit));
    const visual = {
      includeImage: r.source === 'reference',
      direction: art?.id,
      directionImage: r.source === 'art',
      source: chosen ? { asset: chosen.asset, version: chosen.id } : undefined,
    };
    return { local, model, reference, art, text, prompt, constraints, limit, valid, visual, credit: chosen?.credit ?? '' };
  }
  return { assets, guide, palette, photos, available, prepare, details };
}
export function savedBatch(key: string, setup: Setup, active?: string) {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    const rows = z.array(row).max(300).parse(data);
    return rows.filter(
      (r, i) => setup.assets.some((a) => a.id === r.id) && rows.findIndex((v) => v.id === r.id) === i,
    );
  } catch {
    const first = setup.assets.find((a) => a.id === active) ?? setup.assets[0];
    return first ? [setup.prepare(first)] : [];
  }
}
export type Measurement = {
  width?: number;
  height?: number;
  opaque?: number;
  touchesEdge?: boolean;
  outside?: number | null;
  palette?: string[];
  triangles?: number;
  textures?: number;
  bytes?: number;
};
export type Check = { version?: string; stats?: Measurement; error?: string };
export function assetProblems(
  asset: DesignAsset,
  r: BatchRow,
  stats: Measurement,
  width: number,
  height: number,
) {
  const flags: Label[] = [];
  if (stats.triangles && stats.triangles > r.triangles) flags.push('Over triangle budget' as const);
  if (stats.textures === 0) flags.push('No embedded texture' as const);
  if (stats.width && ((width && stats.width !== width) || (height && stats.height !== height)))
    flags.push('Check dimensions' as const);
  if (stats.opaque === 0) flags.push('No visible artwork' as const);
  if (asset.kind === 'sprite' && stats.opaque === 100) flags.push('No transparent background' as const);
  else if (asset.kind === 'sprite' && stats.touchesEdge) flags.push('Sprite reaches the edge' as const);
  if ((stats.outside ?? 0) > 20) flags.push('Check palette' as const);
  return flags;
}
