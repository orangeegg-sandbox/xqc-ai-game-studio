import { z } from 'zod';

// Properties retain the display value used by existing files and game exports.
// A saved link always names a stable property ID. The short letters in an
// expression refer only to this binding's ordered input list.
const key = z.uuid();
const inputs = z.array(key).min(1).max(8);
export const calculation = z.strictObject({ expression: z.string().trim().min(1).max(200), inputs });
export const textBinding = z.strictObject({ template: z.string().min(1).max(8192), inputs });
export const timeBinding = z
  .strictObject({ start: key.optional(), duration: key.optional() })
  .refine((v) => !!v.start || !!v.duration, 'Choose a time property');
export const propertyField = z
  .strictObject({
    id: key.optional(),
    name: z.string().trim().min(1).max(64),
    value: z.string().max(500),
    formula: calculation.optional(),
    minimum: z.number().finite().optional(),
    maximum: z.number().finite().optional(),
  })
  .refine(
    (f) => !(f.formula || f.minimum !== undefined || f.maximum !== undefined) || f.id,
    'Calculated values need a stable ID',
  )
  .refine(
    (f) => f.minimum === undefined || f.maximum === undefined || f.minimum <= f.maximum,
    'Check the expected range.',
  );
export const letter = (i) => String.fromCharCode(65 + i);
const ensure = (test, reason) => {
  if (!test) throw Error(reason);
};
const finite = (n) => {
  ensure(Number.isFinite(n) && Math.abs(n) <= 1e12, 'Result is outside the supported range.');
  return n;
};
function quantity(value) {
  const m = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([%]|[\p{L}][\p{L}\d_²³/·-]{0,19})?$/u.exec(value.trim());
  ensure(m, 'Arithmetic needs a number with an optional unit.');
  const unit = m[2] ?? '';
  return unit === '%' ? { n: finite(+m[1] / 100), unit: '' } : { n: finite(+m[1]), unit };
}
function combine(a, op, b) {
  if (op === '*') {
    ensure(!a.unit || !b.unit, 'Multiply a quantity by a unitless number.');
    return { n: finite(a.n * b.n), unit: a.unit || b.unit };
  }
  if (op === '/') {
    ensure(b.n !== 0, 'Cannot divide by zero.');
    ensure(!b.unit || b.unit === a.unit, 'Division needs matching units or a unitless divisor.');
    return { n: finite(a.n / b.n), unit: b.unit ? '' : a.unit };
  }
  if (op === 'min' || op === 'max') {
    if (a.n === 0 && !a.unit) a = { n: 0, unit: b.unit };
    if (b.n === 0 && !b.unit) b = { n: 0, unit: a.unit };
  }
  ensure(a.unit === b.unit, 'Use matching units for addition, subtraction and comparisons.');
  return {
    n: finite(
      op === '+'
        ? a.n + b.n
        : op === '-'
          ? a.n - b.n
          : op === 'min'
            ? Math.min(a.n, b.n)
            : Math.max(a.n, b.n),
    ),
    unit: a.unit,
  };
}

