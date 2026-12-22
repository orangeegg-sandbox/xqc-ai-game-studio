// Uses the reviewed external example and a disposable project. All input is
// local. The test adapter fails immediately if any model call is attempted.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { externalScene } from '../projects/hotaru.mjs';
import { screens, screenInfo } from '../projects/hud-screens.mjs';
import { pngInfo } from '../projects/files.mjs';
const source = externalScene();
assert.ok(source.layout, 'Please use the UI edition of Hotaru Crossing.');
await fixture(
  async ({ page, root, button, click, save, shot, url }) => {
    const project = () => new URL(page.url()).searchParams.get('project');
    const read = () =>
      JSON.parse(readFileSync(join(root, 'projects', project(), 'project.json'), 'utf8')).plan;
    const calls = [];
    page.on('request', (req) => {
      if (req.method() === 'POST') calls.push(new URL(req.url()).pathname);
    });
    const previewHeaders = [];
    page.on('response', (r) => {
      if (
        r.request().resourceType() === 'document' &&
        new URL(r.url()).pathname.startsWith('/studio-game-ui/')
      )
        previewHeaders.push(r.headers()['content-security-policy']);
    });
    page.setDefaultTimeout(18000);
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof').or(page.getByRole('alert')).first().waitFor({ timeout: 27000 });
    if (!(await page.locator('.rv-proof').count()))
      throw Error(await page.getByRole('alert').first().innerText());
    await click('Game UI');
    const stage = page.locator('.gu-stage');
    const game = page.frameLocator('iframe[title="Game UI preview"]');
    const widget = (key) => page.locator('[data-widget="' + key + '"]');
    const screen = async (key) => {
      await page.getByLabel('Choose screen').selectOption(key);
      await game.locator('#game[data-screen="' + key + '"]').waitFor();
      await page.locator('.gu-hit').first().waitFor();
    };
    await widget('title').waitFor();

    const initial = read();
    const stageId = project();
    const proof = (v) =>
      JSON.parse(readFileSync(join(root, 'projects', stageId, 'evidence', v.captureId + '.json')));
    const active = () => read().hud;
    const waitText = async (sel, value) => {
      const l = game.locator(sel);
      await l.filter({ hasText: value }).waitFor();
    };
    const drag = async (id, dx, dy) => {
      const r = await widget(id).boundingBox();
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 12 });
      await page.mouse.up();
    };
    const host = await page.locator('iframe[title="Game UI preview"]').getAttribute('src');
    assert.notEqual(new URL(host).origin, new URL(url).origin);
    assert.ok(previewHeaders[0].includes('frame-ancestors ' + new URL(url).origin + ';'));
    const stages = ['title', 'arrival', 'crossing', 'shrine', 'keeper', 'lit', 'wish', 'pause', 'ending'];
    assert.deepEqual(screens, stages);
    for (const s of stages) {
      await screen(s);
      const present = await game
        .locator('[data-ui]:visible')
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.ui));
      for (const id of screenInfo[s].layers) assert.ok(present.includes(id), s + ' missing ' + id);
    }
    await screen('title');
    assert.equal(initial.hud, undefined);
    await shot('game-ui-title');
    // A ResizeObserver on the world updates its WebGL backing buffer. Looking at
    // the DOM controls alone would miss a blank world behind them.
    async function colorCount(png) {
      return page.evaluate(async (source) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + source;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 36;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, 64, 36);
        return new Set(new Uint32Array(g.getImageData(20, 10, 25, 12).data.buffer)).size;
      }, png.toString('base64'));
    }
    for (const size of ['1600', '1024', '1920', '1280']) {
      await page.getByLabel('Preview resolution').selectOption(size);
      await widget('title').waitFor();
      await game
        .locator('#game')
        .evaluate(
          (el) => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
      const colours = await colorCount(await stage.screenshot());
      assert.ok(colours > 150, 'Scene was cleared behind the UI at ' + size);
    }
    await page.getByLabel('Preview resolution').selectOption('1024');
    await widget('title').waitFor();
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Guides');
    await click('Toggle light or dark mode');
    await shot('game-ui-compact');
    assert.ok(
      await stage.evaluate(
        (el) => el.clientWidth >= 550 && el.clientWidth <= el.parentElement.clientWidth + 1,
      ),
    );
    await page.getByLabel('Preview resolution').selectOption('1920');
    await widget('title').waitFor();
    await click('More UI actions');
    const shotDone = page.waitForEvent('download');
    await click('Export screen PNG');
    assert.deepEqual(pngInfo(readFileSync(await (await shotDone).path())), { width: 1920, height: 1080 });
    await page.setViewportSize({ width: 1440, height: 900 });
    await click('Guides');
    await click('Toggle light or dark mode');
    await page.getByLabel('Preview resolution').selectOption('1280');
    await widget('title').waitFor();

    await screen('keeper');
    await page.getByRole('checkbox', { name: 'This screen only' }).check();
    await widget('dialogue').press('Shift+ArrowUp');
    await save();
    assert.equal(read().hud.draft.placements[0].y, 93);
    await screen('lit');
    assert.equal(await page.getByLabel('Position Y').inputValue(), '98');
    await screen('keeper');
    assert.equal(await page.getByLabel('Position Y').inputValue(), '93');
    await click('Add text');
    await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Teahouse');
    await click('Stamp');
    await save();
    await game.locator('.custom-label.seal').filter({ hasText: 'Teahouse' }).waitFor();
    await shot('hud-label');
    await click('Delete label');
    await page.getByRole('checkbox', { name: 'This screen only' }).uncheck();
    await save();
    await screen('title');

    await click('More UI actions');
    const onDownload = page.waitForEvent('download');
    await click('Download ui.json');
    const pack = JSON.parse(readFileSync(await (await onDownload).path()));
    assert.deepEqual(pack, active().draft);
    const importFile = async (values) => {
      await click('More UI actions');
      const pick = page.waitForEvent('filechooser');
      await click('Import ui.json');
      await (
        await pick
      ).setFiles({
        name: 'ui.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(values)),
      });
    };
    await importFile({ ...pack, unexpected: true });
    await page.getByRole('alert').filter({ hasText: 'invalid' }).waitFor();
    assert.deepEqual(active().draft, pack);
    await importFile(source.layout);
    await page.getByRole('dialog').waitFor({state:'hidden'});
    await page.locator('.gu-status').filter({hasText:'Matches game'}).waitFor();
    await save();
    assert.deepEqual(active().draft, source.layout);
    await page.reload();
    await widget('title').waitFor();

    await click('In game');
    await page.locator('.gu-loading').waitFor({ state: 'hidden' });
    await click('Draft');
    await widget('title').waitFor();
    await page.getByLabel('Subtitle', { exact: true }).fill('NIGHT OF THE FIREFLIES');
    await save();
    await waitText('#intro', 'NIGHT OF THE FIREFLIES');
    await drag('title', 65, -11);
    await save();
    const newx = active().draft.widgets.title.x;
    console.log('moved', newx);
    assert.ok(newx > 9);
    assert.equal(active().applied, undefined);
    await click('Undo');
    await save();
    assert.equal(active().draft.widgets.title.x, 9);
    await click('Redo');
    await save();
    assert.equal(active().draft.widgets.title.x, newx);
    await click('In game');
    await waitText('#intro', 'HOTARU CROSSING');
    await click('Draft');
    await waitText('#intro', 'NIGHT OF THE FIREFLIES');
    await screen('arrival');
    await click('Top right');
    await page.getByRole('alert').filter({ hasText: 'Panels overlap' }).waitFor();
    assert.ok(await button('Apply & compare').isDisabled());
    await save();
    const invalid = read();
    await screen('keeper');
    await click('Apply & compare');
    await page.getByRole('button', { name: /Open affected screen/ }).waitFor({ timeout: 36000 });
    assert.deepEqual(read(), invalid, 'A hidden screen conflict must block publication');
    await page.getByRole('button', { name: /Open affected screen/ }).click();
    await widget('objective').waitFor();
    assert.equal(await page.getByLabel('Preview resolution').inputValue(), '1024');
    await page.getByLabel('Preview resolution').selectOption('1280');
    await widget('objective').waitFor();
    await click('Reset layer');
    await page.getByRole('alert').filter({ hasText: 'Panels overlap' }).waitFor({ state: 'hidden' });
    await click('Cedar');
    await click('Mint');
    await page.getByLabel('Objective', { exact: true }).fill('Visit the keeper');
    await save();
    await waitText('#instruction', 'Visit the keeper');
    await widget('objective').press('ArrowRight');
    await save();
    assert.equal(active().draft.widgets.objective.x, 2);
    await click('Test here');
    await game.locator('#game:not([data-frozen])').waitFor();
    await game.locator('#action').click();
    await waitText('#action', '交談');
    await page.keyboard.press('e');
    await game.locator('#message:not([hidden])').waitFor();
    await page.keyboard.press('Escape');
    await widget('objective').waitFor();
    console.log('in-place test passed');
    await screen('keeper');
    await page
      .getByRole('textbox', { name: 'Dialogue line', exact: true })
      .fill('Take the lantern across the bridge. I will keep the tea warm.');
    await save();
    await waitText('#line', 'Take the lantern');
    await shot('interface-draft');
    await click('Compare draft');
    await page.locator('.rv-proof summary').filter({ hasText: 'Draft capture' }).waitFor({ timeout: 36000 });
    assert.equal(active().applied, undefined);
    assert.equal(read().reviews[1].versions.length, 2);
    await click('Edit UI');
    await widget('dialogue').waitFor();
    await waitText('#line', 'Take the lantern');
    await click('Apply & compare');
    await page.locator('.rv-proof').or(page.getByRole('alert')).first().waitFor({ timeout: 30000 });
    if (!(await page.locator('.rv-proof').count()))
      throw Error(await page.getByRole('alert').first().innerText());
    await shot('interface-comparison');
    const after = read();
    const change = after.reviews[1];
    console.log(
      change.name,
      change.versions.map((v) => v.side + '-' + v.blob.slice(0, 7)),
    );
    assert.equal(change.hudScreen, 'keeper');
    assert.equal(change.versions.length, 4);
    assert.notEqual(change.versions[0].blob, change.versions[1].blob);
    assert.equal(proof(change.versions[1]).hudScreen, 'keeper');
    assert.deepEqual(after.reviews[0], initial.reviews[0]);
    assert.equal(after.hud.applied.theme, 'cedar');
    const gameTab = page.waitForEvent('popup');
    await click('Play');
    const gameLive = await gameTab;
    await gameLive.locator('html[data-ready=true]').waitFor();
    assert.equal(await gameLive.locator('#intro .latin').textContent(), 'NIGHT OF THE FIREFLIES');
    await gameLive.keyboard.press('e');
    assert.equal(await gameLive.locator('#instruction').textContent(), 'Visit the keeper');
    await gameLive.keyboard.press('e');
    await gameLive.locator('#action:visible').filter({ hasText: '交談' }).waitFor();
    await gameLive.keyboard.press('e');
    assert.match(await gameLive.locator('#line').textContent(), /Take the lantern/);
    await gameLive.close();
    await page.bringToFront();
    console.log('verified live game');
    await click('Game UI');
    await widget('dialogue').waitFor();
    await click('More UI actions');
    await click('Load previous as draft');
    await save();
    assert.deepEqual(active().draft, source.layout);
    await click('Apply & compare');
    await page.locator('.rv-proof').waitFor({ timeout: 26000 });
    const restored = read();
    assert.deepEqual(restored.hud.applied, source.layout);
    assert.equal(restored.reviews[1].versions.length, 6);
    const newest = restored.reviews[1].versions.at(-1);
    assert.equal(proof(newest).build, proof(change.versions[0]).build);
    assert.deepEqual(restored.hud.applied, after.hud.previous);
    const png = (v) => readFileSync(join(root, 'projects', stageId, 'media', v.blob + '.png'));
    const [delta] = await compare(page, [png(change.versions[0]), png(newest)]);
    console.log('Restored screen per-pixel difference', delta);
    // Browser edge antialiasing can differ by a few low-order values.
    assert.ok(delta.count < 360 && delta.max <= 24, 'A visibly different interface survived restore');
    assert.equal(externalScene().build, source.build);
    assert.equal(
      calls.some((v) => v.includes('/agent/') || v.includes('/characters/art')),
      false,
    );
    const backupReady = page.waitForEvent('download');
    await click('Export backup');
    const backup = JSON.parse(readFileSync(await (await backupReady).path()));
    assert.deepEqual(backup.plan.hud, restored.hud);
    console.log(
      'Verified editing, isolated test, JSON and PNG export, draft compare, activation in Play, original art and rollback.',
    );
  },
  {
    agent: {
      id: 'test',
      available: () => false,
      async run() {
        throw Error('No model in this check');
      },
    },
  },
);
async function compare(page, files) {
  return page.evaluate(
    async (inputs) => {
      const data = await Promise.all(
        inputs.map(async (source) => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + source;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, img.width, img.height);
        }),
      );
      const { width: w, height: h, data: a } = data[0];
      return data.slice(1).map(({ data: b }) => {
        let count = 0,
          delta = 0,
          boxes = [w, h, 0, 0],
          max = 0,
          high = 0,
          top = 0;
        for (let j = 0; j < a.length; j += 4) {
          const d = Math.max(
            Math.abs(a[j] - b[j]),
            Math.abs(a[j + 1] - b[j + 1]),
            Math.abs(a[j + 2] - b[j + 2]),
            Math.abs(a[j + 3] - b[j + 3]),
          );
          if (!d) continue;
          const x = (j / 4) % w,
            y = Math.floor(j / (4 * w));
          if (y < 680) top++;
          if (d > 4) high++;
          boxes[0] = Math.min(boxes[0], x);
          boxes[1] = Math.min(boxes[1], y);
          boxes[2] = Math.max(boxes[2], x);
          boxes[3] = Math.max(boxes[3], y);
          count++;
          delta += d;
          max = Math.max(max, d);
        }
        return { count, top, delta, max, high, boxes };
      });
    },
    files.map((f) => f.toString('base64')),
  );
}
