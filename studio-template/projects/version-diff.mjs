import { audienceItems, visibility } from './audience.mjs';
import { planSchema } from './model.mjs';

// A restore only changes design data. Provider restrictions are local choices,
// and historical visibility can only *add* restrictions to restored records.
const preserved = new Set(['disabledTools', 'humanOnly', 'sprites']);
const records = [
  'documents',
  'sections',
  'boards',
  'scenes',
  'links',
  'reviews',
  'assets',
  'rules',
  'tasks',
  'tags',
  'clips',
  'events',
];
const equal = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const keyOf = (group, key) => (key ? group + '/' + key : group);

function changes(group, from, to) {
  const rows = [];
  const changed = (a, b, id) => {
    if (!equal(a, b))
      rows.push({
        key: keyOf(group, id),
        group,
        id,
        before: a,
        after: b,
        kind: a === undefined ? 'add' : b === undefined ? 'remove' : 'edit',
      });
  };
  if (!records.includes(group)) changed(from, to);
  else {
    const left = new Map((from ?? []).map((r) => [r.id, r]));
    const right = new Map((to ?? []).map((r) => [r.id, r]));
    for (const id of new Set([...left.keys(), ...right.keys()])) changed(left.get(id), right.get(id), id);
    const prior = [...left.keys()].filter((id) => right.has(id));
    const next = [...right.keys()].filter((id) => left.has(id));
    if (!equal(prior, next)) {
      const names = (keys, index) => keys.map((k) => index.get(k)?.title || index.get(k)?.name || k);
      rows.push({
        key: group + '/order',
        group,
        id: 'order',
        kind: 'order',
        before: names(prior, left),
        after: names(next, right),
      });
    }
  }
  return rows;
}

function designOnly(current, saved) {
  const copy = { ...saved };
  for (const key of preserved) {
    if (current[key] === undefined) delete copy[key];
    else copy[key] = current[key];
  }
  // These fields are changed only by the live game adapters. Load historical
  // drafts without silently equipping assets or changing the active game.
  for (const key of ['hud', 'sounds']) {
    const live = current[key];
    if (!copy[key] && (live?.applied || live?.previous)) copy[key] = live;
    if (!copy[key]) continue;
    copy[key] = { ...copy[key] };
    for (const field of ['applied', 'previous']) {
      if (live?.[field]) copy[key][field] = live[field];
      else delete copy[key][field];
    }
  }
  return copy;
}

export function versionChanges(from, to) {
  to = designOnly(from, to);
  return [...new Set([...Object.keys(from), ...Object.keys(to)])]
    .filter((field) => !preserved.has(field))
    .flatMap((field) =>
      field === 'creative'
        ? ['clips', 'events'].flatMap((group) => changes(group, from.creative?.[group], to.creative?.[group]))
        : changes(field, from[field], to[field]),
    );
}

function restoreList(current, source, chosen) {
  const from = new Map(source.map((r) => [r.id, r]));
  const rows = current
    .filter((r) => !chosen.has(r.id) || from.has(r.id))
    .map((r) => (chosen.has(r.id) ? from.get(r.id) : r));
  const present = new Set(rows.map((r) => r.id));
  // Anchor recovered rows to a surviving sibling. Preserve the order of any
  // unrelated newer records unless the user also selected the order change.
  let before;
  for (let i = source.length - 1; i >= 0; i--) {
    const row = source[i];
    if (!present.has(row.id) && chosen.has(row.id)) {
      rows.splice(before === undefined ? rows.length : rows.findIndex((r) => r.id === before), 0, row);
      present.add(row.id);
    }
    if (present.has(row.id)) before = row.id;
  }
  if (!chosen.has('order')) return rows;
  const rowsById = new Map(rows.map((r) => [r.id, r]));
  const ordered = source.filter((r) => present.has(r.id)).map((r) => rowsById.get(r.id));
  let n = 0;
  return rows.map((r) => (from.has(r.id) ? ordered[n++] : r));
}

// Validate the complete result, including references outside a selected row.
// Missing parents or an absent formula dependency must not trigger cascading deletion.
export function restoredPlan(current, snapshot, selected) {
  const changes = versionChanges(current, snapshot);
  const keys = new Set(selected ?? changes.map((row) => row.key));
  const requested = changes.filter((row) => keys.has(row.key));
  if (!keys.size || keys.size !== requested.length) throw Error('Select existing changes to restore.');
  let next;
  if (selected === null) {
    next = designOnly(current, snapshot);
  } else {
    next = { ...current };
    const groups = new Map();
    for (const row of requested) {
      if (row.id) {
        if (!groups.has(row.group)) groups.set(row.group, new Set());
        groups.get(row.group).add(row.id);
      } else if (row.after === undefined) delete next[row.group];
      else next[row.group] = row.after;
    }
    for (const [group, ids] of groups) {
      if (group === 'clips' || group === 'events') {
        next.creative = {
          clips: [],
          events: [],
          ...next.creative,
          [group]: restoreList(current.creative?.[group] ?? [], snapshot.creative?.[group] ?? [], ids),
        };
        if (!snapshot.creative && !next.creative.clips.length && !next.creative.events.length)
          delete next.creative;
        continue;
      }
      next[group] = restoreList(current[group] ?? [], snapshot[group] ?? [], ids);
      if (!next[group].length && !snapshot[group]) delete next[group];
    }
  }
  // A hidden child moved to a visible parent must stay private. Do not
  // change the visibility of unrelated records when restoring a subset.
  const old = visibility(current).hidden,
    saved = visibility(snapshot).hidden;
  const restored = new Set();
  if (selected !== null)
    for (const row of requested) {
      if (row.id && row.id !== 'order') restored.add(row.id);
      if (row.group === 'boards') for (const card of row.after?.cards ?? []) restored.add(card.id);
      if (row.group === 'intelligence') for (const d of row.after?.decisions ?? []) restored.add(d.id);
      if (row.group === 'intelligence') for (const s of row.after?.skills ?? []) restored.add(s.id);
    }
  const live = new Set(audienceItems(next).map((item) => item.id));
  const hidden = new Set((current.humanOnly ?? []).filter((id) => live.has(id)));
  for (const id of snapshot.humanOnly ?? [])
    if (live.has(id) && (selected === null || restored.has(id))) hidden.add(id);
  delete next.humanOnly;
  if (hidden.size) next.humanOnly = [...hidden];
  const inherited = visibility(next).hidden;
  for (const id of live)
    if (!inherited.has(id) && (old.has(id) || (saved.has(id) && (selected === null || restored.has(id)))))
      hidden.add(id);
  if (hidden.size) next.humanOnly = [...hidden];
  const result = planSchema.safeParse(next);
  if (!result.success)
    throw Error(
      'These records depend on other changes. Select related records or restore the entire version.',
    );
  return result.data;
}
