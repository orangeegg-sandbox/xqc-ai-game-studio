import { selectedImages } from './board-data.mjs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { digest, readFile, writeAtomic, requireThat, StudioError } from './files.mjs';
import { checkDesign } from './intelligence.mjs';
import { proposeProject } from './project-tools.mjs';

const fingerprint = (p) => digest(JSON.stringify(p));
const fields = [
  'documents',
  'tags',
  'tagged',
  'sections',
  'valueReviews',
  'scenes',
  'links',
  'start',
  'rules',
  'boards',
  'storyboard',
  'assets',
  'tasks',
  'hud',
  'timings',
  'intelligence',
  'sounds',
];
function baseline(store, games, r) {
  const item = store.get(r.project);
  requireThat(
    item.revision === r.revision && fingerprint(item.plan) === r.planContent,
    'The project changed. Review a new proposal.',
    409,
  );
  for (const image of r.images) {
    if (image.kind === 'upload') continue; // The job verifies its own attachments before approval.
    if (image.kind === 'canvas' || image.kind === 'sketch') {
      const [found] = selectedImages(item.plan, r.target, [
        { card: image.card, media: image.version, blob: image.blob },
      ]);
      requireThat(
        found && digest(store.image(r.project, found.blob)) === image.blob,
        'The selected Canvas image changed.',
        409,
      );
      continue;
    }
    const frame = item.plan.reviews
      .find((row) => row.id === r.reference?.review)
      ?.versions.find((v) => v.id === image.version);
    requireThat(frame, 'The selected image changed.', 409);
    store.image(r.project, frame.blob);
  }
  const hud = r.proposal.ops.some((op) => op.tool === 'caption')
    ? games.status(r.project, item.plan).hud
    : undefined;
  return { item, hud };
}

export function prepareProject(store, games, r, ops) {
  r.proposal = { ops, ids: [] };
  const { item, hud } = baseline(store, games, r);
  let result;
  try {
    result = proposeProject(
      item.plan,
      r.context.project,
      ops,
      () => {
        const id = randomUUID();
        r.proposal.ids.push(id);
        return id;
      },
      hud,
      r.created,
      r.agent,
    );
  } catch (e) {
    delete r.proposal;
    throw new StudioError(
      e instanceof Error && e.name === 'Error'
        ? e.message
        : 'This change exceeds a project limit or breaks a design link.',
      422,
    );
  }
  r.proposal.next = fingerprint(result.plan);
  r.proposal.changes = result.changes;
  const placement = result.changes.find((c) => c.kind === 'feature');
  const changedRoom =
    placement && result.plan.scenes.find((s) => s.room?.features.some((f) => f.id === placement.id));
  r.proposal.world =
    changedRoom?.id ?? (result.changes.some((c) => c.kind === 'scene') ? result.plan.start : null);
  r.proposal.playable = !!result.plan.start && !!r.proposal.world;
  const before = checkDesign(item.plan),
    after = checkDesign(result.plan);
  const modified = new Set(
    result.changes.filter((c) => c.action === 'edit' || c.action === 'calculate').map((c) => c.id),
  );
  const affected = new Set();
  for (const board of result.plan.boards)
    if (board.cards.some((c) => modified.has(c.reference))) affected.add(board.title);
  for (const scene of result.plan.scenes)
    if (scene.room?.features.some((f) => modified.has(f.object))) affected.add(scene.title);
  if (affected.size) r.proposal.shared = [...affected].slice(0, 18);
  const key = (i) => JSON.stringify([i.code, i.subject, i.other, i.detail]);
  const previous = new Set(before.issues.map(key));
  const added = after.issues.filter((i) => !previous.has(key(i)) && i.level !== 'note');
  if (added.length) {
    r.proposal.alerts = added.slice(0, 8).map((i) => ({
      code: i.code,
      level: i.level,
      title: after.index.byId.get(i.subject)?.title.slice(0, 160) || '',
    }));
    r.proposal.alertCount = added.length;
  }
  requireThat(Buffer.byteLength(JSON.stringify(r)) < 350000, 'Shorten the proposal and try again.', 413);
}
export function replayProposal(store, games, r) {
  const { item, hud } = baseline(store, games, r);
  let i = 0;
  const plan = proposeProject(
    item.plan,
    r.context.project,
    r.proposal.ops,
    () => r.proposal.ids[i++],
    hud,
    r.created,
    r.agent,
  ).plan;
  requireThat(
    i === r.proposal.ids.length && fingerprint(plan) === r.proposal.next,
    'The proposal changed. Review it again.',
    409,
  );
  return { item, plan };
}
export function updateProject(store, games, r, control, undo) {
  const file = join(control.dir, 'project-before.json');
  let plan, item;
  if (!undo) {
    ({ item, plan } = replayProposal(store, games, r));
    const journal = fields
      .filter((key) => JSON.stringify(plan[key]) !== JSON.stringify(item.plan[key]))
      .map((key) => ({ key, prior: item.plan[key], after: fingerprint(plan[key] ?? null) }));
    requireThat(journal.length, 'There are no updates to save.', 409);
    writeAtomic(file, JSON.stringify(journal));
    r.applied = fingerprint(journal);
  } else {
    item = store.get(r.project);
    const entries = JSON.parse(readFile(file, 7 * 1024 * 1024));
    requireThat(
      r.restoreRevision === item.revision && fingerprint(entries) === r.applied,
      'The project or restore record changed.',
      409,
    );
    plan = { ...item.plan };
    for (const { key, prior, after } of entries) {
      requireThat(
        fields.includes(key) && fingerprint(plan[key] ?? null) === after,
        'Newer edits affect this change. They have been kept.',
        409,
      );
      if (prior === undefined) delete plan[key];
      else plan[key] = prior;
    }
  }
  control.signal.throwIfAborted();
  const saved = store.save(r.project, item.revision, plan);
  Object.assign(r, {
    saveFrom: item.revision,
    lastRevision: saved.revision,
    status: undo ? 'restored' : 'updated',
    error: undefined,
  });
  control.emit(r.status, undo ? 'Project changes restored' : 'Project updated in one revision');
}
