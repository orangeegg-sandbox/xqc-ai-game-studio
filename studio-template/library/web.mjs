const root = 'skills/modern-web-guidance/guides/';
const guidePath = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

// Keep Markdown as data. The source archive also contains agent instructions and tools.
export function web(files) {
  if (!(files instanceof Map)) throw new TypeError('Expected a map of guide files.');
  const guides = [];
  const seen = new Set();
  // Stable ordering keeps language-model.md ahead of its identical prompt-api.md alias.
  for (const path of [...files.keys()].sort()) {
    if (typeof path !== 'string') throw new TypeError('Expected a guide path.');
    if (!path.startsWith(root) || !path.endsWith('.md') || path.endsWith('/SKILL.md')) continue;
    const match = guidePath.exec(path.slice(root.length));
    if (!match) throw new Error('Invalid Modern Web Guidance path.');
    const [, category, slug] = match;
    const body = files.get(path);
    if (typeof body !== 'string' || body.includes('\0')) throw new Error('Invalid guide text: ' + path);
    const source = body
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    if (seen.has(source)) continue;
    const heading = /^# +([^\n]+)\n/.exec(source);
    if (!heading) throw new Error('Missing guide title: ' + path);
    const title = heading[1].trim();
    const [first, second] = source
      .slice(heading[0].length)
      .replace(/^#{1,6} +.*$/gm, '')
      .trim()
      .split(/\n\s*\n/, 2);
    // The HTML and CSS guides open with a numbered table of contents.
    const intro = (second && /^1\. .*\n *\d+\. /.test(first) ? second : first)
      .replace(/^[-*] +/, '')
      .replace(/\*\*|`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!title || !intro) throw new Error('Missing guide content: ' + path);
    const summary = intro.length <= 240 ? intro : intro.slice(0, 239).trimEnd() + '…';
    guides.push({ id: category + '/' + slug, title, category, summary, body, path });
    seen.add(source);
  }
  if (!guides.length) throw new Error('No Modern Web Guidance documents found.');
  return guides;
}
