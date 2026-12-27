import { digest, requireThat } from './files.mjs';
import { gameText } from './engine-files.mjs';

const captionTypes = new Set([
  'Label',
  'Label3D',
  'Button',
  'CheckBox',
  'CheckButton',
  'LineEdit',
  'MenuButton',
  'OptionButton',
]);
const rangeTypes = new Set(['ProgressBar', 'TextureProgressBar', 'HSlider', 'VSlider', 'SpinBox']);
const num = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;
const finite = (n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000;
const caption = (s) =>
  typeof s === 'string' && s.length <= 512 && !/[\x00-\x1f\x7f]/.test(s) && s.isWellFormed();
const nodeName = (value) =>
  typeof value === 'string' && value.length <= 180 && !/[\x00-\x1f\/:\\@".%]/.test(value) && !!value.trim();

function textValue(raw) {
  if (!raw.startsWith('"') || raw.length > 3200) return;
  try {
    const s = JSON.parse(raw);
    if (caption(s)) return s;
  } catch {}
}

// The supported scene subset uses a single node header per line. An opening
// bracket inside embedded source, a multiline string or an array is data.
function code(line, state) {
  let end = line.length;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (state.string) {
      if (c === '\\') i++;
      else if (c === '"') state.string = false;
    } else if (c === '"') state.string = true;
    else if (c === ';') {
      end = i;
      break;
    } else if (c === '[' || c === '{' || c === '(') state.depth++;
    else if (c === ']' || c === '}' || c === ')') state.depth--;
    requireThat(state.depth >= 0, 'Malformed Godot scene.', 422);
  }
  return line.slice(0, end).trimEnd();
}

function nodeHeader(line) {
  if (!line.startsWith('[node ') || !line.endsWith(']')) return;
  const attrs = {};
  const token = /\s+(\w+)=(?:"((?:[^"\\]|\\.)*)"|[^\s\]]+)/y;
  token.lastIndex = 5;
  while (token.lastIndex < line.length - 1) {
    const m = token.exec(line);
    if (!m) return;
    if (!['name', 'parent', 'type'].includes(m[1])) continue;
    if (Object.hasOwn(attrs, m[1]) || m[2] === undefined) return;
    attrs[m[1]] = textValue('"' + m[2] + '"');
  }
  const { name, parent, type } = attrs;
  if (!nodeName(name) || (parent !== undefined && parent !== '.' && !parent.split('/').every(nodeName)))
    return;
  const path = parent === undefined ? '.' : parent === '.' ? name : parent + '/' + name;
  if (path.length > 500) return;
  return {
    name,
    path,
    type: /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(type ?? '') ? type : 'Instance',
    properties: [],
  };
}

function propertyValue(type, key, raw) {
  if ((key === 'text' && captionTypes.has(type)) || (key === 'placeholder_text' && type === 'LineEdit'))
    return textValue(raw);
  if (key === 'position' && type !== 'Instance') {
    const v = raw.match(/^Vector2\(\s*([^\s,]+)\s*,\s*([^\s,)]+)\s*\)$/);
    if (v && v.slice(1).every((n) => num.test(n) && finite(Number(n)))) return v.slice(1).map(Number);
  }
  if (
    ((key === 'value' && rangeTypes.has(type)) ||
      (/^offset_(left|right|top|bottom)$/.test(key) && type !== 'Instance')) &&
    num.test(raw) &&
    finite(Number(raw))
  )
    return Number(raw);
}

// Keep UTF-8 source and byte offsets local to the service. The browser only
// receives named nodes and a bounded set of simple, explicitly stored values.
function parse(bytes) {
  const text = gameText(bytes);
  const nodes = [],
    paths = new Set(),
    slots = new Map();
  const state = { depth: 0, string: false };
  let current,
    offset = 0,
    header = false;
  for (const [index, line] of text.split('\n').entries()) {
    const start = offset;
    offset += line.length + 1;
    const multiline = state.depth || state.string;
    const row = code(line, state);
    if (multiline || !row.trim()) continue;
    if (!header) {
      requireThat(/^\uFEFF?\[gd_scene\b.*\bformat=3(?:\s|\])/.test(row), 'Choose a Godot 4 text scene.', 422);
      header = true;
      continue;
    }
    if (row.trimStart().startsWith('[')) {
      current = nodeHeader(row.trimStart());
      if (!current) continue;
      requireThat(
        !paths.has(current.path) && nodes.length < 4000,
        'Choose a scene with unique nodes and at most 4,000 entries.',
        422,
      );
      paths.add(current.path);
      nodes.push(current);
      continue;
    }
    if (!current || state.depth || state.string) continue;
    const m = row.match(/^\s*(\w+)\s*=\s*(\S.*)$/);
    if (!m) continue;
    const [, key, raw] = m;
    const value = propertyValue(current.type, key, raw);
    if (value === undefined) continue;
    const property = { key, value, line: index + 1 };
    requireThat(!current.properties.some((p) => p.key === key), 'Duplicate scene property.', 422);
    current.properties.push(property);
    slots.set(property, { start: start + row.length - raw.length, end: start + row.length });
  }
  requireThat(
    header && !state.string && state.depth === 0 && nodes[0]?.path === '.',
    'Malformed Godot scene.',
    422,
  );
  return { text, nodes, slots };
}

export function describeGodot(path, bytes) {
  const { nodes } = parse(bytes);
  const cameras = nodes.filter((n) => n.type === 'Camera2D' || n.type === 'Camera3D').map((n) => n.path);
  return { path, size: bytes.length, hash: digest(bytes), nodes, cameras };
}

export function proposeGodot(bytes, { node, key, value }, literal) {
  const { text, nodes, slots } = parse(bytes);
  const subject = nodes.find((n) => n.path === node);
  const original = subject?.properties.find((p) => p.key === key);
  requireThat(original, 'Select an editable scene property.', 409);
  const before = original.value;
  const valid =
    typeof before === 'string'
      ? caption(value)
      : Array.isArray(before)
        ? Array.isArray(value) && value.length === 2 && value.every(finite)
        : finite(value);
  requireThat(valid, 'Enter a supported value for this control.', 422);
  requireThat(JSON.stringify(before) !== JSON.stringify(value), 'The property already has this value.', 409);
  const raw = literal ?? (Array.isArray(value) ? 'Vector2(' + value.join(', ') + ')' : JSON.stringify(value));
  requireThat(
    !/[\n\r]/.test(raw) && JSON.stringify(propertyValue(subject.type, key, raw)) === JSON.stringify(value),
    'Unable to isolate that property.',
    422,
  );
  const { start, end } = slots.get(original);
  const next = Buffer.from(text.slice(0, start) + raw + text.slice(end));
  const check = parse(next).nodes;
  original.value = value;
  requireThat(JSON.stringify(nodes) === JSON.stringify(check), 'Unable to isolate that property.', 422);
  return {
    bytes: next,
    literal: text.slice(start, end),
    change: { node, name: subject.name, type: subject.type, key, line: original.line, before, after: value },
  };
}
