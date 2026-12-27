import { randomUUID as uid } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { zipSync } from 'fflate';
import { PNG } from 'pngjs';
import { z } from 'zod';
import { engineNames } from './design.mjs';
import { exportValues, inspectValues, mappedProperties } from './connectors.mjs';
import { digest, pngInfo, requireThat, StudioError } from './files.mjs';
import { sceneDigest } from './engine-files.mjs';

const mismatch = 'This report belongs to a different scene or design. Download a new capture kit.';
const wrongImage = 'Select the original PNG and its matching report.json.';
const invalid = 'Check the report fields and types against the capture kit.';
const stale = 'Review the returned screenshot again.';
const helpers = {
  unity: ['StudioCapture.cs'],
  unreal: ['studio_capture.py'],
  custom: ['capture.mjs', 'collect.mjs'],
};

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const key = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/);
const report = z.strictObject({
  format: z.literal('studio-scene-report-1'),
  request: hash,
  engine: z.enum(['unity', 'unreal', 'custom']),
  scene: z.string().min(1).max(4096),
  source: z.enum(['runtime', 'editor']),
  capture: z.enum(['camera', 'game-view']).optional(),
  sha256: hash,
  values: z.array(z.strictObject({ key, value: z.string().max(500) })).max(32),
});
const bound = z.strictObject({ token: z.uuid(), revision: z.uuid() });
const request = bound.extend({
  path: z.string().min(1).max(4096),
  hash: hash.optional(),
  section: z.uuid(),
  plugin: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,39}$/)
    .optional(),
});
export const kitRoutes = {
  kit: request,
  'check-return': request.extend({ review: z.uuid().optional(), imageHash: hash, report: z.unknown() }),
  'import-return': bound.extend({
    approve: z.literal(true),
    ticket: z.uuid(),
    png: z.string().min(1).max(11_184_812),
  }),
};

function requireScene(game, path) {
  const ok =
    game.kind === 'custom' ||
    (game.kind === 'unity' && /^Assets\/.+\.unity$/i.test(path)) ||
    (game.kind === 'unreal' && /^Content\/.+\.umap$/i.test(path));
  requireThat(
    ok && game.index.scenes.includes(path),
    'Choose a Unity scene, Unreal map or custom game file.',
    409,
  );
}

// A request is deterministic for a saved game scene and requirement. It
// contains no credentials, absolute paths, launch commands or design prose.
async function makeRequest(game, item, data, section, signal) {
  const engine = game.kind,
    scene = data.path;
  requireScene(game, scene);
  let plugin, values;
  if (data.plugin) {
    plugin = item.plan.connectors?.find((c) => c.manifest.id === data.plugin);
    try {
      values = exportValues(item.plan, item.id, data.plugin, engine);
    } catch {
      throw new StudioError('Choose an enabled plugin with visible, mapped values.', 409);
    }
  }
  const file = await sceneDigest(game, scene, signal);
  requireThat(!data.hash || data.hash === file, 'The scene changed. Refresh the scene list.', 409);
  const payload = {
    format: 'studio-scene-kit-1',
    project: item.id,
    engine,
    scene,
    section: section.id,
    plugin: values?.plugin ?? '',
    version: values?.version ?? 0,
    fields: plugin?.manifest.fields.map(({ key, type }) => ({ key, type })) ?? [],
  };
  // This guards against mixing kits. A returned frame is still external
  // evidence, and must never acquire Studio's native capture proof.
  const id = digest(JSON.stringify([payload, file, section.title, section.text, values]));
  return { request: { ...payload, id }, plugin, values };
}

const json = (data) => Buffer.from(JSON.stringify(data, null, 2) + '\n');
function packageKit({ request, values }) {
  const files = { 'request.json': json(request) };
  if (values) files['design-values.json'] = json(values);
  for (const name of ['README.md', ...helpers[request.engine]])
    files[name] = readFileSync(new URL('../engines/capture/' + name, import.meta.url));
  return Buffer.from(zipSync(files, { level: 4 }));
}

