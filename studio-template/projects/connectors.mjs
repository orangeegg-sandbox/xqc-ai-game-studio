import { z } from 'zod';
import { milliseconds, valueCatalog } from './values.mjs';
import { visibility, agentPlan } from './audience.mjs';

// A project can install a data contract, never an executable or a path.
// Studio resolves the actual location through the existing folder picker.
const engine = z.enum(['three', 'godot', 'unity', 'unreal', 'custom']);
const symbol = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,47}$/)
  .refine((s) => !['constructor', 'prototype'].includes(s));
const title = z.string().trim().min(1).max(80);
const port = z.strictObject({
  key: symbol,
  label: title,
  type: z.enum(['ms', 'number', 'colour', 'text']),
  unit: z
    .string()
    .max(20)
    .regex(/^[\p{L}\d_²³%/·-]*$/u)
    .optional(),
});
export const pluginManifest = z
  .strictObject({
    format: z.literal('studio-values-plugin-1'),
    id: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/),
    version: z.int().min(1).max(9999),
    name: title,
    engines: z.array(engine).min(1).max(5),
    fields: z.array(port).min(1).max(32),
  })
  .refine(
    (s) =>
      new Set(s.engines).size === s.engines.length &&
      new Set(s.fields.map((f) => f.key)).size === s.fields.length &&
      s.fields.every((f) => !f.unit || f.type === 'number'),
    'Duplicate field, engine or unexpected unit.',
  );
const primitive = z.union([z.string().max(500), z.number().finite().min(-1e12).max(1e12)]);
const observed = z.strictObject({
  engine,
  kind: z.enum(['data', 'runtime', 'source']),
  file: z
    .string()
    .min(1)
    .max(140)
    .regex(/^[^/\\:\u0000-\u001f]+$/),
  at: z.int().min(1).max(8640000000000000),
  values: z.record(symbol, primitive),
});
const connection = z
  .strictObject({
    manifest: pluginManifest,
    enabled: z.boolean(),
    links: z.record(symbol, z.uuid()),
    checks: z.array(observed).max(5),
    review: z.uuid().optional(),
  })
  .superRefine((c, ctx) => {
    const keys = new Set(c.manifest.fields.map((f) => f.key));
    const valid = (o) => Object.keys(o).every((k) => keys.has(k));
    if (
      !valid(c.links) ||
      new Set(c.checks.map((r) => r.engine)).size !== c.checks.length ||
      c.checks.some(
        (r) => !c.manifest.engines.includes(r.engine) || !valid(r.values) || !Object.keys(r.values).length,
      )
    )
      ctx.addIssue({ code: 'custom', message: 'The plugin and its field mappings do not match.' });
  });
export const connectors = z
  .array(connection)
  .max(24)
  .refine(
    (rows) => new Set(rows.map((c) => c.manifest.id)).size === rows.length,
    'Plugin already installed.',
  );
