import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { directory, readFile, digest, locked, writeAtomic, requireThat, StudioError } from './files.mjs';
import { id, hash, planSchema } from './model.mjs';
import { verifyMarkdownClean } from './markdown-files.mjs';
import { restoredPlan } from './version-diff.mjs';
import { mediaFromDisk, verifyMedia } from './archive-media.mjs';
import { planLimit } from './archive-limits.mjs';

const label = z.string().trim().min(1).max(100);
const entry = z.strictObject({
  id,
  label,
  revision: id,
  created: z.int().nonnegative(),
  digest: hash,
  automatic: z.boolean(),
});
export const versionCatalogue = z.strictObject({ project: id, versions: z.array(entry).max(500) });
const action = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list') }),
  z.strictObject({ action: z.literal('save'), label, revision: id }),
  z.strictObject({ action: z.literal('read'), id }),
  z.strictObject({ action: z.literal('delete'), id, digest: hash }),
  z.strictObject({
    action: z.literal('restore'),
    id,
    digest: hash,
    revision: id,
    keys: z.array(z.string().max(96)).min(1).max(5000).nullable(),
  }),
]);
const stale = 'This version changed. Open version history again.';

// A version holds a validated plan only. Existing content-addressed media
// remain in the project, independently of the current design and Undo stack.
export function projectVersions(store, project, input, games) {
  const req = action.parse(input);
  const root = store.folder(project);
  if (req.action === 'list' && !existsSync(join(root, 'work', 'versions', 'index.json')))
    return { versions: [] };
  const dir = directory(join(directory(join(root, 'work')), 'versions'));
  const index = join(dir, 'index.json');
  function list() {
    if (!existsSync(index)) return [];
    const record = versionCatalogue.parse(JSON.parse(readFile(index, 768 * 1024).toString('utf8')));
    requireThat(record.project === project, stale, 409);
    return record.versions;
  }
  const write = (versions) =>
    writeAtomic(index, JSON.stringify(versionCatalogue.parse({ project, versions })));
  const file = (key) => join(dir, id.parse(key) + '.json');
  function find() {
    const row = list().find((r) => r.id === req.id);
    requireThat(row && (!req.digest || req.digest === row.digest), stale, 409);
    return row;
  }
  function capture(item, name, automatic = false) {
    const previous = list();
    requireThat(previous.length < 500, 'Remove a saved version to make room for another.', 409);
    const text = JSON.stringify(item.plan);
    const row = {
      id: randomUUID(),
      label: name,
      revision: item.revision,
      created: Date.now(),
      digest: digest(text),
      automatic,
    };
    writeAtomic(file(row.id), text);
    const versions = [row, ...previous];
    write(versions);
    return versions;
  }
  if (req.action === 'list') return { versions: list() };
  if (req.action === 'delete')
    return locked(root, () => {
      const row = find();
      const versions = list().filter((r) => r.id !== row.id);
      write(versions);
      if (existsSync(file(row.id))) unlinkSync(file(row.id));
      return { versions };
    });
  function saved() {
    const item = store.get(project);
    requireThat(item.revision === req.revision, stale, 409);
    verifyMarkdownClean(root, item);
    return item;
  }
  if (req.action === 'save') return locked(root, () => ({ versions: capture(saved(), req.label) }));
  const row = find();
  const bytes = readFile(file(row.id), planLimit);
  requireThat(digest(bytes) === row.digest, stale, 409);
  const snapshot = planSchema.parse(JSON.parse(bytes.toString('utf8')));
  if (req.action === 'read') return { plan: snapshot };
  const current = saved();
  let plan;
  try {
    plan = restoredPlan(current.plan, snapshot, req.keys);
  } catch (e) {
    throw new StudioError(e.message, 409);
  }
  // Fail before the commit if historical assets are missing or damaged.
  games?.checkClaims(project, plan, snapshot);
  verifyMedia(plan, mediaFromDisk(root));
  const item = store.save(project, current.revision, plan, (commit) => {
    find();
    verifyMarkdownClean(root, current);
    capture(current, row.label, true);
    commit();
  });
  return { item, versions: list() };
}
