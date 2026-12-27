import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { emptyPlan } from '../projects/model.mjs';
import { digest } from '../projects/files.mjs';
import { createStore } from '../projects/store.mjs';
import { writeBibleImage } from '../projects/markdown-images.mjs';
import { fixture } from './studio-browser.mjs';

// A real browser canvas with a runtime discount. The custom adapter receives
// the price actually shown at checkout. The Unity and Unreal projects below
// verify kit packaging only. Neither editor starts during this check.
async function kiosk(context) {
  const page = await context.newPage();
  await page.setContent('<canvas width="1024" height="576"></canvas><button>Apply discount</button>');
  await page.evaluate(() => {
    const paint = document.querySelector('canvas').getContext('2d');
    const shop = { price: 55, route: 'Pier 3' };
    function draw() {
      const rect = (x, y, w, h, c) => {
        paint.fillStyle = c;
        paint.fillRect(x, y, w, h);
      };
      const text = (x, y, msg, style, c) => {
        paint.fillStyle = c;
        paint.font = style;
        paint.fillText(msg, x, y);
      };
      const circle = (x, y, r, c) => {
        paint.fillStyle = c;
        paint.beginPath();
        paint.arc(x, y, r, 0, Math.PI * 2);
        paint.fill();
      };
      rect(0, 0, 1024, 576, '#132d36');
      rect(26, 26, 972, 524, '#23444c');
      rect(37, 37, 950, 502, '#142f39');
      for (let i = 0; i < 13; i++) rect(0, 410 + i * 14, 1024, 4, '#1c3b46');
      circle(778, 143, 68, '#fbd694');
      rect(0, 155, 1024, 13, '#142f39');
      rect(0, 182, 1024, 4, '#142f39');
      text(128, 142, 'NIGHT FERRY', 'bold 43px sans-serif', '#fbd694');
      text(128, 175, 'H A R B O U R    L I N E', '16px sans-serif', '#afcec7');
      rect(128, 242, 768, 192, '#efdfb6');
      for (let i = 0; i < 11; i++) rect(560, 242 + 18 * i, 2, 10, '#7a8374');
      for (const x of [128, 896]) circle(x, 338, 16, '#142f39');
      text(177, 305, 'Boarding', '23px sans-serif', '#535f53');
      text(177, 383, shop.route, 'bold 60px sans-serif', '#162d34');
      text(602, 305, 'One way', '23px sans-serif', '#535f53');
      text(602, 383, String(shop.price), 'bold 60px sans-serif', '#162d34');
      text(703, 382, 'coins', '30px sans-serif', '#535f53');
    }
    document.querySelector('button').onclick = () => {
      shop.price -= 8;
      draw();
    };
    window.snapshot = () => ({
      scene: 'Harbor.level.json',
      values: { price: shop.price, route: shop.route },
    });
    draw();
  });
  const original = await page.locator('canvas').screenshot();
  await page.getByRole('button').click();
  const png = await page.locator('canvas').screenshot();
  const observed = await page.evaluate(() => window.snapshot());
  await page.close();
  return { original, png, observed };
}

function project(store, original) {
  const plan = emptyPlan('Night Ferry');
  const section = id(),
    price = id(),
    route = id(),
    blob = digest(original);
  plan.sections = [
    {
      id: section,
      title: 'Harbor ticket kiosk',
      text: 'Check the fare during the festival.\n\n' + writeBibleImage({ blob, name: 'Standard ticket' }),
      object: {
        kind: 'custom',
        asset: null,
        properties: [
          { id: price, name: 'Ticket price', value: '55 coins' },
          { id: route, name: 'Departure point', value: 'Pier 3' },
        ],
      },
    },
  ];
  plan.connectors = [
    {
      manifest: {
        format: 'studio-values-plugin-1',
        id: 'kiosk',
        version: 1,
        name: 'Ferry ticket',
        engines: ['custom', 'unity', 'unreal'],
        fields: [
          { key: 'price', label: 'Ticket price', type: 'number', unit: 'coins' },
          { key: 'route', label: 'Boarding', type: 'text' },
        ],
      },
      enabled: true,
      checks: [],
      links: { price, route },
    },
  ];
  return store.make(plan, new Map([[blob, original]]));
}