// A bare numeric request keeps the selected property's existing unit.
export function inputWithUnit(value, prior) {
  const unit = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(\s*(?:%|[\p{L}][\p{L}\d_²³/·-]{0,19}))$/u.exec(
    prior?.trim() ?? '',
  );
  return unit && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) ? value.trim() + unit[1] : value;
}
// No dynamic code, property access, exponentiation or user-defined functions.
export function calculate(expression, values) {
  const text = expression.trim();
  ensure(text.length <= 200 && text.length > 0, 'Enter a formula.');
  ensure(values.length > 0 && values.length <= 8, 'Choose one to eight inputs.');
  if (text === 'A' && values.length === 1) return values[0];
  const tokens = text.match(/\d+(?:\.\d+)?|\.\d+|[a-zA-Z]+|\S/g) ?? [];
  const used = new Set();
  let i = 0;
  const take = (token) => {
    if (tokens[i] !== token) return false;
    i++;
    return true;
  };
  function value(depth) {
    ensure(depth <= 32, 'Simplify this formula.');
    if (take('-')) {
      const q = value(depth + 1);
      return { ...q, n: -q.n };
    }
    if (take('(')) {
      const q = sum(depth + 1);
      ensure(take(')'), 'Close the parenthesis.');
      return q;
    }
    const token = tokens[i++];
    if (/^[A-H]$/.test(token)) {
      const k = token.charCodeAt(0) - 65;
      ensure(k < values.length, 'Choose every formula input.');
      used.add(k);
      return quantity(values[k]);
    }
    if (['min', 'max', 'round', 'ceil', 'floor'].includes(token)) {
      ensure(take('('), 'Open the function with a parenthesis.');
      let first = sum(depth + 1);
      if (token === 'min' || token === 'max') {
        ensure(take(','), 'This function takes two inputs.');
        first = combine(first, token, sum(depth + 1));
      } else first = { ...first, n: Math[token](first.n) };
      ensure(take(')'), 'Close the parenthesis.');
      return first;
    }
    ensure(
      token && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(token),
      'Use A to H, numbers, arithmetic or a supported function.',
    );
    return { n: finite(Number(token)), unit: '' };
  }
  function product(depth) {
    let q = value(depth);
    while (tokens[i] === '*' || tokens[i] === '/') q = combine(q, tokens[i++], value(depth));
    return q;
  }
  function sum(depth) {
    let q = product(depth);
    while (tokens[i] === '+' || tokens[i] === '-') q = combine(q, tokens[i++], product(depth));
    return q;
  }
  const out = sum(0);
  ensure(i === tokens.length, 'Unexpected text in the formula.');
  ensure(used.size === values.length, 'Use each input or remove it.');
  const number = Number(out.n.toFixed(6));
  ensure(!out.n || number, 'Result is too small to display.');
  return number + (out.unit ? ' ' + out.unit : '');
}
export function interpolate(template, values) {
  const used = new Set();
  const text = template.replace(/\{([A-H])\}/g, (_, token) => {
    const k = token.charCodeAt(0) - 65;
    ensure(k < values.length, 'Choose every text input.');
    used.add(k);
    return values[k];
  });
  ensure(used.size === values.length, 'Insert each input in braces or remove it.');
  ensure(text.length <= 8192 && text.trim().length > 0, 'The resulting rule is too long or empty.');
  return text;
}
export function milliseconds(value, part) {
  const { n, unit } = quantity(value);
  ensure(['ms', 's'].includes(unit), 'Timeline links need a value in ms or s.');
  const t = unit === 's' ? n * 1000 : n;
  const time = Math.round(t);
  ensure(
    Math.abs(t - time) < 1e-8 && time >= (part === 'start' ? 0 : 1) && time <= 3600000,
    'Choose whole milliseconds within the timeline range.',
  );
  return time;
}
export function valueCatalog(plan) {
  const map = new Map();
  for (const s of plan.sections)
    for (const f of s.object?.properties ?? []) {
      if (!f.id) continue;
      ensure(!map.has(f.id), 'Duplicate property ID.');
      map.set(f.id, { field: f, section: s, label: s.title + ' · ' + f.name });
    }
  return map;
}
export function valueLinks(plan, book = valueCatalog(plan)) {
  const links = [];
  function link(target, slot, ids) {
    for (const id of ids ?? []) {
      const entry = book.get(id);
      if (entry) links.push({ target, slot, source: entry.section.id, property: id });
    }
  }
  for (const s of plan.sections)
    for (const f of s.object?.properties ?? []) link(s.id, f.name, f.formula?.inputs);
  for (const b of plan.boards)
    for (const c of b.cards)
      if (c.bindings) {
        for (const [part, id] of Object.entries(c.bindings)) if (id) link(c.id, part, [id]);
      }
  for (const r of plan.rules) {
    link(r.id, 'when', r.whenBinding?.inputs);
    link(r.id, 'then', r.thenBinding?.inputs);
  }
  return links;
}

