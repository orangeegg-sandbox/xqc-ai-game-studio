import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { fixture, pickChatAgent, pickMode } from './studio-browser.mjs';

const calls = [];
await fixture(
  async ({ page, root, click, button, shot, save }) => {
    page.setDefaultTimeout(11000);
    const header = page.locator('header.studio-top'),
      nav = header.locator('nav');
    const dialog = page.getByRole('dialog').last();
    const main = page.locator('.screen-design');
    const inspector = main.locator('.sl-inspector');
    const tools = main.locator('.sl-tools');
    const frame = main.locator('.sl-frame');
    const label = (name, scope = page) => scope.getByLabel(name, { exact: true });
    const screen = (title) => main.locator('.sl-screens').getByRole('button', { name: title, exact: true });
    const layer = (name) => main.locator('.sl-layers').getByRole('button', { name, exact: true });
    const setField = async (name, value) => {
      const control = label(name, inspector);
      await control.fill(String(value));
      await control.blur();
    };
    const drag = async (locator, dx, dy) => {
      const box = await locator.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 6 });
      await page.mouse.up();
    };
    const create = async (title) => {
      await click('New screen');
      await label('Screen name', dialog).fill(title);
      await label('Description', dialog).fill('A first choice at the ferry gate.');
      await click('Create screen', dialog);
      await main.locator('h2').filter({ hasText: title }).waitFor();
      await save();
    };
    await click('My projects');
    await click('New project', dialog);
    await label('Project name', dialog).fill('Lantern Harbour');
    await click('Create project', dialog);
    await page.locator('.cx-rail').waitFor();
    const project = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', project, 'project.json'), 'utf8'));
    const layout = () => read().plan.sections.find((s) => s.title === 'Ferry gate').layout;
    await click('Game UI', nav);
    await create('Ticket counter');
    const before = read();
    await click('Start layout', main);
    await frame.waitFor();
    await click('Preview', main);
    await click('Layout', main);
    assert.deepEqual(read(), before);
    await click('Text', tools);
    await setField('Display text', 'Choose a ticket');
    await save();
    const destination = read().plan.sections.find((s) => s.title === 'Ticket counter').id;
    await create('Ferry gate');
    await click('Reference', main);
    await label('Add reference file', main).setInputFiles('public/harbour-target.png');
    await click('Use as background', main);
    await frame.waitFor();
    await save();
    assert.ok(layout().layers[0].locked);
    await click('Panel', tools);
    await setField('Layer name', 'Route panel');
    await setField('Width', 366);
    await setField('Height', 222);
    await setField('X', 60);
    await setField('Y', 411);
    await setField('Opacity (%)', 94);
    await click('Text', tools);
    await setField('Layer name', 'Route name');
    await setField('Display text', 'North Pier');
    await setField('Font size', 34);
    await setField('Width', 300);
    await setField('Height', 50);
    await setField('X', 93);
    await setField('Y', 432);
    await click('Meter', tools);
    await setField('Layer name', 'Boarding time');
    await setField('Width', 280);
    await setField('Height', 9);
    await setField('X', 103);
    await setField('Y', 499);
    await setField('Value (%)', 81);
    await click('Button', tools);
    await setField('Layer name', 'Ticket action');
    await setField('Display text', 'Buy a ticket');
    await setField('Width', 280);
    await setField('Height', 62);
    await setField('Font size', 24);
    await setField('X', 103);
    await setField('Y', 536);
    await inspector.getByLabel('Open screen').selectOption(destination);
    await save();
    assert.equal(layout().layers.length, 5);
    const original = layout().layers.at(-1);
    assert.equal(original.target, destination);
    assert.equal(original.x, 103);
    await shot('screen-layout');
    await click('Toggle light or dark mode', header);
    await shot('screen-layout-dark');
    await click('Settings', header);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('關閉', dialog);
    await shot('screen-layout-zh');
    await click('設定', header);
    await dialog.getByLabel('介面語言').selectOption('en');
    await click('Close', dialog);
    await click('Preview', main);
    await shot('screen-preview');
    await click('Buy a ticket', frame);
    await main.locator('h2').filter({ hasText: 'Ticket counter' }).waitFor();
    await main.getByTitle('Back', { exact: true }).click();
    await main.locator('h2').filter({ hasText: 'Ferry gate' }).waitFor();
    await click('Layout', main);
    await layer('Ticket action').click();
    const target = button('Ticket action', frame);
    await target.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await save();
    assert.equal(layout().layers.at(-1).x, 113);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(layout().layers.at(-1).x, 103);
    await drag(target, 36, -12);
    await save();
    const moved = layout().layers.at(-1);
    assert.ok(moved.y < original.y && moved.x > original.x);
    await drag(button('Resize layer', frame), 21, 10);
    await save();
    assert.ok(layout().layers.at(-1).width > moved.width);
    await inspector.getByTitle('Duplicate layer').click();
    await inspector.getByTitle('Move backward').click();
    await save();
    assert.equal(layout().layers.at(-2).name, 'Ticket action 2');
    await click('Lock layer', inspector);
    assert.ok(await label('Layer name', inspector).isDisabled());
    await click('Hide layer', inspector);
    assert.equal(await button('Ticket action 2', frame).count(), 0);
    await click('Unlock layer', inspector);
    await inspector.getByTitle('Delete layer').click();
    await save();
    assert.equal(layout().layers.length, 5);
    await page.reload();
    await frame.waitFor();
    await label('Frame size', inspector).selectOption('720×1280');
    await save();
    assert.equal(layout().height, 1280);
    await label('Frame size', inspector).selectOption('1280×720');
    await click('Image', tools);
    await dialog.locator('.sl-images button').first().click();
    await inspector.getByTitle('Delete layer').click();
    await save();
    const download = page.waitForEvent('download');
    await click('Export PNG', tools);
    const file = await download;
    const png = PNG.sync.read(readFileSync(await file.path()));
    assert.deepEqual([png.width, png.height], [1280, 720]);
    const sample = frame.locator('canvas');
    assert.deepEqual(
      [...png.data.subarray(0, 4)],
      await sample.evaluate((el) => Array.from(el.getContext('2d').getImageData(0, 0, 1, 1).data)),
    );
    await click('Compare draft', tools);
    await page.locator('.rv-slot.side-B img').first().waitFor();
    await save();
    const review = read().plan.reviews[0];
    assert.equal(review.versions[0].blob, layout().layers[0].blob);
    assert.deepEqual(review.versions[1].layoutInputs, [layout().layers[0].blob]);
    assert.equal(review.active, review.versions[1].id);
    await click('Edit layout');
    await click('Compare draft', tools);
    await page.locator('.rv-slot.side-B img').first().waitFor();
    await save();
    assert.equal(read().plan.reviews.length, 1);
    assert.equal(read().plan.reviews[0].versions.length, 2);
    await click('Pin');
    const plane = page.locator('.rv-slot.side-B .sf-plane');
    const rect = await plane.boundingBox();
    const timer = layout().layers.find((l) => l.name === 'Boarding time');
    await plane.click({
      position: {
        x: (rect.width * (timer.x + timer.width)) / layout().width,
        y: (rect.height * (timer.y + timer.height / 2)) / layout().height,
      },
    });
    await page.getByLabel('Annotation comment').fill('Keep the boarding timer visible.');
    await save();
    await shot('screen-compare');
    await click('Edit layout');
    await layer('Boarding time').click();
    await setField('Value (%)', 63);
    await click('Compare draft', tools);
    await page.locator('.rv-slot.side-B img').first().waitFor();
    await save();
    const revised = read().plan.reviews[0];
    assert.equal(revised.versions.length, 3);
    assert.notEqual(revised.active, review.active);
    assert.equal(revised.notes[0].version, review.active);
    assert.equal(revised.notes[0].comment, 'Keep the boarding timer visible.');
    await click('Game UI', nav);
    await screen('Ticket counter').click();
    await screen('Ferry gate').click();
    await click('Game Bible', main);
    const section = page.locator('section[data-section-id]').filter({
      has: page.getByLabel('Section title', { exact: true }).filter({ hasText: 'Ferry gate' }),
    });
    await click('Open in Game UI', section);
    await main.locator('h2').filter({ hasText: 'Ferry gate' }).waitFor();
    await layer('Ticket action').click();
    await click('Create task', inspector);
    assert.match(
      await dialog.locator('select option:checked').innerText(),
      /Game UI · Ferry gate · Ticket action/,
    );
    await click('Create task', dialog);
    await button('Open linked item').waitFor();
    await save();
    assert.equal(read().plan.tasks[0].target.layer, original.id);
    await page.reload();
    await click('Open linked item');
    assert.equal(await label('Layer name', inspector).inputValue(), 'Ticket action');
    await page.waitForURL((url) => url.searchParams.get('layer') === original.id);
    await page.reload();
    assert.equal(await label('Layer name', inspector).inputValue(), 'Ticket action');
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Studio chat', header);
    const chat = page.locator('.sf-chat');
    await chat.locator('[data-chat-scope=section]').filter({ hasText: 'Ferry gate' }).waitFor();
    await chat.locator('[data-chat-scope=section]').filter({ hasText: 'Ticket action' }).waitFor();
    await label('Chat message', chat).fill('Check the layout.');
    await click('Send plan', chat);
    await chat.locator('.chat-turn[data-status=answered]').waitFor();
    assert.match(JSON.stringify(calls), /Buy a ticket/);
    assert.equal(calls[0].context.selection.layer, original.id);
    assert.equal(await main.evaluate((e) => !!e.closest('[inert]')), false);
    await shot('screen-layout-chat');
    await pickChatAgent(page, 'local');
    await pickMode(page, 'Plan');
    await click('Project access', chat);
    await click('Edit project', chat.locator('.ct-access-options'));
    await label('Chat message', chat).fill('Set layer text to "Board the ferry"');
    await click('Send plan', chat);
    await button('Approve plan', chat).waitFor();
    assert.equal(layout().layers.at(-1).text, 'Buy a ticket');
    await chat.locator('.cp-diff').filter({ hasText: 'Game UI' }).waitFor();
    await click('Approve plan', chat);
    await chat.locator('.chat-turn[data-status=updated]').waitFor();
    assert.equal(layout().layers.at(-1).text, 'Board the ferry');
    await pickMode(page, 'Auto');
    await label('Chat message', chat).fill('新增文字「碼頭」');
    await click('Run Auto', chat);
    await chat.locator('.chat-turn[data-status=updated]').nth(1).waitFor();
    assert.equal(layout().layers.at(-1).text, '碼頭');
    assert.equal(calls.length, 1);
    await click('Close chat', chat);
    await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
    await page.reload();
    await layer('碼頭').click();
    await inspector.getByTitle('刪除圖層').click();
    await layer('Ticket action').click();
    await shot('screen-layout-zh-compact');
    for (const selector of ['.sl-head', '.sl-canvas', '.sl-tools', '.sl-inspector']) {
      assert.ok(await page.locator(selector).evaluate((e) => e.scrollWidth <= e.clientWidth + 1), selector);
    }
    await page.evaluate(() => localStorage.setItem('studio:language', 'en'));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await click('Image', tools);
    await label('Upload image file', dialog).setInputFiles('public/teahouse-study.png');
    await label('Image fit', inspector).waitFor();
    await save();
    const restoredLayer = layout().layers.at(-1);
    assert.equal(restoredLayer.kind, 'image');
    assert.notEqual(restoredLayer.blob, layout().layers[0].blob);
    const backup = page.waitForEvent('download');
    await click('Export backup');
    const data = readFileSync(await (await backup).path());
    await click('My projects');
    await label('Import backup file').setInputFiles({
      name: 'screens.json',
      mimeType: 'application/json',
      buffer: data,
    });
    await page.waitForURL(
      (u) => u.searchParams.get('project') !== project && !!u.searchParams.get('project'),
    );
    await click('Game UI', nav);
    await screen('Ferry gate').click();
    await layer(restoredLayer.name).click();
    await button('Export PNG', tools).click();
    assert.equal(await label('Layer name', inspector).inputValue(), restoredLayer.name);
    const restored = JSON.parse(
      readFileSync(
        join(root, 'projects', new URL(page.url()).searchParams.get('project'), 'project.json'),
        'utf8',
      ),
    );
    assert.deepEqual(restored.plan.sections, read().plan.sections);
    assert.deepEqual(restored.plan.reviews, read().plan.reviews);
    assert.equal(restored.plan.tasks[0].target.layer, original.id);
    console.log(
      'Verified screen layout, preview links, drag, keyboard, resize, undo, layers, PNG export, comparison, Chat focus, offline Plan and Auto, and Chinese UI.',
    );
  },
  {
    agent: {
      id: 'codex',
      available: () => true,
      async check() {
        return { name: 'Codex', version: 'fixture', images: true };
      },
      async run(input) {
        calls.push(input);
        return {
          decision: 'answer',
          reply: 'Review complete.',
          checks: [],
          ...(input.context.project ? { operations: null } : { nextX: null }),
        };
      },
    },
  },
);
