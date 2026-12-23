import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture, pickChatAgent } from './studio-browser.mjs';
const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('No live provider');
  },
};
await fixture(
  async ({ page, root, button, click, save, shot }) => {
    page.setDefaultTimeout(8500);
    const label = (name, node = page) => node.getByLabel(name, { exact: true });
    const dialog = page.getByRole('dialog');
    const here = page.locator('header.studio-top');
    const choose = async (tab) => page.locator('.pi-tab').filter({ hasText: tab }).click();
    const nav = (tab) => click(tab, page.locator('header.studio-top nav'));
    const typed = async (name, value, node = page) => {
      const field = name === 'Reason' ? node.getByRole('textbox', { name, exact: true }) : label(name, node);
      await field.fill(value);
      await page.keyboard.press('Tab');
    };
    await click('My projects');
    await click('Create world example');
    await label('World map').waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'), 'utf8'));
    const main = read().plan,
      gate = main.scenes[2],
      rule = main.rules[3],
      obj = gate.room.features.find((f) => f.kind === 'objective');
    assert.equal(main.scenes.length, 6);
    await shot('paths-map');
    const room = page.locator('[data-room="' + gate.id + '"]');
    await room.dblclick();
    await label('Room grid').waitFor();
    assert.equal(await label('Current room').inputValue(), gate.id);
    await selectObject(obj.id);
    async function selectObject(k) {
      await label('Room contents').selectOption(k);
    }
    await click('Studio chat');
    await page.locator('[data-chat-scope=feature]').filter({ hasText: obj.title }).waitFor();
    await pickChatAgent(page, 'local');
    await label('Chat message').fill('Move this to 11, 6');
    await click('Send plan');
    await click('Try proposed rooms');
    await dialog.locator('.wm-run [data-marker="' + obj.id + '"]').waitFor();
    assert.equal(
      await dialog.locator('.wm-run [data-marker="' + obj.id + '"]').getAttribute('transform'),
      'translate(440 240)',
    );
    assert.deepEqual(read().plan, main);
    await shot('world-preflight');
    await click('Stop test', dialog);
    await click('Approve plan');
    await page.locator('.chat-turn[data-status="updated"]').waitFor();
    assert.equal(read().plan.scenes[2].room.features.find((f) => f.id === obj.id).x, 11);
    await click('Undo this change');
    await click('Confirm restore');
    await page.locator('.chat-turn[data-status="restored"]').waitFor();
    assert.deepEqual(read().plan, main);
    await click('Close chat');
    await click('Project Intelligence', here);
    await page.getByText('Mechanic has no scene', { exact: true }).waitFor();
    await page.locator('[data-check="unused"]').getByRole('button', { name: 'Open linked item' }).click();
    await page.locator('.pi-content h2').filter({ hasText: rule.when }).waitFor();
    await click('Add dependency');
    await label('Link direction', dialog).selectOption('reverse');
    await typed('Find an item', 'Bamboo path', dialog);
    await dialog
      .locator('.pl-item')
      .filter({ hasText: 'Canvas · Flow' })
      .filter({ hasText: 'Bamboo path' })
      .first()
      .click();
    await label('Reason', dialog).fill('Clue for the alternative path');
    await click('Save link', dialog);
    await save();
    assert.ok(
      read().plan.intelligence.dependencies.some(
        (e) => e.depends === rule.id && e.subject === main.scenes[4].id,
      ),
    );
    await label('Include indirect links').check();
    assert.ok(
      (await page.locator('.pi-impact-row').count()) <= 6,
      'Avoid spreading impact through unrelated rooms',
    );
    await shot('paths-impact');
    await click('Export impact');
    await label('Prompt preview', dialog).waitFor();
    assert.match(await label('Prompt preview', dialog).inputValue(), /Bamboo path/);
    await click('Close', dialog);
    await choose('Checks');
    await page.getByText('No issues found in these checks').waitFor();
    await choose('Scope');
    await typed('Capacity in hours', '12');
    await page.getByText('4 h · Over capacity').waitFor();
    await save();
    await shot('paths-scope');
    await choose('Design decisions');
    await click('Record decision', page.locator('.pi-decisions'));
    await typed('Decision', 'No offerings at the gate', dialog);
    await label('Applies to', dialog).selectOption(gate.id);
    await click('Exclude', dialog);
    await label('Gameplay rule', dialog).selectOption(main.rules[0].id);
    await typed('Reason', 'Check for a conflict', dialog);
    await click('Save decision', dialog);
    await save();
    const decision = read().plan.intelligence.decisions[0];
    assert.equal(decision.revisions.length, 1);
    await click('Revise');
    await typed('Reason', 'A deliberate conflict for review.', dialog);
    await click('Save revision', dialog);
    await save();
    assert.equal(read().plan.intelligence.decisions[0].revisions.length, 2);
    await page.locator('.pi-revision summary').last().click();
    await click('Restore as new revision');
    await click('Confirm restore', dialog);
    await save();
    const saved = read().plan.intelligence.decisions[0];
    assert.equal(saved.revisions.length, 3);
    assert.equal(saved.revisions.at(-1).reason, 'Check for a conflict');
    await shot('paths-decisions');
    await choose('Checks');
    await page.locator('[data-check="forbidden"]').waitFor();
    await page.locator('[data-check="budget"]').waitFor();
    await shot('paths-checks');
    await click('Export findings');
    assert.match(await label('Prompt preview', dialog).inputValue(), /No offerings at the gate/);
    await click('Close', dialog);
    await click('Create task', page.locator('[data-check="forbidden"]'));
    await click('Create task', dialog);
    await save();
    assert.equal(read().plan.tasks[0].target.id, gate.id);
    await nav('Game Bible');
    // Off-screen sections start as a reading view until their editors are needed.
    // Follow the decision's actual section instead of the last mounted textbox.
    const source = main.sections.find((s) => s.title === 'Rituals at the gate');
    assert.ok(source);
    await click(source.title, page.getByRole('navigation', { name: 'Document sections' }));
    const text = label('Design requirements and acceptance criteria', page.locator('section[id="' + source.id + '"]'));
    await text.fill('An updated rule for shrine offerings.');
    await save();
    assert.equal(read().plan.sections.find((s) => s.id === source.id).text, 'An updated rule for shrine offerings.');
    await click('Project Intelligence', here);
    await choose('Checks');
    await page.locator('[data-check="changed"]').first().waitFor();
    await page.locator('[data-check="forbidden"]').getByRole('button', { name: 'Open linked item' }).click();
    await label('Room grid').waitFor();
    await page.reload();
    await label('Room grid').waitFor();
    assert.equal(await label('Current room').inputValue(), gate.id);
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Settings');
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('深色');
    await click('完成');
    await shot('paths-zh-room');
    await click('企劃分析', here);
    await shot('paths-zh-checks');
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
    console.log(
      'Verified a world proposal, preview, approval, undo, explicit dependency, impact brief, hours, contradiction, revision restore, Bible changes, linked tasks, persistence and Chinese compact layout.',
    );
  },
  { agent },
);
