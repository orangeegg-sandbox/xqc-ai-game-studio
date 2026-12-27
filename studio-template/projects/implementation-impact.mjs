import { agentPlan } from './audience.mjs';
import { designIndex } from './intelligence.mjs';
import { confirmedRules } from './standards.mjs';

function words(text) {
  return (
    text
      .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

// Evidence from an already reviewed file is local to the code dialog. A
// textual match (including a comment) is a lead, never proof of runtime state.
export function implementationImpact(input, section, files) {
  const plan = agentPlan(input);
  const index = designIndex(plan);
  const row = index.byId.get(section);
  if (row?.kind !== 'section') return;
  const affected = index.impact(section);
  const related = affected.slice(0, 24).map((item) => ({
    title: index.byId.get(item.id).title,
    via: index.byId.get(item.via).title,
    kind: index.byId.get(item.id).kind,
    depth: item.depth,
  }));
  const names = new Map();
  const add = (name, expected = '') => {
    const text = words(name).join('');
    if (text.length >= 3 && text.length <= 74 && (expected || !names.has(text)))
      names.set(text, { name, expected });
  };
  add(row.title);
  for (const s of plan.sections)
    if (s.id === section || row.depends.includes(s.id))
      for (const p of s.object?.properties ?? []) add(p.name, p.value);
  for (const r of related) add(r.title);
  for (const r of confirmedRules(plan)) add(r.key, r.value);
  const matches = [];
  for (const [file, f] of files.entries()) {
    const lines = f.text.split(/\r?\n/gu);
    for (const [i, line] of lines.entries()) {
      if (matches.length >= 32) break;
      if (!line.trim()) continue;
      const tokens = words(line);
      const found = new Set();
      for (let start = 0; start < tokens.length && matches.length < 32; start++) {
        let text = '';
        for (let j = start; j < Math.min(start + 5, tokens.length); j++) {
          text += tokens[j];
          if (text.length > 74) break;
          const entry = names.get(text);
          if (!entry || found.has(text)) continue;
          found.add(text);
          matches.push({ file, path: f.path, line: i + 1, ...entry, excerpt: line.trim().slice(0, 200) });
          break;
        }
      }
    }
  }
  return { related, count: affected.length, matches };
}
