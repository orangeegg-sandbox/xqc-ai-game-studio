import { selectedImages } from './board-data.mjs';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { digest, readFile, writeAtomic, requireThat, StudioError } from './files.mjs';
import { checkDesign } from './intelligence.mjs';
import { proposeProject } from './project-tools.mjs';
import { overviewFields } from './project-context.mjs';
import { localMedia } from './local-media.mjs';
import { mergePlans } from './shared-plan.mjs';
import { confirmedRules, designConflicts, ruleConflicts } from './standards.mjs';

const fingerprint = (p) => digest(JSON.stringify(p));
const fields = [
  ...overviewFields,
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
  'creative',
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

export function prepareProject(store, games, record, ops, initial, currentRevision = record.revision) {
  // A failed turn is still persisted and streamed. Build the proposal off
  // the live record until the revision, changes and size have all passed.
  const r = { ...record, proposal: { ops, ids: [] } };
  const concurrent = currentRevision !== record.revision;
  const changed = 'The project changed. Review a new proposal.';
  if (concurrent) {
    // Never reinterpret a removal or an engine operation on a newer snapshot.
    requireThat(
      initial &&
        fingerprint(initial) === record.planContent &&
        !ops.some((op) => ['remove', 'caption', 'editMedia'].includes(op.tool)),
      changed,
      409,
    );
    r.revision = currentRevision;
    r.planContent = fingerprint(store.get(r.project).plan);
  }
  const { item, hud } = baseline(store, games, r);
  let result;
  try {
    result = proposeProject(
      concurrent ? initial : item.plan,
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
      localMedia(store, r),
    );
    if (concurrent) {
      // An independent edit must have the same effect under both the shared
      // editor's three-way merge and a fresh replay of the original tools.
      const merged = mergePlans(initial, result.plan, item.plan);
      requireThat(merged.valid && !merged.conflicts.length, changed, 409);
      let i = 0;
      const replay = proposeProject(
        item.plan,
        r.context.project,
        ops,
        () => r.proposal.ids[i++],
        hud,
        r.created,
        r.agent,
        localMedia(store, r),
      );
      requireThat(
        i === r.proposal.ids.length &&
          isDeepStrictEqual(merged.plan, replay.plan) &&
          isDeepStrictEqual(result.changes, replay.changes),
        changed,
        409,
      );
      result = replay;
    }
  } catch (e) {
    if (e instanceof StudioError) throw e;
    throw new StudioError(
      e instanceof Error && e.name === 'Error'
        ? e.message
        : 'This change exceeds a project limit or breaks a design link.',
      422,
    );
  }
  r.proposal.next = fingerprint(result.plan);
  r.proposal.changes = result.changes;
  const rules = confirmedRules(item.plan);
  if (rules.length) {
    const changed = new Set(result.changes.map((c) => c.id));
    requireThat(
      !rules.some((rule) => changed.has(rule.section)),
      'Use Skills & rules to revise a confirmed project rule.',
      409,
    );
    const key = (c) => JSON.stringify([c.subject, c.id, c.requested]);
    const before = new Set(designConflicts(item.plan, rules, changed).map(key));
    const conflicts = designConflicts(result.plan, rules, changed).filter((c) => !before.has(key(c)));
    for (const op of ops) {
      if (op.tool !== 'editMedia' || !['resize', 'crop'].includes(op.change.kind)) continue;
      const asset = result.plan.assets?.find((a) => a.id === op.asset);
      if (!asset) continue;
      for (const { rule, requested } of ruleConflicts(
        rules,
        op.change.height + ' px',
        asset.kind + ' ' + asset.name,
      ))
        conflicts.push({ subject: asset.id, id: rule.id, key: rule.key, expected: rule.value, requested });
    }
    const unapproved = conflicts.filter(
      (c) =>
        !r.context.guidance?.rules.some(
          (v) =>
            v.id === c.id &&
            v.exception?.some(
              (n) => n.toLowerCase().replaceAll(' ', '') === c.requested.toLowerCase().replaceAll(' ', ''),
            ),
        ),
    );
    if (unapproved.length) r.proposal.conflicts = unapproved.slice(0, 16);
  }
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
  const added = after.issues.filter(
    (i) =>
      !previous.has(key(i)) &&
      i.level !== 'note' &&
      !(
        i.code === 'projectRule' &&
        r.proposal.conflicts?.some((c) => c.id === i.other && c.subject === i.subject)
      ),
  );
  if (added.length) {
    r.proposal.alerts = added.slice(0, 8).map((i) => ({
      code: i.code,
      level: i.level,
      title: after.index.byId.get(i.subject)?.title.slice(0, 160) || '',
    }));
    r.proposal.alertCount = added.length;
  }
  requireThat(Buffer.byteLength(JSON.stringify(r)) < 350000, 'Shorten the proposal and try again.', 413);
  if (concurrent) {
    record.startedRevision = record.revision;
    record.revision = r.revision;
    record.planContent = r.planContent;
  }
  record.proposal = r.proposal;
}
export function replayProposal(store, games, r, saveMedia = false) {
  const { item, hud } = baseline(store, games, r);
  let i = 0;
  const media = localMedia(store, r);
  const plan = proposeProject(
    item.plan,
    r.context.project,
    r.proposal.ops,
    () => r.proposal.ids[i++],
    hud,
    r.created,
    r.agent,
    media,
  ).plan;
  requireThat(
    i === r.proposal.ids.length && fingerprint(plan) === r.proposal.next,
    'The proposal changed. Review it again.',
    409,
  );
  if (saveMedia) media.save();
  return { item, plan };
}
export function updateProject(store, games, r, control, undo) {
  const file = join(control.dir, 'project-before.json');
  let plan, item;
  if (!undo) {
    ({ item, plan } = replayProposal(store, games, r, true));
    // Only copy the exact reviewed attachment if the resulting plan uses it.
    // The provider cannot supply a disk path, a blob identifier or binary data.
    for (const [i, file] of (r.context.files ?? []).entries()) {
      if (
        file.kind !== 'image' ||
        !plan.assets?.some((a) => a.reference === file.blob || a.versions.some((v) => v.blob === file.blob))
      )
        continue;
      const data = readFile(join(control.dir, 'attachment-' + i), 8 * 1024 * 1024);
      requireThat(
        data.length === file.size && digest(data) === file.blob,
        'The message attachment changed.',
        409,
      );
      store.putImage(r.project, data);
    }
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
