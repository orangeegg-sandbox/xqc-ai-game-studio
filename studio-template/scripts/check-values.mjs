import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
const received = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ images: true, version: 'test' }),
  run: async (q) => {
    received.push(q);
    return q.context.project
      ? { decision: 'answer', reply: 'Test the light against dark water.', operations: null, checks: [] }
      : { decision: 'answer', reply: 'Check the lantern silhouette in motion.', nextX: null, checks: [] };
  },
};
await fixture(
  async ({ page, root, button, click, save, shot }) => {
    page.setDefaultTimeout(13000);
    page.on('pageerror', (e) => console.log(e.message));
    const dialog = page.getByRole('dialog').last(),
      rail = page.locator('.cx-rail'),
      toolbar = page.locator('.cx-toolbar');
    const label = (text, where = page) => where.getByLabel(text, { exact: true });
    const header = page.locator('header.studio-top'),
      nav = (name) => click(name, header.locator('nav'));
    const board = (name) => click(name, rail);
    await click('My projects');
    await click('Create linked workshop');
    await page.waitForURL((url) => url.searchParams.has('project'));
    await rail.waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    const before = read(),
      sources = before.sections;
    const pin = (title) =>
      page.locator('.cx-reference[data-source="' + sources.find((s) => s.title === title).id + '"]');
    const choose = async (title) => pin(title).locator('.cx-card-top').click();
    const edit = async (title) => {
      await choose(title);
      await click('Inspect', toolbar);
      await click('Edit properties', page.locator('.cx-inspector'));
    };
    const closeEdit = async () => {
      await click('Save changes', dialog);
      await save();
      await click('Close inspector');
    };
    const msg = label('Chat message');
    await choose('Perfect guard');
    await click('Studio chat', header);
    await label('Agent').selectOption('local');
    await msg.fill('What if I set Window to 200 ms?');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').filter({ hasText: '400–600 ms' }).waitFor();
    assert.deepEqual(read(), before);
    await msg.fill('Set Window to 200 ms');
    await click('Review message', page.locator('.chat-input'));
    await dialog.getByText('Keep the impact fixed', { exact: true }).first().waitFor();
    await shot('values-context');
    await click('Done', dialog);
    await click('Send plan');
    await button('Approve plan').waitFor();
    const preview = page.locator('.chat-turn[data-status=waiting]');
    await preview
      .getByText(/440–600 ms → 400–600 ms/)
      .first()
      .waitFor({ state: 'attached' });
    assert.equal(await preview.locator('.cp-row').filter({ hasText: 'Recalculate' }).count(), 3);
    assert.deepEqual(read(), before);
    await shot('values-guard-plan');
    await click('Approve plan');
    await page.locator('.chat-turn[data-status=updated]').waitFor();
    await click('Close chat');
    assert.equal(read().boards[2].cards[1].timing.start, 400);
    assert.match(read().rules[0].when, /200 ms/);
    await pin('Perfect guard').getByText('400 ms', { exact: true }).waitFor();
    await board('Attack timing');
    await click('Edit timeline', toolbar);
    const event = label('Event', dialog);
    await event.selectOption(before.boards[2].cards[1].id);
    assert.equal(await label('Start (ms)', dialog).inputValue(), '400');
    assert.ok(await label('Duration (ms)', dialog).isDisabled());
    await shot('values-guard-time');
    await label('Duration from', dialog).selectOption('');
    await save();
    assert.equal(await label('Duration (ms)', dialog).inputValue(), '200');
    assert.ok(await label('Duration (ms)', dialog).isEnabled());
    const window = sources.find((s) => s.title === 'Perfect guard').object.properties[0].id;
    await label('Duration from', dialog).selectOption(window);
    await save();
    await click('Done', dialog);
    await click('Project Intelligence', header);
    await page
      .locator('[data-check=oldValue]')
      .getByText(/160 ms → 200 ms/)
      .first()
      .waitFor();
    await shot('values-review');
    await click('Keep wording', page.locator('[data-check=oldValue]'));
    await save();
    await page.locator('[data-check=oldValue]').waitFor({ state: 'hidden' });
    await click('Project Intelligence', header);
    await board('Guard & counter');
    await edit('Perfect guard');
    await label('Value 1', dialog).fill('700 ms');
    await dialog.getByRole('alert').waitFor();
    assert.ok(await button('Save changes', dialog).isDisabled());
    await label('Value 1', dialog).fill('180 ms');
    await dialog.locator('.vl-effects').waitFor();
    assert.equal(await label('Value 3', dialog).inputValue(), '420 ms');
    await click('Link or calculate 3', dialog);
    assert.equal(await label('Formula', dialog).inputValue(), 'A - B');
    await shot('values-guard-properties');
    await label('Property name 1', dialog).fill('Guard window');
    await closeEdit();
    assert.equal(read().boards[2].cards[1].timing.duration, 180);
    assert.match(read().rules[0].when, /180 ms/);
    await click('Rules', rail);
    await page.getByRole('button', { name: 'Edit linked rule', exact: true }).first().click();
    await label('Trigger template', dialog).fill('Defend in the last {A}.');
    await dialog.locator('.vl-result').filter({ hasText: 'Defend in the last 180 ms.' }).waitFor();
    await click('Save changes', dialog);
    await save();
    assert.equal(read().rules[0].when, 'Defend in the last 180 ms.');
    await board('Lantern market');
    await shot('values-market');
    await edit('Cedar blank');
    await label('Value 1', dialog).fill('20 coins');
    await dialog.getByText(/14 coins → -10 coins/).waitFor();
    await shot('values-market-effects');
    await closeEdit();
    await pin('Lantern stall').getByText('-40 coins', { exact: true }).waitFor();
    await edit('Lantern stall');
    await click('Add property', dialog);
    await label('Property name 4', dialog).fill('Two sales');
    await click('Link or calculate 4', dialog);
    await label('Input A', dialog).selectOption(
      sources.find((s) => s.title === 'Lantern stall').object.properties[0].id,
    );
    await label('Formula', dialog).fill('A * 2');
    assert.equal(await label('Value 4', dialog).inputValue(), '110 coins');
    await closeEdit();
    await click('Project Intelligence', header);
    await page.locator('[data-check=valueLimit]').first().waitFor();
    await shot('values-limits');
    await click('Project Intelligence', header);
    await board('Palette & budget');
    await edit('Lantern mesh');
    await label('Value 2', dialog).fill('6');
    await closeEdit();
    await pin('Lantern run').getByText('-1200 tris', { exact: true }).waitFor();
    await shot('values-palette');
    await board('Guard & counter');
    await choose('Lantern guard');
    await click('Studio chat', header);
    await label('Agent').selectOption('codex');
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    await msg.fill('What should stay visible?');
    await click('Send plan');
    const answered = page
      .locator('.chat-turn')
      .filter({ hasText: 'Check the lantern silhouette in motion.' })
      .last();
    await answered.waitFor();
    assert.equal(received[0].context.memory.length, 1);
    assert.equal(received[0].history.length, 0);
    await click('Save as decision', answered);
    assert.ok(await label('Use in project memory', dialog).isChecked());
    await label('Decision', dialog).fill('Confirm a visible silhouette');
    await click('Save decision', dialog);
    await save();
    await page.reload();
    await nav('Canvas');
    await board('Guard & counter');
    await choose('Lantern guard');
    await click('Studio chat', header);
    await label('Agent').selectOption('local');
    await msg.fill('What do you remember?');
    await click('Review message', page.locator('.chat-input'));
    await label('Use project memory', dialog).uncheck();
    assert.doesNotMatch(await dialog.innerText(), /Confirm a visible silhouette|Keep the impact fixed/);
    await click('Done', dialog);
    await click('Send plan');
    await page
      .locator('.chat-turn[data-status=answered]')
      .filter({ hasText: 'No project memories included in this message.' })
      .last()
      .waitFor();
    await msg.fill('What do you remember?');
    await click('Send plan');
    await page
      .locator('.chat-turn[data-status=answered]')
      .filter({ hasText: 'Confirm a visible silhouette' })
      .last()
      .waitFor();
    await shot('values-memory');
    await msg.fill('Explain Wind-up');
    await click('Send plan');
    await page.locator('.chat-turn').filter({ hasText: 'Wind-up = 600 ms' }).last().waitFor();
    await click('Close chat');
    await click('Status and comments · Lantern guard');
    await click('Human only', dialog);
    await click('Done', dialog);
    await save();
    assert.ok(await button('Ask agent', toolbar).isDisabled());
    await board('Guard & counter');
    await click('Board brief', toolbar);
    const text = await label('Prompt preview', dialog).inputValue();
    assert.doesNotMatch(text, /Strike|Guard window|Opens at|Damage taken|Wind-up/);
    await click('Close', dialog);
    await page.setViewportSize({ width: 1060, height: 680 });
    await click('Settings');
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('深色');
    await click('完成');
    await page.locator('.bt-pick').filter({ hasText: 'Lantern market' }).click();
    await pin('Lantern stall').locator('.cx-card-top').click();
    await toolbar.locator('button').last().click();
    await page.locator('.cx-inspector').getByRole('button', { name: '編輯屬性' }).click();
    await dialog.locator('.vl-row').last().getByRole('button').first().click();
    await shot('values-small');
    assert.ok(await dialog.evaluate((el) => el.clientWidth >= el.scrollWidth));
    console.log(
      'Verified linked guard Plan, refusal of invalid time, template rename, market margins, triangle limits, new formula, scoped memory, reboot, private links and compact Traditional Chinese UI.',
    );
  },
  { agent },
);
