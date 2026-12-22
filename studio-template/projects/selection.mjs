import { starterMix, soundInfo } from './sounds.mjs';
import { projectContext } from './project-context.mjs';
import { findVersion, tagNames } from './sprite-sheet.mjs';
import { contentKeys, layerIds, layerName, screenInfo } from './hud-screens.mjs';

// Both ends derive exactly the same limited excerpt. The browser sends
// identifiers, never its own filenames, markup or a model-provided layout.
export function selectionContext(plan, target, connection) {
  if (!target) return;
  if (target.kind === 'hud') {
    const { screen, layer, view } = target;
    const layout = (view === 'draft' && plan.hud?.draft) || plan.hud?.applied || connection?.hud;
    if (!connection?.hud || !layout || connection.build !== target.build) return;
    const ids = layerIds(layout, screen);
    if (!ids.includes(layer)) return;
    const layers = ids.map((id) => {
      const custom = layout.labels.find((l) => l.id === id);
      const base = custom ?? layout.widgets[id];
      const { x, y, scale } = layout.placements.find((p) => p.screen === screen && p.widget === id) ?? base;
      return {
        id,
        name: layerName(layout, id),
        x,
        y,
        scale,
        hidden: !!base.hidden,
        ...(custom
          ? {
              text: custom.text,
              style: custom.style,
              icon: typeof custom.icon === 'object' ? 'project icon' : custom.icon,
              iconOnly: !!custom.iconOnly,
            }
          : {}),
        copy: Object.fromEntries(contentKeys(screen, id).map((k) => [k, layout.copy[k]])),
      };
    });
    return {
      kind: 'hud',
      screen,
      title: screenInfo[screen].name,
      view,
      layer,
      detail: layerName(layout, layer),
      theme: layout.theme,
      accent: layout.accent,
      textScale: layout.textScale,
      layers,
      icons: connection.hudIcons ? ['lantern', 'traveler', 'keeper'] : [],
      remainingLabels: 24 - layout.labels.length,
    };
  }
  const { kind, id } = target;
  if (kind === 'asset') {
    const asset = plan.assets?.find((a) => a.id === id);
    if (asset) return { kind, title: asset.name, detail: asset.kind, brief: asset.brief.slice(0, 2000) };
  }
  if (kind === 'task') {
    const t = plan.tasks?.find((t) => t.id === id);
    if (t)
      return {
        kind,
        title: t.title,
        detail: t.status,
        note: t.note.slice(0, 2400),
        criteria: t.criteria.slice(0, 1200),
      };
  }
  if (kind === 'rule') {
    const r = plan.rules.find((r) => r.id === id);
    if (r)
      return { kind, title: r.when.slice(0, 160), when: r.when.slice(0, 900), then: r.then.slice(0, 900) };
  }
  if (kind === 'cards') {
    const board = plan.boards.find((b) => b.id === id);
    const cards = board?.cards.filter((c) => target.cards.includes(c.id));
    if (!cards?.length || cards.length !== target.cards.length) return;
    const first = cards[0].title || cards[0].text.slice(0, 80);
    return {
      kind,
      title: board.title,
      detail: first + (cards.length > 1 ? ' +' + (cards.length - 1) : ''),
      cards: cards.map((c) => ({ title: c.title, text: c.text.slice(0, 800) })),
    };
  }
  if (kind === 'scene') {
    const s = plan.scenes.find((s) => s.id === id);
    if (s)
      return {
        kind,
        title: s.title,
        action: s.action.slice(0, 900),
        intent: s.intent.slice(0, 900),
        outcome: s.outcome.slice(0, 900),
      };
  }
  if (kind === 'section') {
    const s = plan.sections.find((s) => s.id === id);
    if (s) return { kind, title: s.title, text: s.text.slice(0, 1800) };
  }
  if (kind === 'board') {
    const b = plan.boards.find((b) => b.id === id);
    if (b) return { kind, title: b.title, cards: b.cards.slice(0, 12).map((c) => c.title) };
  }
  if (kind === 'sound' && Object.hasOwn(soundInfo, id)) {
    const mix = plan.sounds?.draft ?? starterMix;
    const { instrument, pitch, gain, delay, tempo } = mix.events[id];
    return {
      kind,
      title: soundInfo[id].title,
      detail: soundInfo[id].location,
      event: id,
      instrument,
      gain,
      pitch,
      delay,
      tempo,
      master: mix.master,
    };
  }
  if (kind === 'animation') {
    const item = findVersion(plan, id);
    const { clip, from, to } = target;
    if (!item || from > to) return;
    const name = tagNames(item.character.slot)[clip];
    if (!name) return;
    const times = plan.timings?.find((t) => t.version === id)?.times ?? item.version.times;
    return {
      kind,
      title: item.character.name,
      detail: name + ' · ' + (from + 1) + (to === from ? '' : '–' + (to + 1)),
      clip: name,
      frames: [from + 1, to + 1],
      milliseconds: times.slice(clip * 8, clip * 8 + 8),
    };
  }
  if (kind === 'character') {
    const c = plan.sprites?.characters.find((c) => c.id === id);
    if (c) return { kind, title: c.name, detail: c.slot };
  }
}

// Shared by the consent preview and the authoritative server-side request.
// The server rebuilds it from the same saved revision, never from client-supplied prose.
export function designExcerpt(plan, review) {
  const sections = plan.sections.filter((item) => review?.sections.includes(item.id)).slice(0, 3);
  const scenes = plan.scenes.filter((item) => review?.scenes.includes(item.id)).slice(0, 3);
  const cut = (raw) => (raw.length > 900 ? raw.slice(0, 899) + '…' : raw);
  return {
    title: plan.name,
    pitch: cut(plan.pitch),
    audience: cut(plan.audience),
    question: cut(plan.question),
    sections: sections.map((s) => ({ title: s.title, text: cut(s.text) })),
    scenes: scenes.map((s) => ({
      title: s.title,
      action: cut(s.action),
      intent: cut(s.intent),
      outcome: cut(s.outcome),
    })),
  };
}

// Only open annotations attached to the displayed versions belong to this
// comparison. A previous game capture can occupy the left side too.
export function comparisonNotes(review, reference) {
  if (!review || !reference) return [];
  return review.notes
    .filter((m) => m.status !== 'resolved' && (m.version === reference.left || m.version === reference.right))
    .sort((a, b) => a.number - b.number);
}

export function selectedText(plan, review, reference, design, previous, selection, project) {
  const context = {};
  if (selection) context.selection = selection;
  if (project) context.project = projectContext(plan, project.prompt, project.target, review);
  if (design) context.design = designExcerpt(plan, review);
  if (review) {
    const notes = comparisonNotes(review, reference);
    context.review = { title: review.name, route: review.route };
    context.marks = notes.map((m) => ({
      number: m.number,
      side: m.version === reference.left ? 'A' : 'B',
      shape: m.shape,
      x: m.x,
      y: m.y,
      rx: m.rx,
      ry: m.ry,
      comment: m.comment,
      pair: m.pair ? notes.find((n) => n.id === m.pair)?.number : undefined,
    }));
    const focus = notes.find((n) => n.id === reference?.mark);
    if (focus) context.focus = focus.number;
  }
  const history = previous ? [{ user: previous.prompt, reply: previous.reply }] : [];
  return { context, history };
}
