import { valueLinks } from './values.mjs';
import { visibleTags } from './tags.mjs';
import { sectionImages, visibleImageText } from './markdown-images.mjs';
import { screenImages } from './screen-layout.mjs';
import { creativePrivacy } from './creative.mjs';
// This is an outbound view, never a draft to save. Human browsing, backups
// and local search always use the complete plan. Identity, not a title match,
// determines which items and linked copies belong to the same design.
export function audienceItems(p) {
  return [
    ...(p.documents ?? []),
    ...p.sections,
    ...p.boards,
    ...p.boards.flatMap((b) => b.cards),
    ...p.scenes,
    ...p.rules,
    ...(p.assets ?? []),
    ...(p.creative?.clips ?? []),
    ...(p.creative?.events ?? []),
    ...(p.tasks ?? []),
    ...(p.intelligence?.decisions ?? []),
    ...(p.intelligence?.skills ?? []),
  ];
}

export function visibility(p) {
  const owners = new Map(),
    hidden = new Set(p.humanOnly ?? []),
    media = new Set();
  const policy = { hidden, media, owners };
  if (!hidden.size) return policy;
  const inherit = (id, from) => {
    if (!hidden.has(id) && hidden.has(from)) {
      hidden.add(id);
      owners.set(id, owners.get(from) ?? from);
    }
  };
  // Storage order has no connection to ancestry.
  const boards = new Map(p.boards.map((b) => [b.id, b]));
  for (const b of p.boards) {
    let parent = b.parent;
    for (let remaining = boards.size; parent && !hidden.has(parent) && remaining > 0; remaining--)
      parent = boards.get(parent)?.parent;
    inherit(b.id, parent);
    for (const c of b.cards) inherit(c.id, b.id);
  }
  for (const s of p.sections) inherit(s.id, s.document);
  // A storyboard can mirror the same words into a card, a scene and a section.
  // A visible cache must never disclose a private input. Follow real data
  // links (including transitive formulas), not unrelated visual arrows.
  const uses = new Map();
  function derived(source, target) {
    if (!uses.has(source)) uses.set(source, []);
    uses.get(source).push(target);
  }
  for (const link of valueLinks(p)) derived(link.source, link.target);
  // A confirmed project rule has its own Game Bible section. Neither
  // representation can publish the other after the author hides it.
  for (const d of p.intelligence?.decisions ?? []) {
    const v = d.revisions.at(-1);
    if (v.standard && v.section) {
      derived(d.id, v.section);
      derived(v.section, d.id);
    }
  }
  for (const s of p.sections)
    for (const l of s.layout?.layers ?? [])
      if (l.originScreen) derived(l.originScreen, s.id);
  for (const { card, section, scene } of p.storyboard ?? []) {
    derived(card, section);
    derived(section, card);
    derived(section, scene);
    derived(scene, section);
  }
  for (const source of hidden) for (const target of uses.get(source) ?? []) inherit(target, source);
  for (const a of p.assets ?? []) {
    if (a.scenes.length && a.scenes.every((id) => hidden.has(id))) inherit(a.id, a.scenes[0]);
  }
  for (const s of p.scenes) {
    for (const f of s.room?.features ?? []) {
      for (const ref of [s.id, f.object, f.rule, f.asset]) inherit(f.id, ref);
    }
  }
  for (const d of p.intelligence?.decisions ?? []) {
    const v = d.revisions.at(-1);
    for (const ref of [v.section, v.scene, v.rule]) inherit(d.id, ref);
  }
  const protect = (blob) => {
    if (blob) media.add(blob);
  };
  for (const b of p.boards)
    for (const c of b.cards) {
      inherit(c.id, c.reference);
      if (hidden.has(c.id)) {
        protect(c.image);
        for (const a of c.attachments ?? []) {
          protect(a.blob);
          protect(a.base);
        }
      }
    }
  for (const s of p.sections)
    if (hidden.has(s.id)) {
      for (const m of sectionImages(s)) protect(m.blob);
      for (const blob of screenImages(s.layout)) protect(blob);
    }
  for (const s of p.scenes) if (hidden.has(s.id)) protect(s.image);
  for (const a of p.assets ?? [])
    if (hidden.has(a.id)) {
      protect(a.reference);
      for (const v of a.versions) protect(v.blob);
    }
  for (const r of p.reviews) {
    for (const id of [...r.sections, ...r.scenes]) inherit(r.id, id);
    if (hidden.has(r.id)) for (const v of r.versions) protect(v.blob);
  }
  // Protect both annotated copies and flattened layout previews, including
  // copies of copies, if an original is marked private after the fact.
  if (media.size) {
    const copies = new Map();
    function copy(base, blob) {
      if (!copies.has(base)) copies.set(base, []);
      copies.get(base).push(blob);
    }
    for (const b of p.boards)
      for (const c of b.cards) for (const a of c.attachments ?? []) if (a.base) copy(a.base, a.blob);
    for (const r of p.reviews)
      for (const v of r.versions) for (const blob of v.layoutInputs ?? []) copy(blob, v.blob);
    for (const key of media) for (const copy of copies.get(key) ?? []) protect(copy);
  }
  creativePrivacy(p, policy);
  for (const t of p.tasks ?? []) {
    inherit(t.id, t.target?.id);
    if (t.target?.kind === 'section' && t.target.layer) {
      const screen = p.sections.find((s) => s.id === t.target.id);
      const layer = screen?.layout?.layers.find((l) => l.id === t.target.layer);
      if (layer?.blob && media.has(layer.blob)) hidden.add(t.id);
    }
    for (const id of t.sourceCards ?? []) inherit(t.id, id);
  }
  for (const d of p.intelligence?.decisions ?? [])
    for (const key of d.revisions.at(-1)?.sources ?? []) inherit(d.id, key);
  return policy;
}
export function privateTarget(policy, target) {
  return (
    !!target &&
    (policy.hidden.has(target.id) ||
      (target.kind === 'cards' && target.cards.some((id) => policy.hidden.has(id))))
  );
}
export function privateReview(policy, review, ref) {
  return (
    !!review &&
    (policy.hidden.has(review.id) ||
      review.versions.some((v) => (v.id === ref?.left || v.id === ref?.right) && policy.media.has(v.blob)))
  );
}

