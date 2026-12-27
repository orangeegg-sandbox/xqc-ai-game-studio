import { artGuide, visualRequest } from './art-direction.mjs';
import { memoryQuery, memoryState, valueQuestion, valueSummary } from './recall.mjs';
import { valueLinks } from './values.mjs';
import { referenceNames } from './document-graph.mjs';
import { agentPlan } from './audience.mjs';
import { sectionImages } from './markdown-images.mjs';
import { screenSummary, layoutContext, paintedLayers } from './screen-layout.mjs';
import { tagQuery, tagsOf } from './tags.mjs';
import { boardChain, openComments } from './board-data.mjs';
import { sectionText, objectInfo, resolvedFeature, checksFor } from './objects.mjs';
export { sectionText } from './objects.mjs';
import { tagNames } from './sprite-sheet.mjs';
import { events } from './hotaru-audio.mjs';
import { soundInfo } from './sounds.mjs';
import { creativeRows } from './creative.mjs';
import { screenInfo, screens, contentKeys } from './hud-screens.mjs';

const clean = (value) => String(value ?? '').trim();
const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const block = (...rows) => rows.filter(Boolean).join('\n');
export const overviewFields = ['pitch', 'audience', 'platform', 'core', 'scope', 'budget', 'question'];
// Access determines whether project operations are permitted. The mode
// determines when to apply them. Ask can never execute an unreviewed write.
export function projectPolicy(mode, access) {
  if (access === 'read' || (mode === 'Ask' && access !== 'edit')) return 'read';
  return mode === 'Auto' ? 'apply' : 'review';
}
export const areas = /** @type {const} */ ({
  overview: 'Overview',
  document: 'Game Bible',
  feature: 'World Editor',
  decision: 'Design decisions',
  section: 'Game Bible',
  scene: 'Canvas · Flow',
  rule: 'Rules',
  board: 'Canvas',
  card: 'Cards',
  asset: 'Assets',
  character: 'Character sprites',
  hud: 'Game UI',
  animation: 'Animations',
  clip: 'Sprite clips',
  cue: 'Event mixer',
  sound: 'Sounds',
  task: 'Tasks',
  review: 'Compare',
});
// Screen names and sound keys are separate domains (both have "wish").
// Keep the native key on the screen, but use one unambiguous source ID in
// the brief picker, related records and planner context.
const screenId = (screen) => 'hud:' + screen;
// Text only. Each source has its own selection. Related sources are links,
// not an instruction to silently include their contents.
export function sources(plan, hud) {
  const rows = [];
  const add = (kind, id, title, body, related = [], extra = {}) =>
    rows.push({
      kind,
      id,
      title: clean(title),
      body: clean(body),
      related: related.filter(Boolean),
      ...extra,
    });
  add('overview', 'overview', plan.name, block(...overviewFields.map((k) => plan[k] && k + ' — ' + plan[k])));
  for (const s of plan.sections)
    add(
      'section',
      s.id,
      s.title,
      block(sectionText(s), screenSummary(s)),
      [s.object?.asset, ...paintedLayers(s.layout).map((l) => l.target)],
      {
        type: s.object?.kind,
        media: sectionImages(s).length || undefined,
      },
    );
  for (const s of plan.scenes) {
    const out = plan.links.filter((l) => l.from === s.id || (l.both && l.to === s.id));
    add(
      'scene',
      s.id,
      s.title,
      block(
        s.chapter,
        s.kind,
        s.action,
        s.intent,
        s.outcome,
        s.grants && 'Grants — ' + s.grants,
        s.room &&
          'Room — ' +
            s.room.width +
            ' × ' +
            s.room.height +
            ' · ' +
            s.room.palette +
            ' · map ' +
            s.room.x +
            ', ' +
            s.room.y +
            ' · spawn ' +
            s.room.spawn.x +
            ', ' +
            s.room.spawn.y,
      ),
      out.map((l) => (s.id === l.from ? l.to : l.from)),
      { state: s.kind, media: s.image ? 1 : undefined },
    );
  }
  for (const s of plan.scenes)
    for (const raw of s.room?.features ?? []) {
      const f = resolvedFeature(plan, raw);
      add(
        'feature',
        f.id,
        f.title || f.kind,
        block(
          f.kind + ' · ' + f.x + ', ' + f.y + ' · ' + f.w + ' × ' + f.h + (f.required ? ' · required' : ''),
          f.note,
        ),
        [s.id, f.object, f.asset, f.rule],
        { scene: s.id, type: f.kind, reference: f.object },
      );
    }
  for (const d of plan.intelligence?.decisions ?? []) {
    const v = d.revisions.at(-1);
    add(
      'decision',
      d.id,
      v.title,
      block(v.active ? v.policy : 'Retired', v.terms, v.reason),
      [v.section, v.scene, v.rule, ...(v.sources ?? [])],
      {
        state: v.active ? 'active' : 'retired',
        scene: v.scene,
        remembered: v.remember,
        memoryState: memoryState(plan, v),
      },
    );
  }
  for (const r of plan.rules) add('rule', r.id, r.when, block(r.chapter, 'When ' + r.when, 'Then ' + r.then));
  for (const b of plan.boards) {
    add(
      'board',
      b.id,
      b.title,
      b.lanes?.join(' · ') ?? '',
      [...(b.sections ?? []), ...b.cards.map((c) => c.id)],
      {
        type: b.kind ?? 'freeform',
        cardCount: b.cards.length,
        parent: b.parent,
        status: b.status ?? 'todo',
        unresolved: openComments(b).length,
      },
    );
    for (const c of b.cards) {
      const src = c.reference && objectInfo(plan, c.reference);
      const time = c.timing;
      add(
        'card',
        c.id,
        src?.title || c.title || shorten(c.text, 75),
        block(
          c.text,
          time &&
            (b.lanes?.[time.lane - 1] || 'Lane ' + time.lane) +
              ' · ' +
              time.start +
              '–' +
              (time.start + time.duration) +
              ' ms',
        ),
        [b.id, c.reference, ...b.edges.filter((e) => e.from === c.id).map((e) => e.to)],
        {
          board: b.id,
          reference: c.reference,
          type: src?.object?.kind ?? src?.kind,
          status: c.status ?? 'todo',
          unresolved: openComments(c).length,
          media: (c.attachments?.length ?? 0) + (c.image ? 1 : 0),
        },
      );
    }
  }
  for (const a of plan.assets ?? [])
    add('asset', a.id, a.name, block(a.kind, a.brief), [...a.scenes, ...a.sections], {
      type: a.kind,
      media: a.reference ? 1 : 0,
    });
  for (const {kind, id, title, body, related} of creativeRows(plan)) add(kind, id, title, body, related);
  for (const a of plan.sprites?.characters ?? []) {
    add('character', a.id, a.name, a.slot + ' · ' + a.versions.length + ' versions');
    for (const [index, v] of a.versions.entries()) {
      const times = plan.timings?.find((t) => t.version === v.id)?.times ?? v.times;
      add(
        'animation',
        v.id,
        a.name + ' · v' + (index + 1),
        block(
          ...tagNames(a.slot).map((tag, i) => tag + ' — ' + times.slice(i * 8, i * 8 + 8).join(', ') + ' ms'),
        ),
        [a.id],
      );
    }
  }
  const layout = plan.hud?.draft ?? hud;
  if (layout)
    for (const screen of screens) {
      const info = screenInfo[screen];
      const keys = [...new Set(info.layers.flatMap((id) => contentKeys(screen, id)))];
      add(
        'hud',
        screenId(screen),
        info.name,
        block(
          layout.theme + ' / ' + layout.accent,
          ...keys.map((key) => key + ' — ' + layout.copy[key]),
          ...layout.labels.filter((l) => l.screen === screen).map((l) => l.text),
        ),
        [],
        { screen },
      );
    }
  for (const key of plan.sounds ? events : []) {
    const r = plan.sounds.draft.events[key];
    add(
      'sound',
      key,
      soundInfo[key].title,
      block(
        key + ' · ' + r.instrument,
        'Volume ' + r.gain + '%, pitch ' + r.pitch + ', tempo ' + r.tempo + '%, delay ' + r.delay + ' ms',
      ),
    );
  }
  for (const t of plan.tasks ?? [])
    add('task', t.id, t.title, block(t.status, t.note, t.criteria), focusedIds(t.target), {
      status: t.status,
    });
  for (const r of plan.reviews)
    add(
      'review',
      r.id,
      r.name,
      block(
        ...r.notes
          .filter((n) => n.status !== 'resolved' && [r.active, r.target].includes(n.version))
          .map((n) => '#' + n.number + ' ' + n.comment),
      ),
      [...r.scenes, ...r.sections, r.hudScreen && screenId(r.hudScreen)],
    );
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const link of plan.storyboard ?? []) {
    const group = [link.scene, link.section, link.card];
    for (const k of group) byId.get(k)?.related.push(...group.filter((v) => v !== k));
  }
  for (const b of plan.boards) if (b.parent) byId.get(b.id)?.related.push(b.parent);
  // A route, board membership or nearby wall is useful context, but does
  // not mean every other object changes when one mechanic is edited.
  // Propagate impact along actual uses. Keep neighbourhood links separate.
  const uses = new Map(rows.map((r) => [r.id, new Set()]));
  function use(a, b) {
    if (!byId.has(a) || !byId.has(b) || a === b) return;
    uses.get(a).add(b);
    byId.get(a).related.push(b);
  }
  const own = {
    scene: ['section'],
    board: ['section', 'card'],
    card: ['section', 'scene', 'rule', 'asset'],
    feature: ['rule', 'asset', 'section'],
    asset: ['section'],
    decision: ['section', 'rule'],
  };
  for (const row of rows) {
    const initial = [...row.related];
    for (const k of initial) {
      const target = byId.get(k)?.kind;
      if (target && (!own[row.kind] || own[row.kind].includes(target))) uses.get(row.id).add(k);
      if (row.kind === 'asset' && target === 'scene') use(k, row.id);
      if (row.kind === 'decision' && row.state === 'active' && target === 'scene') use(k, row.id);
    }
    if (row.kind === 'feature') use(row.scene, row.id);
  }
  for (const edge of plan.intelligence?.dependencies ?? []) use(edge.subject, edge.depends);
  for (const link of valueLinks(plan)) use(link.target, link.source);
  // A page reference helps retrieval. It is not an explicit dependency.
  // Start at the linked page's first sections, with authored parents as a
  // navigation hint. Never join inaccessible page names to visible rows.
  const pages = new Map([['overview', 'overview'], ['overview & core loop', 'overview']]);
  const sections = new Map();
  for (const d of plan.documents ?? []) for (const name of [d.title, d.slug]) {
    const key = clean(name).toLowerCase();
    if (key && !pages.has(key)) pages.set(key, d.id);
  }
  for (const s of plan.sections) {
    const id = s.document ?? 'overview';
    if (!sections.has(id)) sections.set(id, []);
    sections.get(id).push(s.id);
  }
  for (const s of plan.sections) {
    for (const name of referenceNames(s)) {
      const page = pages.get(name);
      if (page && page !== (s.document ?? 'overview'))
        byId.get(s.id).related.push(...(sections.get(page)?.slice(0, 6) ?? []));
    }
  }
  for (const d of plan.documents ?? []) if (d.parentId) {
    for (const id of sections.get(d.id) ?? [])
      byId.get(id).related.push(...(sections.get(d.parentId)?.slice(0, 3) ?? []));
  }
  const nearby = new Map(rows.map((row) => [row.id, new Set(row.related)]));
  for (const row of rows) for (const k of row.related) nearby.get(k)?.add(row.id);
  for (const row of rows) {
    row.depends = [...uses.get(row.id)];
    row.related = [...nearby.get(row.id)];
  }
  return rows;
}
export function focusedIds(target, review) {
  if (review) return [review.id];
  if (!target) return [];
  return target.kind === 'cards'
    ? target.cards
    : target.kind === 'hud'
      ? [screenId(target.screen)]
      : [target.id];
}

