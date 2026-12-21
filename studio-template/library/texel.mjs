// Use the catalogue's editorial fields only. Presets can contain executable
// shaders and separately licensed code. They are never part of a reading card.
const text = (value) => typeof value === 'string' && value.trim() && !value.includes('\0');
const strings = (value) => Array.isArray(value) && value.every(text);

function check(ok, path, field) {
  if (!ok) throw new Error(`Invalid TexelAtlas ${field} in ${path}`);
}

function read(files, path) {
  const raw = files.get(path);
  check(text(raw), path, 'file');
  let record;
  try {
    record = JSON.parse(raw);
  } catch {
    throw new Error('Invalid TexelAtlas JSON in ' + path);
  }
  check(record && typeof record === 'object' && !Array.isArray(record), path, 'record');
  return record;
}

export function texel(files) {
  if (!(files instanceof Map)) throw new TypeError('Expected a map of TexelAtlas files.');
  const taxonomy = 'data/taxonomy.json';
  const { domains } = read(files, taxonomy);
  const categories = new Map();
  check(Array.isArray(domains), taxonomy, 'domains');
  for (const domain of domains) {
    check(text(domain?.id) && text(domain.title) && !categories.has(domain.id), taxonomy, 'domain');
    categories.set(domain.id, domain.title);
  }

  const sources = new Map();
  const articles = new Map();
  for (const path of files.keys()) {
    if (typeof path !== 'string') throw new TypeError('Expected a TexelAtlas path.');
    if (!path.endsWith('.json')) continue;
    if (path.startsWith('data/sources/')) {
      check(/^data\/sources\/[\w.-]+\.json$/.test(path), path, 'path');
      const source = read(files, path);
      check(
        text(source.key) && !sources.has(source.key) && text(source.title) && strings(source.authors),
        path,
        'source',
      );
      const year = Number.isInteger(source.year) ? source.year : '';
      sources.set(source.key, [source.authors.join(', '), year, source.title].filter(Boolean).join(' · '));
    } else if (path.startsWith('data/techniques/')) {
      const slug = /^data\/techniques\/([a-z0-9-]+)\.json$/.exec(path)?.[1];
      const t = read(files, path);
      check(slug && slug === t.id, path, 'technique ID');
      check(
        [t.title, t.summary, t.how_it_works, t.when_to_use].every(text) && categories.has(t.domain),
        path,
        'article',
      );
      check(
        text(t.cost?.class) && strings(t.platforms) && strings(t.failure_modes),
        path,
        'rendering details',
      );
      check(strings(t.related) && strings(t.aliases) && Array.isArray(t.sources), path, 'references');
      articles.set(slug, { t, path });
    }
  }
  if (!articles.size) throw new Error('No TexelAtlas techniques found.');

  return [...articles.keys()].sort().map((id) => {
    const { t, path } = articles.get(id);
    const credit = t.sources.filter((s) => s?.role === 'primary').map((s) => sources.get(s.key));
    check(credit.length && credit.every(text), path, 'primary source');
    const related = t.related.map((key) => articles.get(key)?.t.title || key);
    const body = [
      '# ' + t.title,
      t.aliases.length && 'Also known as ' + t.aliases.join(', '),
      t.summary,
      '## When to use it',
      t.when_to_use,
      '## How it works',
      t.how_it_works,
      '## Cost and platforms',
      [t.cost.class, t.platforms.join(', ')].filter(Boolean).join(' · '),
      text(t.cost.notes) && t.cost.notes,
      t.failure_modes.length && '## Common pitfalls',
      t.failure_modes.map((issue) => '- ' + issue).join('\n'),
      related.length && '## Related techniques',
      related.join(' · '),
      '## Primary sources',
      credit.join('\n\n'),
      'Adapted from TexelAtlas by wrong-nebula (CC BY 4.0). Reformatted for offline reading. Presets omitted.',
    ]
      .filter(Boolean)
      .join('\n\n');
    return { id, title: t.title, category: categories.get(t.domain), summary: t.summary, body, path };
  });
}
