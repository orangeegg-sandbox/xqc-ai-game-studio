import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import { harbourKit } from './harbour-kit.mjs';
import { fixture } from './studio-browser.mjs';
import { godotBinary, runGodot } from '../projects/godot-run.mjs';
import { createStore } from '../projects/store.mjs';
import { pngInfo } from '../projects/files.mjs';

const kit = unzipSync(harbourKit());
const backup = 'Lantern Harbour.studio.json';
const root = mkdtempSync(join(tmpdir(), 'studio-harbour-test-'));
try {
  // Extract only the local files constructed by the kit builder above.
  for (const [name, bytes] of Object.entries(kit)) {
    assert.ok(!name.includes('..') && !name.includes('\\') && !name.includes(':') && !name.startsWith('/'));
    const dest = join(root, name);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes, { flag: 'wx' });
  }
  const game = { root: join(root, 'Game') };
  const cue = JSON.parse(readFileSync(join(game.root, 'cue.json')));
  assert.equal(cue.event.atMs, 200);
  if (godotBinary(game)) {
    const runtime = await runGodot(
      game,
      { path: 'godot/Example.tscn', width: 1280, height: 720, frames: 10 },
      new AbortController().signal,
    );
    assert.equal(pngInfo(runtime.png).width, 1280);
    writeFileSync('../.studio/checks/harbour-player.png', runtime.png);
    console.log('The kit rendered its saved Godot scene at 1280 × 720.');
  }
  await fixture(
    async ({ root: storeRoot, page, context, click, shot }) => {
      page.setDefaultTimeout(14000);
      await click('My projects');
      await page.getByLabel('Import backup file').setInputFiles(join(root, backup));
      await page.waitForURL((url) => url.searchParams.has('project'));
      const store = createStore(storeRoot),
        key = new URL(page.url()).searchParams.get('project'),
        item = store.get(key);
      const caption = item.plan.sections.find((s) => s.title === 'Pier 3 caption');
      assert.ok(item.plan.creative.events.some((e) => e.id === cue.event.id));
      assert.equal(item.plan.assets.filter((a) => a.selected).length, 5);
      const header = page.locator('header.studio-top'),
        nav = header.locator('nav');
      const screen = page.locator('.screen-design');
      await click('Game UI', nav);
      await screen.locator('h2').filter({ hasText: 'Departure gate' }).waitFor();
      await click('Preview', screen);
      await shot('harbour-menu');
      await click('Board ferry', screen.locator('.sl-frame'));
      await screen.locator('h2').filter({ hasText: 'Pass accepted' }).waitFor();
      await click('Back to gate', screen.locator('.sl-frame'));
      await click('Animations', nav);
      await page.locator('.mc-root').getByLabel('Sprite preview').waitFor();
      await click('Sounds', nav);
      const mixer = page.getByRole('button', { name: 'Event mixer', exact: true });
      await mixer.click();
      const eventName = page.locator('.mc-root').getByLabel('Event name', { exact: true });
      await eventName.waitFor();
      assert.equal(await eventName.inputValue(), 'Boarding bell');
      await shot('harbour-event');
      await click('Project connections', header);
      await click('Open existing game', page.getByRole('dialog').last());
      const panel = page.locator('.eb-root');
      await panel.getByRole('combobox', { name: 'Engine', exact: true }).selectOption('three');
      await panel.getByRole('textbox', { name: 'Game folder', exact: true }).fill(game.root);
      await click('Connect game', panel);
      await panel.getByRole('combobox', { name: 'Game Bible requirement' }).selectOption(caption.id);
      await click('Run & compare', panel);
      await panel.getByRole('checkbox').check();
      const opening = context.waitForEvent('page');
      await click('Play scene', panel);
      const player = await opening;
      await player.getByText('Ready', { exact: true }).waitFor();
      await click('Play', player);
      await player.getByRole('status').filter({ hasText: 'Triggered' }).waitFor();
      await player.getByText('Ready', { exact: true }).waitFor();
      await player.close();
      await click('Stop preview', panel);
      console.log(
        'Lantern Harbour ZIP imported with all selected assets, responsive navigation, clip, cue and offline player intact.',
      );
    },
    { agent: { available: () => false } },
  );
} finally {
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