const words = (s) => s.toLowerCase().match(/[a-z0-9]{3,}|[\p{Script=Han}]{2,}/gu) ?? [];
const aliases = [
  ['temple', 'shrine', 'torii', '寺', '神社', '鳥居', '神殿', '廟'],
  ['tea', 'keeper', '茶屋', '燈婆婆'],
  ['bridge', '橋'],
  ['fight', 'battle', 'combat', '戰鬥', '战斗'],
];
// Start with the selection and exact names, then follow real links. Board
// membership is useful for one hop but must not pull in an entire sibling board.
// Traverse only rows already allowed by visibility, tags and decision state.
function traceContext(eligible, roots) {
  const index = new Map(eligible.map((r) => [r.id, r]));
  const paths = new Map();
  const queue = [];
  for (const id of roots) if (index.has(id) && !paths.has(id)) {
    paths.set(id, [id]);
    queue.push(id);
  }
  for (const id of queue) {
    const path = paths.get(id);
    const source = index.get(id);
    if (path.length > 3 || (path.length > 1 && source.kind === 'board')) continue;
    for (const key of [...source.depends, ...source.related]) {
      if (!index.has(key) || paths.has(key)) continue;
      paths.set(key, [...path, key]);
      queue.push(key);
    }
  }
  return paths;
}