export const tools = z.enum(['codex', 'claude', 'deepseek', 'gemini', 'agy', 'blender', 'aseprite', 'meshy']);
export const externalTools = z.enum([...tools.options, 'codex:chat', 'codex:image', 'agy:chat', 'agy:image']);
const split = (key) => key === 'agy' || key === 'codex';
// Legacy permissions apply to both operations. A single-operation exception
// is stored only when the two switches differ.
export function enabled(plan, key, channel = 'chat') {
  const disabled = plan?.disabledTools ?? [];
  return !disabled.includes(key) && !(split(key) && disabled.includes(key + ':' + channel));
}
export function permit(plan, key, channel, active) {
  const list = new Set(plan.disabledTools);
  list.delete(key);
  if (!split(key) || channel === 'all') {
    if (!active) list.add(key);
    list.delete(key + ':image');
    list.delete(key + ':chat');
  } else {
    const chat = channel === 'chat' ? active : enabled(plan, key, 'chat');
    const image = channel === 'image' ? active : enabled(plan, key, 'image');
    list.delete(key + ':image');
    list.delete(key + ':chat');
    if (!chat && !image) list.add(key);
    else if (!image) list.add(key + ':image');
    else if (!chat) list.add(key + ':chat');
  }
  return { ...plan, disabledTools: [...list] };
}
export const guardSpec = pluginManifest.parse({
  format: 'studio-values-plugin-1',
  id: 'lantern-guard',
  version: 1,
  name: 'Lantern Guard',
  engines: ['three', 'godot', 'unity', 'unreal', 'custom'],
  fields: [
    { key: 'windup_ms', label: 'Wind-up', type: 'ms' },
    { key: 'window_ms', label: 'Guard window', type: 'ms' },
    { key: 'opens_ms', label: 'Opens at', type: 'ms' },
    { key: 'recovery_ms', label: 'Recovery', type: 'ms' },
    { key: 'damage', label: 'Damage taken', type: 'number', unit: 'HP' },
    { key: 'key_light', label: 'Lantern light', type: 'colour' },
    { key: 'shadows', label: 'Shadows', type: 'colour' },
  ],
});
const check = (ok, text) => {
  if (!ok) throw Error(text);
};
export function convert(value, slot) {
  const str = value.trim();
  if (slot.type === 'text') {
    check(str.length > 0, 'Choose a text value.');
    return str;
  }
  if (slot.type === 'colour') {
    check(/^#[0-9a-f]{6}$/i.test(str), 'Use a six-digit colour.');
    return str.toUpperCase();
  }
  if (slot.type === 'ms') return milliseconds(str, 'start');
  let raw = str;
  if (slot.unit) {
    check(str.endsWith(slot.unit), 'Choose a matching unit.');
    raw = str.slice(0, -slot.unit.length).trim();
  }
  check(
    /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw) && Math.abs(Number(raw)) <= 1e12,
    'Choose a matching numeric property.',
  );
  return Number(raw);
}
export function mappedProperties(plan, c) {
  const book = valueCatalog(plan),
    policy = visibility(plan);
  return c.manifest.fields.map((slot) => {
    const row = book.get(c.links[slot.key]);
    if (!row) return { slot, problem: 'Choose a property.' };
    if (policy.hidden.has(row.section.id)) return { slot, problem: 'Human only' };
    try {
      return { slot, row, value: convert(row.field.value, slot) };
    } catch (e) {
      return { slot, row, problem: e.message };
    }
  });
}
export function exportValues(plan, project, plugin, kind) {
  const c = plan.connectors?.find((c) => c.manifest.id === plugin);
  check(c?.enabled && c.manifest.engines.includes(kind), 'Enable a compatible plugin first.');
  const values = {};
  for (const { slot, value, problem } of mappedProperties(plan, c)) {
    check(!problem, problem);
    values[slot.key] = value;
  }
  return { format: 'studio-values-1', project, engine: kind, plugin, version: c.manifest.version, values };
}
export function guardValues(plan, project, kind) {
  const c = plan.connectors?.find((c) => c.manifest.id === guardSpec.id);
  check(
    c && JSON.stringify(c.manifest) === JSON.stringify(guardSpec),
    'Choose the built-in Lantern Guard plugin.',
  );
  const payload = exportValues(plan, project, guardSpec.id, kind),
    v = payload.values;
  check(
    v.windup_ms >= 120 &&
      v.windup_ms <= 10000 &&
      v.window_ms > 0 &&
      v.window_ms <= v.windup_ms &&
      v.opens_ms + v.window_ms === v.windup_ms &&
      v.recovery_ms >= 50 &&
      v.recovery_ms <= 10000 &&
      v.damage >= 0 &&
      v.damage <= 10000,
    'Check the guard window, impact, recovery and damage before playing.',
  );
  return payload;
}
export function installPlugin(plan, raw) {
  const manifest = pluginManifest.parse(raw);
  return connectors.parse([...(plan.connectors ?? []), { manifest, enabled: false, links: {}, checks: [] }]);
}
// Parse literal constants inside the browser. No game code, absolute paths
// or unselected constants are kept in the plan or sent to an agent.
function readLiterals(text, keys) {
  const result = {},
    targets = new Set(keys);
  for (const line of text.split(/\r?\n/)) {
    const m =
      /^\s*(?:(?:export|static|public|private|protected|readonly)\s+)*(?:const|var|let)\s+(?:(?:int|float|double|string|number)\s+)?([A-Za-z]\w{0,47})\s*(?::\s*\w+\s*)?:?=\s*(-?(?:\d+\.?\d*|\.\d+)|"[^"\\]*"|'[^'\\]*')\s*;?\s*(?:(?:\/\/|#).*)?$/.exec(
        line,
      );
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (!targets.has(key)) continue;
    check(!Object.hasOwn(result, key), 'More than one constant has this name.');
    result[key] = /^[\"']/.test(m[2]) ? m[2].slice(1, -1) : Number(m[2]);
  }
  return result;
}
export function inspectValues(plan, project, plugin, kind, file, text, at = Date.now()) {
  check(text.length < 512 * 1024, 'Choose a file smaller than 512 KB.');
  const expected = exportValues(plan, project, plugin, kind);
  const keys = Object.keys(expected.values);
  let values, origin;
  if (file.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
    const actual = z
      .strictObject({
        format: z.enum(['studio-values-1', 'studio-runtime-1']),
        engine,
        project: z.uuid(),
        plugin: z.string().max(40),
        version: z.int(),
        values: z.record(symbol, primitive),
      })
      .parse(parsed);
    check(
      actual.engine === kind &&
        actual.project === project &&
        actual.plugin === plugin &&
        actual.version === expected.version,
      'This file belongs to a different project, plugin or engine.',
    );
    check(
      Object.keys(actual.values).length === keys.length && keys.every((k) => Object.hasOwn(actual.values, k)),
      'Incomplete value report.',
    );
    values = actual.values;
    origin = actual.format === 'studio-runtime-1' ? 'runtime' : 'data';
  } else {
    check(
      /\.(?:m?js|ts|gd|cs|cpp|h)$/i.test(file),
      'Choose a Studio JSON file or source with literal constants.',
    );
    values = readLiterals(text, keys);
    origin = 'source';
    check(Object.keys(values).length, 'No matching literal constants found.');
  }
  for (const [k, actual] of Object.entries(values)) {
    check(typeof actual === typeof expected.values[k], 'Unexpected value type in this report.');
  }
  return observed.parse({ engine: kind, kind: origin, file, at, values });
}
export function compareValues(plan, c, receipt) {
  return mappedProperties(plan, c).map((m) => {
    const actual = receipt?.values[m.slot.key];
    const state = m.problem
      ? 'blocked'
      : actual === undefined
        ? 'unchecked'
        : m.value === actual
          ? 'match'
          : 'changed';
    return { ...m, actual, state };
  });
}
export function connectorChecks(p, report) {
  for (const c of p.connectors ?? [])
    if (c.enabled)
      for (const receipt of c.checks) {
        for (const m of compareValues(p, c, receipt)) {
          if (m.state === 'changed')
            report(
              'fileValue',
              'warning',
              m.row.section.id,
              null,
              receipt.file +
                ' · ' +
                m.slot.key +
                ' · ' +
                String(m.actual).slice(0, 70) +
                ' → ' +
                String(m.value).slice(0, 70),
            );
        }
      }
}
export function implementationSummary(p) {
  const plan = agentPlan(p);
  return (plan.connectors ?? [])
    .filter((c) => c.enabled)
    .flatMap((c) =>
      c.checks.map((r) => {
        const rows = compareValues(plan, c, r);
        if (rows.some((m) => m.problem)) return null;
        return {
          plugin: c.manifest.name,
          engine: r.engine,
          file: r.file,
          kind: r.kind,
          at: r.at,
          matched: rows.filter((m) => m.state === 'match').length,
          fields: rows.length,
          changed: rows.filter((m) => m.state === 'changed').map((m) => m.slot.key),
        };
      }),
    )
    .filter(Boolean)
    .slice(0, 20);
}
