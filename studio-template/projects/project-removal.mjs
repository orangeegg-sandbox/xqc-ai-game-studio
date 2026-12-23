import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { digest, requireThat, StudioError } from './files.mjs';

const changed = 'Project files changed. Review the folder again before deleting.';
const unsafe = 'This folder contains links or another project. Remove it from the list to keep the files.';
const active = 'A project operation is in progress. Wait for it to finish before deleting.';

// A saved plan revision alone does not protect chat records, imported media
// or changes made in external editors while the confirmation is on screen.
function inventory(path) {
  const root = lstatSync(path, { bigint: true });
  requireThat(
    root.isDirectory() && !root.isSymbolicLink() && !relative(path, realpathSync.native(path)),
    unsafe,
    409,
  );
  const entries = [[String(root.dev), String(root.ino)]];
  let files = 0,
    bytes = 0;
  function visit(dir) {
    for (const name of readdirSync(dir).sort()) {
      requireThat(name !== '.writing' && !name.startsWith('.pending-'), active, 409);
      const child = join(dir, name);
      const stat = lstatSync(child, { bigint: true });
      requireThat(
        !stat.isSymbolicLink() &&
          (stat.isDirectory() || stat.isFile()) &&
          stat.dev === root.dev &&
          !/^(?:\.git|project\.godot|.+\.uproject)$/i.test(name) &&
          !(dir !== path && name.toLowerCase() === 'project.json'),
        unsafe,
        409,
      );
      entries.push([relative(path, child), String(stat.ino), String(stat.size), String(stat.mtimeNs)]);
      if (stat.isDirectory()) visit(child);
      else {
        files++;
        bytes += Number(stat.size);
      }
    }
  }
  visit(path);
  return { files, bytes, stamp: digest(JSON.stringify(entries)) };
}

export function reviewRemoval(store, project, revision) {
  const current = store.get(project);
  requireThat(current.revision === revision, changed, 409);
  const path = store.folder(project);
  return { project, revision, path, name: current.plan.name, ...inventory(path) };
}

export function removeFiles(store, review) {
  const current = reviewRemoval(store, review.project, review.revision);
  requireThat(
    current.path === review.path && current.name === review.name && current.stamp === review.stamp,
    changed,
    409,
  );
  // Detach the reviewed directory with one same-volume rename. A stale tab
  // can no longer write into it. Never erase a replacement at its old name.
  const source = current.path;
  const staged = join(dirname(source), '.studio-deleting-' + randomUUID());
  requireThat(!existsSync(staged) && dirname(staged) === dirname(source), changed, 409);
  try {
    renameSync(source, staged);
  } catch {
    throw new StudioError('Close files in use and try deleting the project again.', 409);
  }
  try {
    requireThat(inventory(staged).stamp === review.stamp, changed, 409);
    rmSync(staged, { recursive: true, force: false });
  } catch (error) {
    if (existsSync(staged) && !existsSync(source)) renameSync(staged, source);
    if (error instanceof StudioError) throw error;
    throw new StudioError('Deletion did not finish. Check the project folder before trying again.', 409);
  }
}
