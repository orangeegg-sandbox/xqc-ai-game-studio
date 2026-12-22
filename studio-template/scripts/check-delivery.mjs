import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { fixture } from './studio-browser.mjs';
import { makeFixture } from './engine-fixture.mjs';
const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('No AI in engine tests');
  },
};
await fixture(
  async ({ page, root, button, click, save, shot, url }) => {
    page.setDefaultTimeout(26000);
    const { item, scene } = await makeFixture(root);
    const read = () => JSON.parse(readFileSync(join(root, 'projects', item.id, 'project.json'))).plan;
    // Chromium's origin-private File System API implements real file handle
    // semantics. Only the native folder chooser is substituted.
    await page.addInitScript(() => {
      window.showDirectoryPicker = async () => {
        const parent = await navigator.storage.getDirectory();
        const folder = await parent.getDirectoryHandle('TestUnity', { create: true });
        const config = await folder.getDirectoryHandle('ProjectSettings', { create: true });
        await config.getFileHandle('ProjectVersion.txt', { create: true });
        return folder;
      };
    });
    await page.goto(
      url + '?project=' + item.id + '&view=gallery&tab=gallery&asset=' + item.plan.assets.at(-1).id,
    );
    await page.locator('.as-preview canvas').waitFor();
    await click('Engine files');
    const dialog = page.getByRole('dialog', { name: 'Engine files' });
    await dialog.getByLabel('Target engine').selectOption('unity');
    await dialog.getByLabel('3D models', { exact: true }).fill('Assets/Art/Props');
    await click('Prepare files');
    await button('Choose game folder').waitFor();
    const files = await dialog.locator('code').allTextContents();
    const model = files.find((path) => path.endsWith('.fbx'));
    assert.ok(model.startsWith('Assets/Art/Props/'));
    assert.equal(files.length, 3);
    await click('Choose game folder');
    await page.locator('[data-state=new]').nth(2).waitFor();
    await shot('engine-preview');
    const download = page.waitForEvent('download');
    await click('Download ZIP');
    const archive = unzipSync(readFileSync(await (await download).path()));
    assert.equal(Buffer.from(archive[model]).toString('ascii', 0, 18), 'Kaydara FBX Binary');
    assert.equal(read().delivery.kind, 'unity');
    await page.getByRole('button', { name: /^Install files/ }).click();
    await click('Confirm install');
    await page.locator('[data-state=same]').nth(2).waitFor();
    const disk = async (op) =>
      page.evaluate(
        async ({ path, op }) => {
          let dir = await window.showDirectoryPicker();
          const names = path.split('/');
          const name = names.pop();
          for (const part of names) dir = await dir.getDirectoryHandle(part);
          if (op === 'missing') {
            try {
              await dir.getFileHandle(name);
              return false;
            } catch (e) {
              return e.name === 'NotFoundError';
            }
          }
          const file = await dir.getFileHandle(name);
          if (op === 'tamper') {
            const writer = await file.createWritable();
            await writer.write('Changed in engine');
            await writer.close();
          }
          const bytes = await file.getFile();
          return bytes.size;
        },
        { op, path: model },
      );
    assert.equal(await disk('size'), archive[model].length);
    await click('Undo last install');
    await click('Confirm restore');
    await page.locator('[data-state=new]').nth(2).waitFor();
    assert.ok(await disk('missing'));
    await page.getByRole('button', { name: /^Install files/ }).click();
    await click('Confirm install');
    await page.locator('[data-state=same]').nth(2).waitFor();
    await disk('tamper');
    await click('Check files');
    await page.locator('[data-state=conflict]').waitFor();
    assert.ok(await page.getByRole('button', { name: /^Install files/ }).isDisabled());
    await click('Undo last install');
    await click('Confirm restore');
    await page.getByText(/game file changed after inspection/).waitFor();
    assert.equal(await disk('size'), 17);
    await click('Edit selection');
    await dialog.getByLabel('Target engine').selectOption('unreal');
    const kit = page.waitForEvent('download');
    await click('Unreal import kit');
    const unreal = unzipSync(readFileSync(await (await kit).path()));
    assert.ok(unreal['import_studio.py']);
    assert.ok(
      Object.keys(unreal).some((k) => k.startsWith('Content/SourceAssets/Models/') && k.endsWith('.fbx')),
    );
    await dialog.getByLabel('Target engine').selectOption('unity');
    const unity = page.waitForEvent('download');
    await click('Standalone story preview');
    const native = unzipSync(readFileSync(await (await unity).path()));
    assert.ok(native['Assets/Studio/StudioStory.cs'] && native['Assets/Studio/Editor/StudioImport.cs']);
    assert.ok(!Object.keys(archive).some((p) => p.endsWith('.cs') || p.endsWith('.py')));
    await dialog.getByLabel('Target engine').selectOption('godot');
    const godot = page.waitForEvent('download');
    await click('Standalone story preview');
    const pack = unzipSync(readFileSync(await (await godot).path()));
    assert.ok(pack['project.godot'] && pack['Main.tscn'] && pack['main.gd']);
    const popup = page.waitForEvent('popup');
    await click('Play story preview');
    const player = await popup;
    await player.locator('html[data-scene]').waitFor();
    assert.equal(await player.locator('#title').textContent(), item.plan.scenes[0].title);
    for (const s of item.plan.scenes.slice(1)) {
      await player.keyboard.press('1');
      await player.locator('html[data-scene="' + s.id + '"]').waitFor();
    }
    await player.locator('html[data-models="1"]').waitFor();
    assert.equal(await player.locator('#title').textContent(), scene.title);
    await player.waitForTimeout(200);
    await player.screenshot({ path: '../.studio/checks/temple-player.png' });
    await player.getByRole('button', { name: /Back/ }).click();
    assert.equal(await player.locator('#title').textContent(), item.plan.scenes[2].title);
    await player.keyboard.press('r');
    assert.equal(await player.locator('#title').textContent(), item.plan.scenes[0].title);
    await player.close();
    await page.bringToFront();
    await click('Close', dialog);
    await save();
    await page.reload();
    await click('Engine files');
    assert.equal(await dialog.getByLabel('Target engine').inputValue(), 'godot');
    assert.ok(!JSON.stringify(read()).includes('TestUnity'));
    console.log(
      'Unity FBX export, browser writes, unchanged-file check, rollback, conflict protection, isolated Three.js play and Godot ZIP passed.',
    );
  },
  { agent },
);
