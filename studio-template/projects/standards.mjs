import { agentPlan, visibility } from './audience.mjs';
import { emptyIntelligence, projectStandard } from './design.mjs';
import { memoryState } from './recall.mjs';
import { sectionText } from './objects.mjs';

// Confirmed standards use the same source, revision, visibility and change review
// as design decisions. A plain mention or a model reply is never a new standard.
const fold = (s) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');
const unit = (s) =>
  fold(s)
    .replace(/(?:pixels?|像素)$/u, 'px')
    .replace(/毫秒$/u, 'ms')
    .replace(/\s/g, '');
const actors =
  /\b(?:players?|heroes|hero(?:ine)?s?|characters?|npcs?|protagonists?|avatars?)\b|角色|主角|人物|玩家/iu;
const size = /(?:height|tall|size|pixels?|\bpx\b|高度|身高|尺寸|大小|像素)/iu;
const characterSize = (key) =>
  (actors.test(key) || /^(?:sprite|精靈圖)/iu.test(key)) &&
  (size.test(key) || /^(?:characters?|hero|角色|主角)$/iu.test(key));
const standardKey = (s) =>
  /^(?:character height|角色(?:高度|身高))$/iu.test(fold(s)) ? 'character height' : fold(s);
export const sameStandard = (a, b) => standardKey(a) === standardKey(b);
const words = (s) =>
  s
    .split(/[,，、]/u)
    .map(fold)
    .filter(Boolean);
const escape = (s) => s.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
export function includesTerm(text, term) {
  if (!term) return false;
  if (/[^\x00-\x7F]/u.test(term)) return text.includes(term);
  return new RegExp('(?:^|[^a-z0-9])' + escape(term) + '(?:$|[^a-z0-9])', 'i').test(text);
}
export function ruleDocument(plan, key) {
  const art =
    characterSize(key) ||
    /\b(?:sprites?|art|palette|textures?|tiles?|colou?rs?)\b|美術|像素|色盤|色彩/iu.test(key);
  const hidden = visibility(plan).hidden;
  const current = art
    ? plan.sections.find((s) => s.id === plan.artDirection && !hidden.has(s.id))
    : undefined;
  const match = art
    ? /^(?:art(?: direction| style| guide)?|美術(?:方向|指引|規範|風格)?)$/iu
    : /^(?:project (?:rules|standards)|企劃規則|專案規則)$/iu;
  const doc = plan.documents?.find((d) => match.test(d.title.trim()) && !hidden.has(d.id));
  return { id: doc?.id ?? current?.document ?? '', art };
}

export function standardText(value, reason) {
  return [value.trim(), reason.trim()].filter(Boolean).join('\n\n');
}

// Always create a dedicated section. Revising the rule only replaces that
// section, and a manually edited source requires a new explicit confirmation.
export function saveStandard(plan, input, makeId = () => crypto.randomUUID()) {
  const standard = projectStandard.parse(input.standard);
  const reason = input.reason.trim();
  const meta = plan.intelligence ?? emptyIntelligence();
  const prior = meta.decisions.find((d) => d.id === input.id);
  const previous = prior?.revisions.at(-1);
  if (input.id && !previous?.standard) throw Error('Review the latest project rule.');
  if (
    meta.decisions.some((d) => {
      const v = d.revisions.at(-1);
      return v.active && v.standard && d.id !== prior?.id && sameStandard(v.standard.key, standard.key);
    })
  )
    throw Error('This rule already exists. Revise it instead.');
  if (!prior && meta.decisions.filter((d) => d.revisions.at(-1).standard).length >= 32)
    throw Error('This project already has 32 project rules.');
  let document = input.document;
  const oldSource = plan.sections.find((s) => s.id === previous?.section);
  const hidden = visibility(plan).hidden;
  if (prior && (hidden.has(prior.id) || hidden.has(oldSource?.id)))
    throw Error('Review the visibility of this project rule first.');
  let documents = plan.documents ?? [];
  if (!document) {
    const title = input.newDocument.trim();
    if (!title || documents.some((d) => fold(d.title) === fold(title)))
      throw Error('Choose an existing document or a new title.');
    document = makeId();
    const slug =
      title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '') || document;
    documents = [...documents, { id: document, title, slug, parentId: null }];
  } else if (document !== 'overview' && (!documents.some((d) => d.id === document) || hidden.has(document))) {
    throw Error('Choose a visible Game Bible document.');
  }
  const { document: _doc, ...rest } = oldSource ?? {};
  const source = {
    ...rest,
    id: oldSource?.id ?? makeId(),
    title: standard.key,
    text: standardText(standard.value, reason),
    ...(document === 'overview' ? {} : { document }),
  };
  if (
    oldSource?.rich ||
    oldSource?.bullets?.length ||
    oldSource?.table ||
    oldSource?.object ||
    oldSource?.layout
  )
    throw Error('This section now contains structured content. Keep it and create a new rule.');
  const revision = {
    title: standard.key + ' · ' + standard.value,
    reason,
    standard,
    date: Date.now(),
    remember: true,
    active: true,
    policy: 'note',
    terms: '',
    section: source.id,
    rule: null,
    scene: null,
    basis: sectionText(source).trim().slice(0, 1200),
  };
  const decision = { id: prior?.id ?? makeId(), revisions: [...(prior?.revisions ?? []), revision] };
  const decisions = prior
    ? meta.decisions.map((d) => (d === prior ? decision : d))
    : [decision, ...meta.decisions];
  return {
    ...plan,
    documents,
    sections: oldSource
      ? plan.sections.map((s) => (s === oldSource ? source : s))
      : [...plan.sections, source],
    intelligence: { ...meta, decisions },
  };
}

