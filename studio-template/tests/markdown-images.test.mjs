import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { imagesOf } from '../projects/model.mjs';
import { readBibleImage, sectionImages, writeBibleImage } from '../projects/markdown-images.mjs';
import { syncMarkdown } from '../projects/markdown-files.mjs';
import { agentPlan, visibility } from '../projects/audience.mjs';
import { artGuide } from '../projects/art-direction.mjs';
import { canvasImages } from '../projects/board-data.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { proposeProject } from '../projects/project-tools.mjs';

const key = '5'.repeat(64);
const png = readFileSync('public/harbour-target.png');

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-bible-image-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const item = store.create('Lantern Harbour');
  const { blob } = store.putImage(item.id, png);
  const raw = writeBibleImage({ blob, name: 'Harbour', width: 480, align: 'center' });
  const folder = store.folder(item.id);
  const file = join(folder, '.gamestudio', 'game-bible', 'Overview & Core Loop.md');
  const current = () => store.get(item.id);
  const save = (plan) => store.save(item.id, current().revision, plan);
  const sync = () => syncMarkdown(store, item.id, { revision: current().revision });
  const read = () => readFileSync(file, 'utf8');
  const plan = item.plan;
  const section = { id: id(), title: 'Landing', text: 'Approach\n\n' + raw };
  plan.sections.push(section);
  return { root, store, plan, item, blob, raw, folder, file, section, read, current, save, sync };
}

test('portable Markdown keeps escaped alt text, optional pixel sizes and alignment', () => {
  const name = 'Night [harbour] \\ 海港 | v2';
  const image = { blob: key, name, width: 480, height: 270, align: 'right' };
  const text = writeBibleImage(image);
  assert.equal(
    text,
    '![Night \\[harbour\\] \\\\ 海港 \\| v2](../../media/' + key + '.png "width=480 height=270 align=right")',
  );
  assert.deepEqual(readBibleImage(text), image);
  assert.deepEqual(sectionImages({ text: '- **Plan** ' + text }), [image]);
  assert.equal(
    writeBibleImage({ blob: key, name: '  A\nB', width: -1, height: 4097, align: 'bad' }),
    '![  A B](../../media/' + key + '.png)',
  );
  assert.equal(
    readBibleImage('![a](../../media/' + key + '.png "width=0 height=65535 align=bad")').width,
    undefined,
  );
  assert.throws(() => writeBibleImage({ blob: '../bad', name }), /Invalid image/);
});

test('do not follow external paths, examples, HTML, data or unrelated legacy Markdown', () => {
  const good = writeBibleImage({ name: 'Quay', blob: key });
  const sources = [
    '![Remote](https://example.invalid/photo.png)',
    '![External](file:///photos/a.png)',
    '![Data](data:image/png;base64,notapicture)',
    good.replace('media/', 'media/../'),
    good.replace('.png', '.png?large'),
    good.replace('../', ''),
    good.replace(key, key.slice(1)),
    good.replace('!', ''),
    '\\' + good,
    '\x60' + good + '\x60',
    '~~~md\n' + good + '\n~~~',
    '    ' + good,
    '<img src="../../media/' + key + '.png">',
  ];
  for (const text of sources) assert.deepEqual(sectionImages({ text }), [], text);
  assert.deepEqual(sectionImages({ rich: true, text: good }), []);
});

test('saved pictures travel once in a portable backup and remain available for undo', (t) => {
  const { store, item, plan, section, blob, raw, folder, read, save } = setup(t);
  section.text += '\n\n' + raw;
  save(plan);
  assert.equal(read().split(raw).length, 3);
  assert.doesNotMatch(read(), /studio:reference|data:image|blob:/);
  const archive = store.backup(item.id, plan);
  assert.deepEqual(Object.keys(archive.images), [blob]);
  const copy = store.copy(archive);
  assert.deepEqual(store.image(copy.id, blob), png);
  assert.equal(copy.plan.sections[0].text, section.text);
  assert.throws(() => store.copy({ ...archive, images: {} }), /Unexpected set of images/);
  const without = { ...plan, sections: [{ ...section, text: 'Removed' }] };
  save(without);
  assert.deepEqual(store.backup(item.id, without).images, {});
  assert.deepEqual(readdirSync(join(folder, 'media')), [blob + '.png']);
  save(plan);
  assert.ok(read().includes(raw));
  section.media = [{ name: 'Old attachment', id: id(), blob, size: 'PNG' }];
  save(plan);
  assert.match(read(), /studio:reference -->\n\[Old attachment\]/);
  assert.equal(imagesOf(plan).size, 1);
});

