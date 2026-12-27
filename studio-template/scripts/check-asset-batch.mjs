import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID as id } from 'node:crypto';
import { PNG } from 'pngjs';
import { createStore } from '../projects/store.mjs';
import { digest } from '../projects/files.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { inspectModel, loadModel } from '../projects/models.mjs';
import { fixture } from './studio-browser.mjs';

function artwork() {
  if (process.argv.includes('--lantern')) return readFileSync('../.studio/checks/live-lantern.png');
  const png = new PNG({ width: 80, height: 80 });
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 80; x++) {
      const radius = Math.hypot(x - 40, y - 43);
      const lit =
        radius < 23 ||
        (y >= 7 && y <= 16 && Math.abs(x - 40) < 15) ||
        (y >= 64 && y < 70 && Math.abs(x - 40) <= 20);
      const frame = (Math.abs(x - 40) < 7 && y >= 10 && y <= 22) || (radius >= 19 && radius <= 24);
      if (lit || frame) png.data.set(frame ? [13, 79, 59, 255] : [245, 159, 55, 255], (y * 80 + x) * 4);
    }
  return PNG.sync.write(png);
}
const pixels = artwork();
const events = [];
const agent = {
  id: 'codex',
  available: () => true,
  artwork: async (input) => {
    events.push(input);
    return pixels;
  },
};
let submits = 0,
  results = 0;