function convert(slot, text) {
  requireThat(typeof text === 'string' && !!text.trim(), invalid, 422);
  if (slot.type === 'text') return text.trim();
  if (slot.type === 'colour') {
    requireThat(/^#[a-f0-9]{6}$/i.test(text), invalid, 422);
    return text.toUpperCase();
  }
  requireThat(/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(text), invalid, 422);
  const n = Number(text);
  requireThat(Number.isFinite(n) && Math.abs(n) <= 1e12, invalid, 422);
  if (slot.type === 'ms') requireThat(Number.isInteger(n) && n >= 0 && n <= 3600000, invalid, 422);
  return n;
}

function observed(item, kit, input) {
  const { request, values, plugin } = kit;
  const result = report.safeParse(input.report);
  requireThat(result.success, invalid, 422);
  const actual = result.data;
  requireThat(
    actual.request === request.id && actual.engine === request.engine && actual.scene === request.scene,
    mismatch,
    409,
  );
  requireThat(actual.sha256 === input.imageHash, wrongImage, 409);
  requireThat(!actual.capture || request.engine === 'unity', invalid, 422);
  requireThat(
    request.engine === 'custom' || actual.source === (request.engine === 'unreal' ? 'editor' : 'runtime'),
    invalid,
    422,
  );
  const raw = new Map(actual.values.map((v) => [v.key, v.value]));
  requireThat(raw.size === actual.values.length && raw.size === request.fields.length, invalid, 422);
  const read = {},
    rows = [];
  let receipt;
  if (plugin) {
    for (const slot of plugin.manifest.fields) {
      const value = convert(slot, raw.get(slot.key));
      read[slot.key] = value;
      rows.push({
        key: slot.key,
        label: slot.label,
        unit: slot.type === 'ms' ? 'ms' : (slot.unit ?? ''),
        design: values.values[slot.key],
        actual: value,
      });
    }
    const runtime = actual.source === 'runtime';
    const payload = { ...values, format: runtime ? 'studio-runtime-1' : 'studio-values-1', values: read };
    receipt = inspectValues(
      item.plan,
      item.id,
      request.plugin,
      request.engine,
      request.engine + '-' + (actual.capture ?? actual.source) + '.json',
      JSON.stringify(payload),
    );
  }
  return { source: actual.source, capture: actual.capture, rows, receipt };
}

// Keep the checked pixel data. Strip optional metadata such as author text,
// timestamps and thumbnails before the frame enters the project or an export.
async function cleanPng(encoded, expected) {
  const bytes = Buffer.from(encoded, 'base64');
  requireThat(digest(bytes) === expected, wrongImage, 409);
  const size = pngInfo(bytes);
  const chunks = [bytes.subarray(0, 8)];
  for (let pos = 8; pos < bytes.length;) {
    const end = pos + bytes.readUInt32BE(pos) + 12;
    const type = bytes.toString('ascii', pos + 4, pos + 8);
    requireThat(type !== 'acTL', wrongImage, 422);
    if (['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'cHRM'].includes(type))
      chunks.push(bytes.subarray(pos, end));
    pos = end;
  }
  const png = Buffer.concat(chunks);
  await new Promise((ok, fail) =>
    new PNG().parse(png, (err) => (err ? fail(new StudioError(wrongImage, 422)) : ok())),
  );
  return { png, ...size };
}

function linkReview(item, review, plugin, receipt) {
  if (!plugin) return;
  const ids = mappedProperties(item.plan, plugin).map((row) => row.row.section.id);
  const links = [...new Set([...review.sections, ...ids])];
  requireThat(links.length <= 200, 'Create a new review before taking another capture.', 409);
  review.sections = links;
  plugin.review = review.id;
  plugin.checks = [...plugin.checks.filter((c) => c.engine !== receipt.engine), receipt];
}

// Review only the JSON and a browser-computed hash before approval. The host
// uploads the original PNG on the final click, and we check that hash again.
// No native helper, editor, selected script or user code is launched here.
export async function captureKit({
  item,
  game,
  action,
  data,
  store,
  games,
  requireSection,
  targetReview,
  signal,
  recheck,
}) {
  const importing = action === 'import-return';
  const approval = game.returned;
  if (importing)
    requireThat(
      approval &&
        approval.ticket === data.ticket &&
        approval.until > Date.now() &&
        approval.request.revision === data.revision,
      stale,
      409,
    );
  const input = importing ? approval.request : data;
  const section = requireSection(item.plan, input.section);
  const image = importing ? await cleanPng(data.png, input.imageHash) : null;
  const kit = await makeRequest(game, item, input, section, signal);
  recheck();
  if (action === 'kit') return packageKit(kit);
  const { source, capture, rows, receipt } = observed(item, kit, input);
  if (!importing) {
    if (input.review) targetReview(item.plan, input);
    const ticket = uid();
    game.returned = { ticket, request: input, until: Date.now() + 10 * 60 * 1000 };
    return { ticket, source, capture, rows };
  }
  const review = targetReview(item.plan, input);
  linkReview(item, review, kit.plugin, receipt);
  const { blob } = store.putImage(item.id, image.png);
  const label = [
    engineNames[game.kind] +
      (capture === 'camera' ? ' · Main Camera' : capture === 'game-view' ? ' · Game view' : ''),
    basename(input.path).slice(0, 90),
    image.width + '×' + image.height,
    source,
  ].join(' · ');
  const version = {
    id: uid(),
    side: 'B',
    blob,
    label,
    source: 'manual',
    captureId: null,
    created: Date.now(),
  };
  review.versions.push(version);
  review.active = version.id;
  const saved = store.save(item.id, item.revision, item.plan);
  game.returned = undefined;
  return { item: games.describe(saved), review: review.id };
}
