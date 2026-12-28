import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { fixture } from './studio-browser.mjs';

await fixture(
  async ({ page, root, url, click, button, save, shot }) => {
    page.setDefaultTimeout(10000);
    const store = createStore(root);
    const plan = emptyPlan('Lantern Express');
    const [cast, mira, ivo, rules, battle] = (plan.documents = [
      'Character System',
      'Mira · Signal keeper',
      'Ivo · Courier',
      'Party System',
      'Battle System',
    ].map((title) => ({ id: randomUUID(), title, slug: title.toLowerCase().replace(/[^a-z]+/g, '-') })));
    const home = { id: 'overview', title: 'Overview & Core Loop' };
    mira.parentId = cast.id;
    const section = (doc, title, text) => ({
      id: randomUUID(),
      ...(doc ? { document: doc.id } : {}),
      title,
      text,
    });
    plan.sections = [
      section(
        null,
        'Last train home',
        'Keep the last signal lamp lit until the train reaches the coast.\n\n## Systems\n\n- [[Character System]]\n- [[Party System]]\n- [[Battle System]]',
      ),
      section(
        cast,
        'Playable characters',
        'Each companion changes **how the player crosses the bridge**.\n\n## Starting roster\n\n- [[Mira · Signal keeper]] reads the signal lights.\n- [[Ivo · Courier|Ivo]] can jump a flooded tile.\n\n## Shared properties\n\n| Attribute | Effect |\n| --- | --- |\n| Role | Starting position |\n| Signal | When to act |\n| Range | Tiles reached |\n\nChoose a pair in [[Party System]].',
      ),
      section(
        mira,
        'Lantern bearer',
        'Mira’s brass lamp lights one **safe tile** before the flood.\n\n## First turn\n\n1. Read the signal at the crossing.\n2. Mark a dry tile for the next player.\n3. Dim the lamp after the train passes.\n\n## Playtest\n\nCan a player read the signal without a tutorial?',
      ),
      section(ivo, 'Shortcut', 'Jump over a flooded tile and pass the lantern to an ally.'),
      section(rules, 'Party rules', 'Choose **two companions** for each crossing.'),
      section(
        battle,
        'Timing',
        Array.from(
          { length: 50 },
          (_, i) => '## Signal ' + (i + 1) + '\n\nWait for the bell before moving.',
        ).join('\n\n'),
      ),
    ];
    const project = store.make(plan);
    const snapshot = () => store.get(project.id);
    const files = join(store.folder(project.id), '.gamestudio', 'game-bible');
    const start = url + '?project=' + project.id + '&tab=bible&notour=1';
    const tree = page.locator('.bn-tree nav');
    const row = (d) => tree.locator('[data-page="' + d.id + '"]');
    const groups = page.locator('[data-bible-pane]');
    const group = (i = 0) => groups.nth(i);
    const tab = (d, i = 0) => group(i).locator('[data-bible-tab="' + d.id + '"] [role=tab]');
    const order = (i = 0) =>
      group(i)
        .locator('[data-bible-tab]')
        .evaluateAll((els) => els.map((el) => el.dataset.bibleTab));
    const view = (i = 0) => group(i).locator('.bp-body');
    const active = (i = 0) => group(i).locator('[data-selected=true]').getAttribute('data-bible-tab');
    const dialog = page.getByRole('dialog');
    const menu = (s) => page.getByRole('menuitem', { name: s, exact: true });
    const tick = () =>
      page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const capture = async (name) => {
      await page.mouse.move(4, 5);
      await shot(name);
    };
    const drop = async (source, target, x, y) => {
      const box = await target.boundingBox();
      await source.dragTo(target, {
        targetPosition: { x: Math.round(box.width * x), y: Math.round(box.height * y) },
      });
      await tick();
      assert.equal(await page.locator('[data-tab-drop]').count(), 0);
    };
    const pref = 'studio:bible-panes:' + project.id;
    await page.setViewportSize({ width: 1760, height: 980 });
    await page.goto(start);
    await tree.waitFor();
    await click('Toggle light or dark mode', page.locator('header.studio-top'));
    await row(cast).click();
    await group().locator('.ProseMirror').first().waitFor();

    // Cancel a real drag over the editor. Clipboard drags and synthetic
    // drags from external sources cannot be treated as Studio tabs.
    const startAt = await row(mira).boundingBox(),
      top = await view().boundingBox();
    await page.mouse.move(startAt.x + 20, startAt.y + 12);
    await page.mouse.down();
    await page.mouse.move(top.x + 47, top.y + 170, { steps: 8 });
    await page.mouse.move(top.x + 44, top.y + 170);
    await page.locator('[data-tab-drop=left]').waitFor();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await page.locator('[data-tab-drop]').waitFor({ state: 'detached' });
    await view().evaluate((el) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('application/x-studio-editor-tab', 'not-this-window');
      el.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    });
    assert.equal(await groups.count(), 1);
    assert.deepEqual(await order(), [cast.id]);

    // A tree drop must not edit a contenteditable region or move a document.
    await drop(row(mira), view(), 0.5, 0.52);
    assert.deepEqual(await order(), [cast.id, mira.id]);
    assert.equal(await active(), mira.id);
    await drop(row(rules), tab(mira), 0.15, 0.5);
    assert.deepEqual(await order(), [cast.id, rules.id, mira.id]);
    await drop(tab(mira), tab(cast), 0.1, 0.5);
    assert.deepEqual(await order(), [mira.id, cast.id, rules.id]);
    await drop(row(mira), view(), 0.5, 0.5);
    assert.deepEqual(await order(), [mira.id, cast.id, rules.id]);
    await tab(mira).press('ArrowRight');
    assert.equal(await active(), cast.id);
    await tab(cast).press('Alt+ArrowLeft');
    assert.deepEqual(await order(), [cast.id, mira.id, rules.id]);
    await row(ivo).click({ modifiers: ['Control'] });
    assert.equal(await active(), ivo.id);
    await tab(ivo).press('Delete');
    assert.equal(await active(), rules.id);
    await group().getByLabel('Document in pane').selectOption(ivo.id);
    assert.deepEqual(await order(), [cast.id, mira.id, rules.id, ivo.id]);
    await click('Close tab · ' + ivo.title, group());
    assert.deepEqual(await order(), [cast.id, mira.id, rules.id]);
    await row(ivo).click({ button: 'middle' });
    await tab(ivo).press('Home');
    assert.equal(await active(), cast.id);
    await tab(cast).press('End');
    assert.equal(await active(), ivo.id);
    await tab(ivo).press('Delete');
    await row(battle).click({ button: 'right' });
    await menu('Open in new tab').click();
    await group()
      .locator('main')
      .evaluate((el) => (el.scrollTop = 530));
    await tick();
    const scroll = await group()
      .locator('main')
      .evaluate((el) => el.scrollTop);
    assert.ok(scroll > 400);
    await tab(mira).click();
    await click('Markdown', group());
    await tab(battle).click();
    await tick();
    assert.equal(
      await group()
        .locator('main')
        .evaluate((el) => el.scrollTop),
      scroll,
    );
    assert.equal(await group().locator('article').getAttribute('data-markdown-mode'), 'edit');
    await tab(mira).click();
    assert.equal(await group().locator('article').getAttribute('data-markdown-mode'), 'markdown');
    await click('Edit Document', group());
    await tab(battle).click({ button: 'middle' });
    await page.reload();
    await tab(mira).waitFor();
    assert.deepEqual(await order(), [cast.id, mira.id, rules.id]);
    assert.equal(await active(), mira.id);
    assert.deepEqual(snapshot(), project);

    for (const [x, y, first, vertical] of [
      [0.02, 0.6, true, false],
      [0.56, 0.04, true, true],
      [0.5, 0.97, false, true],
      [0.98, 0.5, false, false],
    ]) {
      await drop(row(home), view(), x, y);
      assert.equal(await groups.count(), 2);
      const [a, b] = await Promise.all([group().boundingBox(), group(1).boundingBox()]);
      assert.ok(vertical ? b.y > a.y : b.x > a.x);
      assert.equal(await active(first ? 0 : 1), home.id);
      await click('Close pane', group(first ? 0 : 1));
      assert.equal(await groups.count(), 1);
      assert.equal(await active(), mira.id);
    }
    await page.keyboard.down('Control');
    await drop(tab(cast), view(), 0.5, 0.97);
    await page.keyboard.up('Control');
    assert.deepEqual(await order(), [cast.id, mira.id, rules.id]);
    assert.deepEqual(await order(1), [cast.id]);
    await click('Close pane', group(1));
    await drop(tab(cast), view(), 0.98, 0.5);
    assert.deepEqual(await order(), [mira.id, rules.id]);
    assert.deepEqual(await order(1), [cast.id]);
    await drop(tab(rules), view(1), 0.55, 0.45);
    assert.deepEqual(await order(), [mira.id]);
    assert.deepEqual(await order(1), [cast.id, rules.id]);
    await drop(tab(mira), view(1), 0.5, 0.5);
    assert.equal(await groups.count(), 1);
    assert.deepEqual(await order(), [cast.id, rules.id, mira.id]);
    await drop(row(cast), view(), 0.98, 0.5);
    await drop(row(ivo), view(1), 0.5, 0.5);
    await tab(cast, 1).click();
    await click('Preview', group(1));
    assert.equal(await active(1), cast.id);
    const source = await row(home).boundingBox(),
      dest = await view(1).boundingBox();
    await page.mouse.move(source.x + 32, source.y + 12);
    await page.mouse.down();
    await page.mouse.move(dest.x + dest.width * 0.5, dest.y + dest.height - 28, { steps: 12 });
    await page.mouse.move(dest.x + dest.width * 0.5, dest.y + dest.height - 20);
    await page.locator('[data-tab-drop=down]').waitFor();
    await shot('bible-tabs-drop');
    await page.mouse.up();
    await group(2).waitFor();
    assert.deepEqual(snapshot(), project);
    await tab(mira).click();
    await capture('bible-tabs');
    assert.ok(
      await group(1)
        .locator('.bp-tab [role=tab] span')
        .evaluateAll((labels) => labels.every((label) => label.scrollWidth <= label.clientWidth + 1)),
      'Short neighbouring tabs should not clip a title when space is available',
    );
    console.log(
      'Tree and tab drag, reordering, four split edges, nested panes, keyboard navigation, scroll and modes passed.',
    );

    const oldFile = join(files, cast.title + '.md');
    const renamed = 'Companions · 旅人';
    const newFile = join(files, renamed + '.md');
    await row(cast).click({ button: 'right' });
    await menu('Rename document').click();
    const field = dialog.getByLabel('Document name', { exact: true });
    assert.equal(await field.inputValue(), cast.title);
    assert.ok(await field.evaluate((el) => el.selectionStart === 0 && el.selectionEnd === el.value.length));
    await field.fill('  party SYSTEM  ');
    await dialog.getByRole('alert').waitFor();
    assert.ok(await button('Rename', dialog).isDisabled());
    await field.press('Escape');
    assert.deepEqual(snapshot(), project);
    await tab(cast, 1).press('F2');
    await field.fill(renamed);
    await shot('bible-rename');
    await field.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
    await save();
    assert.equal(snapshot().plan.documents[0].title, renamed);
    assert.equal(snapshot().plan.documents[1].parentId, cast.id);
    assert.ok(!existsSync(oldFile) && readFileSync(newFile, 'utf8').includes('# ' + renamed));
    assert.ok(snapshot().plan.sections[0].text.includes('[[' + renamed + ']]'));
    assert.equal(await tab(cast, 1).innerText(), renamed);
    assert.equal(await tab(cast).innerText(), renamed);
    assert.equal(await row(cast).innerText(), renamed);
    await group(1).locator('main').press('Control+z');
    await save();
    assert.deepEqual(snapshot().plan, project.plan);
    assert.ok(existsSync(oldFile) && !existsSync(newFile));
    await row(cast).press('F2');
    await field.fill(renamed);
    await field.press('Enter');
    await save();
    await page.reload();
    await row(cast).waitFor();
    assert.equal(await row(cast).innerText(), renamed);
    assert.equal(await groups.count(), 3);
    const prefs = await page.evaluate((k) => localStorage.getItem(k), pref);
    assert.ok(
      prefs && !prefs.includes(renamed) && !prefs.includes(mira.title) && !prefs.includes('brass lamp'),
    );
    await click('Settings', page.locator('header.studio-top'));
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dialog);
    await row(cast).press('F2');
    await dialog.getByLabel('文件名稱').waitFor();
    await click('取消', dialog);
    await click('切換淺色或深色模式', page.locator('header.studio-top'));
    await page.setViewportSize({ width: 1024, height: 640 });
    await tick();
    assert.ok(
      await groups.evaluateAll((list) =>
        list.every((el) => {
          const title = el.querySelector('.bp-title');
          const tab = title.querySelector('[aria-selected=true]');
          return title.scrollWidth <= title.clientWidth + 1 && tab.getBoundingClientRect().width > 40;
        }),
      ),
    );
    await capture('bible-tabs-small');
    await page.setViewportSize({ width: 1760, height: 980 });
    await click('切換淺色或深色模式', page.locator('header.studio-top'));
    await capture('bible-tabs-zh');
    // Deleting a document removes the page from the inactive strip too. The
    // other tabs, order and selection stay usable without a reload.
    await row(cast).click({ button: 'right' });
    await menu('刪除文件').click();
    await click('刪除文件', dialog);
    await row(cast).waitFor({ state: 'detached' });
    await tick();
    assert.deepEqual(await order(), [rules.id, mira.id]);
    assert.deepEqual(await order(1), [ivo.id]);
    assert.equal(await active(1), ivo.id);
    await page.locator('.sf-save').filter({ hasText: '已儲存' }).waitFor();
    await page.reload();
    await tree.waitFor();
    assert.deepEqual(await order(), [rules.id, mira.id]);
    assert.equal(await page.locator('[data-bible-tab="' + cast.id + '"]').count(), 0);
    const fresh = store.create('New notebook');
    await page.goto(url + '?project=' + fresh.id + '&tab=bible&notour=1');
    await tab(home).waitFor();
    await group().getByLabel('窗格內的文件').selectOption('');
    const input = dialog.getByLabel('文件名稱');
    await input.fill('第一章');
    await input.press('Enter');
    await dialog.waitFor({ state: 'hidden' });
    await group().locator('.ProseMirror').first().fill('Open the gate.');
    await tab(home).click();
    await page.locator('.sf-save').filter({ hasText: '已儲存' }).waitFor();
    const added = store.get(fresh.id).plan;
    assert.equal(added.documents[0].title, '第一章');
    assert.equal(added.sections.at(-1).text, 'Open the gate.');
    assert.deepEqual(await order(), [home.id, added.documents[0].id]);
    await tab(added.documents[0]).click();
    assert.equal(await group().locator('.ProseMirror').first().innerText(), 'Open the gate.');
    console.log(
      'Rename dialog, duplicate guard, F2, undo, files, links, tabs after reload and narrow Traditional Chinese UI passed.',
    );
  },
  { agent: { available: () => false } },
  { development: process.argv.includes('--dev') },
);
