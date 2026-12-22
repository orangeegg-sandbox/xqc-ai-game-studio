import { z } from 'zod';

// A formal design object is a Game Bible section, with the same ID and rich
// content. Boards and placements own presentation and notes, never a second
// inventory of attributes. Older sections need no conversion.
export const objectKinds = /** @type {const} */ ({
  character: 'Character',
  enemy: 'Enemy',
  item: 'Item',
  location: 'Location',
  mechanic: 'Mechanic',
  ability: 'Ability',
  vehicle: 'Vehicle',
  interface: 'Interface',
  custom: 'Custom',
});
export const boardKinds = /** @type {const} */ ({
  freeform: 'Freeform',
  moodboard: 'Moodboard',
  flowchart: 'Flowchart',
  spatial: 'Spatial',
  system: 'System',
  timeline: 'Timeline',
  custom: 'Custom',
});
export const boardKind = z.enum(/** @type {(keyof typeof boardKinds)[]} */ (Object.keys(boardKinds)));
export const objectKind = z.enum(/** @type {(keyof typeof objectKinds)[]} */ (Object.keys(objectKinds)));
const field = z.strictObject({ name: z.string().trim().min(1).max(64), value: z.string().max(500) });
export const objectSchema = z
  .strictObject({
    kind: objectKind,
    properties: z.array(field).max(40),
    asset: z.uuid().nullable(),
  })
  .refine(
    (o) => new Set(o.properties.map((f) => f.name.toLowerCase())).size === o.properties.length,
    'Use unique property names',
  );
