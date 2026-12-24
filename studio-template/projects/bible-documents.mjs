import { valueLinks } from './values.mjs';

// Document membership is separate from a section's ID. Moving a section to
// Overview keeps its identity, so pinned cards, reviews and formulas still work.
function inUse(p, sections) {
  const ids = new Set(sections.map((s) => s.id));
  const uses = (id) => ids.has(id);
  const props = new Set(sections.flatMap((s) => (s.object?.properties ?? []).map((f) => f.id)));
  const info = p.intelligence;
  return !!(
    uses(p.artDirection) ||
    p.boards.some((b) => b.sections?.some(uses) || b.cards.some((c) => uses(c.reference))) ||
    p.reviews.some((r) => r.sections.some(uses)) ||
    p.scenes.some((s) => s.room?.features.some((f) => uses(f.object))) ||
    p.storyboard?.some((r) => uses(r.section)) ||
    p.assets?.some((a) => a.sections.some(uses)) ||
    p.tasks?.some((t) => uses(t.target?.id)) ||
    info?.decisions.some((d) => d.revisions.some((r) => uses(r.section) || r.sources?.some(uses))) ||
    info?.dependencies.some((d) => uses(d.subject) || uses(d.depends)) ||
    info?.estimates.some((e) => uses(e.subject)) ||
    p.connectors?.some((c) => Object.values(c.links).some((id) => props.has(id))) ||
    valueLinks(p).some((l) => uses(l.source) && !uses(l.target))
  );
}

// Prepare one undoable plan change against the version the author reviewed.
// Overview is implicit and can never be selected for removal.
export function documentRemoval(plan, id) {
  const doc = plan.documents?.find((d) => d.id === id);
  if (!doc) return;
  const sections = plan.sections.filter((s) => s.document === id);
  const linked = sections.length > 0 && inUse(plan, sections);
  return {
    linked,
    apply(current, keep) {
      if (current !== plan || (linked && !keep)) return current;
      const next = {
        ...plan,
        documents: plan.documents
          .filter((d) => d.id !== id)
          .map((d) => {
            if (d.parentId !== id) return d;
            const { parentId, ...child } = d;
            return doc.parentId === undefined ? child : { ...child, parentId: doc.parentId };
          }),
        sections: plan.sections.flatMap((s) => {
          if (s.document !== id) return [s];
          if (!keep) return [];
          const { document, ...moved } = s;
          return [moved];
        }),
      };
      // A hidden document grants its sections inherited privacy. Make that
      // restriction explicit before retainLinks drops the former document ID.
      if (keep && plan.humanOnly?.includes(id)) {
        next.humanOnly = [...new Set([...plan.humanOnly, ...sections.map((s) => s.id)])];
      }
      return next;
    },
  };
}
