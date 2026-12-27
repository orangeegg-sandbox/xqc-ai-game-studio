import { connectorChecks } from './connectors.mjs';
import { designConflicts } from './standards.mjs';
import { valueIssues } from './values.mjs';
import { checksFor } from './objects.mjs';
import { layoutOf, floorOf } from './world.mjs';
import { sources, sectionText } from './project-context.mjs';

// Each state includes exactly the non-consumable items on this path. Merging
// inventories at a fork would create routes the player cannot actually take.
export function inspectRoutes(plan, stages = layoutOf(plan), maxStates = 12000, maxMoves = 60000) {
  const rooms = new Map(
    stages.map((stage) => {
      const floor = floorOf(stage.room);
      const spawn = floor.walkable(stage.room.spawn);
      const stranded = stage.room.features.filter(
        (f) => !['wall', 'camera'].includes(f.kind) && !floor.reachable(f),
      );
      const closed = stage.exits.filter((d) => !floor.reachable(d));
      const ready = spawn && !stranded.some((f) => f.required);
      return [
        stage.scene.id,
        {
          ...stage,
          spawn,
          ready,
          stranded,
          closed,
          pass: ready && stage.scene.kind !== 'ending' ? stage.exits.filter((d) => !closed.includes(d)) : [],
        },
      ];
    }),
  );
  const keys = new Map();
  for (const e of plan.links) {
    const item = e.requires.trim();
    if (item && !keys.has(item)) keys.set(item, 1n << BigInt(keys.size));
  }
  const queue = [],
    seen = new Map(),
    reached = new Set(),
    paths = new Map(),
    taken = new Set(),
    endings = [];
  const incoming = [],
    win = new Set();
  let moves = 0,
    partial = false;
  function visit(room, held, parent) {
    if (!room?.spawn) return;
    const { scene } = room;
    const items = held | (keys.get(scene.grants.trim()) ?? 0n);
    const hash = scene.id + '/' + items.toString(36);
    let pos = seen.get(hash);
    if (pos === undefined) {
      if (queue.length >= maxStates) {
        partial = true;
        return;
      }
      pos = queue.length;
      seen.set(hash, pos);
      queue.push({ room, items, parent });
      incoming.push([]);
      reached.add(scene.id);
      if (!paths.has(scene.id)) paths.set(scene.id, pos);
      if (scene.kind === 'ending' && room.ready) {
        win.add(pos);
        endings.push(pos);
      }
    }
    if (parent >= 0) incoming[pos].push(parent);
  }
  visit(rooms.get(plan.start), 0n, -1);
  for (let i = 0; i < queue.length && !partial; i++) {
    const { room, items } = queue[i];
    for (const { edge } of room.pass) {
      if (++moves > maxMoves) {
        partial = true;
        break;
      }
      const gate = keys.get(edge.requires.trim());
      if (gate && !(gate & items)) continue;
      if (!rooms.get(edge.to)?.spawn) continue;
      taken.add(edge.id);
      visit(rooms.get(edge.to), items, i);
    }
  }
  const stack = [...endings];
  for (let i = 0; i < stack.length; i++)
    for (const p of incoming[stack[i]])
      if (!win.has(p)) {
        win.add(p);
        stack.push(p);
      }
  const traps = new Map();
  if (!partial)
    for (let i = 0; i < queue.length; i++)
      if (!win.has(i) && !traps.has(queue[i].room.scene.id)) traps.set(queue[i].room.scene.id, i);
  function trace(pos) {
    const path = [];
    for (let n = pos; n >= 0; n = queue[n].parent) path.push(queue[n].room.scene.id);
    return path.reverse();
  }
  return {
    rooms,
    reached,
    taken,
    traps,
    partial,
    states: queue.length,
    moves,
    solvable: win.has(0),
    finish: endings.length ? trace(endings[0]) : [],
    pathTo: (scene) => trace(paths.get(scene)),
    trapPath: (scene) => trace(traps.get(scene)),
  };
}