export const timing = z.strictObject({
  start: z.int().min(0).max(3600000),
  duration: z.int().min(1).max(3600000),
  lane: z.int().min(1).max(16),
});
export const checksSchema = z.strictObject({
  progression: z.enum(['auto', 'story', 'open', 'none']),
  rooms: z.enum(['auto', 'on', 'off']),
});
export function checksFor(plan) {
  const mode = plan.checks?.progression ?? 'auto';
  const progression =
    mode === 'auto'
      ? plan.scenes.length
        ? plan.scenes.some((s) => s.kind === 'ending')
          ? 'story'
          : 'open'
        : 'none'
      : mode;
  const space = plan.checks?.rooms ?? 'auto';
  const rooms = space === 'auto' ? plan.scenes.some((s) => s.room) : space === 'on';
  return { progression, rooms };
}
export function plainText(s) {
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(
      /&(amp|gt|lt|quot|#39|nbsp);/g,
      (_, k) => ({ amp: '&', gt: '>', lt: '<', quot: '"', '#39': "'", nbsp: ' ' })[k],
    );
}
export function sectionText(s) {
  return [
    s.rich ? plainText(s.text) : s.text,
    ...(s.bullets?.map((b) => '- ' + [b.lead, b.text].filter(Boolean).join(' ')) ?? []),
    ...(s.table ? [s.table.headers.join(' | '), ...s.table.rows.map((r) => r.cells.join(' | '))] : []),
    ...(s.object?.properties.map((f) => f.name + ' — ' + f.value) ?? []),
  ]
    .filter(Boolean)
    .join('\n');
}
export function objectInfo(plan, id) {
  const section = plan.sections.find((s) => s.id === id);
  if (section)
    return {
      id,
      kind: 'section',
      title: section.title,
      body: sectionText(section),
      object: section.object,
      asset: section.object?.asset ?? null,
    };
  const asset = plan.assets?.find((a) => a.id === id);
  if (asset) return { id, kind: 'asset', title: asset.name, body: asset.brief, asset: id };
  const scene = plan.scenes.find((s) => s.id === id);
  if (scene) return { id, kind: 'scene', title: scene.title, body: scene.action, asset: null };
  const rule = plan.rules.find((r) => r.id === id);
  if (rule) return { id, kind: 'rule', title: rule.when, body: rule.then, asset: null };
}
export function resolvedFeature(plan, f) {
  if (!f.object) return f;
  const section = plan.sections.find((s) => s.id === f.object);
  return section?.object ? { ...f, title: section.title, asset: section.object.asset } : f;
}

function ensure(ok, reason) {
  if (!ok) throw Error(reason);
}
/** @param {Object} plan
 * @param {{title:string,body:string,kind:string,properties?:{name:string,value:string}[],asset?:string|null}} data
 */
export function createObject(
  plan,
  { title, body, kind, properties = [], asset = null },
  id = crypto.randomUUID(),
) {
  ensure(plan.sections.length < 200, 'The Game Bible is full.');
  ensure(
    title.trim() && title.trim().length <= 160 && body.length <= 65536,
    'Enter a name and a shorter description.',
  );
  ensure(!asset || plan.assets?.some((a) => a.id === asset), 'Choose an available asset.');
  const section = {
    id,
    title: title.trim(),
    text: body,
    object: objectSchema.parse({ kind, properties, asset }),
  };
  plan.sections.push(section);
  return section;
}
export function placeReference(plan, board, key, id = crypto.randomUUID(), position) {
  ensure(objectInfo(plan, key), 'Choose an existing design item.');
  ensure(board.cards.length < 500, 'This board is full.');
  const width = board.kind === 'moodboard' ? 320 : 288;
  const at = position ?? {
    x: Math.max(-364, ...board.cards.map((c) => c.x + (c.width ?? 288) - 288)) + 364,
    y: board.cards.at(-1)?.y ?? 32,
  };
  ensure(
    Number.isFinite(at.x) && Number.isFinite(at.y) && Math.abs(at.x) <= 100000 && Math.abs(at.y) <= 100000,
    'Move this board closer to its origin.',
  );
  const card = {
    id,
    title: '',
    text: '',
    reference: key,
    kind: 'idea_card',
    image: null,
    width,
    x: at.x,
    y: at.y,
    color: 'lilac',
  };
  if (board.kind === 'timeline') {
    const last = Math.max(0, ...board.cards.map((c) => (c.timing ? c.timing.start + c.timing.duration : 0)));
    card.timing = { start: Math.min(last, 3600000), duration: 1000, lane: 1 };
  }
  board.cards.push(card);
  return card;
}
export function promoteCard(
  plan,
  board,
  card,
  kind,
  id = crypto.randomUUID(),
  makeId = () => crypto.randomUUID(),
) {
  ensure(board.cards.includes(card), 'Choose the original board.');
  ensure(
    !card.reference && !plan.storyboard?.some((l) => l.card === card.id),
    'This card is already linked.',
  );
  const section = createObject(
    plan,
    { title: card.title.trim() || card.text.trim().slice(0, 100), body: card.text, kind },
    id,
  );
  card.reference = section.id;
  card.title = '';
  card.text = '';
  if (card.image) section.media = [{ id: makeId(), name: section.title, blob: card.image, size: 'PNG' }];
  return section;
}

// Preserve independently authored text in existing projects. The previous
// saved equality, not a match by name, determines which fields can follow a
// rename or a single-line action edit. All IDs must already be linked.
export function syncStoryboard(plan, previous) {
  if (!previous?.storyboard?.length || !plan.storyboard?.length) return plan;
  if (
    plan.sections === previous.sections &&
    plan.scenes === previous.scenes &&
    plan.boards === previous.boards
  )
    return plan;
  const index = (project) =>
    new Map(
      [...project.scenes, ...project.sections, ...project.boards.flatMap((b) => b.cards)].map((r) => [
        r.id,
        r,
      ]),
    );
  const before = index(previous),
    current = index(plan),
    patches = new Map();
  function apply(id, key, val) {
    const patch = patches.get(id) ?? {};
    patch[key] = val;
    patches.set(id, patch);
  }
  for (const link of plan.storyboard) {
    const keys = [link.scene, link.section, link.card];
    if (
      !previous.storyboard.some(
        (row) => row.scene === link.scene && row.section === link.section && row.card === link.card,
      )
    )
      continue;
    const old = keys.map((k) => before.get(k)),
      now = keys.map((k) => current.get(k));
    if (old.some((x) => !x) || now.some((x) => !x)) continue;
    const sync = (fields, read) => {
      const initial = old.map(read),
        values = now.map(read);
      const changed = values.flatMap((value, i) => (value !== initial[i] ? [i] : []));
      if (changed.length !== 1) return;
      const i = changed[0],
        value = values[i];
      if (initial[i] === undefined || value === undefined || value.length > 8192) return;
      for (let j = 0; j < 3; j++) {
        if (j === i || initial[i] !== initial[j] || values[j] !== initial[j]) continue;
        if (fields[j] === 'text' && now[j].rich) continue;
        apply(keys[j], fields[j], value);
      }
    };
    sync(['title', 'title', 'title'], (item) => item.title);
    sync(['action', 'text', 'text'], (item, i) =>
      i === 0 ? item.action : item.rich ? plainText(item.text) : item.text,
    );
  }
  if (!patches.size) return plan;
  const update = (r) => (patches.has(r.id) ? { ...r, ...patches.get(r.id) } : r);
  return {
    ...plan,
    scenes: plan.scenes.map(update),
    sections: plan.sections.map(update),
    boards: plan.boards.map((b) =>
      b.cards.some((c) => patches.has(c.id)) ? { ...b, cards: b.cards.map(update) } : b,
    ),
  };
}
