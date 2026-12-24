import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { randomUUID as id } from 'node:crypto';

function sample(root) {
  const store = createStore(root);
  const p = emptyPlan('Lantern Express');
  const names = [
    'Character System',
    'Mira · Signal keeper',
    'Ivo · Courier',
    'Party System',
    'Battle System',
  ];
  const [character, mira, ivo, party, battle] = (p.documents = names.map((title) => ({
    id: id(),
    title,
    slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  })));
  const section = (doc, title, text) => ({ id: id(), title, text, ...(doc ? { document: doc.id } : {}) });
  p.sections = [
    section(
      null,
      'Game overview',
      '**Genre** · A turn-based journey through a flooded railway.\n\n## Core loop\n\n1. Arrive at a station and look for stranded passengers.\n2. Choose companions and plan the crossing.\n3. Keep the last lantern lit until the train departs.\n\n## Systems\n\n- [[Character System]]\n- [[Party System]]\n- [[Battle System]]',
    ),
    section(
      character,
      'Playable characters',
      'Every companion should change **how the player crosses a dangerous tile**. Each has a role on the train and a useful skill when the lamps go out.\n\n## Shared properties\n\n| Property | Purpose |\n| --- | --- |\n| Name | Appears in the party roster |\n| Role | Determines the starting position |\n| Signal | Tells the player when to act |\n\n## Starting roster\n\n- [[Mira · Signal keeper]] reads the signal lights.\n- [[Ivo · Courier]] moves between unlit tiles.\n\nChoose a companion in [[Party System]] before testing their ability in [[Battle System]].',
    ),
    section(
      character,
      'First encounter',
      'The player has one turn to move the lantern before the bridge floods.',
    ),
    section(
      mira,
      'Mira’s signal',
      'Mira keeps watch over the last railway crossing. Her brass lamp lights **one safe tile** before the flood.\n\n## First turn\n\n- Mark the closest dry tile.\n- Give the player one turn to react.\n- Fade the light when the train moves.\n\n## Signal range\n\n| Distance | Cue |\n| --- | --- |\n| One tile | Steady amber light |\n| Two tiles | Two short flashes |\n| Beyond the bridge | No signal |\n\n## Playtest\n\nCan a new player reach the other bank without a tutorial? Try the crossing with [[Ivo · Courier]] and compare the routes.',
    ),
    section(ivo, 'Ivo’s shortcut', 'Hop over a flooded tile, then pass the lantern to an ally.'),
    section(party, 'Party rules', 'Choose two companions at a time.'),
    section(
      battle,
      'Crossing test',
      'Read the signal, then step forward.\n\n' +
        Array.from({ length: 35 }, (_, i) => '## Crossing ' + (i + 1) + '\n\nWalk one tile at a time.').join(
          '\n\n',
        ),
    ),
  ];
  p.tags = [
    { id: id(), name: 'Core', color: '#8972e5' },
    { id: id(), name: 'Character', color: '#249c91' },
    { id: id(), name: 'Mechanic', color: '#cc8e32' },
  ];
  p.tagged = {
    overview: [p.tags[0].id],
    [character.id]: [p.tags[0].id, p.tags[1].id],
    [mira.id]: [p.tags[1].id],
    [ivo.id]: [p.tags[1].id],
    [battle.id]: [p.tags[2].id],
    [party.id]: [p.tags[2].id],
  };
  const project = store.make(p);
  return { store, project, names };
}