export function designIndex(plan, hud) {
  const rows = sources(plan, hud);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const users = new Map(rows.map((r) => [r.id, []]));
  for (const row of rows) for (const id of row.depends) users.get(id)?.push(row.id);
  function impact(subject) {
    const known = new Set([subject]);
    const queue = [{ id: subject, depth: 0 }];
    const result = [];
    for (let i = 0; i < queue.length; i++) {
      const parent = queue[i];
      for (const id of users.get(parent.id) ?? []) {
        if (known.has(id)) continue;
        known.add(id);
        const next = { id, depth: parent.depth + 1 };
        result.push({ ...next, via: parent.id });
        queue.push(next);
      }
    }
    return result;
  }
  return { rows, byId, users, impact };
}
function matchesTerm(value, word) {
  const s = value.normalize('NFKC').toLowerCase();
  if (/^[a-z0-9 ]+$/.test(word)) return new RegExp('\\b' + word + '\\b', 'u').test(s);
  return s.includes(word);
}
// A literal exclusion can suggest a review, never an edit. Only scope it
// automatically when the section points to one unambiguous room.
export function suggestExclusion(plan, section) {
  const text = sectionText(section).trim().slice(0, 1200);
  const sentence = text
    .split(/[.!?。！？\n]/u)
    .find((line) =>
      /\b(?:no |(?:cannot|must not|can't|may not) use )|禁止|不得使用|不可使用|不准使用/iu.test(line),
    );
  if (!sentence) return;
  const match =
    sentence.match(
      /\b(?:no |(?:cannot|must not|can't|may not) use )(.{2,100}?)(?=\s+(?:at|in|inside|on|during|within)\b|$)/iu,
    ) ?? sentence.match(/(?:禁止(?:使用)?|不得使用|不可使用|不准使用)([^，。；]{2,70})/u);
  if (!match) return;
  const terms = new Set(
    match[1]
      .split(/,|，|、|\bor\b|\band\b|或/iu)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2),
  );
  // Technology is a broad design category. Treat these as possible terms
  // for human review, not proof of a violation.
  if ([...terms].some((t) => /^(?:technology|科技)$/i.test(t)))
    for (const term of ['hacking', '入侵']) terms.add(term);
  if (!terms.size) return;
  const related = plan.storyboard?.filter((r) => r.section === section.id) ?? [];
  const named = plan.scenes.filter(
    (s) => s.title.trim().length > 1 && matchesTerm(sentence, s.title.trim().normalize('NFKC').toLowerCase()),
  );
  const rooms = new Set([...named.map((s) => s.id), ...related.map((r) => r.scene)]);
  return { terms: [...terms].join(', '), scene: rooms.size === 1 ? [...rooms][0] : undefined };
}

function decisionConflicts(plan, index, report) {
  const decisions = plan.intelligence?.decisions ?? [];
  const formal = new Set(decisions.map((d) => d.revisions.at(-1).section));
  const inferred = [];
  for (const section of plan.sections) {
    if (formal.has(section.id)) continue;
    const proposed = suggestExclusion(plan, section);
    if (proposed?.scene)
      inferred.push({ id: section.id, revisions: [{ ...proposed, policy: 'avoid', active: true }] });
  }

  for (const d of [...decisions, ...inferred]) {
    const v = d.revisions.at(-1);
    if (!v.active) continue;
    if ([v.scene, v.rule, v.section].some((k) => k && !index.byId.has(k))) {
      report('detached', 'warning', d.id);
      continue;
    }
    if (d.pending === d.revisions.length)
      report('memoryChanged', 'warning', d.id, v.section ?? v.scene ?? v.rule);
    else if (v.section && v.basis !== undefined && index.byId.get(v.section).body.slice(0, 1200) !== v.basis)
      report('changed', 'warning', d.id, v.section);
    if (v.policy === 'note') continue;
    const terms = v.terms
      .split(/[,，、]/)
      .map((t) => t.normalize('NFKC').trim().toLowerCase())
      .filter(Boolean);
    const scenes = plan.scenes.filter((s) => !v.scene || v.scene === s.id);
    const required = v.policy === 'require';
    let any = false;
    for (const s of scenes) {
      // Consider only the scene's own text, its placements and the rules/assets
      // in use. The decision's wording and neighbouring rooms are not evidence.
      const candidates = [s.id, ...(s.room?.features ?? []).map((f) => f.id)];
      const refs = new Set(candidates);
      for (const id of candidates)
        for (const key of index.byId.get(id)?.depends ?? []) {
          if (['asset', 'rule'].includes(index.byId.get(key)?.kind)) refs.add(key);
        }
      const inferredFrom = index.byId.get(d.id)?.kind === 'section' ? index.byId.get(d.id).body : '';
      const hit =
        v.rule && refs.has(v.rule)
          ? v.rule
          : terms.length &&
            [...refs].find((k) => {
              const r = index.byId.get(k);
              const prose =
                k === s.id
                  ? [s.title, s.action, s.outcome, s.intent, s.grants]
                      .filter((t) => !inferredFrom.includes(t))
                      .join(' ')
                  : r?.title + ' ' + r?.body;
              return terms.some((t) => matchesTerm(prose, t));
            });
      if (hit) {
        any = true;
        if (!required)
          report(
            hit === v.rule ? 'forbidden' : 'mention',
            hit === v.rule ? 'error' : 'warning',
            s.id,
            d.id,
            hit,
          );
      }
    }
    // A project-wide requirement is satisfied by at least one use.
    if (required && !any) report('required', 'warning', v.scene ?? d.id, d.id);
  }
}

export function checkDesign(plan, hud) {
  const index = designIndex(plan, hud);
  const profile = checksFor(plan);
  const flow = profile.progression !== 'none',
    linear = profile.progression === 'story';
  // Disabling spatial validation must also take walls out of the route solver.
  const topology = profile.rooms ? plan : { ...plan, scenes: plan.scenes.map(({ room, ...s }) => s) };
  const stages = layoutOf(topology),
    routes = inspectRoutes(flow ? topology : { ...topology, start: null }, stages);
  const issues = [];
  const report = (code, level, subject, other = null, detail = null) =>
    issues.push({ code, level, subject, other, detail });
  for (const c of designConflicts(plan))
    report('projectRule', 'warning', c.subject, c.id, c.requested + ' → ' + c.expected);
  if (flow && !plan.start) report('start', 'error', 'overview');
  const hasEnding = plan.scenes.some((s) => s.kind === 'ending');
  if (linear && !hasEnding) report('ending', 'warning', 'overview');
  if (routes.partial) report('partial', 'warning', 'overview');
  else if (linear && plan.start && hasEnding && !routes.solvable) report('noRoute', 'error', plan.start);
  const earned = new Set(plan.scenes.map((s) => s.grants.trim()).filter(Boolean));
  const seenTitles = new Map();
  const used = new Set();
  for (const [key, stage] of routes.rooms) {
    const { scene: s, room, exits, closed, stranded, spawn } = stage;
    const title = s.title.trim().toLowerCase();
    if (flow && (!title || !s.action.trim())) report('action', 'note', key);
    if (title && seenTitles.has(title)) report('duplicate', 'warning', key, seenTitles.get(title));
    seenTitles.set(title, key);
    if (!spawn) report('spawn', 'error', key);
    for (const f of stranded) report('stranded', f.required ? 'error' : 'warning', f.id, key);
    for (const d of closed) if (s.kind !== 'ending') report('blocked', 'error', key, d.edge.to, d.edge.id);
    if (flow && s.kind === 'ending' && exits.length) report('terminalExit', 'warning', key);
    if (linear && s.kind !== 'ending' && !exits.length) report('deadEnd', 'warning', key);
    if (flow && plan.start && !routes.partial && spawn) {
      if (!routes.reached.has(key)) report('unreachable', 'error', key);
      else if (linear && routes.solvable && routes.traps.has(key)) report('trapped', 'warning', key);
    }
    for (const f of plan.scenes.find((s) => s.id === key)?.room?.features ?? []) if (f.rule) used.add(f.rule);
    if (profile.rooms && s.kind === 'combat' && !room.features.some((f) => f.kind === 'encounter'))
      report('encounter', 'note', key);
    if (!s.room) continue;
    for (const prev of stages) {
      if (prev.scene.id === key) break;
      if (!prev.scene.room) continue;
      const b = prev.room;
      if (
        room.x < b.x + b.width &&
        room.x + room.width > b.x &&
        room.y < b.y + b.height &&
        room.y + room.height > b.y
      ) {
        report('overlap', 'warning', key, prev.scene.id);
        break;
      }
    }
  }
  if (flow)
    for (const l of plan.links) {
      const need = l.requires.trim();
      if (!need) continue;
      if (!earned.has(need)) report('missingKey', 'error', l.from, l.to, l.id);
      else if (
        !routes.partial &&
        !routes.taken.has(l.id) &&
        (routes.reached.has(l.from) || (l.both && routes.reached.has(l.to)))
      )
        report('locked', 'warning', l.from, l.to, l.id);
    }
  const settings = plan.intelligence;
  for (const [i, e] of (settings?.dependencies ?? []).entries()) {
    const subject = index.byId.get(e.subject),
      ref = index.byId.get(e.depends);
    if (!subject || !ref) report('missingLink', 'warning', subject?.id ?? ref?.id ?? 'overview', null, i);
    if (subject && ['scene', 'feature', 'section', 'card', 'board'].includes(subject.kind))
      used.add(e.depends);
  }
  for (const board of plan.boards)
    for (const card of board.cards) if (card.reference) used.add(card.reference);
  for (const r of plan.rules)
    if (!r.whenBinding && !r.thenBinding && !used.has(r.id))
      report(flow ? 'unused' : 'unlinkedRule', 'note', r.id);
  for (const a of plan.assets ?? [])
    if (!a.selected && (a.scenes.length || a.sections.length || index.users.get(a.id)?.length))
      report('asset', 'note', a.id);
  for (const task of plan.tasks ?? [])
    if (task.target && task.target.kind !== 'hud' && !index.byId.has(task.target.id))
      report('task', 'warning', task.id);
  if (!plan.audience.trim()) report('audience', 'note', 'overview');
  if (!plan.question.trim()) report('question', 'note', 'overview');
  const costs = new Map();
  for (const estimate of settings?.estimates ?? []) {
    if (index.byId.has(estimate.subject)) costs.set(estimate.subject, estimate.hours);
    else report('estimate', 'warning', 'overview', null, estimate.subject);
  }
  const total = [...costs.values()].reduce((a, b) => a + b, 0);
  const budget = settings?.capacity ?? 0;
  if (budget && total > budget) report('budget', 'warning', 'overview');
  decisionConflicts(plan, index, report);
  valueIssues(plan, report);
  connectorChecks(plan, report);
  const priority = { error: 0, warning: 1, note: 2 };
  issues.sort((a, b) => priority[a.level] - priority[b.level]);
  return { index, routes, issues, total, costs, budget, profile };
}
