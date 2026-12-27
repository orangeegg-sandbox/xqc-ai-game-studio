import { fileMeta } from './chat-files.mjs';
import { guidanceFor } from './project-skills.mjs';
import { taskProgress } from './task-steps.mjs';
import { enabled, tools, implementationSummary } from './connectors.mjs';
import { recall, valueQuestion, valueAnswer } from './recall.mjs';
import { artGuide } from './art-direction.mjs';
import { agentPlan } from './audience.mjs';
import { screenSummary, paintedLayers } from './screen-layout.mjs';
import { tagsOf } from './tags.mjs';
import { boardPath, canvasSummary } from './board-data.mjs';
import { soundInfo } from './sounds.mjs';
import { creativeRows } from './creative.mjs';
import { objectInfo, resolvedFeature, sectionText, checksFor } from './objects.mjs';
import { checkDesign } from './intelligence.mjs';
import { findings, traditionalFindings } from './findings.mjs';
import { projectContext } from './project-context.mjs';
import { findVersion, tagNames } from './sprite-sheet.mjs';
import { contentKeys, layerIds, layerName, screenInfo } from './hud-screens.mjs';

// Both ends derive exactly the same limited excerpt. The browser sends
// identifiers, never its own filenames, markup or a model-provided layout.
export function selectionContext(plan, target, connection) {
  if (!target) return;
  plan = agentPlan(plan);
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
  if (kind === 'clip' || kind === 'cue') {
    const row = creativeRows(plan).find((r) => r.id === id && r.kind === kind);
    if (row) return { kind, title: row.title, detail: row.detail, text: row.body.slice(0, 2400) };
  }
  if (kind === 'feature') {
    const s = plan.scenes.find((s) => s.room?.features.some((f) => f.id === id));
    const raw = s?.room.features.find((f) => f.id === id);
    const f = raw && resolvedFeature(plan, raw);
    if (f)
      return {
        kind,
        title: f.title || f.kind,
        ...(f.object ? { object: f.object } : {}),
        detail: s.title,
        scene: s.id,
        type: f.kind,
        position: [f.x, f.y],
        size: [f.w, f.h],
        required: f.required,
        note: f.note,
      };
  }
  if (kind === 'decision') {
    const v = plan.intelligence?.decisions.find((d) => d.id === id)?.revisions.at(-1);
    if (v)
      return {
        kind,
        title: v.title,
        detail: v.policy,
        policy: v.policy,
        terms: v.terms,
        reason: v.reason,
        active: v.active,
      };
  }
  if (kind === 'asset') {
    const asset = plan.assets?.find((a) => a.id === id);
    if (asset) return { kind, title: asset.name, detail: asset.kind, brief: asset.brief.slice(0, 2000) };
  }
  if (kind === 'task') {
    const t = plan.tasks?.find((t) => t.id === id);
    const progress = t && taskProgress(t.note);
    if (t)
      return {
        kind,
        title: t.title,
        detail: t.status,
        ...(progress ? { progress } : {}),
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
    const chosen = cards.map((c) => {
      const src = c.reference && objectInfo(plan, c.reference);
      return {
        title: src?.title || c.title,
        id: c.id,
        ...(plan.tagged?.[c.id] ? { tags: tagsOf(plan, c.id).map((t) => t.name) } : {}),
        ...canvasSummary(c),
        text: c.text.slice(0, 800),
        ...(src ? { reference: src.id, kind: src.kind, summary: src.body.slice(0, 800) } : {}),
        ...(c.timing ? { timing: c.timing } : {}),
      };
    });
    const first = chosen[0].title || chosen[0].text.slice(0, 80);
    return {
      kind,
      title: boardPath(plan.boards, board.id),
      detail: first + (cards.length > 1 ? ' +' + (cards.length - 1) : ''),
      cards: chosen,
    };
  }
  if (kind === 'scene') {
    const s = plan.scenes.find((s) => s.id === id);
    if (s)
      return {
        kind,
        title: s.title,
        ...(s.room
          ? {
              room: {
                width: s.room.width,
                height: s.room.height,
                spawn: s.room.spawn,
                objects: s.room.features.length,
              },
            }
          : {}),
        action: s.action.slice(0, 900),
        intent: s.intent.slice(0, 900),
        outcome: s.outcome.slice(0, 900),
      };
  }
  if (kind === 'document') {
    const page =
      id === 'overview' ? { id, title: 'Overview & Core Loop' } : plan.documents?.find((d) => d.id === id);
    if (page) return { kind, title: page.title, document: id, tags: tagsOf(plan, id).map((t) => t.name) };
  }
  if (kind === 'section') {
    const s = plan.sections.find((s) => s.id === id);
    const selected = paintedLayers(s?.layout).find((l) => l.id === target.layer);
    if (target.layer && !selected) return;
    if (s)
      return {
        kind,
        title: s.title,
        document: s.document ?? 'overview',
        documentTitle: plan.documents?.find((d) => d.id === s.document)?.title ?? 'Overview & Core Loop',
        ...(plan.tagged?.[s.id] ? { tags: tagsOf(plan, s.id).map((t) => t.name) } : {}),
        text: s.layout
          ? [sectionText(s).slice(0, 800), screenSummary(s, selected?.id)].filter(Boolean).join('\n').slice(0, 1800)
          : (s.object ? sectionText(s) : s.text).slice(0, 1800),
        ...(selected
          ? { layer: selected.id, detail: selected.name || selected.kind }
          : s.object
            ? { detail: s.object.kind }
            : {}),
      };
  }
  if (kind === 'board') {
    const b = plan.boards.find((b) => b.id === id);
    if (b)
      return {
        kind,
        title: boardPath(plan.boards, b.id),
        ...(plan.tagged?.[b.id] ? { tags: tagsOf(plan, b.id).map((t) => t.name) } : {}),
        ...canvasSummary(b),
        cards: b.cards
          .slice(0, 12)
          .map((c) => (c.reference && objectInfo(plan, c.reference)?.title) || c.title),
        detail: b.kind,
      };
  }
  if (kind === 'sound' && plan.sounds && Object.hasOwn(soundInfo, id)) {
    const mix = plan.sounds.draft;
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
  plan = agentPlan(plan);
  const sections = plan.sections.filter((item) => review?.sections.includes(item.id)).slice(0, 3);
  const scenes = plan.scenes.filter((item) => review?.scenes.includes(item.id)).slice(0, 3);
  const cut = (raw) => (raw.length > 900 ? raw.slice(0, 899) + '…' : raw);
  return {
    title: plan.name,
    pitch: cut(plan.pitch),
    audience: cut(plan.audience),
    question: cut(plan.question),
    sections: sections.map((s) => ({
      title: s.title,
      text: cut([s.text, screenSummary(s)].filter(Boolean).join('\n')),
    })),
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

// Summaries are present only for explicit read-only requests. Both ends
// rebuild the same selection, including the exact compact reply.
export function messageContext(plan, prompt, target, review, access) {
  plan = agentPlan(plan);
  const context = projectContext(plan, prompt, target, review, access);
  const text = prompt.trim(),
    zh = /[\p{Script=Han}]/u.test(text);
  const say = (en, tc) => (zh ? tc : en);
  if (
    /^(?:which tools can I use|show tools|show plugins|可用工具|哪些工具可以使用|顯示插件)[.?!。？！]?$/iu.test(
      text,
    )
  ) {
    const apps = tools.options.flatMap((k) => {
      const access = enabled(plan, k);
      const images = enabled(plan, k, 'image');
      return access === images
        ? access
          ? [k]
          : []
        : [k + (access ? say(' (chat only)', '（僅對話）') : say(' (images only)', '（僅圖片）'))];
    });
    const bridges =
      plan.connectors
        ?.filter((c) => c.enabled)
        .map((c) => c.manifest.name + ' · ' + c.manifest.engines.join(', ')) ?? [];
    return {
      ...context,
      assessment: [
        say('Local planner · offline', '離線規劃'),
        say('Allowed tools · ', '已允許的工具 · ') + apps.join(', '),
        ...bridges,
        say(
          'Project permissions only. Availability depends on local setup.',
          '僅列出專案授權。實際可用性取決於本機設定。',
        ),
      ]
        .join('\n')
        .slice(0, 3000),
    };
  }
  if (
    /^(?:what(?: is|'s) implemented|check game values|show implementation|檢查遊戲數值|已實作甚麼)[.?!。？！]?$/iu.test(
      text,
    )
  ) {
    const records = implementationSummary(plan);
    const lines = records.map(
      (r) =>
        r.plugin +
        ' · ' +
        r.engine +
        ' · ' +
        r.file +
        ' (' +
        r.kind +
        ') — ' +
        r.matched +
        '/' +
        r.fields +
        say(' match', ' 相符') +
        (r.changed.length ? ' · ' + say('Changed: ', '有變更：') + r.changed.join(', ') : ''),
    );
    const claims = plan.boards
      .flatMap((b) => [b, ...b.cards])
      .filter((c) => c.status === 'done' || c.status === 'partial');
    const reported = claims.length
      ? [
          say('Reported on boards', '白板紀錄') +
            ' · ' +
            claims.filter((c) => c.status === 'done').length +
            say(' implemented, ', ' 已實作，') +
            claims.filter((c) => c.status === 'partial').length +
            say(' partial', ' 部分完成'),
        ]
      : [];
    return {
      ...context,
      assessment: [
        ...reported,
        ...(lines.length
          ? [
              ...lines,
              say(
                'Saved observations only. Recheck after a game change.',
                '根據上次核對紀錄。遊戲更新後請重新檢查。',
              ),
            ]
          : [
              say(
                'No saved game checks. Use Plugins → Check game file.',
                '未有核對紀錄，請到插件檢查遊戲檔案。',
              ),
            ]),
      ]
        .join('\n')
        .slice(0, 3000),
    };
  }
  const property = valueQuestion(text);
  if (property) return { ...context, assessment: valueAnswer(plan, property, target, zh) };
  const query =
    /^(?:(?:please )?(?:check|review|analyze) (?:the |this |my )?(?:project|world|routes)|檢查(?:這個|目前的)?(?:企劃|專案|世界|路線))[.?!。？！]?$/iu.test(
      text,
    );
  const trace =
    /^(?:what depends on (?:this|it)|show impact|what (?:would|will) (?:be affected|change) if I (?:remove|change) .+|哪些項目依賴這個|檢查影響範圍|移除.+有甚麼影響)[?!.？。！]?$/iu.test(
      text,
    );
  if (!query && !trace) return context;
  const { issues, routes, index, total, budget } = checkDesign(plan);
  const title = (id) => index.byId.get(id)?.title?.slice(0, 110) || '…';
  if (query) {
    const top = issues.slice(0, 10).map((i) => {
      const label = findings[i.code][0];
      return (
        '• ' +
        (zh ? traditionalFindings[label] : label) +
        ' · ' +
        title(i.subject) +
        (i.other ? ' → ' + title(i.other) : '')
      );
    });
    const summary = [
      checksFor(plan).progression === 'none'
        ? plan.boards.length + say(' boards', ' 張白板')
        : routes.reached.size + '/' + plan.scenes.length + say(' rooms reached', ' 間房可到達'),
      say('Findings', '檢查結果') + ' ' + issues.length,
      say('Estimated', '估計工時') +
        ' ' +
        Math.round(total * 100) / 100 +
        (budget ? ' / ' + budget : '') +
        ' h',
    ].join(' · ');
    return {
      ...context,
      assessment: [
        summary,
        ...top,
        ...(issues.length > 10
          ? [say('Open Project Intelligence for the full list.', '在企劃分析查看完整清單。')]
          : []),
      ].join('\n'),
    };
  }
  const named =
    text.match(/[“"「『]([^”"」』\n]+)[”"」』]/u)?.[1] ?? text.match(/(?:remove|change) ([^?.!]+)/i)?.[1];
  const matches = named ? index.rows.filter((r) => r.title.toLowerCase() === named.trim().toLowerCase()) : [];
  const id = named
    ? matches.length === 1
      ? matches[0].id
      : null
    : context.selected.length === 1
      ? context.selected[0]
      : null;
  if (!id)
    return {
      ...context,
      assessment: say('Select one item or quote its unique title.', '請選取一個項目或用引號指定唯一名稱。'),
    };
  const items = index.impact(id);
  const lines = items
    .slice(0, 15)
    .map((e) => '• ' + title(e.id) + (e.depth === 1 ? '' : ' ← ' + title(e.via)));
  return {
    ...context,
    assessment: [
      title(id) + ' · ' + items.length + say(' affected items', ' 個受影響項目'),
      ...lines,
      ...(items.length > 15
        ? [say('See Impact for the remaining links.', '請在影響範圍查看其餘連結。')]
        : []),
    ].join('\n'),
  };
}

export function selectedText(
  plan,
  review,
  reference,
  design,
  previous,
  selection,
  project,
  visuals = [],
  direction,
  remember,
  files = [],
  guidance = project,
) {
  const context = {};
  if (guidance) {
    const data = guidanceFor(plan, guidance.prompt, guidance.target, guidance.exception);
    if (data) context.guidance = data;
  }
  if (files.length) context.files = files.map(fileMeta);
  if (remember) {
    const entries = recall(plan, remember.prompt, remember.target, review);
    if (entries.length) context.memory = entries;
  }
  if (direction && !project) {
    const guide = artGuide(plan);
    if (guide?.id === direction)
      context.artDirection = { id: guide.id, title: guide.title, text: guide.body };
  }
  if (selection) context.selection = selection;
  if (visuals.length)
    context.visuals = visuals.map(({ card, media, title, sketch }) => ({ card, media, title, sketch }));
  if (project) context.project = messageContext(plan, project.prompt, project.target, review, project.access);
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