// Recompute from editable inputs, never a caller's cached result. Preserve
// structural identity when values already agree, including on legacy files.
export function resolveValues(p) {
  const book = valueCatalog(p),
    computed = new Map(),
    pending = new Set();
  for (const c of p.connectors ?? [])
    for (const id of Object.values(c.links))
      ensure(book.has(id), 'Unlink this value in Plugins before removing it.');
  function read(id) {
    if (computed.has(id)) return computed.get(id);
    const row = book.get(id);
    ensure(row, 'A property is still in use. Unlink it before removing it.');
    ensure(!pending.has(id), 'Circular property link. Choose another input.');
    ensure(pending.size < 64, 'The chain of calculations is too deep.');
    const f = row.field;
    pending.add(id);
    const result = f.formula ? calculate(f.formula.expression, f.formula.inputs.map(read)) : f.value;
    pending.delete(id);
    computed.set(id, result);
    return result;
  }
  function update(list, fn) {
    let changed = false;
    const next = list.map((v) => {
      const result = fn(v);
      if (result !== v) changed = true;
      return result;
    });
    return changed ? next : list;
  }
  const sections = update(p.sections, (s) => {
    if (!s.object) return s;
    const props = update(s.object.properties, (f) => {
      if (!f.formula) return f;
      const value = read(f.id);
      return f.value === value ? f : { ...f, value };
    });
    return props === s.object.properties ? s : { ...s, object: { ...s.object, properties: props } };
  });
  const boards = update(p.boards, (b) => {
    const cards = update(b.cards, (c) => {
      if (!c.bindings) return c;
      ensure(c.timing, 'Link an event with a timing first.');
      let timing = c.timing;
      for (const part of ['start', 'duration']) {
        const id = c.bindings[part];
        if (!id) continue;
        const value = milliseconds(read(id), part);
        if (timing[part] !== value) timing = { ...timing, [part]: value };
      }
      return timing === c.timing ? c : { ...c, timing };
    });
    return cards === b.cards ? b : { ...b, cards };
  });
  const rules = update(p.rules, (r) => {
    let row = r;
    for (const part of ['when', 'then']) {
      const bind = r[part + 'Binding'];
      if (!bind) continue;
      const value = interpolate(bind.template, bind.inputs.map(read));
      if (row[part] !== value) row = { ...row, [part]: value };
    }
    return row;
  });
  return p.sections === sections && p.boards === boards && p.rules === rules
    ? p
    : { ...p, sections, boards, rules };
}

// These changes are shown before an agent plan is approved and in the
// property editor's live preview. The input itself is already on screen.
export function valueChanges(before, after) {
  const list = [];
  const previous = valueCatalog(before);
  for (const { field: f, section: s } of valueCatalog(after).values()) {
    const prior = previous.get(f.id);
    if (f.formula && prior?.field.value !== f.value)
      list.push({
        kind: 'section',
        id: s.id,
        title: s.title,
        detail: f.name + ' · ' + (prior ? prior.field.value + ' → ' : '') + f.value,
      });
  }
  const oldRules = new Map(before.rules.map((r) => [r.id, r]));
  for (const r of after.rules) {
    const old = oldRules.get(r.id);
    if (old)
      for (const part of ['when', 'then'])
        if (r[part + 'Binding'] && r[part] !== old[part])
          list.push({
            kind: 'rule',
            id: r.id,
            title: part === 'when' ? 'When' : 'Then',
            detail: old[part] + ' → ' + r[part],
          });
  }
  const oldCards = new Map(before.boards.flatMap((b) => b.cards.map((c) => [c.id, c])));
  for (const b of after.boards)
    for (const c of b.cards) {
      const old = oldCards.get(c.id)?.timing;
      if (!c.bindings || !c.timing || !old) continue;
      if (old.start !== c.timing.start || old.duration !== c.timing.duration) {
        const range = (t) => t.start + '–' + (t.start + t.duration) + ' ms';
        list.push({
          kind: 'card',
          id: c.id,
          title: b.title + ' · ' + (after.sections.find((s) => s.id === c.reference)?.title || c.title),
          detail: range(old) + ' → ' + range(c.timing),
        });
      }
    }
  return list;
}

