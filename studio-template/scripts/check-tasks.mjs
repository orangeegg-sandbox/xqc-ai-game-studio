import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
const calls = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ images: false, version: 'offline' }),
  run: async (input) => {
    calls.push(input);
    return { decision: 'answer', reply: 'Review the edges.', nextX: null, checks: [] };
  },
};
await fixture(
  async ({ page, click, button, save, root, shot }) => {
    page.setDefaultTimeout(14000);
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof').waitFor({ timeout: 36000 });
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    const tasks = () => read().tasks;
    const nav = (tab) =>
      page
        .locator('header.studio-top nav')
        .getByRole('button', { name: new RegExp('^' + tab) })
        .click();
    const dialog = page.getByRole('dialog');
    const card = (title) => page.locator('.tk-card').filter({ hasText: title });
    async function create(title) {
      await dialog.getByLabel('Task title').fill(title);
      await click('Create task', dialog);
      await dialog.waitFor({ state: 'hidden' });
      await card(title).waitFor();
      await save();
    }
    await click('Pin');
    await page.locator('.side-B .sf-plane').click({ position: { x: 110, y: 62 } });
    await page.getByLabel('Annotation comment').fill('Check the lantern edge.');
    await save();
    await click('Create task');
    assert.equal(await dialog.getByLabel('Task notes').inputValue(), 'Check the lantern edge.');
    await create('Read the silhouette');
    await page.locator('.tk-images img').nth(1).waitFor();
    const task = tasks()[0];
    assert.equal(task.target.mark, read().reviews[0].notes[0].id);
    assert.equal(task.target.left, read().reviews[0].target);
    assert.equal(task.target.right, read().reviews[0].active);
    await page.getByLabel('Acceptance criteria').fill('The lantern stays inside the frame.');
    await click('Start task');
    await save();
    assert.equal(tasks()[0].status, 'progress');
    await page.locator('.tk-detail').getByRole('button', { name: 'Chat' }).click();
    await page.locator('[data-chat-scope=task]').filter({ hasText: 'Read the silhouette' }).waitFor();
    await click('Connect Codex');
    await page.getByLabel('Chat message').fill('Check my conditions.');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(calls[0].context.selection.criteria, 'The lantern stays inside the frame.');
    await click('Close chat');
    await click('Open latest review');
    await page.locator('.rv-proof').waitFor();
    await nav('Game UI');
    await page.getByLabel('Choose screen').selectOption('arrival');
    await page.locator('[data-widget=hint]').click();
    await click('More UI actions');
    await click('Create task', dialog);
    await create('Check input legends');
    assert.deepEqual(tasks()[0].target, { kind: 'hud', screen: 'arrival', layer: 'hint' });
    await click('Open linked item');
    await page.locator('[data-widget=hint][aria-pressed=true]').waitFor();
    await nav('Canvas');
    await click('Add Note');
    const note = page.getByPlaceholder(/Write your idea or feedback/).last();
    await note.fill('Try a quieter river loop');
    await note.press('Control+Enter');
    await save();
    await page.getByTitle('Open docked Review Queue beside workspace').click();
    await click('Copy notes to Tasks');
    await page.locator('.tk-card').filter({ hasText: 'quieter river' }).first().waitFor();
    await save();
    assert.equal(tasks()[0].target.kind, 'board');
    await card('Check input legends').dragTo(page.locator('[data-lane=review]'));
    await page.locator('[data-lane=review] .tk-card').waitFor();
    await click('New task');
    await dialog.getByLabel('Linked to').selectOption({ label: 'Sounds · Lantern ignition' });
    await create('Light the brass lamp');
    await click('Open linked item');
    await page.locator('[data-cue=light][data-selected=true]').waitFor();
    await nav('Tasks');
    await card('Light the brass lamp').click();
    await page.getByLabel('Task status').selectOption('done');
    await card('Read the silhouette').click();
    await save();
    await shot('tasks-real');
    await page.reload();
    await page.locator('.tk-images img').nth(1).waitFor();
    assert.equal(tasks().length, 4);
    assert.deepEqual(
      tasks()
        .map((t) => t.status)
        .sort(),
      ['done', 'progress', 'queued', 'review'],
    );
    await click('Open Game Bible alongside');
    await button('Full Page ↗').waitFor();
    assert.equal(await page.locator('.tk-detail').count(), 0);
    await card('Check input legends').click();
    await button('Close detail drawer').waitFor();
    await click('Delete task');
    await click('Delete task', dialog);
    await save();
    assert.equal(tasks().length, 3);
    await click('Undo');
    await save();
    assert.equal(tasks().length, 4);
    await page.keyboard.press('Control+k');
    await page.getByPlaceholder(/Jump to any tab/).fill('Read the silhouette');
    await page.keyboard.press('Enter');
    await page.locator('.tk-images img').nth(1).waitFor();
    assert.equal(calls.length, 1);
    console.log(
      'Verified saved tasks from numbered images, UI layers and queue notes, criteria in chat, sound links, movement, recovery and search.',
    );
  },
  { externalRoot: process.env.STUDIO_TEST_HOTARU, agent },
);
