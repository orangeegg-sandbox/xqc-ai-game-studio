import { emptyIntelligence } from './design.mjs';
import { placeReference } from './objects.mjs';

// The link controls only own cross-workspace links. Other dependency types
// and manually annotated relationships remain in Project Intelligence.
export function referenceIndex(plan) {
  const links = new Map();
  const kinds = new Map(plan.sections.map((s) => [s.id, 'section']));
  for (const a of plan.assets ?? []) kinds.set(a.id, 'asset');
  function pair(a, b, type) {
    if (!kinds.has(a) || !kinds.has(b) || kinds.get(a) === kinds.get(b)) return;
    if (!links.has(a)) links.set(a, new Map());
    if (!links.has(b)) links.set(b, new Map());
    links.get(a).set(b, type);
    links.get(b).set(a, type);
  }
  for (const board of plan.boards)
    for (const c of board.cards) {
      kinds.set(c.id, 'card');
      if (c.reference) pair(c.id, c.reference, 'pin');
    }
  for (const edge of plan.intelligence?.dependencies ?? []) {
    if (links.get(edge.subject)?.has(edge.depends)) continue;
    const removable = kinds.get(edge.subject) === 'card' && !edge.reason;
    pair(edge.subject, edge.depends, removable ? 'dependency' : 'source');
  }
  for (const asset of plan.assets ?? [])
    for (const section of asset.sections) pair(asset.id, section, 'asset');
  // A source binding is managed by its owner. Never delete a card and its
  // local notes, reassign an object's artwork or detach a storyboard here.
  for (const s of plan.sections) pair(s.id, s.object?.asset, 'source');
  for (const l of plan.storyboard ?? []) pair(l.card, l.section, 'source');
  return links;
}

// An empty board area accepts a live pin. A card accepts a dependency, in
// either drag direction. Both use IDs, so renames and visibility propagate.
export function linkReference(plan, first, second, position, remove = false) {
  const ids = [first, second];
  const asset = plan.assets?.find((a) => ids.includes(a.id));
  const section = plan.sections.find((s) => ids.includes(s.id));
  const board = plan.boards.find((b) => ids.includes(b.id));
  const source = section ?? asset;
  const cardId = first === source?.id ? second : first;
  const card = !board && !(asset && section) && plan.boards.some((b) => b.cards.some((c) => c.id === cardId));
  if (first === second || !source || [section, asset, board, card].filter(Boolean).length !== 2)
    throw Error('missing');
  if (board) {
    if (remove) throw Error('missing');
    const pin = board.cards.find((c) => c.reference === source.id);
    // Direct placement is deliberately repeatable, e.g. two uses in a flowchart.
    if (pin && !position) return { plan, state: 'exists', pin: pin.id };
    if (board.cards.length >= 500) throw Error('full');
    const target = { ...board, cards: [...board.cards] };
    let placed;
    try {
      placed = placeReference(plan, target, source.id, undefined, position);
    } catch {
      throw Error('bounds');
    }
    return {
      state: 'pin',
      pin: placed.id,
      plan: { ...plan, boards: plan.boards.map((b) => (b === board ? target : b)) },
    };
  }
  const existing = referenceIndex(plan).get(first)?.get(second);
  if (existing && !remove) return { plan, state: 'exists' };
  if (remove && existing !== 'dependency' && existing !== 'asset') throw Error('missing');
  if (card) {
    const meta = plan.intelligence ?? emptyIntelligence();
    if (!remove && meta.dependencies.length >= 2000) throw Error('full');
    const dependencies = remove
      ? meta.dependencies.filter((d) => d.subject !== cardId || d.depends !== source.id)
      : [...meta.dependencies, { subject: cardId, depends: source.id, reason: '' }];
    return {
      state: remove ? 'removed' : 'linked',
      plan: { ...plan, intelligence: { ...meta, dependencies } },
    };
  }
  const sections = remove
    ? asset.sections.filter((id) => id !== section.id)
    : [...asset.sections, section.id];
  return {
    state: remove ? 'removed' : 'linked',
    plan: { ...plan, assets: plan.assets.map((a) => (a === asset ? { ...a, sections } : a)) },
  };
}
