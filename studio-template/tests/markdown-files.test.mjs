import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
  renameSync,
  linkSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createStore } from '../projects/store.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { syncMarkdown, publishMarkdown } from '../projects/markdown-files.mjs';
import { markdownPages, importPage } from '../projects/markdown-pages.mjs';
import { setHumanOnly } from '../projects/audience.mjs';
import { workshop } from '../projects/workshop.mjs';
import { setTag, assignTag } from '../projects/tags.mjs';

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'docs-example-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = createStore(dir);
  const plan = emptyPlan('On foot');
  const s = {
    id: id(),
    title: 'First encounter',
    text: '## Design\n\n- **Move**\n  - East\n\n1. Go\n2. Guard\n',
  };
  plan.sections.push(s);
  const item = store.make(plan),
    root = store.folder(item.id);
  const workspace = join(root, '.gamestudio'),
    bible = join(workspace, 'game-bible'),
    overview = join(bible, 'Overview & Core Loop.md');
  const current = () => store.get(item.id);
  const sync = (resolve) => syncMarkdown(store, item.id, { revision: current().revision, resolve });
  const save = (next) => store.save(item.id, current().revision, next);
  return { dir, store, root, item, s, workspace, bible, overview, current, sync, save };
}
const read = (path) => readFileSync(path, 'utf8');
test('Game Bible and Canvas are readable without Studio. A fresh export leaves existing guidance untouched', (t) => {
  const { root, item, workspace, overview, sync } = setup(t);
  assert.match(read(join(root, 'AGENTS.md')), /game-bible/);
  assert.equal(read(join(root, 'CLAUDE.md')), read(join(root, 'AGENTS.md')));
  assert.match(read(join(workspace, 'README.md')), /Overview%20%26%20Core%20Loop.md/);
  assert.match(read(overview), /## First encounter\n[\s\S]+- \*\*Move\*\*/);
  assert.match(read(join(workspace, 'canvas', 'Ideas.md')), /# Ideas/);
  writeFileSync(join(root, 'AGENTS.md'), 'External guide');
  const before = read(join(root, 'project.json'));
  assert.deepEqual(sync().conflicts, []);
  assert.equal(read(join(root, 'AGENTS.md')), 'External guide');
  assert.equal(read(join(root, 'project.json')), before);
  assert.equal(existsSync(join(root, 'previous.json')), false);
  const other = join(root, 'legacy');
  mkdirSync(other);
  writeFileSync(join(other, 'CLAUDE.md'), 'Do not change');
  publishMarkdown(other, item);
  assert.equal(read(join(other, 'CLAUDE.md')), 'Do not change');
  assert.ok(existsSync(join(other, 'AGENTS.md')));
});

test('automatic external edits and new pages retain IDs, tags, full Markdown and backups', (t) => {
  const { s, item, store, root, current, sync, bible, overview } = setup(t);
  writeFileSync(overview, read(overview).replace('East', 'West').replace('## First encounter', '## Landing'));
  const page = join(bible, 'Combat.md');
  writeFileSync(
    page,
    '# Combat\n<!-- studio:tags ["Core"] -->\n\n## Timing\nWindow 180 ms.\n\n## Code\n~~~txt\n## Not a heading\n~~~',
  );
  const result = sync();
  assert.deepEqual(result.conflicts, []);
  assert.equal(result.imported.length, 2);
  const next = current();
  assert.equal(next.plan.sections.length, 3);
  assert.equal(next.plan.sections[0].title, 'Landing');
  assert.equal(next.plan.sections[0].text, s.text.replace('East', 'West'));
  assert.equal(next.plan.sections[0].id, s.id);
  assert.equal(next.plan.sections[2].title, 'Code');
  assert.equal(next.plan.tagged[next.plan.documents[0].id][0], next.plan.tags[0].id);
  assert.equal(next.plan.tags[0].name, 'Core');
  assert.equal(store.get(item.id, true).revision, item.revision);
  assert.ok(!sync().item);
  assert.equal(current().revision, next.revision);
  assert.equal(read(join(root, 'project.json')).includes('Not a heading'), true);
  const moved = join(bible, 'Battle.md');
  renameSync(page, moved);
  assert.deepEqual(sync().conflicts, []);
  assert.equal(current().plan.documents.length, 1);
  assert.ok(!existsSync(page));
  const imported = store.copy(store.backup(item.id, current().plan));
  assert.deepEqual(imported.plan, current().plan);
  assert.ok(existsSync(join(store.folder(imported.id), '.gamestudio', 'game-bible', 'Combat.md')));
});

test('simultaneous edits keep both versions, old decisions fail and replacing a copy keeps recovery text', (t) => {
  const { save, current, sync, overview, root } = setup(t);
  writeFileSync(overview, read(overview).replace('East', 'File edit'));
  const p = current().plan;
  p.sections[0].text = 'Studio edit';
  save(p);
  const row = sync().conflicts[0];
  assert.ok(row.canUse && row.canRestore);
  assert.match(row.studio, /Studio edit/);
  assert.match(read(overview), /File edit/);
  writeFileSync(overview, read(overview).replace('File edit', 'Later text'));
  assert.throws(() => sync({ ticket: row.ticket, choice: 'studio' }), /changed/);
  const second = sync().conflicts[0];
  sync({ ticket: second.ticket, choice: 'file' });
  assert.match(current().plan.sections[0].text, /Later text/);
  writeFileSync(overview, 'bad document without IDs');
  const bad = sync().conflicts[0];
  assert.ok(!bad.canUse);
  sync({ ticket: bad.ticket, choice: 'studio' });
  assert.match(read(overview), /Later text/);
  const archive = join(root, 'work', 'markdown-recovery');
  assert.ok(readdirSync(archive).some((f) => read(join(archive, f)) === 'bad document without IDs'));
  unlinkSync(overview);
  const missing = sync().conflicts[0];
  assert.ok(!missing.canUse && missing.canRestore);
  assert.equal(existsSync(overview), false);
  sync({ ticket: missing.ticket, choice: 'studio' });
  assert.match(read(overview), /Later text/);
});

test('private records and derived copies stay out of the workspace. File metadata cannot target them', (t) => {
  const { save, current, sync, bible, overview, workspace, s } = setup(t);
  const tag = { id: id(), name: 'Private tag', color: '#aa1133' };
  let p = assignTag(setTag(current().plan, tag), [s.id], tag.id, true);
  p.boards[0].cards.push({
    id: id(),
    title: '',
    text: 'Private note',
    x: 0,
    y: 0,
    color: 'mint',
    image: null,
    reference: s.id,
  });
  save(p);
  const previous = read(overview);
  writeFileSync(overview, previous.replace('East', 'Shadow copy'));
  p = setHumanOnly(p, s.id, true);
  save(p);
  for (const path of [overview, join(workspace, 'README.md'), join(workspace, 'canvas', 'Ideas.md')]) {
    assert.doesNotMatch(read(path), /Private tag|Private note|First encounter|Shadow copy/);
  }
  writeFileSync(join(bible, 'Forged.md'), previous);
  assert.ok(sync().conflicts.length);
  assert.equal(current().plan.sections.length, 1);
  assert.equal(current().plan.sections[0].text, s.text);
  assert.equal(current().plan.tags[0].name, tag.name);
});

test('duplicate and reserved filenames are safe, and symlinks, hard links and traversal are rejected', (t) => {
  const { save, sync, current, bible, workspace, dir } = setup(t);
  const p = current().plan;
  p.documents = ['CON', '../out', 'Inner', 'inner', '日本語'].map((title) => ({
    id: id(),
    title,
    slug: id(),
  }));
  save(p);
  assert.equal(readdirSync(bible).length, 6);
  assert.equal(new Set(readdirSync(bible).map((n) => n.toLowerCase())).size, 6);
  assert.equal(existsSync(join(workspace, 'out.md')), false);
  const other = join(dir, 'private.txt'),
    link = join(bible, 'external.md');
  writeFileSync(other, 'Do not read');
  linkSync(other, link);
  assert.throws(() => sync(), /links/);
  unlinkSync(link);
  const state = join(workspace, '.state.json');
  const data = JSON.parse(read(state));
  data.pages[0].path = 'game-bible/../../private.txt';
  writeFileSync(state, JSON.stringify(data));
  assert.throws(() => sync());
  assert.equal(read(other), 'Do not read');
  renameSync(bible, join(workspace, 'before'));
  symlinkSync(dir, bible, process.platform === 'win32' ? 'junction' : 'dir');
  writeFileSync(state, JSON.stringify({ ...data, pages: [] }));
  assert.throws(() => sync(), /links/);
  assert.equal(read(other), 'Do not read');
});
test('exported workshop pages round trip without losing objects, properties or structured metadata', () => {
  const { plan } = workshop();
  const pages = markdownPages(plan, (d, folder) => folder + '/' + d.title + '.md');
  for (const [key, page] of pages) {
    if (!page.sections) continue;
    assert.deepEqual(
      planSchema.parse(importPage(plan, page.path, page.text, key).plan),
      planSchema.parse(plan),
    );
  }
});

test('independent edits in different sections of one page merge without losing either change', (t) => {
  const { overview, sync, save, current } = setup(t);
  const plan = current().plan;
  plan.sections.push({ id: id(), title: 'Combat', text: 'Keep the lantern lit.' });
  save(plan);
  writeFileSync(overview, read(overview).replace('East', 'West'));
  const studio = current().plan;
  studio.sections[1].text = 'Check the bridge.';
  save(studio);
  const result = sync();
  assert.deepEqual(result.conflicts, []);
  assert.match(current().plan.sections[0].text, /West/);
  assert.equal(current().plan.sections[1].text, 'Check the bridge.');
  assert.match(read(overview), /West[\s\S]*Check the bridge/);
  assert.equal(sync().item, undefined);
});

test('a blank Overview accepts ordinary headings. A malformed new file cannot delete a page', (t) => {
  const { store } = setup(t);
  const blank = store.create('Blank');
  const dir = join(store.folder(blank.id), '.gamestudio', 'game-bible');
  const page = join(dir, 'Overview & Core Loop.md');
  writeFileSync(page, read(page) + '\n## Player goal\nTry one lap.\n\n## Rules\nNo shortcuts.');
  writeFileSync(join(dir, 'Incomplete.md'), '');
  const result = syncMarkdown(store, blank.id, { revision: blank.revision });
  assert.equal(result.item.plan.sections.length, 2);
  assert.equal(result.item.plan.sections[1].title, 'Rules');
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].canUse, false);
  assert.equal(result.conflicts[0].canRestore, false);
});

test('automatic checks notice edits and files added after an idle period, without replaying an import', (t) => {
  const { current, item, store, bible, overview } = setup(t);
  const poll = () => syncMarkdown(store, item.id, { automatic: true, revision: current().revision });
  assert.deepEqual(poll().conflicts, []);
  assert.equal(poll().item, undefined);
  writeFileSync(overview, read(overview).replace('East', 'West'));
  assert.match(poll().item.plan.sections[0].text, /West/);
  assert.equal(poll().item, undefined);
  writeFileSync(join(bible, 'Trade.md'), '# Trade\n\n## Food\nBread.');
  assert.equal(poll().item.plan.documents[0].title, 'Trade');
  assert.equal(poll().item, undefined);
});
