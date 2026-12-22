// Runs exclusively on a disposable studio database with offline test doubles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { externalScene } from '../projects/hotaru.mjs';
import { pngInfo } from '../projects/files.mjs';

const externalRoot = process.env.STUDIO_TEST_HOTARU;
const hasIcons = externalScene(externalRoot).hudIcons;
const inputs = [],
  art = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'offline', images: true, transport: 'test' }),
  async artwork(input) {
    art.push(input);
    assert.equal(input.screen, 'At the teahouse');
    assert.equal(input.images.length, 1);
    assert.equal(pngInfo(input.images[0].bytes).width, 1280);
    return readFileSync('public/teahouse-study.png');
  },
  async run(input) {
    inputs.push(input);
    if (!input.context.selection?.screen)
      return { decision: 'answer', reply: 'Local discussion', nextX: null, checks: [] };
    return {
      decision: 'draft',
      reply: 'Use the cedar plaque and align it with the left inset.',
      checks: ['Keep the keeper visible.'],
      edits: {
        theme: 'cedar',
        accent: null,
        textScale: 100,
        positions: [{ id: 'objective', x: 2, y: 2, scale: 115 }],
        copy: [],
        add:
          input.mode === 'Auto'
            ? [
                {
                  text: 'Tea stop',
                  style: 'plate',
                  icon: hasIcons ? 'keeper' : null,
                  x: 50,
                  y: 5,
                  scale: 100,
                },
              ]
            : [],
      },
    };
  },
};
await fixture(
  async ({ page, click, save, shot, root, button }) => {
    page.setDefaultTimeout(15500);
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof').waitFor({ timeout: 35000 });
    const pid = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', pid, 'project.json'))).plan;
    const journey = read().reviews[0];
    await click('Game UI');
    const frame = page.frameLocator('iframe[title="Game UI preview"]');
    const screen = (s) => page.getByLabel('Choose screen').selectOption(s);
    await screen('arrival');
    const widget = (id) => page.locator('[data-widget="' + id + '"]');
    await widget('objective').waitFor();
    await click('New catalog');
    await page.getByLabel('Catalog name').fill('First impressions');
    await page.getByRole('checkbox', { name: 'Keeper dialogue' }).check();
    await click('Create catalog');
    await save();
    assert.deepEqual(read().hud.catalogs[0].screens, ['arrival', 'keeper']);
    await click('Layers');
    await click('New layer');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Layer name').fill('Local sign');
    await dialog.getByLabel('Text', { exact: true }).fill('A pot of tea');
    if (hasIcons) await dialog.getByLabel('Game asset').selectOption('traveler');
    await click('Create layer');
    await frame.locator('.custom-label:visible').filter({ hasText: 'A pot of tea' }).waitFor();
    if (hasIcons) {
      await frame.locator('.custom-label .traveler').waitFor();
      await click('Show layer · Local sign');
      await frame.locator('.custom-label .traveler').waitFor({ state: 'detached' });
      await click('Show layer · Local sign');
      await frame.locator('.custom-label .traveler').waitFor();
    }
    await save();
    await shot('gu-layer');
    if (hasIcons) {
      await page.getByLabel('Game asset', { exact: true }).selectOption('custom');
      await dialog.locator('.gu-icon-choices button').first().click();
      await frame.locator('.custom-label canvas.label-art').waitFor();
      await page.getByLabel('Icon only').check();
      await frame.locator('[role=img][aria-label="A pot of tea"]').waitFor();
      await save();
      const icon = read().hud.draft.labels.at(-1).icon;
      assert.equal(Buffer.from(icon.rgba, 'base64').length, 48 * 48 * 4);
      const cells = await frame
        .locator('.custom-label canvas')
        .evaluate((c) => Array.from(c.getContext('2d').getImageData(0, 0, 48, 48).data));
      assert.deepEqual(Buffer.from(cells), Buffer.from(icon.rgba, 'base64'));
      await click('More UI actions');
      const file = page.waitForEvent('download');
      await click('Download ui.json');
      const design = JSON.parse(readFileSync(await (await file).path()));
      assert.deepEqual(design.labels.at(-1).icon, icon);
      assert.equal(design.labels.at(-1).iconOnly, true);
    }
    await click('Delete label');
    await click('Screens');
    await click('Studio chat');
    const scope = page.locator('[data-chat-scope=hud]');
    await scope.filter({ hasText: 'At the teahouse' }).filter({ hasText: 'Quest tracker' }).waitFor();
    const message = page.getByLabel('Chat message');
    await message.fill('Only the quest tracker');
    await widget('hint').click();
    await scope.filter({ hasText: 'Key hints' }).waitFor();
    assert.equal(await message.inputValue(), '');
    await widget('objective').click();
    assert.equal(await message.inputValue(), 'Only the quest tracker');
    await message.fill('');
    await shot('gu-context');
    await click('Close chat');
    await click('Add reference');
    await shot('gu-library');
    await click('Load sample draft');
    await dialog.waitFor({ state: 'hidden' });
    await frame.locator('#game[data-theme=cedar]').waitFor();
    await save();
    assert.equal(read().hud.draft.theme, 'cedar');
    assert.equal(read().hud.applied, undefined);
    assert.equal(inputs.length + art.length, 0);
    await click('Undo');
    await save();
    await click('Add reference');
    await click('Generate', dialog);
    await click('Generate with Codex');
    await dialog.locator('figcaption').filter({ hasText: 'Codex' }).waitFor();
    assert.equal(art.length, 1);
    await click('Study & draft', dialog);
    await save();
    assert.equal(inputs.length, 0);
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    await click('Send plan');
    await button('Approve plan').waitFor();
    assert.equal(inputs.length, 1);
    assert.equal(inputs[0].context.selection.layer, 'objective');
    assert.equal(inputs[0].images.length, 1);
    assert.equal(inputs[0].context.selection.layers[0].copy.arrival, read().hud.draft.copy.arrival);
    assert.equal(read().hud.draft.theme, externalScene(externalRoot).layout.theme);
    await click('Preview proposal');
    await dialog.frameLocator('iframe').locator('#game[data-theme=cedar][data-screen=arrival]').waitFor();
    await shot('gu-proposal');
    await click('Close', dialog);
    await click('Approve plan');
    await page.locator('.chat-turn[data-status=drafted]').waitFor();
    await frame.locator('#game[data-theme=cedar]').waitFor();
    assert.equal(read().hud.applied, undefined);
    await click('Undo this change');
    await click('Confirm restore');
    await page.locator('.chat-turn[data-status=restored]').waitFor();
    await frame.locator('#game[data-theme=' + externalScene(externalRoot).layout.theme + ']').waitFor();
    await click('Auto');
    await message.fill('Add a tea sign.');
    await click('Run Auto');
    await page.locator('.chat-turn[data-status=drafted]').waitFor();
    await frame.locator('.custom-label:visible').filter({ hasText: 'Tea stop' }).waitFor();
    assert.equal(inputs[1].images.length, 0);
    await click('Close chat');
    await click('Reveal reference');
    await page.getByLabel('Reference wipe').fill('31');
    await shot('gu-wipe');
    await click('Reveal reference');
    await widget('objective').waitFor();
    await page.locator('.gu-tools').getByRole('button', { name: 'Compare & mark' }).click();
    await page.locator('.rv-proof').waitFor({ timeout: 35000 });
    const review = () => read().reviews.find((r) => r.hudScreen === 'arrival');
    const first = review();
    assert.equal(first.versions.length, 2);
    assert.equal(first.versions[0].source, 'reference');
    const ref = first.target;
    await click('Pin');
    for (let i = 0; i < 2; i++)
      await page
        .locator('.sf-plane')
        .nth(i)
        .click({ position: { x: 44, y: 33 } });
    await save();
    await click('Discuss 2 marks');
    await scope.waitFor();
    await click('Review message');
    await dialog.locator('.compare-previews img').nth(1).waitFor();
    await click('Close', dialog);
    await click('Plan');
    await message.fill('Review both markers.');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=waiting],.chat-turn[data-status=answered]').first().waitFor();
    assert.deepEqual(
      inputs[2].images.map((i) => i.kind),
      ['left', 'right'],
    );
    assert.equal(inputs[2].context.marks.length, 2);
    assert.equal(inputs[2].context.selection.screen, 'arrival');
    await click('Close chat');
    await click('Edit UI');
    await widget('objective').waitFor();
    await click('Apply & compare');
    await page.locator('.rv-proof').waitFor({ timeout: 42000 });
    assert.equal(read().hud.applied.theme, 'cedar');
    assert.equal(read().hud.catalogs[0].name, 'First impressions');
    assert.equal(review().target, ref);
    assert.equal(review().versions.length, 3);
    assert.deepEqual(
      review().notes,
      inputs[2].context.marks.map((m) => review().notes.find((n) => n.number === m.number)),
    );
    assert.deepEqual(read().reviews[0], journey);
    await click('Edit UI');
    await click('Edit catalog · First impressions');
    await click('Delete catalog');
    await save();
    assert.equal(read().hud.catalogs.length, 0);
    assert.equal(read().hud.applied.theme, 'cedar');
    await page.reload();
    await widget('objective').waitFor();
    await click('Change reference');
    await dialog.getByLabel('Upload image file').setInputFiles('public/teahouse-study.png');
    await dialog.locator('figcaption').filter({ hasText: 'teahouse-study.png' }).waitFor();
    await click('Use reference');
    await save();
    const replaced = review();
    assert.equal(replaced.versions.find((v) => v.id === ref).source, 'reference');
    assert.equal(replaced.notes.length, 2);
    await shot('gu-reviewed');
    await click('In game');
    await page.locator('.gu-tools').getByRole('button', { name: 'Compare & mark' }).click();
    await page.locator('.rv-proof').waitFor({ timeout: 36000 });
    assert.equal(review().target, replaced.target);
    assert.equal(review().versions.length, replaced.versions.length + 1);
    assert.equal(inputs.length, 3);
    await click('Edit UI');
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Manage screens');
    await click('New catalog', dialog);
    await page.getByLabel('Catalog name').fill('Small');
    await click('Create catalog');
    await save();
    await click('Close', page.getByRole('dialog', { name: 'Manage screens' }));
    await shot('gu-small');
    await click('Visual Review');
    await page.locator('.rv-proof').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('review'), review().id);
    assert.equal(read().hud.catalogs[0].name, 'Small');
    console.log(
      'Verified reference art, marked comparisons, contextual chat, Plan preview, draft-only Auto, restore, catalogs, layers, apply and reload. Sprite labels:',
      hasIcons,
    );
  },
  { agent, externalRoot },
);
