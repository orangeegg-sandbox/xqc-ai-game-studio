import { sectionText } from './objects.mjs';
import { agentPlan } from './audience.mjs';
import { valueCatalog, letter, resolveValues, valueChanges, valueLinks, inputWithUnit } from './values.mjs';

// The short basis is a human-readable excerpt. Track edits beyond the excerpt
// too, including changes to the source title, palette, or linked rule.
function memorySource(p, v) {
  const section = v.section && p.sections.find((s) => s.id === v.section);
  const scene = v.scene && p.scenes.find((s) => s.id === v.scene);
  const rule = v.rule && p.rules.find((r) => r.id === v.rule);
  return JSON.stringify([
    section && [
      section.title,
      sectionText(section),
      section.object?.kind,
      section.object?.asset,
      section.media?.map((m) => m.blob),
    ],
    scene && [scene.title, scene.action, scene.intent, scene.outcome],
    rule && [rule.when, rule.then],
  ]);
}
export function reviewMemory(plan, previous) {
  if (!previous || !plan.intelligence?.decisions.some((d) => d.revisions.at(-1)?.remember)) return plan;
  const old = new Map(previous.intelligence?.decisions.map((d) => [d.id, d]) ?? []);
  let changed = false;
  const decisions = plan.intelligence.decisions.map((d) => {
    const v = d.revisions.at(-1);
    if (
      !v?.remember ||
      !v.active ||
      !old.has(d.id) ||
      old.get(d.id).revisions.length !== d.revisions.length ||
      d.pending === d.revisions.length
    )
      return d;
    if (memorySource(plan, v) === memorySource(previous, v)) return d;
    changed = true;
    return { ...d, pending: d.revisions.length };
  });
  return changed ? { ...plan, intelligence: { ...plan.intelligence, decisions } } : plan;
}
export function memoryState(plan, v) {
  if (!v.active) return 'retired';
  if (
    v.remember &&
    plan.intelligence?.decisions.some((d) => d.pending === d.revisions.length && d.revisions.at(-1) === v)
  )
    return 'changed';
  const section = plan.sections.find((s) => s.id === v.section);
  if (
    (v.section && !section) ||
    (v.scene && !plan.scenes.some((s) => s.id === v.scene)) ||
    (v.rule && !plan.rules.some((r) => r.id === v.rule)) ||
    v.sources?.some(
      (id) =>
        !plan.boards.some((b) => b.id === id || b.cards.some((c) => c.id === id)) &&
        !plan.assets?.some((a) => a.id === id) &&
        !plan.reviews.some((r) => r.id === id) &&
        !plan.tasks?.some((t) => t.id === id),
    )
  )
    return 'missing';
  if (section && v.basis !== undefined && sectionText(section).trim().slice(0, 1200) !== v.basis)
    return 'changed';
  return v.remember ? 'current' : 'normal';
}
export const memoryQuery = (text) =>
  /^(?:what do you remember|show (?:project )?memory|你記得甚麼|顯示專案記憶|顯示企劃記憶)[.?!。？！]?$/iu.test(
    text.trim(),
  );

