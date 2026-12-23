import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { externalScene } from '../projects/hotaru.mjs';
import { sampleRate, checkWave, cueSamples } from '../projects/hotaru-audio.mjs';
const externalRoot = process.env.STUDIO_TEST_HOTARU;
const original = externalScene(externalRoot);
assert.ok(original.files.has('sounds.json'), 'Use the audio edition of Hotaru Crossing');
let thought;
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'offline', images: false }),
  run: async (input) => {
    thought = input;
    return { reply: 'Listen to the greeting.', decision: 'answer', nextX: null, checks: [] };
  },
};
await fixture(
  async ({ page, click, button, save, context, shot, root }) => {
    page.setDefaultTimeout(20000);
    // Observe the buffers queued on a real Web Audio context in headless Chrome.
    // No microphone, system mixer or external provider is involved.
    await context.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      window.started = [];
      AudioBufferSourceNode.prototype.start = function (...args) {
        // Measure at the scheduling call, before the test spends time scanning
        // samples on the main thread. Keep the real audio clock and tolerance.
        const delay = args[0] - this.context.currentTime;
        const result = start.apply(this, args);
        const pcm = this.buffer.getChannelData(0);
        const peak = pcm.reduce((p, n) => Math.max(p, Math.abs(n)), 0);
        window.started.push({
          loop: this.loop,
          peak,
          size: pcm.length,
          delay,
        });
        return result;
      };
    });
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof').waitFor({ timeout: 34000 });
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    const bank = () => read().sounds;
    await click('Sounds');
    const slider = (key) => page.getByLabel(key, { exact: true });
    const deck = page.locator('[data-cue]');
    await deck.first().waitFor();
    assert.equal(await deck.count(), 7);
    assert.equal(await page.locator('.so-wave i').count(), 7 * 48);
    assert.equal(await page.evaluate(() => window.started.length), 0);
    await shot('sounds-first');
    await click('Shortlist · Keeper greeting');
    await page.locator('.so-filters>button').filter({ hasText: 'Shortlist' }).click();
    await slider('Search sounds').fill('keeper');
    assert.equal(await deck.count(), 1);
    await slider('Search sounds').fill('');
    await page.locator('.so-filters>button').filter({ hasText: 'All sounds' }).click();
    await click('Audition · Crossing at dusk');
    await page.waitForFunction(() => window.started.length > 0);
    const tone = await page.evaluate(() => window.started[0]);
    assert.equal(tone.loop, true);
    assert.ok(tone.peak > 0 && tone.peak < 1);
    await click('Mute');
    await click('Unmute');
    await click('Stop · Crossing at dusk');
    await click('Keeper greeting');
    await slider('Pitch').fill('5');
    await slider('Volume').fill('44');
    await slider('Delay').fill('90');
    await page.getByRole('combobox', { name: 'Sound source' }).selectOption('bell');
    await click('Save take');
    const dialog = page.getByRole('dialog');
    await slider('Take name').fill('Autumn bell');
    await click('Save take', dialog);
    await save();
    assert.equal(bank().takes[0].recipe.pitch, 5);
    await click('Reset sound');
    await page.locator('.so-take').filter({ hasText: 'Autumn bell' }).click();
    await save();
    assert.equal(bank().draft.events.talk.gain, 44);
    assert.equal(bank().applied, undefined);
    await page.getByLabel('Play over music').check();
    await click('Audition');
    await page.waitForFunction(() => window.started.length >= 3);
    const voices = await page.evaluate(() => window.started.slice(-2));
    assert.equal(voices[0].loop, false);
    assert.equal(voices[1].loop, true);
    assert.ok(Math.abs(voices[0].delay - 0.09) < 0.01);
    await shot('sounds-take');
    const started = page.waitForEvent('download');
    await click('WAV');
    const clip = readFileSync(await (await started).path());
    assert.ok(checkWave(clip));
    assert.ok(clip.subarray(44, 44 + sampleRate * 0.09 * 2).every((c) => c === 0));
    assert.ok(clip.some((b) => b > 0));
    const upload = slider('Audio file');
    await upload.setInputFiles({ name: 'local.wav', mimeType: 'audio/wav', buffer: clip });
    await page.locator('.so-name').filter({ hasText: 'local.wav' }).waitFor();
    await save();
    assert.equal(bank().draft.events.talk.instrument, 'sample');
    const input = bank().draft.events.talk;
    await click('Studio chat');
    await page.locator('[data-chat-scope=sound]').filter({ hasText: 'Keeper greeting' }).waitFor();
    await slider('Chat message').fill('What would suit this moment?');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(thought.context.selection.event, 'talk');
    assert.equal(thought.context.selection.gain, 44);
    assert.ok(!JSON.stringify(thought).includes('local.wav'));
    await click('Close chat');
    await click('Test mix');
    const game = dialog.frameLocator('iframe');
    // The game element can appear before sound controls have handlers.
    // Wait for the game's ready signal and the interactive mix preview.
    const world = game.locator('html[data-ready=true] #game:not([data-frozen])');
    await world.waitFor();
    assert.equal(await world.evaluate(() => window.started.length), 0);
    await game.locator('#sound').click();
    await game.locator('#sound[aria-pressed=true]').waitFor();
    const sounds = await world.evaluate(() => window.started);
    assert.deepEqual(
      sounds.map((x) => x.loop),
      [true, true],
    );
    await world.press('d');
    await game.locator('#action').click();
    await game.locator('#action').filter({ hasText: '交談' }).waitFor();
    await game.locator('#action').click();
    await game.locator('#message').waitFor();
    assert.ok((await world.evaluate(() => window.started.length)) >= 4);
    assert.equal(await world.evaluate(() => window.started.at(-1).size), (clip.length - 44) / 2);
    await game.locator('#sound').click();
    await game.locator('#sound[aria-pressed=false]').waitFor();
    await click('Close', dialog);
    assert.equal(bank().applied, undefined);
    await click('Apply mix');
    await page.getByText('Matches game', { exact: true }).waitFor();
    assert.deepEqual(bank().applied.events.talk, input);
    await click('Sound options');
    const pack = page.waitForEvent('download');
    await click('Export mix');
    const file = readFileSync(await (await pack).path());
    assert.equal(Object.keys(JSON.parse(file).samples).length, 1);
    await click('Sound options');
    await click('Load previous as draft');
    await save();
    assert.deepEqual(bank().applied.events.talk, input);
    assert.equal(bank().draft.events.talk.instrument, 'chime');
    await slider('Mix file').setInputFiles({
      name: 'sounds.json',
      mimeType: 'application/json',
      buffer: file,
    });
    await page.getByText('Matches game', { exact: true }).waitFor();
    await save();
    assert.deepEqual(bank().draft.events.talk, input);
    await page.reload();
    await page.locator('.so-name').filter({ hasText: 'local.wav' }).waitFor();
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Toggle light or dark mode');
    await shot('sounds-small');
    const play = page.waitForEvent('popup');
    await click('Play');
    const live = await play;
    await live.locator('html[data-ready=true]').waitFor();
    assert.deepEqual(await live.evaluate(() => window.started), []);
    assert.deepEqual(
      await live.evaluate(async () => (await (await fetch('./sounds.json')).json()).events.talk),
      input,
    );
    await live.keyboard.press('m');
    await live.locator('#sound[aria-pressed=true]').waitFor();
    assert.equal(await live.evaluate(() => window.started.length), 2, 'Unmute must not play dialogue');
    await live.keyboard.press('e');
    for (const [action, key] of [
      ['交談', 'talk'],
      ['點亮石燈', 'light'],
      ['許願', 'wish'],
    ]) {
      await live.keyboard.press('e');
      await live.locator('#action:visible').filter({ hasText: action }).waitFor({ timeout: 22000 });
      await live.keyboard.press('e');
      await live.locator('#message:visible').waitFor();
      const cue = bank().applied.events[key];
      const pcm = cueSamples(
        key,
        cue,
        cue.sample ? Buffer.from(JSON.parse(file).samples[cue.sample], 'base64') : undefined,
      );
      assert.equal(await live.evaluate(() => window.started.at(-1).size), pcm.length);
      await live.keyboard.press('e');
      await live.locator('#message').waitFor({ state: 'hidden' });
      assert.equal(
        await live.evaluate(() => window.started.at(-1).size),
        cueSamples('close', bank().applied.events.close).length,
      );
    }
    assert.equal(await live.locator('#game').getAttribute('data-screen'), 'ending');
    await live.close();
    assert.equal(externalScene(externalRoot).build, original.build);
    console.log(
      'Verified local synthesis, measured Web Audio voices, sample import and export, isolated chat, muted start, walking, dialogue and committed Play mix.',
    );
  },
  { externalRoot, agent },
);