// Free prose remains authored text. Only flag literal numbers still present in
// a directly related note, rule, asset brief or section after a source edit.
export const reviewSchema = z.strictObject({
  property: key,
  source: key,
  target: key,
  before: z.string().min(1).max(96),
});
function containsValue(text, value) {
  if (!text || !value || value.length > 96 || !/^([+-]?\d|#[a-f0-9]{6}$)/i.test(value)) return false;
  let i = text.indexOf(value);
  while (i !== -1) {
    if (!/[\d.]/.test(text[i - 1] ?? '') && !/[\dA-Za-z]/.test(text[i + value.length] ?? '')) return true;
    i = text.indexOf(value, i + 1);
  }
  return false;
}
export function reviewValues(p, previous) {
  if (!previous) return p;
  const prior = valueCatalog(previous),
    book = valueCatalog(p),
    known = p.valueReviews ?? [];
  const changed = [...book.values()].filter(
    ({ field: f }) => prior.has(f.id) && prior.get(f.id).field.value !== f.value,
  );
  if (!changed.length && !known.length) return p;
  const texts = new Map(),
    neighbors = new Map();
  function link(source, id) {
    if (!neighbors.has(source)) neighbors.set(source, new Set());
    neighbors.get(source).add(id);
  }
  for (const s of p.sections) {
    texts.set(
      s.id,
      [
        s.text,
        ...(s.bullets ?? []).map((b) => b.text),
        ...(s.table?.rows ?? []).map((r) => r.cells.join(' ')),
      ].join('\n'),
    );
    link(s.id, s.id);
  }
  for (const r of p.rules)
    texts.set(r.id, [r.whenBinding?.template ?? r.when, r.thenBinding?.template ?? r.then].join('\n'));
  for (const a of p.assets ?? []) {
    texts.set(a.id, a.brief);
    for (const id of a.sections) link(id, a.id);
  }
  for (const b of p.boards)
    for (const c of b.cards) {
      if (c.reference) link(c.reference, c.id);
      texts.set(c.id, c.text);
    }
  for (const e of p.intelligence?.dependencies ?? []) {
    link(e.subject, e.depends);
    link(e.depends, e.subject);
  }
  for (const e of valueLinks(p, book)) link(e.source, e.target);
  const next = known.filter(
    (r) =>
      book.has(r.property) &&
      book.get(r.property).field.value !== r.before &&
      containsValue(texts.get(r.target), r.before),
  );
  const used = new Set(next.map((r) => r.property + '/' + r.target));
  for (const { field: f, section: s } of changed) {
    const old = prior.get(f.id).field.value.trim();
    for (const target of neighbors.get(s.id) ?? []) {
      const k = f.id + '/' + target;
      if (!used.has(k) && containsValue(texts.get(target), old)) {
        next.push({ property: f.id, source: s.id, target, before: old });
        used.add(k);
      }
    }
  }
  if (next.length === known.length && next.every((r, i) => r === known[i])) return p;
  const { valueReviews, ...rest } = p;
  return next.length ? { ...rest, valueReviews: next } : rest;
}
export function valueIssues(plan, report) {
  for (const item of plan.valueReviews ?? [])
    report('oldValue', 'warning', item.target, item.source, item.property);
  for (const { field, section } of valueCatalog(plan).values()) {
    if (field.minimum === undefined && field.maximum === undefined) continue;
    const n = Number.parseFloat(field.value);
    if (!Number.isFinite(n) || n < field.minimum || n > field.maximum)
      report('valueLimit', 'warning', section.id, null, field.id);
  }
}
export function issueValue(plan, property, target) {
  const row = valueCatalog(plan).get(property);
  if (!row) return '';
  const f = row.field;
  const old = plan.valueReviews?.find((v) => v.property === property && v.target === target)?.before;
  const range = [
    f.minimum !== undefined ? '≥ ' + f.minimum : '',
    f.maximum !== undefined ? '≤ ' + f.maximum : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return row.label + ' · ' + (old ? old + ' → ' : '') + f.value + (!old && range ? ' (' + range + ')' : '');
}
