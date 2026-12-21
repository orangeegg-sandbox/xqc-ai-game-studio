// Format only editorial fields. The archive is data, never a source of modules,
// commands, templates or executable examples.
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const list = (value) => Array.isArray(value) && value.length > 0;
const date = (value) => text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const sha = (value) => text(value) && /^[a-f0-9]{40}$/.test(value);

function check(ok, path, field) {
  if (!ok) throw new Error(`Invalid Blueprint Bin ${field} in ${path}`);
}

function read(files, path) {
  const raw = files.get(path);
  check(text(raw), path, 'file');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`Invalid Blueprint Bin JSON in ${path}`);
  }
  check(record(data), path, 'record');
  return data;
}

function provenance(g, upstream, path) {
  const repo = upstream.repos[g.repo.toLowerCase()];
  const hold = upstream.held?.[g.id];
  const labels = { curated: 'Engineering guide', community: 'Community guide', pipeline: 'Verified draft' };
  check(text(g.origin) && Object.hasOwn(labels, g.origin) && date(g.verified_at), path, 'verification');
  check(
    [g.upstream, g.status, g.variant].every((v) => v == null || typeof v === 'string'),
    path,
    'labels',
  );
  if (repo)
    check(
      date(repo.checked) && sha(repo.head) && (repo.license == null || text(repo.license)),
      path,
      'upstream metadata',
    );
  const notes = [
    `Source repository  ${g.repo} @ ${g.sha}`,
    `Stack  ${g.tech}`,
    `Upstream licence  ${g.license ?? 'Not reported'}. The guide grants no rights to upstream code.`,
    `Blueprint Bin  ${g.status || labels[g.origin]} (${g.origin}), verified ${g.verified_at}`,
    repo ? `Repository checked ${repo.checked} at ${repo.head}` : 'No repository check in this snapshot.',
  ];
  if (repo && repo.license !== undefined && repo.license !== g.license)
    notes.push(`Licence at last repository check  ${repo.license ?? 'Not reported'}`);
  if (g.upstream || hold)
    notes.push(`Upstream ${g.upstream || 'review pending'}. Check the pinned revision before use.`);
  if (text(hold?.reason)) notes.push(hold.reason);
  if (g.excerpted?.length) {
    check(list(g.excerpted) && g.excerpted.every(text), path, 'partial sources');
    notes.push('Files reviewed only in part  ' + g.excerpted.join(', '));
  }
  if (g.verify) {
    const { supported, unsupported, contradicted, flagged } = g.verify;
    check(
      [supported, unsupported, contradicted].every(Number.isInteger) && Array.isArray(flagged),
      path,
      'audit',
    );
    notes.push(
      `Claim review  ${supported} supported, ${unsupported} unsupported, ${contradicted} contradicted`,
    );
    for (const flag of flagged) {
      check(text(flag?.section) && text(flag.verdict) && text(flag.note), path, 'review note');
      notes.push(`- ${flag.section} (${flag.verdict})  ${flag.note}`);
    }
  }
  return notes.join('\n');
}

function guide(g, technique, upstream, path) {
  const summary = g.summary || technique.summary;
  check([technique.title, technique.category, summary, g.tech, g.repo, g.sha].every(text), path, 'metadata');
  check(/^[\w.-]+\/[\w.-]+$/.test(g.repo) && sha(g.sha), path, 'source');
  check(g.license === null || text(g.license), path, 'licence');
  check(list(g.steps) && g.steps.every(text) && list(g.evidence), path, 'steps or evidence');
  const steps = g.steps.map((s, i) => `${i + 1}. ${s.replace(/^\s*\d+[.)]\s+/, '')}`).join('\n');
  const sources = g.evidence.map((ref) => {
    check(
      text(ref?.path) &&
        text(ref.symbol) &&
        Number.isSafeInteger(ref.start) &&
        Number.isSafeInteger(ref.end) &&
        ref.start > 0 &&
        ref.end >= ref.start,
      path,
      'citation',
    );
    return `${ref.path}#L${ref.start}-L${ref.end}  ${ref.symbol}`;
  });
  const sections = [
    ['Inputs and assumptions', g.needs],
    ['Mechanism', g.mechanism],
    ...(g.differs ? [['Differences', g.differs]] : []),
    ['Data contract', g.contract],
    ['Implementation steps', steps],
    ['Integration and parameters', g.integration],
    ['Cost and scaling', g.cost],
    ['Risks and tradeoffs', g.risks],
    ['Worked case', g.fixture],
    ['Validation', g.test],
    ...(g.brief ? [['Illustration brief', g.brief]] : []),
    ['Source references at the pinned revision', sources.join('\n')],
  ];
  const body = [provenance(g, upstream, path)];
  for (const [heading, value] of sections) {
    check(text(value), path, heading);
    body.push(`## ${heading}\n\n${value.trim()}`);
  }
  const title = [technique.title, g.variant || g.repo].join(' · ');
  return { id: g.id, title, category: technique.category, summary, body: body.join('\n\n'), path };
}

export function blueprint(files) {
  const upstream = read(files, 'content/upstream.json');
  check(
    record(upstream.repos) && (upstream.held === undefined || record(upstream.held)),
    'content/upstream.json',
    'checks',
  );
  const items = new Map();
  const packs = [];
  for (const path of [...files.keys()].sort()) {
    const match = /^content\/techniques\/([a-z0-9-]+)\/implementations\/([a-z0-9-]+)\.json$/.exec(path);
    if (match) {
      const [, slug, variant] = match;
      const t = read(files, `content/techniques/${slug}/technique.json`);
      const g = read(files, path);
      check(
        t.id === slug && g.technique === slug && g.id === `${slug}--${variant}` && !items.has(g.id),
        path,
        'guide ID',
      );
      items.set(g.id, guide(g, t, upstream, path));
    } else if (/^content\/packs\/[a-z0-9-]+\.json$/.test(path)) packs.push(path);
  }
  check(items.size > 0, 'content/techniques', 'guide collection');
  const result = [...items.values()];
  for (const path of packs) {
    const { id, title, summary, notes, ids } = read(files, path);
    check(text(id) && path === `content/packs/${id}.json` && !items.has(id), path, 'pack ID');
    check(
      text(title) && text(summary) && list(ids) && (notes == null || typeof notes === 'string'),
      path,
      'pack',
    );
    const order = ids.map((ref, i) => {
      check(items.has(ref), path, 'guide reference');
      return `${i + 1}. ${items.get(ref).title} (${ref})`;
    });
    const body = [notes, '## Integration order', order.join('\n')].filter(text).join('\n\n');
    result.push({ id, title, category: 'Integration packs', summary, body, path });
  }
  return result;
}