test('Markdown sync imports layout edits and keeps incompatible paths out of the project', (t) => {
  const { plan, file, read, save, current, sync, blob } = setup(t);
  save(plan);
  const updated = read().replace('width=480 align=center', 'height=240 align=right');
  writeFileSync(file, updated);
  assert.equal(sync().imported.length, 1);
  const before = current();
  assert.equal(sectionImages(before.plan.sections[0])[0].height, 240);
  assert.equal(read(), updated);
  const missing = updated.replace(blob, key);
  writeFileSync(file, missing);
  const conflict = sync().conflicts[0];
  assert.equal(conflict.canUse, false);
  assert.match(conflict.reason, /shared project image/);
  assert.equal(read(), missing);
  assert.deepEqual(current(), before);
});

test('a project proposal may reuse a reviewed picture but cannot invent a local image reference', (t) => {
  const { plan, section, raw, blob } = setup(t);
  const scope = projectContext(plan, 'Landing', { kind: 'section', id: section.id });
  const write = (text) =>
    proposeProject(plan, scope, [{ tool: 'writeSection', document: 'overview', title: 'Art', text }]);
  assert.equal(write(raw).plan.sections.at(-1).text, raw);
  assert.throws(() => write(raw.replace(blob, key)), /reviewed Game Bible section/);
  assert.throws(
    () => proposeProject(plan, scope, [{ tool: 'remove', subject: section.id }]),
    /links or media/,
  );
});

test('a shared Game Bible image respects Human only across files, Canvas, design context and backups', (t) => {
  const { store, item, plan, section, raw, blob, read, file, current, save, sync } = setup(t);
  const board = plan.boards[0];
  const card = {
    id: id(),
    title: 'Quay',
    text: '',
    x: 0,
    y: 0,
    image: null,
    reference: section.id,
    color: 'ink',
  };
  const target = { kind: 'cards', id: board.id, cards: [card.id] };
  board.cards.push(card);
  plan.artDirection = section.id;
  plan.sections.push({ id: id(), title: 'Lights', text: 'Amber' });
  save(plan);
  assert.equal(artGuide(plan).blob, blob);
  assert.equal(canvasImages(plan, target)[0].blob, blob);
  const scope = projectContext(plan, 'Landing', { kind: 'section', id: section.id });
  assert.equal(scope.rows.find((r) => r.id === section.id).media, 1);
  const hidden = { id: id(), title: 'Private notes', text: raw };
  plan.sections.push(hidden);
  plan.humanOnly = [hidden.id];
  save(plan);
  assert.ok(visibility(plan).media.has(blob));
  assert.equal(artGuide(plan).blob, undefined);
  assert.deepEqual(canvasImages(plan, target), []);
  assert.ok(!JSON.stringify(agentPlan(plan)).includes(blob));
  assert.ok(!read().includes(blob));
  assert.ok(!read().includes('Private notes'));
  assert.equal(Object.keys(store.backup(item.id, plan).images).length, 1);
  writeFileSync(file, read().replace('Amber', 'Blue'));
  assert.deepEqual(sync().conflicts, []);
  assert.ok(current().plan.sections[0].text.includes(raw));
  assert.equal(current().plan.sections[1].text, 'Blue');
  writeFileSync(file, read().replace('Blue', raw));
  assert.equal(sync().conflicts[0].canUse, false);
  assert.equal(current().plan.sections[1].text, 'Blue');
});
