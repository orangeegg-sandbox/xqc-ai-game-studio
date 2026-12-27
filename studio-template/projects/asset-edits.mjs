import { z } from 'zod';
import { sectionImages } from './markdown-images.mjs';

const side = z.int().min(1).max(4096);
const offset = z.int().min(0).max(4095);
const ms = z.int().min(0).max(20000);
export const mediaEdit = z.strictObject({
  tool: z.literal('editMedia'),
  asset: z.string().max(40),
  version: z.string().max(40),
  change: z.union([
    z.strictObject({ kind: z.literal('resize'), width: side, height: side }),
    z.strictObject({ kind: z.literal('crop'), x: offset, y: offset, width: side, height: side }),
    z.strictObject({ kind: z.literal('mirror'), axis: z.enum(['horizontal', 'vertical']) }),
    z.strictObject({
      kind: z.literal('tint'),
      color: z.string().regex(/^#[0-9a-f]{6}$/i),
      percent: z.int().min(1).max(100),
    }),
    z.strictObject({ kind: z.literal('volume'), percent: z.int().min(0).max(400) }),
    z.strictObject({ kind: z.literal('trim'), startMs: ms, endMs: ms }),
    z.strictObject({ kind: z.literal('scale'), percent: z.int().min(1).max(10000) }),
  ]),
});
// Only the project transaction can resolve these IDs. An agent can reuse
// already reviewed media, never a new file path or arbitrary content hash.
function check(condition, message) {
  if (!condition) throw Error(message);
}
export function reviewedVersion(asset, id, scope, policy, latest) {
  const version = asset.versions.find((v) => v.id === id);
  const row = scope.rows.find((r) => r.kind === 'asset' && r.id === asset.id);
  check(
    version &&
      (id === latest || row?.versions?.some((v) => v.id === id)) &&
      !policy.media.has(version.blob) &&
      !policy.media.has(version.reference),
    'Choose a candidate in the reviewed asset.',
  );
  return version;
}
export function chooseAssetVersion(asset, id, scope, latest, policy) {
  if (asset.selected) reviewedVersion(asset, asset.selected, scope, policy, latest);
  const version = id === null ? null : reviewedVersion(asset, id, scope, policy, latest);
  asset.selected = version?.id ?? null;
  if (version) asset.fileStem ||= asset.name || 'asset';
  return version ? version.name + ' · ' + version.format.toUpperCase() : '—';
}
export function editMedia(asset, id, change, { scope, policy, makeId, date, render }) {
  const source = reviewedVersion(asset, id, scope, policy);
  check(render && asset.versions.length < 48, 'Choose an asset with space for a new candidate.');
  const blob = render(source, change);
  check(
    !policy.media.has(blob) && !asset.versions.some((v) => v.blob === blob),
    'This edit did not produce a new candidate.',
  );
  const detail =
    source.name +
    ' · ' +
    change.kind +
    ' · ' +
    Object.entries(change)
      .slice(1)
      .map(([k, v]) => k + ' ' + v)
      .join(', ');
  const version = makeId();
  asset.versions.push({
    id: version,
    created: date,
    blob,
    source: 'local',
    format: source.format,
    name: source.name.slice(0, 130) + ' · ' + change.kind,
    prompt: detail,
    credit: source.credit,
    ...(source.format === 'png' ? { reference: source.blob } : {}),
  });
  return { version, detail };
}
export function assetMedia(asset, op, { resolve, scope, files, policy, makeId, date }) {
  const reference = op.purpose === 'reference';
  const picture = asset.kind === 'image' || asset.kind === 'sprite';
  if (reference) {
    check(picture && !policy.media.has(asset.reference), 'Choose a shareable image or sprite.');
    if (op.source === null) {
      check(op.version === null, 'Choose a valid image reference.');
      delete asset.reference;
      return { detail: '—' };
    }
  }
  check(op.source, 'Choose reviewed media.');
  let name, blob, prior;
  const upload = /^@upload([1-9]\d?)$/.exec(op.source);
  if (upload) {
    const file = files[Number(upload[1]) - 1];
    check(file?.kind === 'image' && op.version === null, 'Choose an attached image by its file number.');
    name = file.name;
    blob = file.blob;
  } else {
    const row = scope.rows.find((r) => r.id === op.source);
    check(row, 'Choose a source in the reviewed context.');
    const source = resolve(op.source, row.kind);
    name = row.title;
    if (row.kind === 'asset') {
      prior = reviewedVersion(source, op.version, scope, policy);
      blob = prior.blob;
      name = prior.name;
    } else {
      check(
        op.version === null && ['card', 'section', 'scene'].includes(row.kind),
        'Choose a reviewed image source.',
      );
      const candidates = [
        source.image,
        ...(source.attachments ?? []).map((i) => i.blob),
        ...(row.kind === 'section' ? sectionImages(source).map((i) => i.blob) : []),
      ];
      const shared = [...new Set(candidates.filter((key) => key && !policy.media.has(key)))];
      check(
        shared.length === 1,
        'Choose a source with one shareable image or attach the exact image in Chat.',
      );
      blob = shared[0];
    }
  }
  check(blob && !policy.media.has(blob), 'Human-only images cannot be used.');
  const format = prior?.format ?? 'png';
  check(
    format === (picture ? 'png' : asset.kind === 'model' ? 'glb' : 'wav'),
    'Choose a compatible asset format.',
  );
  if (reference) {
    asset.reference = blob;
    return { detail: name };
  }
  check(
    asset.versions.length < 48 && !asset.versions.some((v) => v.blob === blob),
    'Choose a new candidate or select the existing version.',
  );
  const version = makeId();
  const origin = prior ?? {
    name: name.slice(0, 160),
    blob,
    format,
    source: 'manual',
    prompt: '',
    credit: '',
  };
  asset.versions.push({ ...origin, id: version, created: date });
  return { detail: name + ' · ' + format.toUpperCase(), version };
}
