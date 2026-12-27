import { lstatSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { digest, readFile, requireThat, StudioError } from './files.mjs';
import { validateMarkdownIdentity } from './markdown-files.mjs';
import { versionCatalogue } from './versions.mjs';
import { id } from './model.mjs';
import { agents } from './chat-models.mjs';

// Inspect only the explicitly selected tree. Never create missing folders,
// auto-sync pages, follow links, execute hooks or import connection settings.
const unsafe = 'Choose a complete Studio project folder without links or nested projects.';
const changed = 'The selected folder changed. Review it again.';
const decoder = new TextDecoder('utf-8', { fatal: true });

function inspect(root) {
  const entries = [];
  const device = lstatSync(root, { bigint: true }).dev;
  const files = new Set();
  function walk(path, depth) {
    requireThat(depth <= 32, unsafe, 409);
    for (const name of readdirSync(path).sort()) {
      requireThat(entries.length < 50000, 'This folder is too large to verify safely.', 413);
      const file = join(path, name);
      const stat = lstatSync(file, { bigint: true });
      requireThat(
        !stat.isSymbolicLink() &&
          stat.dev === device &&
          (stat.isDirectory() || (stat.isFile() && stat.nlink === 1n)),
        unsafe,
        409,
      );
      requireThat(
        !/^\.writing$|^\.pending-/i.test(name),
        'Another save is in progress. Retry after it finishes.',
        409,
      );
      requireThat(
        !(depth && name.toLowerCase() === 'project.json') && !/^(project\.godot|.+\.uproject)$/i.test(name),
        unsafe,
        409,
      );
      entries.push([
        relative(root, file),
        String(stat.ino),
        String(stat.size),
        String(stat.ctimeNs),
        String(stat.mtimeNs),
      ]);
      if (stat.isDirectory()) walk(file, depth + 1);
      else files.add(file);
    }
  }
  walk(root, 0);
  return { stamp: digest(JSON.stringify(entries)), files };
}

export function reviewExisting(locations, input, record, limit, verifyMedia) {
  try {
    const location = locations.existing(input);
    const root = location.path;
    const projectPath = join(root, 'project.json');
    const raw = readFile(projectPath, limit);
    const item = record.parse(JSON.parse(decoder.decode(raw)));
    locations.checkFree(item.id, location);
    const { stamp, files } = inspect(root);
    requireThat(files.has(projectPath), unsafe, 409);
    const previous = join(root, 'previous.json');
    if (files.has(previous)) {
      const prior = record.parse(JSON.parse(decoder.decode(readFile(previous, limit))));
      requireThat(prior.id === item.id, unsafe, 409);
    }
    verifyMedia(root, item.plan);
    validateMarkdownIdentity(root, item.id);
    let versions = 0;
    const work = join(root, 'work');
    const index = join(work, 'versions', 'index.json');
    if (files.has(index)) {
      const list = versionCatalogue.parse(JSON.parse(decoder.decode(readFile(index, 768 * 1024))));
      requireThat(
        list.project === item.id &&
          list.versions.every((v) => files.has(join(work, 'versions', v.id + '.json'))),
        unsafe,
        409,
      );
      versions = list.versions.length;
    }
    const threads = new Set();
    // Message contents are never interpreted as commands at attachment time.
    // History reconstructs read-only transcripts and skips unusable old rows.
    for (const file of files) {
      const [key, leaf, ...extra] = relative(work, file).split(/[\\/]/);
      if (leaf !== 'record.json' || extra.length || !id.safeParse(key).success) continue;
      try {
        const turn = JSON.parse(decoder.decode(readFile(file, 384000)));
        if (
          turn?.id === key &&
          turn.project === item.id &&
          agents.safeParse(turn.agent).success &&
          (!turn.thread || id.safeParse(turn.thread).success)
        )
          threads.add(turn.thread ?? item.id);
      } catch {}
    }
    requireThat(digest(readFile(projectPath, limit)) === digest(raw), changed, 409);
    const summary = {
      id: item.id,
      revision: item.revision,
      name: item.plan.name,
      path: root,
      sections: item.plan.sections.length,
      boards: item.plan.boards.length,
      chats: threads.size,
      versions,
    };
    return { location, summary, stamp: digest(JSON.stringify([location, stamp, digest(raw)])) };
  } catch (e) {
    if (e instanceof StudioError) throw e;
    throw new StudioError(unsafe, 422);
  }
}