export function agentPlan(p, policy = visibility(p)) {
  const { hidden, media } = policy;
  if (!hidden.size) return p;
  const visible = (id) => !hidden.has(id);
  const keep = (row) => visible(row.id);
  const links = p.links.filter((l) => visible(l.from) && visible(l.to));
  const routes = new Set(links.map((l) => l.id));
  const art = (key) => (media.has(key) ? null : key);
  const { humanOnly, ...base } = p;
  const allowedValues = new Set(
    p.sections.filter(keep).flatMap((s) => (s.object?.properties ?? []).map((f) => f.id)),
  );
  return {
    ...base,
    ...visibleTags(p, hidden),
    ...(p.creative ? {creative: {
      clips: p.creative.clips.filter(keep),
      events: p.creative.events.filter(keep),
    }} : {}),
    artDirection: visible(p.artDirection) ? p.artDirection : undefined,
    documents: p.documents?.filter(keep).map((doc) => {
      if (visible(doc.parentId)) return doc;
      const { parentId, ...shared } = doc;
      return shared;
    }),
    connectors: p.connectors?.filter((c) => Object.values(c.links).every((id) => allowedValues.has(id))),
    valueReviews: p.valueReviews?.filter((r) => visible(r.source) && visible(r.target)),
    sections: p.sections.filter(keep).map((s) => ({
      ...s,
      text: visibleImageText(s.text, media),
      media: s.media?.filter((m) => !media.has(m.blob)),
      layout: s.layout && {
        ...s.layout,
        layers: s.layout.layers
          .filter((l) => !media.has(l.blob))
          .map((l) => (l.target && !visible(l.target) ? { ...l, target: null } : l)),
      },
      object: s.object && !visible(s.object.asset) ? { ...s.object, asset: null } : s.object,
    })),
    boards: p.boards.filter(keep).map((b) => ({
      ...b,
      sections: b.sections?.filter(visible),
      cards: b.cards.filter(keep).map((c) => ({
        ...c,
        text: visibleImageText(c.text, media),
        image: art(c.image),
        attachments: c.attachments?.filter((a) => !media.has(a.blob) && !media.has(a.base)),
      })),
      edges: b.edges.filter((e) => visible(e.from) && visible(e.to) && (!e.route || routes.has(e.route))),
    })),
    rules: p.rules.filter(keep),
    scenes: p.scenes.filter(keep).map((s) => ({
      ...s,
      action: visibleImageText(s.action, media),
      image: art(s.image),
      room: s.room && {
        ...s.room,
        doors: s.room.doors.filter((d) => routes.has(d.link)),
        features: s.room.features.filter(keep),
      },
    })),
    start: visible(p.start) ? p.start : null,
    links,
    storyboard: p.storyboard?.filter((l) => visible(l.card)),
    assets: p.assets?.filter(keep).map((a) => ({
      ...a,
      reference: art(a.reference) ?? undefined,
      sections: a.sections.filter(visible),
      scenes: a.scenes.filter(visible),
      versions: a.versions.filter((v) => !media.has(v.blob) && !media.has(v.reference)),
    })),
    reviews: p.reviews.filter(keep).map((r) => {
      const versions = r.versions.filter((v) => !media.has(v.blob));
      if (versions.length === r.versions.length) return r;
      const allowed = new Set(versions.map((v) => v.id));
      return { ...r, versions, notes: r.notes.filter((n) => allowed.has(n.version)) };
    }),
    tasks: p.tasks?.filter(keep),
    intelligence: p.intelligence && {
      ...p.intelligence,
      decisions: p.intelligence.decisions.filter(keep),
      ...(p.intelligence.skills ? { skills: p.intelligence.skills.filter(keep) } : {}),
      dependencies: p.intelligence.dependencies.filter((e) => visible(e.subject) && visible(e.depends)),
      estimates: p.intelligence.estimates.filter((e) => visible(e.subject)),
    },
  };
}
export function setHumanOnly(p, id, enabled) {
  const keys = new Set(p.humanOnly);
  if (enabled) keys.add(id);
  else keys.delete(id);
  const { humanOnly, ...rest } = p;
  return keys.size ? { ...rest, humanOnly: [...keys] } : rest;
}
// Changing a parent, deleting it or promoting an idea must not silently
// publish the branch or a copy of a previously private idea.
export function retainAudience(p, previous) {
  if (p.artDirection && !p.sections.some((s) => s.id === p.artDirection)) {
    const { artDirection, ...rest } = p;
    p = rest;
  }
  if (!p.humanOnly?.length) return p;
  const live = new Set(audienceItems(p).map((r) => r.id));
  const next = new Set(p.humanOnly.filter((id) => live.has(id)));
  if (previous?.humanOnly?.length) {
    const old = visibility(previous),
      priorBoards = new Map(previous.boards.map((b) => [b.id, b]));
    const priorSections = new Set(previous.sections.map((s) => s.id));
    const created = new Set(p.sections.filter((s) => !priorSections.has(s.id)).map((s) => s.id));
    if (p.creative) {
      const current = visibility(p);
      for (const row of [...p.creative.clips, ...p.creative.events])
        if (old.hidden.has(row.id) && !current.hidden.has(row.id) && !previous.humanOnly.includes(row.id)) {
          // An explicit share action is intentional. Losing a source while
          // editing or deleting media should keep the derived name private.
          const owner = old.owners.get(row.id);
          if (!live.has(owner) || p.humanOnly.includes(owner) || !previous.humanOnly.includes(owner))
            next.add(row.id);
        }
    }
    const screens = new Set(p.sections.filter((s) => s.object?.kind === 'interface').map((s) => s.id));
    for (const s of previous.sections)
      if (
        screens.has(s.id) &&
        s.layout?.layers.some((l) => l.originScreen && old.hidden.has(l.originScreen) && !screens.has(l.originScreen))
      ) next.add(s.id);
    for (const task of p.tasks ?? []) {
      const original = old.owners.get(task.id);
      if (original && !live.has(original) && previous.humanOnly.includes(original)) next.add(task.id);
    }
    for (const b of p.boards) {
      const prior = priorBoards.get(b.id);
      if (prior && prior.parent !== b.parent && old.hidden.has(prior.parent)) next.add(b.id);
      if (!old.hidden.size) continue;
      for (const c of b.cards) {
        if (created.has(c.reference) && (old.hidden.has(b.id) || old.hidden.has(c.id))) {
          next.add(c.reference);
          next.delete(c.id);
        }
        if (
          !c.reference &&
          old.hidden.has(c.id) &&
          prior?.cards.some((v) => v.id === c.id && v.reference && old.hidden.has(v.reference))
        )
          next.add(c.id);
      }
    }
  }
  if (next.size === p.humanOnly.length && p.humanOnly.every((id) => next.has(id))) return p;
  const { humanOnly, ...rest } = p;
  return next.size ? { ...rest, humanOnly: [...next] } : rest;
}
// Prior exchanges stay readable to the author. A quote must not reintroduce
// a previous, broader set of permissions into a new model request.
export function reusableExchange(job, plan, policy = visibility(plan)) {
  if (!job || job.status === 'archived') return false;
  const guide = job.context?.guidance;
  if (guide?.skills?.some((s) => policy.hidden.has(s.id) ||
    !plan.intelligence?.skills?.some((k) => k.id === s.id && k.mode !== 'off' &&
      k.name === s.name && k.description === s.description &&
      (s.truncated ? k.body.startsWith(s.body) : k.body === s.body)))) return false;
  if (guide?.rules?.some((r) => policy.hidden.has(r.id) ||
    !plan.intelligence?.decisions.some((d) => d.id === r.id && d.revisions.length === r.revision &&
      d.pending !== d.revisions.length && d.revisions.at(-1).active))) return false;
  if (!policy.hidden.size) return true;
  if (
    !job.audience ||
    job.audience.length !== plan.humanOnly?.length ||
    !job.audience.every((id, i) => plan.humanOnly[i] === id)
  )
    return false;
  return (
    !privateTarget(policy, job.target) &&
    !policy.hidden.has(job.reference?.review) &&
    !job.context?.project?.rows?.some((row) => policy.hidden.has(row.id)) &&
    !policy.hidden.has(job.context?.artDirection?.id) &&
    !job.context?.memory?.some((row) => policy.hidden.has(row.id)) &&
    !job.images?.some((v) => policy.media.has(v.blob))
  );
}
