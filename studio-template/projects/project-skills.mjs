import { agentPlan } from './audience.mjs';
import { confirmedRules, includesTerm, ruleConflicts } from './standards.mjs';

const headings = /^(?:#\s+)(.+)$/mu;
const noise = new Set(
  'this that have with when from into game project skill skills using use make your about should each these guide create design edit only used work'.split(
    ' ',
  ),
);
const words = (text) => [
  ...new Set(
    (text.toLowerCase().match(/[a-z0-9]{3,}|[\p{Script=Han}]{2,}/gu) ?? []).filter(
      (word) => !noise.has(word),
    ),
  ),
];

export function projectCommand(text, attached = false) {
  const input = text.trim();
  if (/^\/(?:skills|rules|intelligence)$/iu.test(input)) return 'list';
  if (/^\/skill(?:\s|$)/iu.test(input)) return 'skill';
  if (/^\/rule(?:\s|$)/iu.test(input)) return 'rule';
  if (/^https:\/\/(?:github\.com|raw\.githubusercontent\.com)\/\S+\/SKILL\.md$/iu.test(input)) return 'skill';
  if (
    /\b(?:install|import|set ?up)\b.*(?:https:\/\/github\.com\/|SKILL\.md)|(?:匯入|安裝).*(?:github\.com\/|SKILL\.md)/iu.test(
      input,
    )
  )
    return 'skill';
  // Gameplay requests like “add a healing skill” belong in normal Chat.
  // Require a project, a source or an explicit import before opening a form.
  if (
    /\bskill (?:trees?|icons?|points?|levels?|cooldowns?|bars?|slots?|damages?|buttons?|effects?)\b|技能(?:樹|點|欄|冷卻|特效|傷害|圖示)/iu.test(
      input,
    )
  )
    return;
  const instruction = input.replace(/^(?:(?:can|could|would) you |please |help me (?:to )?)+/iu, '');
  const material = attached || /\b(?:project|repo|repository|skill\.md)\b|https:|專案|企劃/iu.test(input);
  if (
    /^(?:install|import|register)\b.{0,160}\bskills?\b|^(?:請|幫我|請幫我)?(?:安裝|匯入).{0,72}(?:技能|skill)/iu.test(
      instruction,
    ) ||
    (material &&
      /^(?:set ?up|add|save|create|turn|make)\b.{0,160}\bskills?\b|^(?:請|幫我|請幫我)?(?:新增|加入|建立|儲存|設定|將|把).{0,72}(?:技能|skill)/iu.test(
        instruction,
      )) ||
    /^(?:save|turn|use|make) (?:this|that|it) (?:as |into )?(?:a )?skill\b/iu.test(instruction) ||
    (attached && /^(?:use this as (?:a )?(?:project )?skill|設為專案技能)/iu.test(input))
  )
    return 'skill';
  if (/^add (?:a |the |an? new )?rule\b/iu.test(instruction) && !/[:=]/u.test(instruction)) return;
  if (
    /^(?:save|set|add|remember|confirm)(?: this| a| the)?(?: as)? (?:a )?(?:project[- ](?:wide )?)?rule(?:\b|:)|^(?:專案規則|企劃規則|新增專案規則|記住這個規則)/iu.test(
      instruction,
    )
  )
    return 'rule';
  if (
    /^(?:remember(?: that)?|i(?:'ve| have)? decided|we(?:'ve| have)? decided|from now on|記住|我決定|我們決定|以後)/iu.test(
      input,
    ) &&
    /(?:\d+\s*(?:px|pixels?|像素|ms|fps)| must | should | = |必須|設為)/iu.test(input)
  )
    return 'rule';
}

export function skillSlug(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .slice(0, 63)
    .replace(/^-|-$/gu, '');
}

// Parse just the two descriptive fields. No YAML tags, includes, commands,
// tools, scripts or invocation privileges are interpreted or copied.
export function skillDraft(contents, source = '') {
  let body = contents
    .replace(/^\uFEFF/u, '')
    .replace(/\r\n?/gu, '\n')
    .trim();
  const front = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(body);
  let name = '',
    description = '';
  if (front) {
    body = body.slice(front[0].length).trim();
    const field = (key) => {
      const row = new RegExp('^' + key + ':[ \\t]*([^\\n]*(?:\\n[ \\t]+[^\\n]+)*)', 'm').exec(front[1]);
      let value = row?.[1].trim() ?? '';
      if (value.startsWith('"')) {
        try {
          return String(JSON.parse(value));
        } catch {
          /* show for review */
        }
      }
      return value
        .replace(/^['"]|['"]$/gu, '')
        .replace(/^[>|][-+]?\n/u, '')
        .replace(/\s+/gu, ' ');
    };
    name = field('name');
    description = field('description');
  }
  const heading = body.match(headings)?.[1].trim();
  const firstLine = body.split('\n').find((l) => l.trim() && !l.startsWith('#')) ?? '';
  const filename = source.split('/').at(-1);
  if (!name && filename?.toLowerCase() === 'skill.md') name = source.split('/').at(-2);
  return {
    name: skillSlug(name || heading || firstLine.split(/\s+/u).slice(0, 6).join(' ')),
    description: (description || firstLine || heading || '').slice(0, 500),
    triggers: '',
    source,
    body,
    mode: 'auto',
  };
}

export function skillMarkdown(skill) {
  return [
    '---',
    'name: ' + JSON.stringify(skill.name),
    'description: ' + JSON.stringify(skill.description),
    '---',
    '',
    skill.body.trim(),
    ...(skill.source ? ['', 'Source · ' + skill.source] : []),
    '',
  ].join('\n');
}

export function skillInput(prompt) {
  const text = prompt.trim().replace(/^(?:\/skill\b|.*?\bskills?\b|.*?技能)[\s:：-]*/iu, '');
  const source = prompt.match(/https:\/\/[^\s<>()\]]+/iu)?.[0]?.replace(/[.,。]+$/u, '') ?? '';
  const clean = source && !prompt.includes('\n') ? '' : text.replace(source, '').trim();
  const parts = clean.match(/^([a-z0-9]+(?:-[a-z0-9]+)*)\s*(?:\||:|：|\n)\s*([\s\S]+)$/u);
  return { ...skillDraft(parts ? parts[2] : clean, source), ...(parts && { name: parts[1] }) };
}

export function focusName(plan, target) {
  if (!target) return '';
  if (target.kind === 'character') return 'Character';
  if (target.kind === 'asset') {
    const asset = plan.assets?.find((a) => a.id === target.id);
    return [asset?.kind, asset?.name].filter(Boolean).join(' ');
  }
  if (target.kind === 'section') return plan.sections.find((s) => s.id === target.id)?.title ?? '';
  if (target.kind === 'cards' || target.kind === 'board') {
    const board = plan.boards.find((b) => b.id === target.id);
    if (target.kind === 'cards')
      return (
        board?.cards
          .filter((c) => target.cards.includes(c.id))
          .map((c) => c.title)
          .join(' ') ?? ''
      );
    return board?.title ?? '';
  }
  return '';
}

function rankSkill(skill, prompt, focus) {
  if (skill.mode === 'off') return 0;
  const lower = prompt.toLowerCase();
  const calls = /(?:^|[^a-z0-9_$])\$([a-z0-9-]+)/gu;
  if ([...lower.matchAll(calls)].some((m) => m[1] === skill.name)) return 100;
  if (skill.mode === 'manual') return 0;
  const q = lower.replace(calls, ' ');
  const text = q + ' ' + focus.toLowerCase();
  if (includesTerm(text, skill.name) || includesTerm(text, skill.name.replaceAll('-', ' '))) return 80;
  const triggers = skill.triggers
    .toLowerCase()
    .split(/[,，、]/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (triggers.length) return triggers.some((s) => includesTerm(text, s)) ? 60 : 0;
  const tokens = words(skill.name + ' ' + skill.description);
  const hits = tokens.filter(
    (s) =>
      includesTerm(text, s) ||
      includesTerm(text, s + 's') ||
      (s.endsWith('ing') && includesTerm(text, s.replace(/(.)\1?ing$/u, '$1'))),
  );
  return hits.length >= 2 || (hits.length === 1 && tokens.length === 1) ? hits.length : 0;
}

/**
 * @returns {{rules: Array<{id: string, section: string, revision: number, key: string, value: string, exception?: string[]}>,
 *   skills: Array<{id: string, name: string, description: string, body: string, truncated?: boolean, explicit: boolean}>,
 *   omitted?: number} | undefined}
 */
export function guidanceFor(input, prompt, target, exception = false) {
  if (
    !input.intelligence?.skills?.length &&
    !input.intelligence?.decisions.some((d) => d.revisions.at(-1).standard)
  )
    return;
  const plan = agentPlan(input);
  const focus = focusName(plan, target);
  const rules = confirmedRules(plan);
  const conflicts = ruleConflicts(rules, prompt, focus);
  const ranked = (plan.intelligence.skills ?? [])
    .map((skill) => ({ skill, score: rankSkill(skill, prompt, focus) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const skills = ranked.slice(0, 3).map(({ skill, score }) => {
    const { id, name, description, body } = skill;
    const limit = score === 100 && ranked.length === 1 ? 24000 : 4000;
    return {
      id,
      name,
      description,
      body: body.slice(0, limit),
      ...(body.length > limit ? { truncated: true } : {}),
      explicit: score === 100,
    };
  });
  if (!rules.length && !skills.length) return;
  return {
    rules: rules.map(({ aliases, ...r }) => {
      const overrides = conflicts.filter((c) => c.rule.id === r.id).map((c) => c.requested);
      return { ...r, ...(exception && overrides.length ? { exception: [...new Set(overrides)] } : {}) };
    }),
    skills,
    ...(ranked.length > skills.length ? { omitted: ranked.length - skills.length } : {}),
  };
}

export function guidanceAnswer(guide, zh) {
  const parts = [
    ...(guide?.rules ?? []).map(
      (r) =>
        '- **' +
        r.key +
        '** · ' +
        r.value +
        (r.exception
          ? ' (' + (zh ? '只限本次' : 'this request only') + ' · ' + r.exception.join(', ') + ')'
          : ''),
    ),
    ...(guide?.skills ?? []).map((s) => '### $' + s.name + '\n\n' + s.body),
  ];
  return parts.join('\n\n').slice(0, 5600);
}
