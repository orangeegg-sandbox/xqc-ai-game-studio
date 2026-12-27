import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { digest } from '../projects/files.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createObject } from '../projects/objects.mjs';
import { agentPlan } from '../projects/audience.mjs';
import { emptyScreen, makeLayer } from '../projects/screen-layout.mjs';

await fixture(
  async ({ root, page, url, click, button, save, shot }) => {
    const service = createStore(root),
      plan = emptyPlan('Lantern Harbour');
    const first = createObject(plan, { title: 'Ferry gate', body: 'Choose a crossing.', kind: 'interface' });
    const second = createObject(plan, { title: 'Timetable', body: 'Read the timetable.', kind: 'interface' });
    const third = createObject(plan, { title: 'Return tickets', body: '', kind: 'interface' });
    const img = readFileSync('public/harbour-target.png'),
      hash = digest(img);
    const frame = (first.layout = emptyScreen());
    const layer = (kind, name, x, y, width, height, options = {}) => ({
      ...makeLayer(frame, kind, name),
      x,
      y,
      width,
      height,
      ...options,
    });
    const panel = layer('panel', 'Departure panel', 910, 470, 340, 210, { fill: '#112438', opacity: 95 });
    const text = layer('text', 'Destination', 930, 488, 300, 64, {
      text: 'North Pier · 最後一班渡輪',
      fontSize: 42,
    });
    const next = layer('button', 'Departure time', 930, 580, 300, 74, {
      text: 'See timetable',
      target: second.id,
      fontSize: 26,
      fill: '#4675af',
    });
    frame.layers = [makeLayer(frame, 'image', 'Pier', hash, true), panel, text, next];
    second.layout = {
      ...emptyScreen(),
      layers: [layer('button', 'Back', 500, 400, 280, 90, { text: 'Back', target: first.id })],
    };
    third.layout = { ...emptyScreen(), layers: [makeLayer(frame, 'image', 'Pier', hash, true)] };
    const project = service.make(plan, new Map([[hash, img]]));
    const read = () => service.get(project.id);
    const layout = () => read().plan.sections[0].layout;
    page.setDefaultTimeout(15000);
    await page.goto(url + '?project=' + project.id + '&tab=ui-hud&notour=1');
    const header = page.locator('.studio-top');
    const main = page.locator('.screen-design');
    const inspector = page.locator('.sl-inspector');
    const stage = page.locator('.sl-frame');
    const canvas = stage.locator('canvas');
    const dialog = page.getByRole('dialog').last();
    const field = (name, base = inspector) => base.getByLabel(name, { exact: true });
    const pick = (name) => click(name, page.locator('.sl-layers'));
    const constraints = async () => inspector.locator('.sl-constraints summary').click();
    const number = async (name, value, base = inspector) => {
      await field(name, base).fill(String(value));
      await field(name, base).blur();
    };
    const size = async (w, h) => {
      await page.waitForFunction(
        ([w, h]) => {
          const c = document.querySelector('.sl-frame canvas');
          return c && c.width === w && c.height === h;
        },
        [w, h],
      );
    };
    const screenshot = async () => {
      const download = page.waitForEvent('download');
      await click('Export PNG', main);
      return readFileSync(await (await download).path());
    };
    await size(1280, 720);
    await click('Layout checks', main);
    await dialog.getByText('Text is clipped').click();
    assert.equal(await field('Layer name').inputValue(), 'Destination');
    await field('Fit text').check();
    await inspector.getByText(/Rendered size/).waitFor();
    await pick('Departure panel');
    await constraints();
    await inspector.getByRole('button', { name: /Group inside/ }).click();
    await save();
    assert.equal(layout().layers[2].parent, panel.id);
    assert.equal(layout().layers[3].parent, panel.id);
    await inspector.getByRole('button', { name: /Release children/ }).click();
    await save();
    assert.equal(layout().layers[2].parent, undefined);
    await inspector.getByRole('button', { name: /Group inside/ }).click();
    await field('Horizontal').selectOption('end');
    await field('Vertical').selectOption('end');
    await field('Keep inside safe area').check();
    await field('Reusable component').check();
    await save();
    await click('Screen', inspector);
    await field('Safe area').selectOption('tv');
    await main.locator('.sl-safe').waitFor();
    await inspector.getByText('Custom insets').click();
    await number('Right inset (%)', 6);
    await save();
    assert.equal(layout().insets.right, 6);
    await pick('Departure panel');
    await constraints();
    await click('Toggle light or dark mode', header);
    await shot('screen-constraints');
    // The child moves with the panel, with one undo record for the whole operation.
    const original = layout();
    await number('X', 768);
    await save();
    assert.equal(layout().layers[2].x, 788);
    await page.keyboard.press('Control+z');
    await save();
    assert.deepEqual(layout(), original);
    await click('Lock layer', inspector);
    await pick('Destination');
    assert.ok(await field('Display text').isDisabled());
    await pick('Departure panel');
    await click('Unlock layer', inspector);
    await click('Hide layer', inspector);
    assert.equal(await stage.locator('.sl-hit').count(), 1);
    await click('Show layer', inspector);
    await save();
    const before = read();
    await click('Preview', main);
    await field('Preview size', main).selectOption('1680×720');
    await size(1680, 720);
    await shot('screen-ultrawide');
    await field('Preview size', main).selectOption('390×844');
    await field('Preview safe area', main).selectOption('phone');
    await size(390, 844);
    await shot('screen-portrait');
    const small = await screenshot();
    assert.deepEqual([PNG.sync.read(small).width, PNG.sync.read(small).height], [390, 844]);
    await click('Safe area guide', main);
    assert.equal(await main.locator('.sl-safe').count(), 0);
    assert.deepEqual(await screenshot(), small);
    await click('See timetable', stage);
    await main.locator('h2').filter({ hasText: 'Timetable' }).waitFor();
    await size(390, 844);
    await click('Back', stage);
    await main.locator('h2').filter({ hasText: 'Ferry gate' }).waitFor();
    await size(390, 844);
    await field('Preview size', main).selectOption('custom');
    await number('Width', 240, main);
    await number('Height', 260, main);
    await size(240, 260);
    await click('Layout checks', main);
    await dialog.getByText('Constrained to fit').first().waitFor();
    await click('Close', dialog);
    assert.deepEqual(read(), before);
    await field('Preview size', main).selectOption('1680×720');
    await click('Compare draft', main);
    await page.locator('.rv-slot.side-B img').first().waitFor();
    await save();
    const review = read().plan.reviews.at(-1);
    assert.match(review.versions.at(-1).label, /1680×720/);
    await click('Edit layout');
    await size(1280, 720);
    await click('Timetable', main.locator('.sl-screens'));
    await click('Components', main);
    await dialog.locator('button').filter({ hasText: 'Departure panel' }).click();
    await save();
    const member = read().plan.sections[1].layout;
    assert.equal(member.layers.length, 4);
    assert.ok(member.layers[1].id !== panel.id && member.layers[2].parent === member.layers[1].id);
    assert.equal(member.layers[3].target, null);
    assert.ok(!member.layers.some((l) => l.styleLink));

    const screen = (name) => click(name, main.locator('.sl-screens'));
    const linked = () => read().plan.sections[2].layout;
    const reviewStyles = () => click('Review styles', inspector);
    const undo = async () => {
      await page.keyboard.press('Control+z');
      await save();
    };
    await screen(third.title);
    await click('Components', main);
    await field('Link styles for manual updates', dialog).check();
    await dialog.getByRole('button', { name: /Insert linked copy/ }).click();
    await number('X', 730);
    await field('Layer name').fill('Return panel');
    await pick('Destination');
    await field('Display text').fill('Harbour return');
    await click('Lock layer', inspector);
    await pick('Departure time');
    await field('Display text').fill('Return to gate');
    await field('Open screen').selectOption(first.id);
    await save();
    const local = linked();
    assert.ok(local.layers[1].styleLink);
    await screen(first.title);
    await pick('Departure panel');
    await field('Fill').fill('#44312b');
    await number('Radius', 34);
    await pick('Departure time');
    await field('Fill').fill('#a65325');
    await number('Font size', 31);
    await pick('Destination');
    await field('Color').fill('#f2c877');
    await save();
    assert.deepEqual(linked(), local);
    assert.deepEqual(read().plan.sections[1].layout, member);
    await screen(third.title);
    await pick('Return panel');
    await reviewStyles();
    await dialog.getByText('Affected layers · 2').waitFor();
    await dialog.getByText(/Skipped locked.*1/).waitFor();
    const rendered = () => dialog.locator('canvas').evaluateAll((nodes) => nodes.map((c) => c.toDataURL()));
    const [beforeStyles, afterStyles] = await rendered();
    assert.ok(beforeStyles && afterStyles && beforeStyles !== afterStyles);
    await shot('screen-linked-styles');
    await click('Cancel', dialog);
    assert.deepEqual(linked(), local);
    await page.setViewportSize({ width: 690, height: 625 });
    assert.ok(await inspector.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
    await reviewStyles();
    assert.ok(await dialog.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
    await click('Apply styles', dialog);
    await save();
    const applied = linked();
    const [background, box, label, action] = local.layers;
    assert.deepEqual(applied.layers, [
      background,
      { ...box, fill: '#44312b', radius: 34 },
      label,
      { ...action, fill: '#a65325', fontSize: 31 },
    ]);
    await undo();
    assert.deepEqual(linked(), local);
    await page.keyboard.press('Control+y');
    await save();
    assert.deepEqual(linked(), applied);
    await page.reload();
    await size(1280, 720);
    await reviewStyles();
    await dialog.getByText('No style changes to apply.').waitFor();
    await click('Detach styles', dialog);
    await save();
    assert.ok(!linked().layers[1].styleLink);
    assert.equal(linked().layers[1].originScreen, first.id);
    await undo();
    assert.deepEqual(linked(), applied);
    await page.setViewportSize({ width: 1440, height: 900 });
    await screen(first.title);
    await pick('Departure panel');
    await inspector.getByTitle('Delete layer').click();
    await save();
    await screen(third.title);
    await pick('Return panel');
    await reviewStyles();
    await dialog.getByText(/original is unavailable/).waitFor();
    assert.equal(await button('Apply styles', dialog).count(), 0);
    await page.keyboard.press('Escape');
    await undo();
    await screen(first.title);
    await main.locator('.sl-title .da-access').click();
    await save();
    assert.equal(agentPlan(read().plan).sections.length, 0);
    await screen(third.title);
    await pick('Return panel');
    await reviewStyles();
    await dialog.getByText(/original is unavailable/).waitFor();
    assert.doesNotMatch(await dialog.innerText(), /Departure panel|Ferry gate/);
    await click('Cancel', dialog);
    await click('Components', main);
    await dialog.getByText('No shared components yet.').waitFor();
    await click('Close', dialog);
    await undo();
    assert.deepEqual(linked(), applied);
    assert.deepEqual(read().plan.sections[1].layout, member);
    await click('Ferry gate', main.locator('.sl-screens'));
    await pick('Destination');
    await constraints();
    assert.equal(await field('Container').inputValue(), panel.id);
    await field('Container').selectOption('');
    await save();
    assert.equal(layout().layers[2].parent, undefined);
    await field('Container').selectOption(panel.id);
    await save();
    await page.reload();
    await size(1280, 720);
    assert.equal(await field('Layer name').inputValue(), 'Destination');
    await constraints();
    assert.equal(await field('Container').inputValue(), panel.id);
    await click('Settings', header);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('關閉', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await shot('screen-constraints-zh');
    await click('切換淺色或深色模式', header);
    await screen(third.title);
    await pick('Destination');
    await click('解鎖圖層', inspector);
    await pick('Return panel');
    await click('核對樣式', inspector);
    await dialog.getByText('受影響圖層 · 1').waitFor();
    await shot('screen-linked-styles-zh');
    await click('取消', dialog);
    await screen(first.title);
    await click('預覽', main);
    await field('預覽尺寸', main).selectOption('720×1280');
    await size(720, 1280);
    await click('Studio 對話', header);
    for (const width of [1024, 888, 1366]) {
      await page.setViewportSize({ width, height: 640 });
      assert.ok(await main.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
      assert.ok(await canvas.evaluate((c) => c.clientWidth >= 80 && c.clientHeight >= 80));
    }
    console.log(
      'Responsive screens passed: locks, fit, safe areas, independent and linked copies, private or missing sources, style review, detach, undo, reload, previews, PNG, comparison and bilingual compact UI.',
    );
  },
  { agent: { available: () => false } },
);
