// Reproducible workflow example. This script creates an independent Studio
// backup and an engine-specific tree in a NEW directory. It never connects
// to a saved project or calls a model.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { zipSync, unzipSync } from 'fflate';
import { makeFixture } from './engine-fixture.mjs';
import { digest } from '../projects/files.mjs';
import { briefText, implementationRows } from '../projects/brief.mjs';
import { sources } from '../projects/project-context.mjs';

const output = process.argv[2] && resolve(process.argv[2]);
if (!output || existsSync(output) || existsSync(output + '.zip'))
  throw Error('Supply a new example folder. Existing folders and archives are kept.');
const root = mkdtempSync(join(tmpdir(), 'studio-temple-'));
try {
  const { item, store, build, scene } = await makeFixture(root, { extended: true });
  const outputFiles = new Map();
  const put = (name, bytes) => outputFiles.set(name, Buffer.from(bytes));
  const plan = item.plan;
  put('Hotaru-Temple.studio.json', JSON.stringify(store.backup(item.id, plan)));
  const related = plan.storyboard.find((row) => row.scene === scene.id);
  const selected = sources(plan).filter((r) => [related.section, plan.assets.at(-1).id].includes(r.id));
  put(
    'Implementation.md',
    briefText({
      purpose: 'implementation',
      language: 'en',
      goal: 'Use the linked assets to block out a temple scene in a copy of the game. Keep the earlier journey intact.',
      criteria: plan.tasks[0].criteria,
      selected: implementationRows(plan, selected, plan.delivery),
      passage: '',
      engine: plan.delivery,
    }),
  );
  for (const kind of ['three', 'godot', 'unity', 'unreal', 'custom']) {
    const archive = unzipSync(await build(kind, ['three', 'godot', 'unity', 'unreal'].includes(kind)));
    for (const [path, bytes] of Object.entries(archive)) put(kind + '/' + path, bytes);
  }
  put('README.md', readFileSync(new URL('../engines/temple-study.md', import.meta.url)));
  const zip = zipSync(
    Object.fromEntries([...outputFiles].map(([p, bytes]) => ['HotaruTempleStudy/' + p, bytes])),
    { level: 6, mtime: new Date(2026, 11, 22) },
  );
  mkdirSync(output);
  for (const [name, bytes] of outputFiles) {
    const parts = name.split('/');
    if (parts.some((p) => p === '..' || p === '.' || !p || /[\\:]/.test(p)))
      throw Error('Invalid example path.');
    const file = parts.pop();
    const folder = join(output, ...parts);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, file), bytes, { flag: 'wx' });
  }
  writeFileSync(output + '.zip', zip, { flag: 'wx' });
  console.log(JSON.stringify({ files: outputFiles.size, bytes: zip.length, sha256: digest(zip) }));
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
