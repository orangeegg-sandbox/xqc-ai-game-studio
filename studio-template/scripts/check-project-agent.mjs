import { fixture, pickChatAgent } from './studio-browser.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
let calls = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'local-fixture', images: true }),
  run: async (input) => {
    calls.push(input);
    if (input.context.project)
      return { decision: 'clarify', reply: 'Which scene should this follow?', operations: null, checks: [] };
    return { decision: 'answer', reply: 'Brief received', nextX: null, checks: [] };
  },
};
await fixture(
  async ({ page, root, button, click, save, shot }) => {
    page.setDefaultTimeout(13000);
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof').waitFor({ timeout: 36000 });
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json')));
    const nav = (name) =>
      page.locator('header.studio-top nav').getByRole('button', { name, exact: true }).click();
    await nav('Canvas');
    await page.getByLabel('Ideas canvas').waitFor();
    const original = read();
    await click('Studio chat');
    await pickChatAgent(page, 'local');
    const msg = page.getByLabel('Chat message');
    await msg.fill('I want to add a new scene after the player walks into the temple.');
    await click('Send plan');
    await button('Approve plan').waitFor();
    await page.locator('.cp-diff').waitFor();
    await shot('project-planner');
    await click('Maximize chat');
    await button('Restore chat to side').waitFor();
    await page.locator('.ch-rail .ch-await').waitFor();
    await shot('chat-panel-plan');
    const popup = page.waitForEvent('popup');
    await click('Rehearse before approval');
    const walk = await popup;
    await walk.locator('html[data-scene]').waitFor();
    for (let i = 0; i < 3; i++) await walk.keyboard.press('1');
    assert.equal(await walk.locator('#title').textContent(), 'Inside the temple');
    await walk.close();
    await page.bringToFront();
    assert.deepEqual(read(), original, 'A dry run cannot update the plan');
    assert.equal(read().revision, original.revision);
    await click('Approve plan');
    await page.locator('[data-status=updated]').waitFor();
    await page.locator('.ch-rail .ch-await').waitFor({state:'hidden'});
    await click('Restore chat to side');
    assert.equal(calls.length, 0);
    const project = read(),
      p = project.plan;
    assert.equal(p.scenes.length, 4);
    assert.equal(p.boards[0].cards.length, 5);
    assert.equal(p.sections.at(-1).title, 'Inside the temple');
    assert.equal(p.assets.length, 1);
    assert.equal(p.tasks.length, 1);
    await click('Close chat');
    await click('Flow');
    await page.getByText('Inside the temple', { exact: true }).first().waitFor();
    await shot('project-story');
    await nav('Canvas');
    await page.getByLabel('Ideas canvas').waitFor();
    await shot('project-canvas');
    await click('Studio chat');
    await click('Undo this change');
    await click('Confirm restore');
    await page.locator('.chat-turn[data-status=restored]').waitFor();
    assert.deepEqual(read().plan, original.plan);
    await pickChatAgent(page, 'codex');
    await msg.fill('Add a scene after the temple.');
    await click('Send plan');
    await click('Choose scene connection');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('New scene name').fill('Temple garden');
    await dialog.getByLabel('Connection type', { exact: true }).selectOption('before');
    await click('Preview locally');
    await button('Approve plan').waitFor();
    assert.equal(calls.length, 1);
    await click('Approve plan');
    await page.locator('.chat-turn[data-status=updated]').waitFor();
    assert.equal(read().plan.scenes.at(-1).title, 'Temple garden');
    assert.equal(read().plan.scenes[2].kind, 'ending');
    await click('Close chat');
    await nav('Game Bible');
    await click('Add Section');
    await page.getByLabel('Section title', { exact: true }).last().fill('Battle design');
    // A long page may still be mounting its nearby editors. Scope the input
    // to the new section instead of typing into the last mounted editor.
    const battle = page.locator('article[data-bible] section[data-section-id]').filter({
      has: page.getByLabel('Section title', { exact: true }).filter({ hasText: 'Battle design' }),
    });
    const notes = battle.getByLabel('Design requirements and acceptance criteria', { exact: true });
    await notes.fill('Block consumes 15 stamina. Leave out confidential notes.');
    await save();
    assert.equal(
      read().plan.sections.find((s) => s.title === 'Battle design')?.text,
      'Block consumes 15 stamina. Leave out confidential notes.',
    );
    await notes.focus();
    await page.keyboard.press('Home');
    await page.keyboard.down('Shift');
    for (let k = 0; k < 26; k++) await page.keyboard.press('ArrowRight');
    await page.keyboard.up('Shift');
    await page.locator('header.studio-top').getByRole('button', { name: 'Export brief' }).click();
    const preview = dialog.getByLabel('Prompt preview');
    assert.match(await preview.inputValue(), /Block consumes 15 stamina/);
    assert.doesNotMatch(await preview.inputValue(), /confidential|Temple garden/);
    await dialog.getByLabel('Instructions').fill('Implement and test guarding in Godot.');
    await dialog.getByLabel('Acceptance criteria').fill('At 14 stamina the block fails.');
    const draft = await preview.inputValue();
    await shot('implementation-brief');
    const exportFile = page.waitForEvent('download');
    await click('.md', dialog);
    assert.equal(readFileSync(await (await exportFile).path(), 'utf8'), draft);
    await click('To chat', dialog);
    assert.equal(await msg.inputValue(), draft);
    assert.equal(calls.length, 1);
    await click('Send plan');
    await page.getByText('Brief received', { exact: true }).waitFor();
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[1].context, {});
    assert.deepEqual(calls[1].images, []);
    assert.deepEqual(calls[1].history, []);
    assert.equal(calls[1].prompt, draft);
    console.log(
      'Verified offline Plan, linked project edits, single undo, ambiguity resolution and isolated highlighted-text handoff.',
    );
  },
  { agent },
);
