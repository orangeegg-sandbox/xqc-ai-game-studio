import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { aseprite } from '../projects/aseprite.mjs';
import { externalScene } from '../projects/hotaru.mjs';
import { digest } from '../projects/files.mjs';
import { fixture } from './studio-browser.mjs';

const externalRoot = process.env.STUDIO_TEST_HOTARU;
const original = externalScene(externalRoot);
let discussion;
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ images: false, version: 'offline' }),
  run: async (input) => {
    discussion = input;
    return { decision: 'answer', nextX: null, reply: 'Check the selected interval.', checks: [] };
  },
};
await fixture(
  async ({ page, click, button, save, root, shot }) => {
    page.setDefaultTimeout(25000);
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof summary').waitFor();
    const project = new URL(page.url()).searchParams.get('project');
    const state = () => JSON.parse(readFileSync(join(root, 'projects', project, 'project.json'))).plan;
    await click('Create character');
    await page
      .locator('.sc-connector')
      .filter({ hasText: /Aseprite [0-9]/ })
      .waitFor();
    await click('Generate animation');
    await button('Try in game').waitFor();
    const first = state().sprites.characters[0];
    await click('燈婆婆');
    await click('Generate animation');
    await page.getByText(/Version saved/).waitFor();
    const keeper = state().sprites.characters[1];
    await click('Animations');
    const label = (name) => page.getByLabel(name, { exact: true });
    const cells = page.locator('.an-strip button');
    assert.equal(
      await page
        .locator('.an-clip')
        .first()
        .innerText()
        .then((t) => t.split('\n')[0]),
      'Idle',
    );
    assert.equal(await page.locator('.an-clip').count(), 1);
    await label('Character').selectOption(first.id);
    await click('South');
    await page.locator('.an-clip').filter({ hasText: 'Carry · Walk' }).click();
    await cells.nth(2).click();
    await cells.nth(4).click({ modifiers: ['Shift'] });
    await label('Frame duration').fill('225');
    await label('Frame duration').press('Enter');
    await save();
    const draft = state().timings[0],
      prior = first.versions[0];
    assert.equal(draft.version, prior.id);
    const expected = [...prior.times];
    expected.fill(225, 106, 109);
    assert.deepEqual(draft.times, expected);
    assert.equal(state().sprites.equipped.traveler, null);
    await click('Onion skin');
    await shot('motion-strip');
    await click('Compare timing');
    await click('0.5×');
    await click('Play animation');
    await page.waitForFunction(() => {
      const els = document.querySelectorAll('.an-take');
      return els.length === 2 && els[0].dataset.cell !== els[1].dataset.cell;
    });
    await click('Pause animation');
    await cells.nth(2).click();
    await cells.nth(4).click({ modifiers: ['Shift'] });
    await click('Studio chat');
    await page.locator('[data-chat-scope=animation]').filter({ hasText: 'carry-walk-south · 3–5' }).waitFor();
    await click('Connect Codex');
    await label('Chat message').fill('How is the timing?');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').waitFor();
    assert.deepEqual(discussion.context.selection.frames, [3, 5]);
    assert.deepEqual(discussion.context.selection.milliseconds, expected.slice(104, 112));
    await click('Close chat');
    if (original.hudIcons) {
      await click('In scene');
      const game = page.frameLocator('.an-world iframe');
      await game.locator('#game[data-posing=traveler]').waitFor();
      const pose = () => game.locator('#game').evaluate(() => window.hotaru.poses()[0]);
      await cells.nth(6).click();
      await game.locator('#game').evaluate(
        () =>
          new Promise((resolve) => {
            function ready() {
              window.hotaru.poses()[0].frame === 6 ? resolve() : requestAnimationFrame(ready);
            }
            ready();
          }),
      );
      assert.deepEqual(await pose(), { slot: 'traveler', tag: 'carry-walk-south', frame: 6 });
      await click('Close-up');
      await shot('motion-ingame');
      await click('Sprite');
    }
    await page.reload();
    await label('Character').selectOption(first.id);
    assert.deepEqual(state().timings[0], draft);
    await click('Save as new version');
    await button('Apply & compare').waitFor();
    const latest = state().sprites.characters[0].versions.at(-1);
    assert.equal(latest.origin, 'timing');
    assert.equal(latest.atlas, prior.atlas);
    assert.notEqual(latest.native, prior.native);
    assert.deepEqual(state().sprites.characters[0].versions[0], prior);
    assert.deepEqual(state().timings, []);
    const packet = page.waitForEvent('download');
    await click('Export animation ZIP');
    const files = unzipSync(readFileSync(await (await packet).path()));
    const native = Buffer.from(files['design/traveler.aseprite']);
    assert.equal(digest(native), latest.native);
    const readback = await aseprite.convert({
      slot: 'traveler',
      document: native,
      signal: new AbortController().signal,
    });
    assert.deepEqual(readback.layers, prior.layers);
    assert.deepEqual(readback.times, expected);
    assert.equal(digest(readback.sheet), prior.atlas);
    const manifest = JSON.parse(Buffer.from(files['sprites/traveler.json']));
    assert.deepEqual(
      manifest.frames.map((f) => f.duration),
      expected,
    );
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Toggle light or dark mode');
    await shot('motion-small');
    await page.setViewportSize({ width: 1440, height: 900 });
    await click('Apply & compare');
    await page.locator('.rv-proof').waitFor({ timeout: 36000 });
    assert.equal(state().sprites.equipped.traveler, latest.id);
    const opened = page.waitForEvent('popup');
    await click('Play');
    const game = await opened;
    await game.locator('html[data-ready=true]').waitFor();
    const actual = await game.evaluate(async () => {
      const response = await fetch('./sprites/traveler.json');
      const data = await response.json();
      return data.frames.map((f) => f.duration);
    });
    assert.deepEqual(actual, expected);
    await game.close();
    assert.deepEqual(state().sprites.characters[1], keeper);
    assert.equal(externalScene(externalRoot).build, original.build);
    console.log(
      'Verified 17 tagged clips, range editing, matched clocks, chat focus, native Aseprite round trip, ZIP, Play and original preservation. In-scene pose:',
      original.hudIcons,
    );
  },
  { externalRoot, agent },
);