function references(plan, target, review) {
  const keys = new Set(
    [
      target?.id,
      review?.id,
      ...(review?.scenes ?? []),
      ...(review?.sections ?? []),
      ...(target?.cards ?? []),
    ].filter(Boolean),
  );
  if (target?.kind === 'cards' || target?.kind === 'board') {
    const b = plan.boards.find((r) => r.id === target.id);
    for (const c of b?.cards ?? [])
      if (target.kind === 'board' || keys.has(c.id)) {
        keys.add(c.id);
        if (c.reference) keys.add(c.reference);
      }
    if (target.kind === 'board') for (const id of b?.sections ?? []) keys.add(id);
  }
  if (target?.kind === 'feature')
    for (const s of plan.scenes) {
      const f = s.room?.features.find((f) => f.id === target.id);
      if (f) for (const k of [s.id, f.object, f.rule, f.asset]) if (k) keys.add(k);
    }
  for (const a of plan.assets ?? [])
    if (keys.has(a.id)) for (const k of [...a.sections, ...a.scenes]) keys.add(k);
  const related = new Set(keys);
  for (const { source, target } of valueLinks(plan)) if (keys.has(target)) related.add(source);
  for (const { subject, depends } of plan.intelligence?.dependencies ?? [])
    if (keys.has(subject)) related.add(depends);
  return { keys, related };
}
// Only an explicitly saved, active revision may be remembered. Relevance is
// based on stable identities first, never just a shared word in a chat log.
export function recall(plan, prompt, target, review) {
  plan = agentPlan(plan);
  if (!plan.intelligence?.decisions.some((d) => d.revisions.at(-1)?.remember)) return [];
  const { keys, related } = references(plan, target, review);
  const all = memoryQuery(prompt),
    lower = prompt.toLowerCase();
  const rows = [];
  for (const d of plan.intelligence.decisions) {
    const v = d.revisions.at(-1);
    // Project-wide rules travel separately, without crowding the six recalled decisions.
    if (v.standard || memoryState(plan, v) !== 'current') continue;
    const refs = [v.section, v.scene, v.rule, ...(v.sources ?? [])].filter(Boolean);
    const priority = refs.some((id) => keys.has(id))
      ? 4
      : refs.some((id) => related.has(id))
        ? 3
        : lower.includes(v.title.toLowerCase()) ||
            refs.some((id) => {
              const name = plan.sections.find((s) => s.id === id)?.title;
              return name && lower.includes(name.toLowerCase());
            })
          ? 2
          : !refs.length
            ? 1
            : 0;
    if (!priority && !all) continue;
    rows.push({
      priority,
      date: v.date,
      entry: {
        id: d.id,
        revision: d.revisions.length,
        title: v.title,
        policy: v.policy,
        note: v.reason.slice(0, 520),
        ...(v.terms ? { terms: v.terms } : {}),
        ...(v.section ? { source: plan.sections.find((s) => s.id === v.section)?.title } : {}),
      },
    });
  }
  return rows
    .sort((a, b) => b.priority - a.priority || b.date - a.date)
    .slice(0, 6)
    .map((r) => r.entry);
}
export function formulaNote(f, book) {
  const formula = f.formula;
  return !formula
    ? ''
    : formula.expression +
        '  (' +
        formula.inputs.map((k, i) => letter(i) + ' = ' + (book.get(k)?.label ?? '?')).join(', ') +
        ')';
}
export function valueSummary(plan, sectionId) {
  const section = plan.sections.find((s) => s.id === sectionId);
  if (!section?.object) return [];
  const book = valueCatalog(plan);
  return section.object.properties
    .slice(0, 16)
    .map((f) => ({
      name: f.name,
      value: f.value.slice(0, 120),
      ...(f.formula ? { formula: formulaNote(f, book).slice(0, 320) } : {}),
    }));
}
export function valueQuestion(text) {
  const change = text
    .trim()
    .match(
      /^(?:what if (?:I )?(?:set|change) |如果(?:把|將)?)(.{1,64}?)(?: to | = |改成|改為|設為)([^\n]{1,500}?)[?？。!]?$/iu,
    );
  const explain = text.trim().match(/^(?:explain |how is (.+?) calculated|解釋)(.{0,64}?)[?？。!]?$/iu);
  if (change) return { name: change[1].trim(), value: change[2].trim() };
  if (explain && (explain[1] || explain[2])) return { name: (explain[1] || explain[2]).trim() };
}
export function valueAnswer(plan, request, target, zh = false) {
  const say = (en, tc) => (zh ? tc : en);
  const owner =
    target?.kind === 'cards' && target.cards.length === 1
      ? plan.boards.find((b) => b.id === target.id)?.cards.find((c) => c.id === target.cards[0])?.reference
      : target?.kind === 'section'
        ? target.id
        : null;
  const matches = plan.sections.flatMap((s) =>
    (s.object?.properties ?? [])
      .filter(
        (f) =>
          f.name.toLowerCase() === request.name.toLowerCase() ||
          (s.title + '.' + f.name).toLowerCase() === request.name.toLowerCase(),
      )
      .map((f) => ({ s, f })),
  );
  const pick =
    matches.find((v) => v.s.id === owner) ??
    (matches.length === 1 && (!owner || request.name.includes('.')) ? matches[0] : undefined);
  if (!pick)
    return say(
      'Select a single design object and name one of its properties.',
      '請選取一個設計物件及指定屬性名稱。',
    );
  const { s, f } = pick;
  const book = valueCatalog(plan);
  const intro = s.title + ' · ' + f.name + ' = ' + f.value;
  if (!request.value || f.formula) {
    const lines = [intro];
    const visited = new Set();
    function describe(field) {
      if (!field.formula || visited.has(field.id) || visited.size >= 10) return;
      visited.add(field.id);
      lines.push(field.name + ' = ' + field.formula.expression);
      field.formula.inputs.forEach((id, i) => {
        const input = book.get(id);
        if (input) lines.push(letter(i) + ' · ' + input.label + ' = ' + input.field.value);
      });
      for (const key of field.formula.inputs) {
        const input = book.get(key);
        if (input) describe(input.field);
      }
    }
    describe(f);
    if (request.value)
      lines.push(
        say('Change the source values to try a different result.', '請修改來源屬性，試算其他結果。'),
      );
    return lines.join('\n').slice(0, 3000);
  }
  try {
    const value = inputWithUnit(request.value, f.value);
    const trial = {
      ...plan,
      sections: plan.sections.map((q) =>
        q !== s
          ? q
          : {
              ...s,
              object: {
                ...s.object,
                properties: s.object.properties.map((v) => (v === f ? { ...v, value } : v)),
              },
            },
      ),
    };
    const next = resolveValues(trial);
    const changes = valueChanges(plan, next);
    return [
      say('Preview only', '僅供試算'),
      intro + ' → ' + value,
      ...changes.slice(0, 12).map((c) => c.title + ' · ' + c.detail),
    ]
      .join('\n')
      .slice(0, 3000);
  } catch (e) {
    return say('Cannot apply this value. ', '無法套用這個數值。') + e.message;
  }
}
