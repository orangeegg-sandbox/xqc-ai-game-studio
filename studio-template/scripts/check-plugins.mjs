import { fixture, pickChatAgent } from './studio-browser.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';

const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'test', images: true }),
  run() {
    throw Error('No model calls');
  },
  artwork() {
    throw Error('No model calls');
  },
};
await fixture(
  async ({ page, root, click, save, button, shot }) => {
    page.on('pageerror', (e) => console.log(e.message));
    page.setDefaultTimeout(20000);
    const dialog = page.getByRole('dialog').last(),
      rail = page.locator('.cx-rail'),
      toolbar = page.locator('.cx-toolbar');
    const label = (name, where = page) => where.getByLabel(name, { exact: true });
    const plugin = async () => {
      await click('Project plugins', rail);
      await label('Plugin engine', dialog).waitFor();
    };
    const artifact = async (name, node = dialog, host = page) => {
      const event = host.waitForEvent('download');
      await click(name, node);
      return readFileSync(await (await event).path());
    };
    const provide = (labelText, name, data) =>
      label(labelText, dialog).setInputFiles({
        name,
        mimeType: 'application/json',
        buffer: typeof data === 'string' ? Buffer.from(data) : data,
      });
    await click('My projects');
    await click('Create linked workshop');
    await page.waitForURL((url) => url.searchParams.has('project'));
    await rail.waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    await plugin();
    const source = JSON.parse(await artifact('Download values'));
    assert.equal(source.values.window_ms, 160);
    await shot('plugins-map');
    await label('Plugin engine', dialog).selectOption('godot');
    const native = unzipSync(await artifact('Godot test'));
    assert.ok(native['addons/studio_values/plugin.cfg']);
    const file = 'assets/Story/studio-values-lantern-guard.json';
    const loaded = JSON.parse(Buffer.from(native[file]).toString());
    assert.equal(loaded.engine, 'godot');
    assert.equal(loaded.project, id);
    await provide(
      'Game value file',
      'guard.gd',
      'const WINDOW_MS := 160\nconst IRRELEVANT = "never copy"\nconst DAMAGE = 60',
    );
    await click('Save check', dialog);
    await save();
    assert.equal(Object.keys(read().connectors[0].checks[0].values).length, 2);
    assert.doesNotMatch(JSON.stringify(read()), /never copy/);
    await label('Plugin engine', dialog).selectOption('three');
    const opening = page.waitForEvent('popup');
    await click('Play guard test', dialog);
    const game = await opening;
    await game.locator('html[data-ready=true]').waitFor();
    assert.notEqual(new URL(game.url()).origin, new URL(page.url()).origin);
    await game.screenshot({ path: '../.studio/checks/guard-three.png' });
    // Chromium key events at quarter speed. The game judges the input timestamp,
    // not the arrival of a frame on the test machine.
    await game.locator('#speed').click();
    await game.locator('#speed').click();
    await game.keyboard.press('Space');
    await game.locator('body[data-phase=windup]').waitFor({ state: 'attached' });
    await game.keyboard.press('Space');
    await game.locator('body[data-phase=block]').waitFor({ state: 'attached' });
    await game.keyboard.press('r');
    await game.keyboard.press('Space');
    await game.locator('body[data-phase=window]').waitFor({ state: 'attached' });
    await game.keyboard.press('Space');
    await game.locator('body[data-phase=counter]').waitFor({ state: 'attached' });
    await game.keyboard.press('j');
    await game.locator('body[data-phase=won]').waitFor({ state: 'attached' });
    const stamp = Number(await game.locator('body').getAttribute('data-press'));
    assert.ok(stamp >= 440 && stamp < 600, String(stamp));
    await game.screenshot({ path: '../.studio/checks/guard-three-win.png' });
    const frame = await artifact('Capture', game, game);
    assert.equal(frame.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    const report = await artifact('Save report', game, game);
    assert.equal(JSON.parse(report).format, 'studio-runtime-1');
    assert.deepEqual(JSON.parse(report).values, source.values);
    await game.close();
    await page.bringToFront();
    await provide('Game value file', 'three-report.json', report);
    await click('Save check', dialog);
    await save();
    assert.equal(await dialog.locator('[data-state=match]').count(), 7);
    await click('Done', dialog);
    await page.locator('.cx-reference').filter({ hasText: 'Perfect guard' }).locator('.cx-card-top').click();
    await click('Inspect', toolbar);
    await click('Edit properties', page.locator('.cx-inspector'));
    await label('Value 1', dialog).fill('200 ms');
    await click('Save changes', dialog);
    await save();
    await click('Close inspector');
    await page.reload();
    await rail.waitFor();
    await plugin();
    assert.equal(await dialog.locator('[data-state=changed]').count(), 2);
    const fresh = JSON.parse(await artifact('Download values'));
    assert.equal(fresh.values.opens_ms, 400);
    assert.equal(fresh.values.window_ms, 200);
    await shot('plugins-drift');
    await provide(
      'Game value file',
      'different.json',
      JSON.stringify({ ...fresh, project: crypto.randomUUID() }),
    );
    await dialog.getByRole('alert').waitFor();
    assert.equal(await dialog.locator('[data-state=changed]').count(), 2);
    await click('Done', dialog);
    await click('Studio chat', page.locator('header.studio-top'));
    await pickChatAgent(page, 'local');
    await label('Chat message').fill('Check game values');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').filter({ hasText: '5/7' }).waitFor();
    await shot('plugins-agent');
    await click('Close chat');
    await click('Settings');
    await click('Project plugins', dialog);
    await click('Built-in tools', dialog);
    await label('Codex', dialog).uncheck();
    await save();
    assert.deepEqual(read().disabledTools, ['codex']);
    await shot('plugins-tools');
    const custom = {
      format: 'studio-values-plugin-1',
      name: 'Merchant',
      id: 'merchant',
      version: 1,
      engines: ['custom', 'three'],
      fields: [{ key: 'price', label: 'Sale price', type: 'number', unit: 'coins' }],
    };
    await provide('Plugin manifest', 'bad.json', JSON.stringify({ ...custom, shell: 'no' }));
    await dialog.getByRole('alert').waitFor();
    await provide('Plugin manifest', 'merchant.studio-plugin.json', JSON.stringify(custom));
    await click('Install plugin', dialog);
    await save();
    assert.ok(await label('Enabled', dialog).isDisabled());
    const price = read().sections.find((s) => s.title === 'Lantern stall').object.properties[0];
    await label('Bind · price', dialog).selectOption(price.id);
    await save();
    await label('Enabled', dialog).check();
    await save();
    const shop = JSON.parse(await artifact('Download values'));
    assert.deepEqual(shop.values, { price: 55 });
    await click('Done', dialog);
    await click('Studio chat', page.locator('header.studio-top'));
    await click('Chat model');
    await click('All models');
    assert.ok(await page.locator('.ct-picker [data-agent="codex"][data-model="default"]').isDisabled());
    await page.keyboard.press('Escape');
    await click('Close chat');
    await click('Assets', page.locator('header.studio-top nav'));
    await click('Engine files');
    await dialog.getByLabel(/Game values.*Lantern Guard/).check();
    await dialog.getByLabel(/Game values.*Merchant/).check();
    await click('Prepare files');
    await button('Download ZIP').waitFor();
    const files = unzipSync(await artifact('Download ZIP'));
    assert.deepEqual(
      JSON.parse(Buffer.from(files['public/assets/Story/studio-values-lantern-guard.json'])),
      fresh,
    );
    assert.deepEqual(
      JSON.parse(Buffer.from(files['public/assets/Story/studio-values-merchant.json'])).values,
      { price: 55 },
    );
    await shot('plugins-files');
    await click('Close', dialog);
    await click('Canvas', page.locator('header.studio-top nav'));
    await plugin();
    await label('Game capture file', dialog).setInputFiles({
      name: 'bridge.png',
      mimeType: 'image/png',
      buffer: frame,
    });
    await page.locator('.rv-page').waitFor();
    await page.locator('.rv-stage img').last().waitFor();
    const review = read().reviews.at(-1);
    assert.equal(review.versions.length, 2);
    assert.equal(review.versions[1].source, 'manual');
    assert.equal(review.versions[1].captureId, null);
    assert.equal(
      review.versions[0].blob,
      read().sections.find((s) => s.id === read().artDirection).media[0].blob,
    );
    await shot('plugins-compare');
    console.log(
      'Verified Three.js guard at',
      stamp,
      'ms, capture, runtime return, Godot starter, partial source check, stale design warnings, tool controls, declarative plugin install and managed game files.',
    );
  },
  { agent },
);
