import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';

const agent = {
  id: 'test',
  available: () => false,
  run() {
    throw Error('No model should be invoked.');
  },
};
await fixture(
  async ({ root, page, click, button, save, shot }) => {
    page.setDefaultTimeout(8500);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    const posts = [];
    page.on('request', (r) => {
      if (r.method() === 'POST') posts.push(new URL(r.url()).pathname);
    });
    await click('My projects');
    await click('New project');
    await page.getByLabel('Project name').fill('My game · 畫布');
    await click('Create project');
    await button('Overview').waitFor();
    const project = new URL(page.url()).searchParams.get('project');
    const current = () => JSON.parse(readFileSync(join(root, 'projects', project, 'project.json'), 'utf8'));
    const doc = page.locator('article[data-bible="edit"]');
    const canvasTag = page.locator('.from-board .reference-tag');
    const sectionTag = page.locator('.from-section .reference-tag');
    const active = page.locator('article section[data-current=true]');
    const dialog = page.getByRole('dialog');
    const title = page.getByLabel('Section title', { exact: true });
    const notes = page.getByLabel('Design requirements and acceptance criteria', { exact: true });

    await click('Link to Game Bible');
    await click('New linked section');
    await page.getByLabel('Section name').fill('Arrival');
    await click('Create and link');
    await doc.waitFor();
    await title.fill('Arrival · 入場');
    await notes.fill('Full view of the lantern. 保留茶屋。');
    await notes.press('Control+a');
    await click('Bold');
    await save();
    assert.equal(current().plan.sections[0].text, '**Full view of the lantern. 保留茶屋。**');
    assert.equal(await notes.locator('strong').innerText(), 'Full view of the lantern. 保留茶屋。');
    const a = current().plan.sections[0].id;
    assert.deepEqual(current().plan.boards[0].sections, [a]);
    assert.equal(await active.getAttribute('id'), a);
    await click('Preview');
    await page.getByRole('heading', { name: 'Arrival · 入場' }).waitFor();
    await click('Edit Document');
    await doc.waitFor();
    await sectionTag.click();
    await canvasTag.filter({ hasText: 'Arrival · 入場' }).waitFor();
    await page.getByTitle('Rename board').click();
    await page.getByLabel('Board name', { exact: true }).fill('Mountain inn');
    await page.getByLabel('Board name', { exact: true }).press('Enter');
    await click('Add Idea Card');
    await page.getByLabel('Card name').fill('Open');
    await save();
    await page.reload();
    await canvasTag.click();
    await page.locator('.bible-dock').waitFor();
    assert.equal(await active.getAttribute('id'), a);
    await sectionTag.filter({ hasText: 'Mountain inn' }).waitFor();
    await page.waitForURL(
      (url) =>
        url.searchParams.get('section') === a &&
        url.searchParams.get('board') === current().plan.boards[0].id,
    );
    await page.reload();
    await page.locator('.bible-dock').waitFor();
    await sectionTag.filter({ hasText: 'Mountain inn' }).waitFor();
    await page
      .locator('.bible-dock article b, .bible-dock article strong')
      .filter({ hasText: 'Full view of the lantern' })
      .waitFor();
    assert.equal(await page.locator('header.studio-top nav [aria-pressed=true]').count(), 1);
    await click('Full Page ↗');
    await doc.waitFor();
    await page.getByTitle('Create a new Game Bible document').click();
    await page.getByLabel('Document name').fill('Lighting');
    await page.getByLabel('Document name').press('Enter');
    await doc.getByRole('heading', { name: 'Lighting' }).waitFor();
    await title.fill('Lighting · 燈光');
    await notes.fill('Warm windows');
    await save();
    const second = current().plan.sections[1].id;
    await click('Link a board');
    await page.getByRole('checkbox', { name: 'Mountain inn' }).check();
    await click('Save links');
    await save();
    assert.deepEqual(current().plan.boards[0].sections, [a, second]);
    await sectionTag.click();
    await click('Manage section links');
    await dialog.getByRole('button', { name: /Open section · Lighting/ }).click();
    await page.locator('.bible-dock').waitFor();
    await page.locator('[data-current=true]').filter({ hasText: 'Warm windows' }).waitFor();
    await canvasTag.click();
    await active.filter({ hasText: 'Full view of the lantern' }).waitFor();
    await click('Game Bible');
    await doc.waitFor();
    await page.getByRole('button', { name: 'Lighting', exact: true }).click();
    await active.filter({ hasText: 'Warm windows' }).waitFor();
    await click('Manage board links');
    await click('New linked board');
    await page.getByLabel('Board name', { exact: true }).fill('Window values');
    await click('Create and link');
    await page.getByTitle('Rename board').filter({ hasText: 'Window values' }).waitFor();
    await save();
    const b = current().plan.boards[1];
    assert.deepEqual(b.sections, [second]);
    await page.reload();
    await canvasTag.filter({ hasText: 'Lighting · 燈光' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('board'), b.id);
    await click('Manage section links');
    await page.getByRole('checkbox', { name: /Lighting · 燈光/ }).uncheck();
    await click('Save links');
    await save();
    assert.deepEqual(current().plan.boards[1].sections, []);
    await page.keyboard.press('Control+z');
    await save();
    assert.deepEqual(current().plan.boards[1].sections, [second]);
    await canvasTag.click();
    await click('Game Bible');
    await doc.waitFor();
    await active.filter({ hasText: 'Warm windows' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('section'), second);
    await page.reload();
    await active.filter({ hasText: 'Warm windows' }).waitFor();
    await save();
    const saved = current();
    await click('Settings');
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await dialog.getByRole('heading', { name: 'Studio 設定' }).waitFor();
    await click('深色');
    await click('完成');
    await button('畫布').waitFor();
    await page.getByLabel('設計要求和驗收條件').filter({ hasText: 'Warm windows' }).waitFor();
    await shot('bible-check-zh');
    await page.reload();
    await button('設定').waitFor();
    await button('畫布').waitFor();
    await button('素材').waitFor();
    await button('企劃分析',page.locator('header.studio-top')).waitFor();
    assert.equal(await page.locator('html').evaluate((el) => el.classList.contains('studio-dark')), true);
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-Hant');
    await click('設定');
    await page.getByLabel('介面語言').selectOption('en');
    await click('Light');
    await click('Done');
    await click('Studio chat');
    await page.getByLabel('Chat message').fill('Draft · 保留這句');
    await click('Review message');
    const check = dialog.getByRole('checkbox', { name: 'Include design summary', exact: true });
    const help = button('About this option · Include design summary');
    const tip = dialog.getByRole('tooltip');
    assert.equal(await dialog.locator('.sf-info').count(), 0);
    assert.doesNotMatch(await dialog.innerText(), /allowance|credits|額度/i);
    await help.hover();
    await tip.waitFor();
    await page.keyboard.press('Escape');
    await tip.waitFor({ state: 'hidden' });
    await check.focus();
    await page.keyboard.press('?');
    await tip.waitFor();
    await page.keyboard.press('Escape');
    await tip.waitFor({ state: 'hidden' });
    assert.equal(await check.isChecked(), false);
    await help.click();
    await tip.waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await dialog.isVisible(), true);
    await click('Done');
    assert.equal(await page.getByLabel('Chat message').textContent(), 'Draft · 保留這句');
    await click('Close chat');
    await page.waitForTimeout(400);
    assert.deepEqual(current(), saved);
    assert.ok(!posts.some((path) => path.includes('/agent') || path.includes('/characters/art')));
    page.once('dialog', (d) => d.accept());
    await click('Delete section');
    await save();
    const after = current().plan;
    assert.deepEqual(
      after.boards.map((b) => b.sections),
      [[a], []],
    );
    assert.equal(after.sections.length, 1);
    await page.keyboard.press('Control+z');
    await save();
    assert.deepEqual(current().plan, saved.plan);
    console.log(
      'Verified both link directions, creation, multiple documents, rename, persistence, delete/undo, language, appearance and chat help without a model call.',
    );
  },
  { agent },
);
