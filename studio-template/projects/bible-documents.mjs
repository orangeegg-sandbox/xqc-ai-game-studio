import { valueLinks } from './values.mjs';
import { tagKey } from './tags.mjs';
import { renameWikiLinks, wikiTarget } from './document-graph.mjs';
import { visibility } from './audience.mjs';

export function duplicateDocumentTitle(docs, title, except = '') {
  const name = tagKey(title);
  return (
    name === 'overview' ||
    name === 'overview & core loop' ||
    docs.some((d) => d.id !== except && (tagKey(d.title) === name || tagKey(d.slug) === name))
  );
}

// Keep the stable slug as an alternate wiki target. ID-based relationships,
// including children and Canvas pins, don't need any edits.
export function renameDocument(plan, id, rawTitle) {
  const doc = plan.documents?.find((d) => d.id === id);
  const title = rawTitle.trim();
  if (!doc || doc.title === title) return plan;
  if (!title || title.length > 160 || /[\x00-\x1f]/u.test(title))
    throw Error('Use a title up to 160 characters.');
  if (duplicateDocumentTitle(plan.documents, title, id)) throw Error('Choose a unique document title.');
  const { hidden } = visibility(plan);
  const target = wikiTarget({ ...doc, title });
  const sections = plan.sections.map((s) => {
    // Renaming a private page must never disclose its new title in public prose.
    if (hidden.has(id) && !hidden.has(s.id)) return s;
    const update = (text, max, rich = false) => {
      const value = renameWikiLinks(
        text,
        doc.title,
        rich ? target.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;') : target,
      );
      if (value?.length > max) throw Error('A linked section would be too long. Choose a shorter name.');
      return value;
    };
    const text = update(s.text, 65536, s.rich);
    const bullets = s.bullets?.map((b) => {
      const lead = update(b.lead, 160),
        text = update(b.text, 8192);
      return lead === b.lead && text === b.text ? b : { ...b, ...(lead !== undefined && { lead }), text };
    });
    if (text === s.text && !bullets?.some((b, i) => b !== s.bullets[i])) return s;
    return { ...s, text, ...(bullets && { bullets }) };
  });
  return {
    ...plan,
    sections,
    documents: plan.documents.map((d) => (d.id === id ? { ...d, title } : d)),
  };
}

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