/** @returns {Array<{ id: string, revision: number, section: string, key: string, value: string, aliases: string }>} */
export function confirmedRules(full) {
  if (!full.intelligence?.decisions.some((d) => d.revisions.at(-1).standard)) return [];
  const plan = agentPlan(full);
  return plan.intelligence.decisions.flatMap((d) => {
    const v = d.revisions.at(-1);
    if (!v.standard || memoryState(plan, v) !== 'current') return [];
    const source = plan.sections.find((s) => s.id === v.section);
    if (
      !source ||
      source.title !== v.standard.key ||
      source.text.trim() !== standardText(v.standard.value, v.reason)
    )
      return [];
    return [{ id: d.id, revision: d.revisions.length, section: source.id, ...v.standard }];
  });
}

export function ruleSeed(text, zh = false) {
  const clean = text
    .trim()
    .replace(/^(?:(?:can|could) you |please )/iu, '')
    .replace(
      /^(?:\/rule|(?:save|set|add|remember|confirm)(?: this| a| the)?(?: as)? (?:a )?(?:project[- ](?:wide )?)?rule|(?:新增|設定)?(?:專案|企劃)規則|記住這個規則)[\s:：]*/iu,
      '',
    )
    .replace(/[.。!！]+$/u, '');
  const assignment = clean.match(/^(.{1,74}?)\s*(?:=|:|：)\s*(.{1,80})$/u);
  if (assignment) return { key: assignment[1].trim(), value: assignment[2].trim() };
  const pixels = clean.match(/(\d+(?:\.\d+)?)\s*(?:px|pixels?|像素)/iu);
  if (actors.test(clean) && pixels)
    return { key: zh ? '角色高度' : 'Character height', value: pixels[1] + ' px' };
  const statement = clean
    .replace(
      /^(?:remember(?: that)?|we(?: have)? decided(?: that)?|i(?:'ve| have)? decided(?: that)?|記住|我們決定|我決定)\s*/iu,
      '',
    )
    .match(
      /^(.{1,74}?)\s*(?: must (?:be |use )?| should (?:be |use )?| is | = |必須(?:是|為|使用)?|設為|為)\s*(.{1,80})$/iu,
    );
  return { key: statement?.[1]?.trim() ?? '', value: statement?.[2]?.trim() ?? clean.slice(0, 80) };
}

export function relevantRule(rule, text) {
  const q = fold(text);
  return (
    [rule.key, ...words(rule.aliases)].some((term) => includesTerm(q, fold(term))) ||
    (characterSize(rule.key) && (actors.test(q) || /\b(?:character )?sprites?\b|精靈圖/iu.test(q)))
  );
}

const measure =
  /(?<![\d.])\d+(?:\.\d+)?\s*(?:pixels?|px|像素|ms|毫秒|fps|hz|秒|s|%|％|kg|cm|mm|m)(?![a-z])/giu;
const dimension = (s) => unit(s).replace(/^[\d.]+/, '');
const unary = /^(?:\d+(?:\.\d+)?)$/u;
const otherSize =
  /\b(?:icons?|tiles?|background|buttons?|font|weapons?|canvas|sheet|outlines?|shadows?|margins?|border|padding|spacing|portraits?)\b|圖示|背景|按鈕|字體|武器|描邊|陰影|間距|頭像/iu;

function characterMeasurement(part, m) {
  const left = part.slice(Math.max(0, m.index - 40), m.index);
  const right = part.slice(m.index + m[0].length, m.index + m[0].length + 32);
  if (/^\s*(?:wide\b|width\b|寬)/iu.test(right) || /(?:width|寬度?)\s*(?:of|to|=|:|為)?\s*$/iu.test(left))
    return false;
  if (
    otherSize.test(right.split(/\s+(?:and|with|for|on|in|of)\s+|[和及的，。]/iu)[0]) &&
    !actors.test(right.split(/\s+(?:and|with|for|on|in|of)\s+|[和及的，。]/iu)[0])
  )
    return false;
  if (
    otherSize.test(left.split(/\s+(?:and|with|for|on|in|of)\s+|[和及，。]/iu).at(-1)) &&
    !actors.test(right.slice(0, 12))
  )
    return false;
  return true;
}

// Report exact spans. Applying an author's choice replaces only the value,
// never a second number (such as the icon size or the cooldown).
export function ruleConflicts(rules, text, focus = '') {
  const result = [];
  if (!rules.length) return result;
  for (const part of text.matchAll(/(?:[^,，。;；!！?？\n.]|\.(?=\d))+/gu)) {
    for (const rule of rules) {
      const phrase = part[0];
      if (!relevantRule(rule, phrase) && !(focus && relevantRule(rule, focus) && !otherSize.test(phrase)))
        continue;
      const expected = rule.value;
      const numeric = expected.match(measure)?.[0]?.trim() === expected;
      let values = [];
      if (numeric) {
        values = [...phrase.matchAll(measure)].filter(
          (m) =>
            dimension(m[0]) === dimension(expected) &&
            (!characterSize(rule.key) || characterMeasurement(phrase, m)),
        );
      } else {
        for (const term of [rule.key, ...words(rule.aliases)]) {
          const marker = new RegExp(
            escape(term) +
              '\\s*(?:=|:|：|\\bis\\b|\\bto\\b|\\bmust be\\b|設為|改為|改成|為)\\s*([^，。.!?\\n]{1,80})',
            'iu',
          ).exec(phrase);
          if (!marker) continue;
          const v = marker[1].trim();
          if (unary.test(expected) && !unary.test(v)) continue;
          values = [{ 0: v, index: marker.index + marker[0].lastIndexOf(v) }];
          break;
        }
      }
      for (const m of values) {
        if (unit(m[0]) === unit(expected)) continue;
        const start = part.index + m.index;
        result.push({ rule, requested: m[0], start, end: start + m[0].length });
      }
    }
  }
  return result;
}
export function followRules(prompt, conflicts) {
  let end = prompt.length;
  for (const c of [...conflicts].sort((a, b) => b.start - a.start)) {
    if (c.end > end || prompt.slice(c.start, c.end) !== c.requested) return;
    prompt = prompt.slice(0, c.start) + c.rule.value + prompt.slice(c.end);
    end = c.start;
  }
  return prompt;
}

// Only compare authored text. Interface geometry, sheet dimensions, timestamps
// and other generated values are not character/asset requirements.
export function designConflicts(plan, rules = confirmedRules(plan), changed) {
  if (!rules.length) return [];
  const found = [];
  const sources = new Set(rules.map((r) => r.section));
  function check(row, title, text) {
    if (sources.has(row.id) || (changed && !changed.has(row.id)) || !text) return;
    const seen = new Set();
    for (const { rule, requested } of ruleConflicts(rules, text, title)) {
      if (seen.has(rule.id + requested)) continue;
      seen.add(rule.id + requested);
      found.push({ subject: row.id, id: rule.id, key: rule.key, expected: rule.value, requested });
    }
  }
  for (const s of plan.sections) check(s, s.title, sectionText(s));
  for (const b of plan.boards) for (const c of b.cards) check(c, c.title, c.text);
  for (const a of plan.assets ?? [])
    check(a, a.kind + ' ' + a.name, [a.brief, a.generationPrompt].filter(Boolean).join('\n'));
  for (const r of plan.rules) check(r, r.when, r.then);
  for (const s of plan.scenes) check(s, s.title, [s.action, s.intent, s.outcome].join('\n'));
  return found;
}
