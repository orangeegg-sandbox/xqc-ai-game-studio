import { encodeWav, sampleRate } from '../projects/hotaru-audio.mjs';
import { fixture } from './studio-browser.mjs';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import assert from 'node:assert/strict';
import { digest } from '../projects/files.mjs';
import { inspectModel } from '../projects/models.mjs';
const png = readFileSync('public/harbour-target.png');
const calls = [],
  rooms = [];
const agent = {
  id: 'codex',
  available: () => true,
  artwork: async (input) => {
    calls.push(input);
    return png;
  },
  run: () => {
    throw Error('No live model');
  },
};
const gemini = { model: 'gemini-test-image', available: () => true, artwork: agent.artwork };
const launcher = async (dir) => {
  rooms.push(dir);
  assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
  assert.ok(readFileSync(join(dir, 'BRIEF.md'), 'utf8').includes('Lantern'));
  writeFileSync(join(dir, 'candidate.png'), readFileSync('public/teahouse-study.png'));
};
try {
  await fixture(
    async ({ page, click, save, root, button, shot }) => {
      page.setDefaultTimeout(24000);
      await click('My projects');
      await click('Open Hotaru Crossing');
      await page.locator('.rv-proof').waitFor();
      const pid = new URL(page.url()).searchParams.get('project');
      const read = () => JSON.parse(readFileSync(join(root, 'projects', pid, 'project.json'))).plan;
      const panel = page.getByRole('dialog');
      const nav = (label) =>
        page.locator('header.studio-top nav').getByRole('button', { name: label, exact: true }).click();
      await nav('Assets');
      await click('Asset library');
      async function add(kind, name, brief) {
        await click('New asset', page.locator('.as-root header'));
        await click(kind, panel);
        await panel.getByLabel('Asset name').fill(name);
        await panel.getByLabel('Design brief').fill(brief);
        await panel.getByLabel('Scene', { exact: true }).selectOption(read().start);
        await click('Create asset', panel);
        await save();
      }
      await add('Image', 'Lantern study', 'Lantern in a teahouse');
      assert.equal(read().assets[0].selected, null);
      const chooseImage = page.waitForEvent('filechooser');
      await click('Import Image', page.locator('.as-root'));
      const imagePicker = await chooseImage;
      assert.equal(await imagePicker.element().getAttribute('accept'), 'image/png,image/jpeg,image/webp');
      await imagePicker.setFiles([]);
      assert.equal(read().assets[0].versions.length, 0);
      await click('Add reference');
      await panel.locator('.gu-icon-choices button').first().click();
      await save();
      await click('Prompt & handoff');
      await panel.getByLabel('Provider', { exact: true }).selectOption('gemini');
      await shot('asset-handoff');
      const zip = page.waitForEvent('download');
      await click('Handoff ZIP');
      const bytes = unzipSync(readFileSync(await (await zip).path()));
      assert.deepEqual(Object.keys(bytes).sort(), ['BRIEF.md', 'asset.json', 'reference.png']);
      assert.equal(digest(bytes['reference.png']), read().assets[0].reference);
      assert.equal(calls.length, 0);
      await click('Generate with Gemini');
      await panel.waitFor({ state: 'hidden' });
      await save();
      assert.equal(calls.length, 1);
      assert.equal(calls[0].images.length, 1);
      assert.equal(read().assets[0].versions[0].source, 'gemini');
      await click('Select for export');
      await save();
      const selected = read().assets[0].selected;
      await click('Prompt & handoff');
      await panel.getByLabel('Provider', { exact: true }).selectOption('agy');
      if (await button('Open in AGY').isEnabled()) {
        await click('Open in AGY');
        await click('Collect PNG');
        await page.getByLabel('Candidate version').locator('option').nth(1).waitFor({ state: 'attached' });
        await save();
        assert.equal(read().assets[0].versions.length, 2);
        assert.equal(read().assets[0].selected, selected);
      } else await click('Close', panel);
      await page.getByRole('button', { name: /^Use in storyboard/ }).click();
      await save();
      assert.equal(read().scenes[0].image, read().assets[0].versions.at(-1).blob);
      await add('3D model', 'Mountain lantern', 'A brass fixture on a short stone plinth.');
      await click('Build in Blender');
      await click('Create GLB locally');
      await page.locator('.as-preview canvas').waitFor({ timeout: 70000 });
      await page.getByText('Live 3D Orbit', { exact: true }).waitFor();
      await save();
      const first = read().assets[0].versions[0];
      assert.equal(first.source, 'blender');
      const glb = page.waitForEvent('download');
      await click('GLB');
      const data = readFileSync(await (await glb).path());
      assert.equal(digest(data), first.blob);
      const info = inspectModel(data);
      assert.ok(info.triangles > 500);
      await page.getByText('Loading GLB mesh…').waitFor({ state: 'hidden' });
      await shot('local-blender-model');
      assert.equal(await page.locator('.as-preview [role=alert]').count(), 0);
      await click('Select for export');
      await save();
      const chooseModel = page.waitForEvent('filechooser');
      await click('Import GLB', page.locator('.as-root'));
      const modelPicker = await chooseModel;
      assert.equal(await modelPicker.element().getAttribute('accept'), '.glb');
      await modelPicker.setFiles({
        name: 'bad.glb',
        mimeType: 'model/gltf-binary',
        buffer: Buffer.from('broken'),
      });
      await page.getByRole('alert').filter({ hasText: 'GLB' }).waitFor();
      assert.equal(read().assets[0].versions.length, 1);
      const backup = page.waitForEvent('download');
      await click('Export backup');
      const saved = JSON.parse(readFileSync(await (await backup).path()));
      assert.equal(digest(Buffer.from(saved.models[first.blob], 'base64')), first.blob);
      assert.equal(JSON.stringify(saved).includes('studio-asset-'), false);
      await page.reload();
      await page.locator('.as-preview canvas').waitFor();
      await button('Selected for export').waitFor();
      await add('Audio', 'Brass response', 'A short clean interaction sound.');
      await click('Prompt & handoff');
      const pick = page.waitForEvent('filechooser');
      await click('Import result');
      await (
        await pick
      ).setFiles({
        name: 'response.wav',
        mimeType: 'audio/wav',
        buffer: Buffer.from(
          encodeWav(Float32Array.from({ length: sampleRate / 4 }, (_, i) => Math.sin(i * 0.1) * 0.16)),
        ),
      });
      await panel.waitFor({ state: 'hidden' });
      await save();
      const sound = read().assets[0].versions[0];
      assert.match(sound.prompt, /interaction sound/);
      await nav('Sounds');
      await page.getByRole('combobox', { name: 'Sound source' }).selectOption(sound.blob);
      await save();
      assert.equal(read().sounds.draft.events.talk.sample, sound.blob);
      await nav('Assets');
      await click('Character sprites');
      await click('New character');
      await click('Import artwork', panel);
      await panel
        .getByLabel('Library artwork')
        .selectOption(read().assets.find((a) => a.kind === 'image').versions[0].blob);
      await click('Close', panel);
      await nav('Game UI');
      await page.getByLabel('Choose screen').selectOption('arrival');
      await click('Add reference');
      await panel.getByRole('button', { name: /Lantern study · v1/ }).click();
      await click('Use reference');
      await save();
      assert.equal(
        read().reviews.at(-1).versions[0].blob,
        read().assets.find((a) => a.kind === 'image').versions[0].blob,
      );
      assert.equal(calls.length, 1);
      console.log(
        'Verified asset briefs, selected reference handoff, offline provider adapters, version isolation, real Blender export, GLB orbit preview, native project backup and reload.',
        info,
      );
    },
    { agent, gemini, launcher },
  );
} finally {
  for (const dir of rooms) {
    assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
    assert.match(basename(dir), /^studio-asset-[a-f0-9-]{36}$/);
    rmSync(dir, { recursive: true, force: true });
  }
}
