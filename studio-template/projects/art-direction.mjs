import { sectionText } from './objects.mjs';
import { agentPlan } from './audience.mjs';
import { linkedImage } from './board-data.mjs';
import { confirmedRules, relevantRule, ruleConflicts } from './standards.mjs';

// Pinning is presentation. Only this explicit Game Bible selection can add
// art guidance to an outgoing request. Do not traverse the surrounding board.
export function artGuide(plan) {
  if (!plan.artDirection) return;
  const visible = agentPlan(plan);
  const source = visible.sections.find((s) => s.id === visible.artDirection);
  if (!source) return;
  // Keep structured colours and dimensions before long prose.
  const properties = source.object?.properties.map((f) => f.name + ' — ' + f.value) ?? [];
  const raw = [...properties, sectionText({ ...source, object: undefined })]
    .filter(Boolean)
    .join('\n')
    .trim();
  const limit = 1400;
  const shortened = raw.length > limit;
  return {
    id: source.id,
    title: source.title.trim() || 'Art direction',
    body: shortened ? raw.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/u, '') + '…' : raw,
    shortened,
    blob: linkedImage(visible, source.id) ?? undefined,
  };
}
export function artRules(plan, text, subject = '') {
  const rules = confirmedRules(plan).filter((r) => relevantRule(r, subject + ' ' + text));
  return { rules, conflicts: ruleConflicts(rules, text, subject) };
}
/** @param {ReturnType<typeof artRules>} [constraints] */
export function artPrompt(text, guide, constraints) {
  const lines = constraints?.rules.map((r) => {
    const exceptions = constraints.conflicts.filter((c) => c.rule.id === r.id).map((c) => c.requested);
    return '- ' + r.key + ' — ' + (exceptions.length ? [...new Set(exceptions)].join(', ') + ' (this request only)' : r.value);
  });
  if (!guide && !lines?.length) return text;
  const omit = constraints?.conflicts.some((c) => c.rule.section === guide?.id);
  return [text.trim(), ...(guide && !omit ? ['## Art direction · ' + guide.title, guide.body] : []),
    ...(lines?.length ? ['## Project rules\n' + lines.join('\n')] : [])].filter(Boolean).join('\n\n');
}
// Only explicit, complete hex colours are binding. Prose is a visual brief,
// and does not define a numeric palette test by itself.
export function artColors(guide) {
  return [...new Set(guide?.body?.toLowerCase().match(/#[0-9a-f]{6}\b/g) ?? [])].slice(0, 32);
}
export function visualRequest(plan, goal, target) {
  if (!plan.artDirection) return false;
  if (target?.kind === 'asset') return plan.assets?.some((a) => a.id === target.id && a.kind !== 'audio');
  if (['character', 'hud'].includes(target?.kind)) return true;
  if (target?.kind === 'board' || target?.kind === 'cards') {
    const b = plan.boards.find((b) => b.id === target.id);
    if (b?.kind === 'moodboard' || b?.sections?.includes(plan.artDirection)) return true;
    if (
      target.kind === 'cards' &&
      b?.cards.some(
        (c) =>
          target.cards.includes(c.id) &&
          (c.reference === plan.artDirection ||
            plan.assets?.some((a) => a.id === c.reference && a.kind !== 'audio')),
      )
    )
      return true;
  }
  return /\b(art|artwork|style|palette|illustration|image|sprite|concept art|texture|material|lighting|outfit|visuals?)\b|插畫|畫風|美術|配色|造型|立繪|角色圖|視覺|圖片|貼圖|打光/iu.test(
    goal,
  );
}
