import assert from 'node:assert/strict';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { agentPlan } from '../projects/audience.mjs';

await fixture(async ({ page, root, url, click, button, save, shot }) => {
  page.setDefaultTimeout(11000);
  const store = createStore(root);
  const project = store.create('Meadow Crossing');
  const chapter = {
    id: crypto.randomUUID(),
    title: 'Routes',
    text: 'Draft [[Lighting|night colours]] here.',
  };
  store.save(project.id, project.revision, { ...project.plan, sections: [chapter] });
  const current = () => store.get(project.id).plan;
  const nav = page.getByRole('navigation', { name: 'Vault documents' });
  const menu = page.getByRole('menu');
  const option = (name) => menu.getByRole('menuitem', { name, exact: true });
  const dialog = page.getByRole('dialog');
  const article = page.locator('article[data-bible]');
  const header = page.locator('header.studio-top');
  const press = (key) => page.keyboard.press(key);
  const create = async (title) => {
    await page.getByTitle('Create a new Game Bible document').click();
    const input = page.getByLabel('Document name');
    await input.fill(title);
    await input.press('Enter');
    await page.locator('article').getByRole('heading', { name: title, level: 1 }).waitFor();
  };
  const remove = async () => {
    await option('Delete document').click();
    await dialog.waitFor();
  };
  const app = url + '?notour=1&project=' + project.id;
  await page.goto(app + '&tab=bible');
  await nav.waitFor();
  await button('Overview & Core Loop', nav).press('Shift+F10');
  await option('Open to the right').waitFor();
  assert.equal(await option('Delete document').count(), 0);
  assert.equal(await option('Move document').count(), 0);
  await press('Escape');
  await create('Village routes');
  await page.getByLabel('Design requirements and acceptance criteria').fill('Travel by boat.');
  await create('Lighting');
  await page.getByLabel('Design requirements and acceptance criteria').fill('Follow the lantern.');
  await click('Add Section');
  await article.locator('.ProseMirror').last().fill('Dawn at the dock.');
  await save();
  const before = current();
  const lighting = before.documents[1];
  assert.equal(before.sections.filter((s) => s.document === lighting.id).length, 2);
  await button('Lighting', nav).click({ button: 'right' });
  await menu.waitFor();
  await shot('bible-document-menu');
  await remove();
  assert.match(await dialog.innerText(), /Sections in this document · 2/);
  assert.match(await dialog.innerText(), /wiki links/);
  await shot('bible-document-confirm');
  await click('Cancel', dialog);
  assert.deepEqual(current(), before);

  await button('Lighting', nav).press('Shift+F10');
  await option('Open document').waitFor();
  await press('ArrowDown');
  assert.ok(await option('Open to the right').evaluate((e) => e === document.activeElement));
  await press('ArrowDown');
  assert.ok(await option('Open below').evaluate((e) => e === document.activeElement));
  await press('ArrowDown');
  assert.ok(await option('Link reference').evaluate((e) => e === document.activeElement));
  await press('ArrowDown');
  assert.ok(await option('Move document').evaluate((e) => e === document.activeElement));
  await press('ArrowDown');
  assert.ok(await option('Delete document').evaluate((e) => e === document.activeElement));
  await press('Enter');
  await dialog.waitFor();
  await press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.deepEqual(current(), before);
  await button('Lighting', nav).hover();
  await click('Document actions · Lighting', nav);
  await remove();
  await click('Delete document', dialog);
  await button('Lighting', nav).waitFor({ state: 'detached' });
  await article.getByRole('heading', { level: 1, name: 'Overview & Core Loop' }).waitFor();
  await save();
  assert.deepEqual(current().documents, before.documents.slice(0, 1));
  assert.deepEqual(current().sections, before.sections.slice(0, 2));
  assert.equal(new URL(page.url()).searchParams.get('section'), chapter.id);
  await press('Control+z');
  await save();
  assert.deepEqual(current(), before);
  await press('Control+Shift+z');
  await save();
  assert.equal(current().documents.length, 1);
  await page.reload();
  await nav.waitFor();
  assert.equal(await button('Lighting', nav).count(), 0);

  // Delete an inactive document from its map node. Keeping its sections is
  // optional here. The editor remains on the current document.
  await create('Keep my notes');
  await page.getByLabel('Design requirements and acceptance criteria').fill('Show the valley first.');
  await save();
  const notes = current().sections.at(-1);
  await click('Village routes', nav);
  await page.getByRole('tab', { name: 'Map', exact: true }).click();
  await page
    .getByLabel('Visual Concept Map')
    .getByRole('button', { name: /Keep my notes/ })
    .click({ button: 'right' });
  await remove();
  await dialog.getByRole('checkbox').check();
  await click('Move sections and delete document', dialog);
  await save();
  assert.ok(!current().sections.find((s) => s.id === notes.id).document);
  assert.equal(current().sections.find((s) => s.id === notes.id).text, notes.text);
  await page.getByRole('tab', { name: 'Doc', exact: true }).click();
  await article.getByRole('heading', { level: 1, name: 'Village routes' }).waitFor();
  await click('Back', article);
  await article.getByRole('heading', { level: 1, name: 'Overview & Core Loop' }).waitFor();

  // Linked private sections keep their IDs and their visibility policy.
  await click('Village routes', nav);
  await click('Human only · Document', article);
  await click('Link a board', article);
  await dialog.getByRole('checkbox', { name: 'Ideas' }).check();
  await click('Save links', dialog);
  await save();
  const linked = current();
  const route = linked.sections[1].id;
  await page.goto(app + '&tab=canvas&section=' + route);
  const dock = page.locator('.bible-dock');
  await dock.waitFor();
  await click('Index', dock);
  await button('Village routes', dock).hover();
  await button('Document actions · Village routes', dock).last().click();
  await remove();
  assert.match(await dialog.innerText(), /in use/);
  assert.equal(await dialog.getByRole('checkbox').count(), 0);
  await click('Cancel', dialog);
  await button('Village routes', dock).click({ button: 'right' });
  await remove();
  await click('Move sections and delete document', dialog);
  await save();
  const moved = current();
  assert.deepEqual(moved.boards, linked.boards);
  assert.equal(moved.documents.length, 0);
  assert.deepEqual(moved.humanOnly, [route]);
  assert.equal(moved.sections[1].text, linked.sections[1].text);
  assert.equal(moved.sections[1].document, undefined);
  assert.ok(!agentPlan(moved).sections.some((s) => s.id === route));
  await press('Control+z');
  await save();
  assert.deepEqual(current(), linked);
  await click('Full Page ↗', dock);
  await click('Settings', header);
  await click('Dark', dialog);
  await page.getByLabel('Interface language').selectOption('zh-Hant');
  await click('完成', dialog);
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.locator('.bn-tree .bn-page').filter({ hasText: 'Village routes' }).hover();
  await click('文件操作 · Village routes');
  await option('刪除文件').click();
  await dialog.waitFor();
  await shot('bible-document-linked');
  await click('移動段落並刪除文件', dialog);
  await page.locator('.sf-save').filter({ hasText: '已儲存' }).waitFor();
  assert.deepEqual(current(), moved);
  await page.reload();
  await page.locator('article[data-bible]').waitFor();
  assert.equal(current().documents.length, 0);
  await click('設定', header);
  await dialog.getByLabel('介面語言', { exact:true }).selectOption('en');
  await click('Done', dialog);
  await page.setViewportSize({ width: 1440, height: 900 });
  await create('Unused page');
  page.once('dialog', (d) => d.accept());
  await click('Delete section', article);
  await save();
  assert.equal(current().sections.length, moved.sections.length);
  await button('Unused page', nav).hover();
  await click('Document actions · Unused page', nav);
  await remove();
  assert.equal(await dialog.getByRole('checkbox').count(), 0);
  await click('Delete document', dialog);
  await save();
  assert.deepEqual(current(), moved);
  await page.goto(url + '?notour=1&tab=bible');
  await create('Temporary draft');
  await button('Temporary draft', nav).click({ button: 'right' });
  await remove();
  await click('Delete document', dialog);
  await button('Temporary draft', nav).waitFor({ state: 'detached' });
  assert.deepEqual(current(), moved);
  console.log(
    'Verified document removal in the editor, map and dock, keyboard access, cancellation, undo and redo, preserved links and privacy, bilingual controls and reload.',
  );
});