// Prioritise the focus, named subjects and linked dependencies. Long projects
// remain bounded. The exact data is shared by the preview and server check.
export function projectContext(plan, prompt, target, review, access) {
  plan = agentPlan(plan);
  const assigning = /^(?:tag|untag|(?:add|apply|remove) (?:the )?(?:tag\b|#)|加上標籤|移除標籤|標籤)/iu.test(
    prompt.trim(),
  );
  const filter = tagQuery(plan, assigning ? '' : prompt);
  // A mistyped or private tag in a lookup must not expand into an
  // unfiltered project request. Other uses of # (pins, hex colors) are text.
  const unknown = /^(?:list|show|find|search|搜尋|列出|尋找)\s+#/iu.test(prompt.trim())
    ? filter.text.match(/(?:^|\s)#([\p{L}][^#\s.,!?，。！？、:：]{0,39})/u)?.[1]
    : undefined;
  const matches = (id) => !unknown && filter.matches(id);
  const positions = new Map();
  const countsByDoc = new Map();
  for (const s of plan.sections) {
    const key = s.document ?? 'overview';
    const n = (countsByDoc.get(key) ?? 0) + 1;
    positions.set(s.id, n);
    countsByDoc.set(key, n);
  }
  const pages = [
    { id: 'overview', title: 'Overview & Core Loop', slug: 'overview' },
    ...(plan.documents ?? []),
  ];
  const owner = new Map(plan.sections.map((s) => [s.id, s.document ?? 'overview']));
  const outlines =
    /\b(documents?|pages?|sections?|split|separate|extract|move|overview)\b|文件|文檔|段落|分拆|拆分|章節/iu.test(
      prompt,
    );
  const all = sources(plan);
  const guide = visualRequest(plan, prompt, target) ? artGuide(plan) : undefined;
  const focus = focusedIds(target, review);
  const currentDocument =
    target?.kind === 'section' ? owner.get(target.id) : target?.kind === 'document' ? target.id : undefined;
  const q = prompt.toLowerCase();
  const hints = [
    ...new Set([
      ...words(prompt),
      ...aliases.flatMap((group) => (group.some((k) => q.includes(k)) ? group : [])),
    ]),
  ];
  const near = new Set(all.filter((r) => focus.includes(r.id)).flatMap((r) => r.related));
  const named = new Set();
  const board =
    (target?.kind === 'board' || target?.kind === 'cards') && plan.boards.some((b) => b.id === target.id)
      ? target.id
      : undefined;
  const path = board ? boardChain(plan.boards, board) : [];
  const overview =
    access && matches('overview')
      ? Object.fromEntries(overviewFields.map((field) => [field, shorten(plan[field], 1500)]))
      : undefined;
  for (const b of path) near.add(b.id);
  for (const b of plan.boards) {
    if (!b.title || !q.includes(b.title.toLowerCase())) continue;
    for (const c of b.cards) {
      named.add(c.id);
      if (c.reference) named.add(c.reference);
    }
  }
  for (const page of pages) {
    if (page.title && q.includes(page.title.toLowerCase()))
      for (const s of plan.sections) if (owner.get(s.id) === page.id) named.add(s.id);
  }
  if (board) for (const b of plan.boards) if (b.parent === board) near.add(b.id);
  const score = (row) => {
    const title = row.title.toLowerCase(),
      text = row.body.slice(0, 1500).toLowerCase();
    return (
      (focus.includes(row.id) ? 500 : 0) +
      (guide?.id === row.id ? 440 : 0) +
      (title && q.includes(title) ? 140 : 0) +
      (named.has(row.id) ? 95 : 0) +
      (near.has(row.id) ? 30 : 0) +
      hints.reduce((n, h) => n + (title.includes(h) ? 10 : text.includes(h) ? 3 : 0), 0) +
      ({ scene: 16, board: 13, section: 9, rule: 5, asset: 4, card: 2, task: 1 }[row.kind] ?? 0)
    );
  };
  const eligible = all
    .filter((r) => r.kind !== 'overview' && r.kind !== 'review')
    .filter((r) => matches(r.id) || (owner.has(r.id) && matches(owner.get(r.id))))
    .filter(
      (r) => r.kind !== 'decision' || focus.includes(r.id) || (!r.remembered && r.memoryState === 'normal'),
    );
  const seeds = [...focus, ...eligible.filter((r) => r.title.length >= 3 && q.includes(r.title.toLowerCase())).map((r) => r.id)];
  const paths = traceContext(eligible, seeds);
  const ranked = eligible.map((r) => ({
      r,
      score: score(r) + ([0, 0, 69, 48, 32][paths.get(r.id)?.length ?? 0]) +
        (outlines && r.kind === 'section' ? 35 : 0) + (filter.tags.length ? 60 : 0),
    }))
    .sort((a, b) => b.score - a.score);
  const rows = [],
    included = new Set();
  // An explicit project grant is independent of a selection or keyword match.
  // Include more of the shared design while keeping one bounded, reviewable turn.
  const encoder = new TextEncoder();
  const bytes = (value) => encoder.encode(JSON.stringify(value)).length;
  let budget = access ? 38000 - (overview ? Math.ceil(bytes(overview) / 2) : 0) : 18500;
  const assets = new Map((plan.assets ?? []).map((a) => [a.id, a]));
  const counts = {};
  for (const { r, score } of ranked) {
    if (rows.length >= (access ? 112 : 48) || budget < 400) break;
    if (
      !access &&
      score < 30 &&
      (counts[r.kind] ?? 0) >=
        ({
          scene: 16,
          board: 6,
          card: 8,
          section: 8,
          asset: 6,
          rule: 6,
          task: 6,
          animation: 2,
          clip: 3,
          cue: 3,
          sound: 7,
          hud: 9,
        }[r.kind] ?? 1)
    )
      continue;
    const { id, kind, title, body, state, status, type, board } = r;
    const props = kind === 'section' && score >= 30 ? valueSummary(plan, id).filter((v) => v.formula) : [];
    const formulas = props
      .map((f) => f.name + ' = ' + f.formula)
      .join('\n')
      .slice(0, 640);
    const summary =
      guide?.id === id
        ? guide.body
        : access
          ? shorten(body, Math.min(budget - 180, score >= 140 ? 4200 : score >= 30 ? 1100 : 320))
          : score >= 30 || kind === 'scene' || kind === 'sound'
            ? shorten(body, score >= 30 ? 680 : 240)
            : '';
    const asset = kind === 'asset' ? assets.get(id) : undefined;
    const clip = kind === 'clip' && score >= 30 ? plan.creative?.clips.find((c) => c.id === id) : undefined;
    const cue = kind === 'cue' && score >= 30 ? plan.creative?.events.find((e) => e.id === id) : undefined;
    const screen =
      kind === 'section' && type === 'interface' && score >= 30
        ? plan.sections.find((s) => s.id === id)
        : undefined;
    const versions = asset?.versions.map((v, i) => ({
      id: v.id,
      number: i + 1,
      name: shorten(v.name, 80),
      format: v.format,
      selected: asset.selected === v.id,
    }));
    rows.push({
      id,
      kind,
      ...(kind === 'board' ? { cardCount: r.cardCount } : {}),
      ...(summary.length < body.length ? { excerpt: true } : {}),
      ...(versions?.length ? { versions } : {}),
      ...(clip ? { frameCount: clip.times.length } : {}),
      ...(cue ? {
        master: cue.master,
        tracks: cue.tracks.map(({id, gain, pitch, delay, muted}, i) => ({
          id, number: i + 1, gain, pitch, delay, muted,
        })),
      } : {}),
      ...(screen ? { layout: layoutContext(screen, target?.id === id ? target.layer : undefined) } : {}),
      ...(kind === 'section' ? { document: owner.get(id), position: positions.get(id) } : {}),
      ...(plan.tagged?.[id]?.length ? { tags: tagsOf(plan, id).map((t) => t.name) } : {}),
      title: shorten(title, 160),
      summary,
      ...(formulas ? { formulas } : {}),
      screen: r.screen,
      unresolved: r.unresolved,
      media: r.media,
      scene: r.scene,

      state,
      status,
      type,
      board,
      related: r.related,
    });
    counts[kind] = (counts[kind] ?? 0) + 1;
    included.add(id);
    const chars = title.length + summary.length + formulas.length + 80;
    // A character count alone badly underestimates large CJK projects.
    // Leave room for links, review notes and attachments in the request.
    const cost = access
      ? Math.ceil(
          bytes({ ...rows.at(-1), related: r.related.slice(0, 8), depends: r.depends.slice(0, 8) }) / 2,
        )
      : 0;
    budget -= Math.max(
      cost,
      chars +
        (versions?.length ? JSON.stringify(versions).length : 0) +
        (screen ? JSON.stringify(rows.at(-1).layout).length : 0),
    );
  }
  for (const r of rows) {
    r.related = [...new Set(r.related.filter((k) => included.has(k)))].slice(0, 8);
    const trace = paths.get(r.id);
    if (trace?.length > 1 && trace.every((id) => included.has(id))) r.via = trace.slice(0, -1);
    const src = all.find((s) => s.id === r.id);
    r.depends = src.depends.filter((key) => included.has(key)).slice(0, 8);
    if (!included.has(r.scene)) delete r.scene;
    if (included.has(src.parent)) r.parent = src.parent;
    if (included.has(src.reference)) r.reference = src.reference;
  }
  const links = plan.links
    .filter((l) => included.has(l.from) && included.has(l.to))
    .slice(0, 48)
    .map(({ from, to, label, both, requires }) => ({ from, to, label, both, requires }));
  const arrows = [];
  for (const b of plan.boards)
    for (const edge of b.edges) {
      if (arrows.length >= 48) break;
      if (included.has(edge.from) && included.has(edge.to))
        arrows.push({ from: edge.from, to: edge.to, label: edge.label ?? '' });
    }
  return {
    title: plan.name,
    ...(access ? { access } : {}),
    ...(overview ? { overview } : {}),
    ...(currentDocument && pages.some((d) => d.id === currentDocument) && matches(currentDocument)
      ? { currentDocument }
      : {}),
    documents: pages
      .filter((d) => matches(d.id) || rows.some((r) => r.document === d.id))
      .sort(
        (a, b) =>
          Number(b.id === currentDocument) - Number(a.id === currentDocument) ||
          Number(b.id === 'overview') - Number(a.id === 'overview') ||
          Number(q.includes(b.title.toLowerCase())) - Number(q.includes(a.title.toLowerCase())),
      )
      .slice(0, 64)
      .map((d) => ({
        id: d.id,
        title: d.title,
        count: countsByDoc.get(d.id) ?? 0,
        ...(plan.tagged?.[d.id] ? { tags: tagsOf(plan, d.id).map((t) => t.name) } : {}),
      })),
    ...(plan.tags?.length ? { tags: plan.tags.map(({ name, color }) => ({ name, color })) } : {}),
    ...(unknown || filter.tags.length
      ? { filter: [...filter.tags.map((t) => t.name), ...(unknown ? [unknown] : [])] }
      : {}),
    checks: checksFor(plan),
    platform: shorten(plan.platform, 160),
    engine: plan.delivery?.kind,
    start: included.has(plan.start) ? plan.start : null,
    selected: focus.filter((id) => included.has(id)),
    ...(guide && included.has(guide.id) ? { artDirection: guide.id } : {}),
    boardPath: path.length
      ? path
          .map((b) => b.title)
          .join(' / ')
          .slice(-1600)
      : undefined,
    board,
    rows,
    links,
    arrows,
    truncated: ranked.length > rows.length,
  };
}
export function defaultProjectScope(target, reference, prompt) {
  if (
    !reference &&
    /\b(documents?|pages?|split|extract|tags?|tagged|untag)\b|文件|拆分|分拆|標籤|标签|(?:^|\s)#[^\s\d]/iu.test(
      prompt,
    )
  )
    return true;
  if (
    !reference &&
    (/^(?:what(?: is|'s) implemented|check game values|show implementation|which tools can I use|show tools|show plugins|可用工具|哪些工具可以使用|顯示插件|檢查遊戲數值|已實作甚麼)/iu.test(
      prompt,
    ) ||
      memoryQuery(prompt) ||
      valueQuestion(prompt) ||
      /^(?:set .{1,64} to |設定.+為|calculate |計算|連結)/iu.test(prompt))
  )
    return true;
  if (
    /^(?:what depends on|show impact|check (?:project|world|routes)|檢查|哪些項目依賴)/i.test(prompt.trim())
  )
    return true;
  if (
    /\b(add|insert|create|extend|draft)\b.{0,45}\b(scene|branch|story|task|storyboard|route|asset brief|room|objective|encounter|character|camera|wall|decision|dependency)\b|(?:新增|加一|建立).{0,12}(?:場景|場戲|分支|故事|任務|素材)/i.test(
      prompt,
    )
  )
    return true;
  if (reference) return false;
  if (
    ['board', 'cards'].includes(target?.kind) &&
    /\b(feedback|comment|discuss|develop|expand|elaborate|status|implemented|brainstorm|mark this|mark it)\b|狀態|討論|批註|留言|構思|展開|標記為/i.test(
      prompt,
    )
  )
    return true;
  if (
    ['animation', 'sound', 'character', 'clip', 'cue'].includes(target?.kind) &&
    /\b(change|adjust|set|retime|slow|speed|louder|quieter|volume|pitch|delay|frames?|clip)\b|修改|音量|聲音|動畫|毫秒|調整|放慢/i.test(
      prompt,
    )
  )
    return true;
  if (!target || !['hud', 'sound', 'animation', 'character'].includes(target.kind))
    return /\b(promote|schedule|object|property|stat|board|pin|link|add|insert|edit|create|change|remove|delete|draft|design|connect|update|extend|plan|scene|branch|story|route|bible|canvas|storyboard|asset|project|task|battle|implement|room|place|move|world|decision|impact|dependencies|conflict)\b|新增|加一|建立|設計|更改|修改|連結|場景|更新|刪除|任務|企劃|白板|房間|放置|世界|決定|依賴|衝突|物件|屬性|升級/i.test(
      prompt,
    );
  return /\b(scene|branch|story|route|bible|canvas|storyboard|asset brief|task)\b|場景|场景|劇情|剧情|分支|任務|白板|企劃/i.test(
    prompt,
  );
}
