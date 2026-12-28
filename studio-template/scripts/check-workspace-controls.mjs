import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { fixture } from './studio-browser.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';
const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('Unexpected model request');
  },
};
await fixture(
  async ({ page, button, click, root, url, save, shot }) => {
    page.setDefaultTimeout(12500);
    const store = createStore(root);
    const header = page.locator('.studio-top');
    const dialog = page.getByRole('dialog').last();
    const key = (k) => page.keyboard.press(k);
    const menu = page.getByRole('menu');
    const choice = (name) => menu.getByRole('menuitem', { name, exact: true });
    const nav = (tab) => header.locator('nav').getByRole('button', { name: tab, exact: true }).click();
    const search = page.locator('.cmd-query input');
    async function jump(label, all = false) {
      await key(all ? 'Control+k' : 'Control+Shift+p');
      await search.fill(label);
      await page.locator('.cmd-row').first().waitFor();
      await key('Enter');
      await search.waitFor({ state: 'hidden' });
    }
    const layout = async () => {
      const issues = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.gs-intro,.gs-guide,dialog[open],.cmd-shell,.cmd-row,.kb-row,.studio-settings,.sp-menu:popover-open',
          ),
        ].flatMap((el) => {
          const r = el.getBoundingClientRect();
          if (r.width && (r.x < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1))
            return [el.className + ': ' + el.scrollWidth + '/' + el.clientWidth];
          return [];
        }),
      );
      assert.deepEqual(issues, []);
    };
    await click('My projects', header);
    await click('New project', dialog);
    await dialog.getByLabel('Project name', { exact: true }).fill('Lantern Harbour');
    await click('Create project', dialog);
    await click('Get started', page.locator('.gs-intro'));
    await layout();
    await shot('studio-first-steps');
    const id = new URL(page.url()).searchParams.get('project');
    const blank = store.get(id);
    assert.equal(blank.plan.sections.length, 0);
    await dialog.getByText('Write a design decision', { exact: true }).click();
    await page.locator('.bible-main[aria-pressed=true]').waitFor();
    assert.equal(store.get(id).revision, blank.revision);
    await page.reload();
    await header.waitFor();
    assert.equal(await page.locator('.gs-intro').count(), 0);
    const plan = emptyPlan('Firefly village');
    const board = plan.boards[0];
    board.title = 'Lantern path';
    board.cards.push({
      id: uid(),
      kind: 'idea_card',
      title: 'Bamboo bridge',
      text: 'Ring a bell at dusk.',
      image: null,
      color: 'lilac',
      x: 48,
      y: 110,
    });
    plan.sections = [
      { id: uid(), title: 'Lantern cue', text: 'Raise the paper lantern at the sound of the bell.' },
    ];
    plan.tasks = [
      {
        id: uid(),
        title: 'Try the crossing',
        note: 'Test a silent cue.',
        criteria: 'Reach the pier on mute.',
        status: 'queued',
      },
    ];
    plan.assets = [
      {
        id: uid(),
        name: 'Lantern sprite',
        kind: 'sprite',
        brief: 'Amber light',
        sections: [],
        scenes: [],
        versions: [],
        selected: null,
      },
    ];
    const p = store.make(plan);
    const href = url + '?project=' + p.id;
    const here = () => store.get(p.id);
    await page.goto(href);
    const boardRow = page.locator('[data-board="' + board.id + '"]');
    await boardRow.focus();
    await key('Shift+F10');
    await choice('Board settings').click();
    await dialog.getByLabel('Board name').waitFor();
    await key('Escape');
    await key('Control+Shift+p');
    await search.waitFor();
    await layout();
    await shot('studio-commands');
    await search.fill('archive');
    await key('Enter');
    await dialog.getByText('Project archive', { exact: true }).first().waitFor();
    await key('Escape');
    await jump('Bamboo bridge', true);
    await page.getByLabel('Card name', { exact: true }).waitFor();
    await page.goto(href);
    await page.getByLabel('Card name', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Card name', { exact: true }).inputValue(), 'Bamboo bridge');
    await nav('Assets');
    const asset = page.locator('.as-browser [data-reference-asset]').first();
    await asset.click({ button: 'right' });
    await choice('Open asset').waitFor();
    await key('End');
    assert.ok(await choice('Delete asset').evaluate((el) => el === document.activeElement));
    await key('Enter');
    await page.getByRole('dialog', { name: 'Delete asset' }).waitFor();
    await key('Escape');
    assert.equal(here().plan.assets.length, 1);
    await nav('Tasks');
    const card = page.locator('.tk-card').first();
    await card.click({ button: 'right' });
    await choice('In progress').waitFor();
    await layout();
    await shot('studio-task-menu');
    await choice('In progress').click();
    await page.locator('[data-lane=progress] .tk-card').waitFor();
    await save();
    assert.equal(here().plan.tasks[0].status, 'progress');
    await card.click();
    await page.goto(href);
    await page.getByLabel('Task title').waitFor();
    assert.equal(await page.getByLabel('Task title').inputValue(), 'Try the crossing');
    await page.goto(href + '&tab=bible&section=' + plan.sections[0].id);
    const prose = page.locator('.bm-prose .ProseMirror').first();
    await prose.waitFor();
    const size = () => prose.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const base = await size();
    await click('Settings', header);
    await dialog.getByLabel('Reading size').selectOption('larger');
    await layout();
    await shot('studio-preferences');
    await click('Keyboard shortcuts', dialog);
    const assign = (name) => click('Change shortcut · ' + name, dialog);
    await assign('Canvas');
    await key('Control+Alt+i');
    await dialog.getByRole('alert').filter({ hasText: 'Already assigned' }).waitFor();
    await key('Control+Alt+g');
    await assign('Focus chat');
    await key('Control+Alt+m');
    await shot('studio-keyboard');
    await click('Save shortcuts', dialog);
    assert.ok((await size()) > base);
    await page.reload();
    await prose.waitFor();
    assert.ok((await size()) > base);
    await key('Control+Alt+g');
    await boardRow.waitFor();
    await key('Control+Alt+m');
    await page.locator('.ct-draft [role=textbox]:focus').waitFor();
    await nav('Game Bible');
    await prose.waitFor();
    await page.locator('.sf-chat').waitFor();
    await page.locator('.sf-chat .ct-heading').getByText('Lantern cue', { exact: true }).waitFor();
    await click('Close chat', page.locator('.sf-chat'));
    await prose.click();
    await key('Control+Shift+p');
    await search.fill('keyboard');
    await key('Enter');
    await click('Reset all', dialog);
    await click('Save shortcuts', dialog);
    await click('Settings', header);
    await click('Dark', dialog);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await page.setViewportSize({ width: 390, height: 700 });
    await layout();
    await click('鍵盤快捷鍵', dialog);
    await layout();
    await key('Escape');
    await key('Control+Shift+p');
    await search.waitFor();
    await layout();
    await shot('studio-commands-zh');
    await search.fill('快速入門');
    await key('Enter');
    await page.locator('.gs-guide').waitFor();
    await layout();
    await shot('studio-first-steps-zh');
    console.log(
      'Onboarding, menus, keyboard capture, conflicts, saved reading size, workspace recovery, palette, explicit links and narrow Traditional Chinese passed.',
    );
  },
  { agent },
  { development: process.argv.includes('--dev') },
);
