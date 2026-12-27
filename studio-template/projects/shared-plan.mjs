import { planSchema } from './model.mjs';
import { emptyScreen } from './screen-layout.mjs';
import { emptyCreative } from './creative.mjs';

// Three-way merge for JSON design records. The authority is still store.save:
// every merged draft goes back through the ordinary revision and schema checks.
function equal(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false;
  return (
    Object.keys(a).every((k) => equal(a[k], b[k])) &&
    Object.keys(b).every((k) => Object.hasOwn(a, k) || b[k] === undefined)
  );
}

function edit(old, next) {
  let start = 0,
    end = old.length,
    tail = next.length;
  while (start < end && old[start] === next[start]) start++;
  while (end > start && tail > start && old[end - 1] === next[tail - 1]) {
    end--;
    tail--;
  }
  return { start, end, text: next.slice(start, tail) };
}

function mergeText(base, mine, shared) {
  const [a, b] = [edit(base, mine), edit(base, shared)].sort((x, y) => x.start - y.start);
  // Edits at the same insertion point have no unambiguous order.
  if (a.start === b.start || a.end > b.start) return;
  return base.slice(0, a.start) + a.text + base.slice(a.end, b.start) + b.text + base.slice(b.end);
}

function records(items) {
  return (
    Array.isArray(items) &&
    items.every((item) => typeof item?.id === 'string') &&
    new Set(items.map((i) => i.id)).size === items.length
  );
}

function order(original, mine, shared, chooseOrder) {
  const ids = (rows) => rows.map((row) => row.id);
  const a = ids(mine),
    b = ids(shared);
  const common = new Set(ids(original).filter((id) => a.includes(id) && b.includes(id)));
  const kept = (list) => list.filter((id) => common.has(id));
  const before = [...common],
    left = kept(a),
    right = kept(b);
  let useMine = !equal(left, before);
  if (useMine && !equal(right, before) && !equal(left, right)) {
    const titles = (rows) => rows.map((row) => row.title || row.name || row.id);
    useMine = chooseOrder(titles(mine), titles(shared));
  }
  // Follow a single explicit reorder. Insert other new records beside the
  // nearest surviving neighbour without losing either editor's additions.
  const [first, second] = useMine ? [a, b] : [b, a];
  const keys = new Set(first);
  const result = [...first];
  let next;
  for (let i = second.length - 1; i >= 0; i--) {
    const key = second[i];
    if (!keys.has(key)) result.splice(next === undefined ? result.length : result.indexOf(next), 0, key);
    next = key;
  }
  return result;
}

export function mergePlans(base, mine, shared, choices = []) {
  const conflicts = [];
  function pick(label, field, mine, shared) {
    const index = conflicts.push({ label, field, mine, shared }) - 1;
    return choices[index] === 'mine';
  }
  function visit(old, local, remote, label, key) {
    if (equal(local, remote) || equal(old, local)) return remote;
    if (equal(old, remote)) return local;
    // Two editors can add the very first layers to the same legacy screen.
    if (key === 'layout' && !old && local?.layers && remote?.layers) old = emptyScreen();
    if (key === 'creative' && !old && local?.clips && remote?.clips) old = emptyCreative();
    if (
      key === 'text' &&
      [old, local, remote].every((v) => typeof v === 'string') &&
      ![old, local, remote].some((v) => /<[a-z!/]/i.test(v))
    ) {
      const text = mergeText(old, local, remote);
      if (text !== undefined) return text;
    }
    if (records(old ?? []) && records(local) && records(remote)) {
      const keys = order(old ?? [], local, remote, (a, b) => pick(label, 'order', a, b));
      const index = (rows) => new Map(rows.map((row) => [row.id, row]));
      const start = index(old ?? []),
        left = index(local),
        right = index(remote);
      return keys
        .map((id) =>
          visit(
            start.get(id),
            left.get(id),
            right.get(id),
            left.get(id)?.title || right.get(id)?.title || left.get(id)?.name || right.get(id)?.name || label,
            key,
          ),
        )
        .filter((value) => value !== undefined);
    }
    if ([old, local, remote].every((value) => value && typeof value === 'object' && !Array.isArray(value))) {
      const out = {};
      for (const field of new Set([...Object.keys(remote), ...Object.keys(local)])) {
        const value = visit(old[field], local[field], remote[field], label, field);
        if (value !== undefined) out[field] = value;
      }
      return out;
    }
    return pick(label, key, local, remote) ? local : remote;
  }
  const plan = visit(base, mine, shared, shared.name, '');
  // Concurrent changes to linked records can be individually valid yet fail
  // together (e.g. deleting a parent while adding a child). Never remove
  // links or replace all shared work to force such a draft through.
  return { plan: equal(plan, shared) ? shared : plan, conflicts, valid: planSchema.safeParse(plan).success };
}