await fixture(
  async ({ page, root, url, click, button, shot, save }) => {
    page.setDefaultTimeout(9000);
    const { store, project, names } = sample(root);
    const [character, mira, ivo, party, battle] = names,
      overview = 'Overview & Core Loop';
    const start = url + '?project=' + project.id + '&tab=bible&view=bible&notour=1';
    const plan = () => store.get(project.id);
    const nav = page.locator('.bn-tree nav');
    const panes = page.locator('[data-bible-pane]');
    const pane = (i) => panes.nth(i);
    const select = (name) => click(name, nav);
    const side = async (name, where) => {
      await button(name, nav).click({ button: 'right' });
      await page.getByRole('menuitem', { name: where, exact: true }).click();
    };
    const editor = (i) => pane(i).locator('.ProseMirror').first();
    const header = page.locator('header.studio-top');
    const tick = () =>
      page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    const capture = async (key) => {
      await page.mouse.move(7, 7);
      await shot(key);
    };
    await page.setViewportSize({ width: 1760, height: 988 });
    await page.goto(start);
    await nav.waitFor();
    await click('Toggle light or dark mode', header);
    await select(character);
    await editor(0).waitFor();
    const titles = async () => panes.locator('article h1').allTextContents();
    const bar = (axis) =>
      page.getByRole('separator', {
        name: axis === 'right' ? 'Resize editor columns' : 'Resize editor rows',
        exact: true,
      });
    const body = (i) => pane(i).locator('main');
    const source = (i) => pane(i).locator('textarea[data-markdown-source="section"]').first();
    const active = async (i, name) => {
      await tick();
      assert.equal(await pane(i).getAttribute('data-pane-active'), 'true');
      assert.equal(await button(name, nav).getAttribute('aria-current'), 'page');
    };
    const visible = async () => {
      await tick();
      assert.ok(
        await panes.evaluateAll((items) =>
          items.every((el) => {
            const title = el.querySelector('.bp-title');
            const main = el.querySelector('main');
            return (
              (!title || title.scrollWidth <= title.clientWidth + 1) &&
              main.scrollWidth <= main.clientWidth + 1
            );
          }),
        ),
        'Pane controls and text fit',
      );
      assert.deepEqual(
        await page.evaluate(() => {
          const ids = Array.from(document.querySelectorAll('.bp-grid [id]'), (el) => el.id);
          return ids.filter((id, i) => ids.indexOf(id) !== i);
        }),
        [],
        'Independent editor and heading IDs',
      );
    };
    await select(mira);
    await editor(0).waitFor();
    await click('Open parent to the right', pane(0));
    await editor(1).waitFor();
    await active(1, character);
    await side(overview, 'Open below');
    await editor(2).waitFor();
    assert.deepEqual(await titles(), [mira, character, overview]);
    await active(2, overview);
    await visible();
    const a = await pane(0).boundingBox(),
      b = await pane(1).boundingBox(),
      c = await pane(2).boundingBox();
    assert.ok(a.x < b.x && b.x === c.x && a.y === b.y && c.y > b.y && a.height > b.height + c.height);
    await click('Preview', pane(1));
    await click('Preview', pane(2));
    await editor(0).click();
    await active(0, mira);
    await capture('bible-splits');
    const startBounds = await pane(0).boundingBox();
    const divider = await bar('right').boundingBox();
    await page.mouse.move(divider.x + 3, divider.y + 110);
    await page.mouse.down();
    await page.mouse.move(divider.x + 67, divider.y + 110, { steps: 6 });
    await page.mouse.up();
    await tick();
    assert.equal((await pane(0).boundingBox()).width, startBounds.width + 64);
    await bar('down').press('ArrowUp');
    await tick();
    assert.equal((await pane(1).boundingBox()).height, b.height - 16);
    await bar('right').dblclick();
    await tick();
    assert.equal((await pane(0).boundingBox()).width, startBounds.width);
    await click('Maximize pane', pane(2));
    assert.equal(await page.locator('[data-bible-pane]:visible').count(), 1);
    await active(2, overview);
    await click('Restore panes', pane(2));
    assert.equal(await page.locator('[data-bible-pane]:visible').count(), 3);
    await pane(1).locator('article').getByText('Ivo · Courier', { exact: true }).first().click();
    await active(1, ivo);
    assert.deepEqual(await titles(), [mira, ivo, overview]);
    await click('Back', pane(1));
    await active(1, character);
    await click('Map', pane(2));
    await pane(2).locator('.bn-frame').waitFor();
    await click(party, pane(2).locator('.bn-frame'));
    await active(2, party);
    await click('Expand inspector', pane(2));
    await page.locator('.bn-inspector strong').filter({ hasText: party }).waitFor();
    await click('Open Doc', page.locator('.bn-inspector'));
    await pane(2).getByText('Choose two companions at a time.').waitFor();
    await pane(2).getByLabel('Document in pane').selectOption({ label: overview });
    await active(2, overview);
    await click('Markdown', pane(1));
    await source(1).waitFor();
    await select(battle);
    await active(1, battle);
    assert.deepEqual(await titles(), [mira, battle, overview]);
    await click('Expand inspector', pane(1));
    await click('Crossing 32', page.locator('.bn-inspector'));
    await tick();
    assert.equal(
      await source(1).evaluate((e) => e.value.slice(e.selectionStart, e.selectionStart + 14)),
      '## Crossing 32',
    );
    await select(character);
    await source(1).waitFor();
    await editor(0).click();
    await active(0, mira);
    await page.reload();
    await nav.waitFor();
    await editor(0).waitFor();
    await source(1).waitFor();
    assert.deepEqual(await titles(), [mira, character, overview]);
    await active(0, mira);
    assert.equal(await pane(2).locator('article').getAttribute('data-markdown-mode'), 'preview');
    assert.equal((await pane(1).boundingBox()).height, b.height - 16);
    assert.deepEqual(plan(), project, 'Layout changes must never change the saved project');
    await capture('bible-splits-mixed');
    await click('Settings', header);
    await page.getByRole('dialog').getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', page.getByRole('dialog'));
    await capture('bible-splits-zh');
    await click('設定', header);
    await page.getByRole('dialog').getByLabel('介面語言').selectOption('en');
    await click('Done', page.getByRole('dialog'));
    await click('Studio chat', header);
    const scope = page.locator('.sf-chat [data-chat-scope]');
    await scope.filter({ hasText: 'Mira’s signal' }).waitFor();
    await source(1).click();
    await scope.filter({ hasText: 'Playable characters' }).waitFor();
    await click('Close chat', page.locator('.sf-chat'));
    await click('Close pane', pane(2));
    await click('Close pane', pane(1));
    assert.equal(await panes.count(), 1);
    assert.deepEqual(await titles(), [mira]);
    await select(ivo);
    await editor(0).waitFor();
    await click('Split right', pane(0));
    await editor(1).waitFor();
    await visible();
    await active(1, ivo);
    const keys = page.keyboard;
    const write = async (i, text) => {
      await editor(i).click();
      await keys.press('Control+End');
      await keys.insertText(text);
      await tick();
    };
    await write(0, ' LEFT');
    await write(1, ' RIGHT');
    const same = async (end) => {
      await tick();
      for (const i of [0, 1])
        assert.ok((await editor(i).innerText()).endsWith(end), 'The two views should end with ' + end);
    };
    await same('LEFT RIGHT');
    await keys.press('Control+z');
    await same('LEFT');
    await keys.press('Control+Shift+z');
    await same('LEFT RIGHT');
    await click('Markdown', pane(1));
    await source(1).waitFor();
    await source(1).focus();
    await keys.press('Control+End');
    await keys.insertText(' source');
    await source(1).evaluate((el) => el.setSelectionRange(el.value.length - 6, el.value.length));
    await click('Bold', pane(1));
    await tick();
    assert.match(await source(1).inputValue(), /\*\*source\*\*$/);
    await editor(0).locator('strong').filter({ hasText: 'source' }).waitFor();
    await click('Markdown', pane(0));
    await source(0).waitFor();
    await visible();
    await source(1).focus();
    await keys.press('Control+End');
    await keys.insertText(' preview');
    await source(1).evaluate((el) => el.setSelectionRange(el.value.length - 7, el.value.length));
    await click('Italic', pane(1));
    await tick();
    assert.match(await source(0).inputValue(), /\*preview\*$/);
    assert.equal(await source(1).inputValue(), await source(0).inputValue());
    await save();
    const only = plan().plan.sections.find((s) => s.title === 'Ivo’s shortcut');
    assert.match(only.text, / LEFT RIGHT \*\*source\*\* \*preview\*$/);
    assert.deepEqual(
      plan().plan.sections.filter((s) => s.id !== only.id),
      project.plan.sections.filter((s) => s.id !== only.id),
    );
    await click('Preview', pane(0));
    await source(1).focus();
    await keys.press('Control+End');
    await source(1).evaluate(async (el) => {
      const data = new DataTransfer();
      const png = await (await fetch('/harbour-target.png')).blob();
      data.items.add(new File([png], 'station.png', { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await pane(0).locator('.bm-image img').waitFor();
    await save();
    assert.match(await source(1).inputValue(), /\.\.\/\.\.\/media\//);
    assert.equal(plan().plan.sections.filter((s) => s.text.includes('../../media/')).length, 1);
    await click('Close pane', pane(1));
    await active(0, ivo);
    await click('Edit Document', pane(0));
    await select(battle);
    await editor(0).waitFor();
    const original = await editor(0).elementHandle();
    await body(0).evaluate((e) => (e.scrollTop = 710));
    await tick();
    const scroll = await body(0).evaluate((e) => e.scrollTop);
    assert.ok(scroll > 450);
    await body(0).press('Control+Backslash');
    await pane(1).waitFor();
    await select(party);
    await editor(1).waitFor();
    await editor(1).press('Control+Shift+Backslash');
    await pane(2).waitFor();
    await select(mira);
    await editor(2).waitFor();
    assert.ok(await original.evaluate((node) => node.isConnected), 'The writing editor remains mounted');
    assert.equal(await body(0).evaluate((e) => e.scrollTop), scroll);
    await write(2, ' Time the jump.');
    await save();
    assert.ok(
      plan()
        .plan.sections.find((s) => s.title === 'Mira’s signal')
        .text.endsWith('Time the jump.'),
    );
    await visible();
    await click('Close pane', pane(1));
    assert.deepEqual(await titles(), [battle, mira]);
    await click('Close pane', pane(1));
    assert.equal(await body(0).evaluate((e) => e.scrollTop), scroll);
    assert.ok(await original.evaluate((node) => node.isConnected));
    console.log(
      'Dual editing, scoped formatting, image paste, chat selection, nested splitting, keyboard and scroll retention passed.',
    );
    // Deleting a reference never deletes its neighbours.
    await select(ivo);
    await button(character, nav).click({ modifiers: ['Alt'] });
    await active(1, character);
    await side(overview, 'Open below');
    await active(2, overview);
    const path = join(store.folder(project.id), '.gamestudio', 'game-bible', 'Character System.md');
    const beforeImport = readFileSync(path, 'utf8');
    assert.ok(beforeImport.includes('Every companion'));
    writeFileSync(path, beforeImport.replace('Every companion', 'Each member of the crew'));
    await pane(1).locator('.ProseMirror').filter({ hasText: 'Each member of the crew' }).first().waitFor();
    await active(2, overview);
    assert.deepEqual(await titles(), [ivo, character, overview]);
    const savedBeforeDelete = plan();
    await button(character, nav).press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Delete document', exact: true }).click();
    await click('Delete document', page.getByRole('dialog'));
    await save();
    await tick();
    assert.equal(
      plan().plan.documents.some((d) => d.title === character),
      false,
    );
    assert.deepEqual(await titles(), [ivo, overview, overview]);
    await body(1).focus();
    await page.keyboard.press('Control+z');
    await save();
    await tick();
    assert.deepEqual(plan().plan, savedBeforeDelete.plan);
    await select(character);
    await active(1, character);
    await button('Add child document · ' + character, nav).focus();
    await page.keyboard.press('Enter');
    const title = page.getByLabel('Document name', { exact: true });
    await title.fill('Bridge notes');
    await title.press('Enter');
    await save();
    assert.deepEqual(await titles(), [ivo, 'Bridge notes', overview]);
    await editor(1).fill('An independent child page.');
    await save();
    const childDoc = plan().plan.documents.at(-1);
    assert.equal(childDoc.parentId, project.plan.documents[0].id);
    await click('Add Section', pane(1));
    await save();
    assert.equal(await pane(1).locator('h2[contenteditable]').count(), 2);
    await pane(1).locator('h2[contenteditable]').last().fill('Arrival');
    await pane(1).locator('.ProseMirror').last().fill('Arrive before sunset.');
    await save();
    assert.equal(plan().plan.sections.at(-1).document, childDoc.id);
    const prefKey = 'studio:bible-panes:' + project.id;
    const getPrefs = () => page.evaluate((k) => localStorage.getItem(k), prefKey);
    const prefs = await getPrefs();
    assert.ok(
      prefs && !prefs.includes('sunset') && !prefs.includes('Bridge notes') && !prefs.includes('history'),
    );
    const next = plan();
    await click('Canvas', header.locator('nav'));
    await page.locator('.cx-rail').waitFor();
    await click('Open Game Bible alongside', header);
    await page.locator('.bible-dock').waitFor();
    assert.equal(await panes.count(), 0, 'Keep the existing Canvas dock independent');
    await click('Full Page ↗', page.locator('.bible-dock'));
    await nav.waitFor();
    assert.deepEqual(await titles(), [ivo, 'Bridge notes', overview]);
    await click('Settings', header);
    const dial = page.getByRole('dialog');
    await dial.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dial);
    await page.mouse.move(6, 6);
    await tick();
    await visible();
    await click('預覽', pane(2));
    await click('切換淺色或深色模式', header);
    for (const width of [1440, 1190, 1024]) {
      await page.setViewportSize({ width, height: width === 1024 ? 640 : 840 });
      await visible();
    }
    await capture('bible-splits-small');
    await click('向下分割', pane(0));
    await tick();
    assert.equal(await panes.count(), 4);
    await visible();
    await click('放大窗格', pane(1));
    assert.equal(await page.locator('[data-bible-pane]:visible').count(), 1);
    await click('還原窗格', pane(1));
    await click('關閉窗格', pane(1));
    await visible();
    for (let i = 3; i < 8; i++) await click(i % 2 ? '向右分割' : '向下分割', pane(0));
    assert.equal(await panes.count(), 8);
    await visible();
    assert.ok(await button('向右分割', pane(0)).isDisabled());
    await page.reload();
    await nav.waitFor();
    await tick();
    assert.equal(await panes.count(), 8);
    await visible();
    const fresh = store.create('Independent example');
    await page.goto(url + '?project=' + fresh.id + '&tab=bible&notour=1');
    await nav.waitFor();
    assert.equal(await panes.count(), 1);
    await page.evaluate(
      (k) => localStorage.setItem(k, '{"root":{"id":0,"doc":"missing","mode":"edit"},"active":0}'),
      prefKey,
    );
    await page.goto(start);
    await nav.waitFor();
    await tick();
    assert.equal(await panes.count(), 1);
    assert.deepEqual(plan(), next);
    console.log(
      'Deletion, undo, child creation, full page, dock, appearance, translation and safe layout restore passed.',
    );
  },
  {
    agent: {
      id: 'codex',
      available: () => false,
      run() {
        throw Error('No live providers');
      },
    },
  },
);
