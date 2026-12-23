import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture, pickChatAgent } from './studio-browser.mjs';
const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('No live providers');
  },
};
await fixture(
  async ({ page, root, click, button, save, shot }) => {
    page.on('pageerror', (e) => console.log('Page error', e.message));
    page.setDefaultTimeout(12000);
    const header = page.locator('header.studio-top'),
      nav = (name) => click(name, header.locator('nav'));
    const side = page.locator('.cx-rail'),
      board = (name) => click(name, side),
      dialogs = page.getByRole('dialog');
    const label = (name, scope = page) => scope.getByLabel(name, { exact: true });
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'), 'utf8'));
    await click('My projects');
    await click('Create racing example');
    // The temporary demo also has an Ideas canvas while navigation is pending.
    await page.waitForURL((u) => u.searchParams.has('project'));
    await label('Ideas canvas').waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const original = read();
    const base = original.plan;
    assert.equal(base.scenes.length, 0);
    assert.equal(base.boards.length, 7);
    const vehicle = base.sections[0],
      asset = base.assets[0];
    const ship = page.locator('.cx-reference[data-source="' + vehicle.id + '"]');
    await ship.locator('img').waitFor();
    await shot('sprint-tuning');
    await click('Board brief');
    const all = await label('Prompt preview', dialogs).inputValue();
    assert.match(all, /Grip — 72/);
    assert.match(all, /→ Clean exit · steer/);
    assert.doesNotMatch(all, /Compare orange and blue hulls/);
    await click('Close', dialogs);
    const first = await ship.locator('img').getAttribute('src');
    await ship.locator('.cx-card-top').click();
    await click('Selection brief');
    const only = await label('Prompt preview', dialogs).inputValue();
    assert.match(only, /Grip — 72/);
    assert.doesNotMatch(only, /Clean exit|Test question|engine swell|charge through/);
    await click('Close', dialogs);
    await click('Inspector', header);
    await label('Selection inspector').getByText('Kite 07', { exact: true }).first().waitFor();
    await shot('sprint-inspect');
    await click('Edit properties', label('Selection inspector'));
    await label('Object name', dialogs).fill('Kite 08');
    await label('Value 2', dialogs).fill('78');
    await click('Save changes', dialogs);
    await save();
    await click('Close inspector');
    await ship.getByText('Kite 08', { exact: true }).waitFor();
    await ship.getByText('78', { exact: true }).waitFor();
    await board('Visual references');
    await ship.getByText('Kite 08', { exact: true }).waitFor();
    await shot('sprint-mood');
    await ship.getByRole('button', { name: 'Kite 08', exact: true }).click();
    await page.getByRole('article').getByText('78', { exact: true }).waitFor();
    await shot('sprint-bible');
    await nav('Assets');
    await page.locator('.as-preview img').first().waitFor();
    await shot('sprint-assets');
    const selectButton = button('Select for export');
    await label('Candidate version').selectOption(asset.versions[1].id);
    await selectButton.click();
    await save();
    const imageVersion = async (loc) =>
      loc.evaluate(async (img) => {
        await img.decode();
        const data = new Uint8Array(await (await fetch(img.src)).arrayBuffer());
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
          .map((n) => n.toString(16).padStart(2, '0'))
          .join('');
      });
    await nav('Canvas');
    await ship.locator('img').waitFor();
    assert.equal(await imageVersion(ship.locator('img')), asset.versions[1].blob);
    await board('Boat & handling');
    await ship.locator('img').waitFor();
    assert.equal(await imageVersion(ship.locator('img')), asset.versions[1].blob);
    assert.equal(read().plan.assets[0].name, asset.name);
    await ship.locator('.cx-card-top').click();
    await click('Studio chat');
    await pickChatAgent(page, 'local');
    await label('Chat message').fill('Set Grip to 80');
    await click('Send plan');
    await button('Approve plan').waitFor();
    await page
      .getByText(/Boat & handling · Visual references · Boost sequence · Experiments/)
      .first()
      .waitFor();
    assert.equal(read().plan.sections[0].object.properties[1].value, '78');
    await click('Approve plan');
    await page.locator('[data-status=updated]').waitFor();
    await click('Close chat');
    await ship.getByText('80', { exact: true }).waitFor();
    await board('Visual references');
    await ship.getByText('80', { exact: true }).waitFor();
    assert.equal(await label('Board annotation', ship).inputValue(), 'Compare orange and blue hulls');
    await label('Board annotation', ship).fill('Only for this board.');
    await save();
    await board('Boat & handling');
    assert.equal(await label('Board annotation', ship).inputValue(), 'Tune the boat here');
    await board('Lap loop');
    await click('Follow flow');
    await click('Clean exit', dialogs);
    await click('Clean turn', dialogs);
    await click('Release on the straight', dialogs);
    await click('Next buoy', dialogs);
    await dialogs.getByText('Approach', { exact: true }).first().waitFor({ state: 'attached' });
    await click('Back', dialogs);
    await click('Restart', dialogs);
    await click('Done', dialogs);
    await board('Boost sequence');
    await click('Edit timeline');
    await label('Event', dialogs).selectOption(base.boards[3].cards[1].id);
    await label('Duration (ms)', dialogs).fill('1550');
    await label('Duration (ms)', dialogs).press('Enter');
    await click('Play', dialogs);
    await page.waitForTimeout(400);
    await click('Pause', dialogs);
    await shot('sprint-timeline');
    await click('Done', dialogs);
    await save();
    assert.equal(read().plan.boards[3].cards[1].timing.duration, 1550);
    await board('Experiments');
    await page.getByText('Hypothesis', { exact: true }).waitFor();
    await ship.locator('.cx-card-top').click();
    await label('Move to lane').selectOption('3');
    await save();
    assert.equal(read().plan.boards.at(-1).cards[1].x, 728);
    await shot('sprint-custom');
    await click('Board settings');
    await label('Board type', dialogs).selectOption('moodboard');
    await click('Save changes', dialogs);
    await save();
    assert.equal(read().plan.boards.at(-1).kind, 'moodboard');
    assert.equal(read().plan.boards.at(-1).cards[1].reference, vehicle.id);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(read().plan.boards.at(-1).kind, 'custom');
    await board('Next playtest');
    const loose = base.boards[5].cards[0];
    await page.locator('[aria-label="Card name"]').first().focus();
    await click('Promote');
    await label('Object type', dialogs).selectOption('vehicle');
    await click('Add property', dialogs);
    await label('Property name 1', dialogs).fill('Opacity');
    await label('Value 1', dialogs).fill('42%');
    await click('Create object', dialogs);
    await page
      .locator('[data-instance="' + loose.id + '"]')
      .getByText('42%')
      .waitFor();
    await save();
    const added = read().plan.sections.at(-1);
    assert.equal(added.title, 'Ghost boat');
    assert.equal(read().plan.boards[5].cards[0].id, loose.id);
    await click('New Board', side);
    await shot('sprint-templates');
    await label('New board name', dialogs).fill('Lap two');
    await click('System', dialogs);
    await click('Create board', dialogs);
    await click('Add reference', page.locator('.cx-toolbar'));
    await label('Find an item', dialogs).fill('Ghost boat');
    await dialogs.locator('.cx-options button').first().click();
    await click('Add to Canvas', dialogs);
    await save();
    await page.locator('.cx-reference').getByText('42%').waitFor();
    await click('Remove from board');
    await save();
    assert.equal(read().plan.boards.at(-1).cards.length, 0);
    assert.equal(read().plan.sections.at(-1).title, 'Ghost boat');
    await page.keyboard.press('Control+z');
    await page.locator('.cx-reference').waitFor();
    await save();
    await click('Project Intelligence', header);
    await page.getByText('Design overview').waitFor();
    assert.equal(await page.locator('[data-check="start"],[data-check="ending"]').count(), 0);
    await shot('sprint-analysis');
    await click('Project Intelligence', header);
    await label('Ideas canvas').waitFor();
    await page.reload();
    await page.locator('.cx-reference').getByText('42%').waitFor();
    assert.equal(read().plan.scenes.length, 0);
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Settings');
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('深色');
    await click('完成');
    await page.locator('.cx-reference .cx-card-top').first().click();
    await click('屬性', header);
    await shot('sprint-compact');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.ok(first);
    console.log(
      'Verified story-free project, property and artwork propagation, cross-board annotations, planner approval, flow playback, timeline, promotion, reuse, non-destructive removal, undo, reload and compact Chinese layout.',
    );
  },
  { agent },
);
