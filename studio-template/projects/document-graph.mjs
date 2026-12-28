import { marked } from 'marked';

// Documents created by earlier versions only have links. A manual position
// takes precedence, null means a top-level page, and absence means automatic.
const key = (value) => value.trim().toLowerCase();
// A title can include wiki delimiters, for example "[NPC] Scout". Use
// the existing slug in that case so the link still has a valid target.
export const wikiTarget = ({ title, slug }) => /[\]|]/u.test(title) ? slug : title;
// Parsed Markdown is immutable in the editor. Cache names, never resolved
// document IDs, so a rename or a new page still updates every backlink.
const linkNames = new WeakMap();
const wikiPattern = /\[\[([^|\]\n]+)(\|[^\]\n]*)?\]\]/g;
const wikiKey = (name) => key(name.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
function wikiNames(text, found) {
  for (const match of text.matchAll(wikiPattern)) found.add(wikiKey(match[1]));
}
function markdownNames(markdown) {
  if (!markdown.source.includes('[[')) return [];
  let found = linkNames.get(markdown.tokens);
  if (!found) {
    found = new Set();
    marked.walkTokens(markdown.tokens, (t) => {
      if (t.type === 'text' && !t.tokens) wikiNames(t.text, found);
    });
    linkNames.set(markdown.tokens, found);
  }
  return found;
}

// Marked does not expose source offsets for nested inline tokens. Number the
// matching targets in a scratch copy, then let the graph's own lexer tell us
// which occurrences are real links (not code, escapes or link destinations).
// Only splice those names in the original, preserving spacing and aliases.
export function renameWikiLinks(source, oldTitle, title) {
  if (!source?.includes('[[')) return source;
  const edits = [];
  let prefix = '\uE000';
  while (source.includes(prefix)) prefix += '\uE001';
  const markedSource = source.replace(wikiPattern, (raw, name, label, index) => {
    if (wikiKey(name) !== key(oldTitle)) return raw;
    const token = prefix + edits.length;
    const start = index + 2 + name.length - name.trimStart().length;
    edits.push({ token, start, end: start + name.trim().length });
    return '[[' + token + (label ?? '') + ']]';
  });
  if (!edits.length) return source;
  const names = markdownNames({ source: markedSource, tokens: marked.lexer(markedSource) });
  let result = '', cursor = 0;
  for (const { token, start, end } of edits) {
    if (!names.has(token)) continue;
    result += source.slice(cursor, start) + title;
    cursor = end;
  }
  return result + source.slice(cursor);
}
// Chat follows real wiki references with the same Markdown rules as Map.
// Cache only the unresolved names so renames and privacy changes take effect.
const sectionLinks = new WeakMap();
export function referenceNames(section) {
  const source = section.text ?? '';
  if (!source.includes('[[')) return [];
  let prior = sectionLinks.get(section);
  if (prior?.source !== source) {
    prior = { source, names: markdownNames({ source, tokens: marked.lexer(source) }) };
    sectionLinks.set(section, prior);
  }
  return prior.names;
}
export function documentGraph(docs) {
  const ids = /** @type {string[]} */ (docs.map((d) => d.id));
  const names = new Map();
  for (const doc of docs) {
    for (const value of [doc.title, doc.slug])
      if (value && !names.has(key(value))) names.set(key(value), doc.id);
  }
  const lists = () => new Map(ids.map((id) => [id, /** @type {string[]} */ ([])]));
  const incoming = lists(),
    outgoing = lists(),
    children = lists();
  for (const doc of docs) {
    const links = new Set();
    const wanted = new Set();
    for (const section of doc.sections) {
      if (section.markdown) for (const name of markdownNames(section.markdown)) wanted.add(name);
      else wikiNames(section.summary ?? '', wanted);
      for (const b of section.bullets ?? []) wikiNames((b.lead ?? '') + ' ' + b.text, wanted);
    }
    for (const name of wanted) {
      const target = names.get(name);
      if (target && target !== doc.id) links.add(target);
    }
    // Use stable document order for equal-distance paths, independent of
    // headings, formatting, filter state and the order of repeated links.
    for (const id of links) incoming.get(id).push(doc.id);
  }
  for (const id of ids) for (const from of incoming.get(id)) outgoing.get(from).push(id);

  const home = ids[0];
  const parent = /** @type {Map<string, string | null>} */ (new Map([[home, null]]));
  for (const d of docs.slice(1)) {
    if (d.parentId === undefined || (d.parentId && !incoming.has(d.parentId))) continue;
    parent.set(d.id, d.parentId);
  }
  // Breadth first gives every directly linked page priority over a longer
  // route through one of its siblings. Visit isolated components separately.
  const visited = new Set();
  function walk(root) {
    const queue = [root];
    for (const id of queue) {
      if (visited.has(id)) continue;
      visited.add(id);
      for (const target of outgoing.get(id)) {
        if (!parent.has(target)) parent.set(target, id);
      }
      for (const child of ids) if (parent.get(child) === id) queue.push(child);
    }
  }
  walk(home);
  for (const id of ids) {
    if (visited.has(id) || parent.get(id) || (!parent.has(id) && incoming.get(id).length)) continue;
    parent.set(id, null);
    walk(id);
  }
  for (const id of ids)
    if (!visited.has(id) && !parent.has(id)) {
      parent.set(id, null);
      walk(id);
    }
  const roots = [];
  for (const id of ids) {
    const owner = parent.get(id);
    if (owner) children.get(owner).push(id);
    else roots.push(id);
  }
  const cross = [];
  for (const id of ids)
    for (const to of outgoing.get(id)) if (parent.get(to) !== id) cross.push({ from: id, to });
  return { ids, roots, parent, children, incoming, outgoing, cross };
}

export function ancestors(graph, id) {
  const path = [];
  for (let p = graph.parent.get(id); p; p = graph.parent.get(p)) path.unshift(p);
  return path;
}

export function relatedPages(graph, id) {
  return new Set(
    [
      id,
      graph.parent.get(id),
      ...graph.children.get(id),
      ...graph.outgoing.get(id),
      ...graph.incoming.get(id),
    ].filter(Boolean),
  );
}

export function moveDocument(plan, graph, id, parentId) {
  if (!plan.documents?.some((d) => d.id === id)) return plan;
  if (parentId && (!graph.parent.has(parentId) || id === parentId || ancestors(graph, parentId).includes(id)))
    return plan;
  return {
    ...plan,
    documents: plan.documents.map((doc) => {
      if (doc.id !== id) return doc;
      if (parentId !== undefined) return { ...doc, parentId };
      const { parentId: previous, ...automatic } = doc;
      return automatic;
    }),
  };
}

export function filterDocuments(graph, docs, tagged, query, tags, untagged) {
  const q = key(query);
  const matches = new Set(),
    visible = new Set();
  const active = !!(q || tags.length || untagged);
  for (const d of docs) {
    const assigned = new Set([d.id, ...d.sections.map((s) => s.id)].flatMap((id) => tagged?.[id] ?? []));
    if (untagged ? assigned.size : !tags.every((t) => assigned.has(t))) continue;
    if (
      q &&
      !key(d.title).includes(q) &&
      !d.sections.some(
        (s) =>
          key(s.title).includes(q) ||
          key((s.markdown?.source ?? s.summary ?? '').replace(/\[\[[^\]\n]+\]\]/g, '')).includes(q),
      )
    )
      continue;
    matches.add(d.id);
    visible.add(d.id);
    for (const owner of ancestors(graph, d.id)) visible.add(owner);
  }
  return { active, matches, visible };
}