const scratch = mkdtempSync(join(tmpdir(), 'studio-capture-kit-'));
try {
  const custom = join(scratch, 'Harbor');
  const unity = join(scratch, 'Kiosk');
  const unreal = join(scratch, 'Bay');
  const out = join(scratch, 'Return');
  for (const path of [
    custom,
    out,
    join(unity, 'Assets'),
    join(unity, 'ProjectSettings'),
    join(unreal, 'Content'),
  ])
    mkdirSync(path, { recursive: true });
  writeFileSync(join(custom, 'Harbor.level.json'), JSON.stringify({ nodes: [{ name: 'Ticket kiosk' }] }));
  writeFileSync(join(unity, 'ProjectSettings', 'ProjectVersion.txt'), 'm_EditorVersion: 6000.3.28f1');
  writeFileSync(
    join(unity, 'Assets', 'Shop.unity'),
    '%YAML 1.1\n--- !u!1 &22\nGameObject:\n  m_Name: Vendor\n',
  );
  writeFileSync(join(unreal, 'Bay.uproject'), '{"Modules":[{"Name":"TicketBooth"}]}');
  writeFileSync(join(unreal, 'Content', 'Shop.umap'), Buffer.from([0, 1, 0, 255, 0, 1]));
  await fixture(
    async ({ root, context, page, url, click, button, shot }) => {
      page.setDefaultTimeout(15000);
      const sample = await kiosk(context);
      const store = createStore(root);
      const item = project(store, sample.original);
      const current = () => store.get(item.id);
      const route = url + '?project=' + item.id + '&tab=bible&notour=1';
      const dialog = page.getByRole('dialog');
      const header = page.locator('header.studio-top');
      const bridge = dialog.locator('.eb-root');
      const press = (name) => click(name, bridge);
      const menu = (name) => bridge.getByRole('combobox', { name, exact: true });
      async function open() {
        await click('Project connections', header);
        await click('Open existing game', dialog);
      }
      async function connect(kind, path) {
        await menu('Engine').selectOption(kind);
        await bridge.getByRole('textbox', { name: 'Game folder' }).fill(path);
        await press('Connect game');
        await press('Capture kit');
        assert.equal(await menu('Game values').inputValue(), '');
        await menu('Game values').selectOption('kiosk');
      }
      async function download() {
        const ready = page.waitForEvent('download');
        await press('Download kit');
        const bytes = readFileSync(await (await ready).path());
        return unzipSync(bytes);
      }
      async function fit() {
        const metrics = await dialog.evaluate((el) => {
          const body = el.querySelector('.sf-dialog-body');
          return {
            width: body.scrollWidth - body.clientWidth,
            height: body.scrollHeight - body.clientHeight,
          };
        });
        assert.ok(metrics.width <= 1 && metrics.height <= 1, JSON.stringify(metrics));
      }
      await page.goto(route);
      await click('Toggle light or dark mode', header);
      await open();
      await connect('custom', custom);
      await fit();
      await shot('engine-capture-kit');
      const files = await download();
      assert.deepEqual(Object.keys(files).sort(), [
        'README.md',
        'capture.mjs',
        'collect.mjs',
        'design-values.json',
        'request.json',
      ]);
      for (const [name, data] of Object.entries(files)) writeFileSync(join(out, name), data, { flag: 'wx' });
      const request = JSON.parse(Buffer.from(files['request.json']));
      assert.equal(request.scene, sample.observed.scene);
      assert.equal(request.engine, 'custom');
      assert.equal(request.section, item.plan.sections[0].id);
      assert.equal(JSON.parse(Buffer.from(files['design-values.json'])).values.price, 55);
      assert.ok(!JSON.stringify(request).includes(scratch));
      writeFileSync(join(out, 'capture.png'), sample.png);
      writeFileSync(join(out, 'observed.json'), JSON.stringify(sample.observed));
      const result = spawnSync(process.execPath, ['collect.mjs'], {
        cwd: out,
        encoding: 'utf8',
        timeout: 12000,
        windowsHide: true,
      });
      assert.equal(result.status, 0, result.stderr);
      const report = readFileSync(join(out, 'report.json'));
      assert.equal(JSON.parse(report).sha256, digest(sample.png));
      const provide = (png, data = report) =>
        bridge.getByLabel('Returned files', { exact: true }).setInputFiles([
          { name: 'report.json', mimeType: 'application/json', buffer: data },
          { name: 'capture.png', mimeType: 'image/png', buffer: png },
        ]);
      await provide(sample.original);
      await bridge.getByRole('alert').filter({ hasText: 'matching report.json' }).waitFor();
      assert.equal(current().revision, item.revision);
      await provide(sample.png);
      await bridge.getByRole('img', { name: 'Returned game frame' }).waitFor();
      const difference = bridge.locator('.eb-readings [data-changed="true"]');
      assert.equal(await difference.count(), 1);
      assert.deepEqual(await difference.locator('code').allTextContents(), ['55', '47']);
      assert.equal(current().revision, item.revision);
      await page.setViewportSize({ width: 1024, height: 640 });
      await fit();
      await shot('engine-capture-return');
      await press('Import into Compare');
      await page.locator('.rv-slot.side-B img').first().waitFor();
      const saved = current();
      const review = saved.plan.reviews[0],
        connector = saved.plan.connectors[0];
      assert.equal(review.id, connector.review);
      assert.equal(review.versions[1].source, 'manual');
      assert.equal(review.versions[1].captureId, null);
      assert.equal(connector.checks[0].kind, 'runtime');
      assert.deepEqual(connector.checks[0].values, sample.observed.values);
      assert.equal(saved.plan.sections[0].object.properties[0].value, '55 coins');
      assert.equal(await page.locator('.rv-proof').count(), 0);
      await page.setViewportSize({ width: 1410, height: 860 });
      await shot('engine-kiosk-compare');
      await click('Capture kit', page.locator('.review-workspace'));
      await menu('Game values').waitFor();
      assert.equal(await menu('Compare destination').inputValue(), review.id);
      assert.equal(await menu('Game values').inputValue(), 'kiosk');
      for (const [kind, path, name] of [
        ['unity', unity, 'StudioCapture.cs'],
        ['unreal', unreal, 'studio_capture.py'],
      ]) {
        await press('Disconnect');
        await connect(kind, path);
        assert.equal(await button('Run & compare', bridge).count(), 0);
        const packed = await download();
        const request = JSON.parse(Buffer.from(packed['request.json']));
        assert.equal(request.engine, kind);
        assert.deepEqual(Buffer.from(packed[name]), readFileSync(join('engines', 'capture', name)));
        if (kind === 'unity') {
          // Exercise both preview captions without launching an editor or
          // saving test readings. check:unity-capture covers native pixels.
          for (const [capture, label] of [
            ['camera', 'Main Camera without overlay UI'],
            ['game-view', 'Game view'],
          ]) {
            const sampleReport = {
              ...JSON.parse(report),
              request: request.id,
              engine: kind,
              scene: request.scene,
              capture,
            };
            await provide(sample.png, Buffer.from(JSON.stringify(sampleReport)));
            await bridge.locator('.eb-return small').filter({ hasText: label }).waitFor();
            await press('Back');
            assert.equal(current().revision, saved.revision);
          }
        }
      }
      await page.goto(url + '?project=' + item.id + '&tab=canvas&notour=1');
      await click('Canvas', header.locator('nav'));
      await click('Project plugins', page.locator('.cx-rail'));
      await click('Ferry ticket', dialog);
      await dialog.getByLabel('Plugin engine', { exact: true }).selectOption('custom');
      await dialog.locator('.vp-proof').filter({ hasText: '1 / 2' }).waitFor();
      assert.equal(await dialog.locator('.vp-row[data-state="changed"]').count(), 1);
      console.log(
        'Custom canvas returned a matching PNG and two live readings. Approval added the manual version and one plugin check. Unity and Unreal kit downloads matched the shipped helpers.',
      );
    },
    { agent: { available: () => false } },
  );
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
}