const meshy = {
  available: () => true,
  create: async () => {
    submits++;
    return { task: id(), resource: 'text-to-image' };
  },
  collect: async () => {
    if (!results++) throw Error('Simulate interrupted wait');
    return { bytes: pixels, credits: 3 };
  },
};
await fixture(
  async ({ root, page, url, click, shot, button }) => {
    page.setDefaultTimeout(14000);
    const store = createStore(root),
      plan = emptyPlan('Lantern Harbour');
    const png = digest(pixels);
    const version = {
      id: id(),
      created: 1,
      source: 'manual',
      format: 'png',
      name: 'Full resolution',
      blob: png,
      credit: '',
      prompt: '',
    };
    const [badge, mesh, sketch, poster, hidden] = (plan.assets = [
      'sprite',
      'model',
      'image',
      'image',
      'image',
    ].map((kind, i) => ({
      kind,
      id: id(),
      name: ['Lantern icon', 'Lantern relief', 'Entrance study', 'Festival poster', 'Private sketch'][i],
      selected: i === 0 ? version.id : null,
      versions: i === 0 ? [version] : [],
      reference: i < 2 ? png : undefined,
      sections: [],
      scenes: [],
      brief: 'Glowing lantern at dusk.',
    })));
    plan.humanOnly = [hidden.id];
    plan.sections = [
      {
        id: id(),
        title: 'Harbour colours',
        text: 'Brass #E09027, dark jade #08684c and soft paper #fff3cd.',
      },
    ];
    plan.artDirection = plan.sections[0].id;
    const item = store.make(plan, new Map([[png, pixels]]));
    const read = (i) => store.get(item.id).plan.assets[i];
    await page.addInitScript(() => {
      window.assetDraws = 0;
      const draw = WebGL2RenderingContext.prototype.drawElements;
      WebGL2RenderingContext.prototype.drawElements = function (...args) {
        if (this.canvas.closest?.('.as-preview')) window.assetDraws++;
        return draw.apply(this, args);
      };
    });
    await page.goto(url + '?project=' + item.id + '&tab=gallery&asset=' + badge.id);
    const d = page.locator('.ab-root');
    const get = (label) => d.getByLabel(label, { exact: true });
    const hit = (label) => click(label, d);
    const focus = (name) => d.locator('.ab-item').filter({ hasText: name }).getByRole('button').click();
    const done = async () => {
      await d.locator('.ab-footer [role="status"]').waitFor({ state: 'detached', timeout: 30000 });
    };
    const within = async () =>
      assert.ok(
        await d.evaluate((el) =>
          [el, ...el.querySelectorAll('.ab-left,.ab-right,.ab-main')].every(
            (node) => node.scrollWidth <= node.clientWidth + 1,
          ),
        ),
      );
    await click('Asset batch');
    await d.waitFor();
    assert.equal(await d.getByText('Private sketch').count(), 0);
    await get('Select · Lantern relief').check();
    await get('Longest edge').selectOption('96');
    await get('Triangle budget').fill('200');
    await get('Triangle budget').blur();
    await get('Select · Entrance study').check();
    await get('Generator').selectOption('codex');
    await get('Select · Festival poster').check();
    await get('Generator').selectOption('meshy');
    await focus('Lantern relief');
    await within();
    await shot('asset-batch');
    let release;
    const held = new Promise((yes) => {
      release = yes;
    });
    await page.route(
      '**/assets/pixels',
      async (route) => {
        await held;
        assert.equal(new URL(route.request().url()).hostname, '127.0.0.1');
        await route.continue();
      },
      { times: 1 },
    );
    await hit('Run local (2)');
    try {
      await hit('Pause after this item');
    } finally {
      release();
    }
    await done();
    assert.equal(read(0).versions.length, 2);
    assert.equal(read(1).versions.length, 0);
    await hit('Run local (1)');
    await d
      .locator('.ab-item')
      .filter({ hasText: 'Lantern relief' })
      .getByText('Ready', { exact: true })
      .waitFor({ timeout: 30000 });
    await done();
    assert.equal(read(0).versions.length, 2);
    assert.equal(read(0).selected, version.id);
    assert.equal(read(1).selected, null);
    assert.equal(events.length, 0);
    assert.equal(submits, 0);
    const model = loadModel(store.folder(item.id), read(1).versions[0].blob);
    const info = inspectModel(model);
    assert.ok(info.triangles > 200);
    await hit('View asset');
    await page.locator('.as-preview canvas').waitFor({ timeout: 45000 });
    await page.waitForFunction(() => window.assetDraws > 2);
    await page.evaluate(() => new Promise((yes) => requestAnimationFrame(() => requestAnimationFrame(yes))));
    await shot('pixel-relief');
    await click('Asset batch');
    await focus('Entrance study');
    const draws = await page.evaluate(() => window.assetDraws);
    await page.evaluate(
      () =>
        new Promise((yes) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(yes))),
        ),
    );
    assert.equal(await page.evaluate(() => window.assetDraws), draws, 'No WebGL draws behind a modal');
    await hit('Generate once · Codex Image');
    await d
      .locator('.ab-item')
      .filter({ hasText: 'Entrance study' })
      .getByText('Ready', { exact: true })
      .waitFor();
    assert.equal(events.length, 1);
    assert.match(events[0].prompt, /Harbour colours/);
    assert.equal(read(2).versions.length, 1);
    await focus('Festival poster');
    await hit('Generate once · Meshy CLI');
    await d.getByRole('alert').waitFor();
    assert.equal(submits, 1);
    await page.reload();
    await click('Asset batch');
    await focus('Festival poster');
    await hit('Check result');
    await d
      .locator('.ab-item')
      .filter({ hasText: 'Festival poster' })
      .getByText('Ready', { exact: true })
      .waitFor();
    assert.equal(submits, 1);
    assert.equal(results, 2);
    assert.equal(read(3).versions[0].source, 'meshy');
    await hit('Consistency');
    await hit('Run checks');
    await d
      .getByText('Checks passed', { exact: true })
      .first()
      .or(d.locator('.ab-item .problem'))
      .first()
      .waitFor();
    await done();
    await focus('Lantern relief');
    await d.locator('.ab-findings').getByText('Over triangle budget').waitFor();
    await shot('asset-checks');
    await get('Target width').fill('320');
    await focus('Lantern icon');
    await d.locator('.ab-findings').getByText('Check dimensions').waitFor();
    await page.setViewportSize({ width: 1024, height: 640 });
    await within();
    await click('Close', page.getByRole('dialog'));
    await click('Toggle light or dark mode');
    await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
    await page.reload();
    await click('素材批次處理');
    await d.waitFor();
    await within();
    const result = d.locator('.ab-action');
    await result.getByRole('status').waitFor();
    assert.ok(
      await result.evaluate((row) => {
        const status = row.querySelector('[role=status]').getBoundingClientRect();
        const action = row.querySelector('button').getBoundingClientRect();
        const region = row.closest('.ab-right').getBoundingClientRect();
        return (status.right <= action.left || status.bottom <= action.top) && action.bottom <= region.bottom;
      }),
      'The compact action must be visible without covering the result.',
    );
    await shot('asset-batch-zh');
    assert.equal(events.length, 1);
    assert.equal(submits, 1);
    assert.equal(await button('Generate once · Codex Image').count(), 0);
    console.log(
      'Asset batch passed. Only local conversions ran together. Private source hidden, approved version preserved, simulated provider calls, restart recovery, GLB preview, check warnings and narrow Chinese layout passed.',
      info,
    );
  },
  { agent, meshy },
);
