import assert from 'node:assert/strict';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { fixture } from './studio-browser.mjs';
await fixture(
  async ({ root, page, url, button, click, save, shot }) => {
    const store = createStore(root),
      plan = emptyPlan('Lantern Harbour');
    plan.core = 'Follow the light, cross the bay, return before the tide.';
    plan.pitch = 'A rainy harbour at dusk.';
    const item = store.make(plan);
    const read = () => store.get(item.id);
    const panel = page.getByRole('dialog').last();
    const named = (s) => panel.getByLabel(s, { exact: true });
    await page.goto(url + '?project=' + item.id + '&tab=bible');
    await page.locator('[data-bible]').first().waitFor();
    const open = async () => {
      await click('Overview');
      await click('Version history', panel);
    };
    const keep = async (name) => {
      await named('Version name').fill(name);
      await click('Save version', panel);
      await panel.getByText('Version saved', { exact: true }).waitFor();
    };
    await open();
    await keep('First playtest');
    await click('Close', panel);
    await click('Overview');
    await panel
      .getByRole('textbox', { name: 'Core loop', exact: true })
      .fill('Look for the lantern keeper, collect a ticket and cross the harbour.');
    await panel
      .getByRole('textbox', { name: 'One-line pitch', exact: true })
      .fill('The last ferry leaves at midnight.');
    await click('Version history', panel);
    await panel.locator('.vh-choice').nth(1).waitFor();
    await named('Restore · Core loop').check();
    await panel.locator('[data-side="before"] mark').filter({hasText:'keeper'}).waitFor();
    await panel.locator('[data-side="after"] mark').filter({hasText:'Follow'}).waitFor();
    await shot('version-history');
    await click('Restore selected (1)', panel);
    await click('Confirm restore', panel);
    await panel.getByText(/previous design is saved/).waitFor();
    assert.equal(read().plan.core, plan.core);
    assert.notEqual(read().plan.pitch, plan.pitch);
    await click('Close', panel);
    await page.keyboard.press('Control+z');
    await save();
    assert.match(read().plan.core, /keeper/);
    await page.reload();
    await open();
    await keep('Harbour layout');
    await named('Compare from').selectOption({ index: 2 });
    await named('Saved version').selectOption({ index: 2 });
    await panel.locator('.vh-choice').nth(1).waitFor();
    assert.equal(await button('Restore entire version', panel).count(), 0);
    await click('Compare with current design', panel);
    await page.setViewportSize({ width: 1024, height: 640 });
    await panel.locator('.vh-choice').nth(1).waitFor();
    assert.ok(await panel.evaluate((d) => d.scrollWidth <= d.clientWidth + 2));
    await click('Restore entire version', panel);
    await click('Confirm restore', panel);
    await panel.getByText(/previous design is saved/).waitFor();
    assert.deepEqual(read().plan, plan);
    await click('Delete version', panel);
    await click('Confirm deletion', panel);
    await panel.getByText('Version deleted').waitFor();
    await click('Close', panel);
    await click('Toggle light or dark mode');
    await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
    await page.reload();
    await page.locator('[data-bible]').first().waitFor();
    await click('總覽', page.locator('header.studio-top'));
    await click('版本紀錄', panel);
    await panel.locator('.vh-choice').first().waitFor();
    await shot('version-history-zh');
    console.log(
      'Versions: create, compare two snapshots, selective and full restore, recovery, undo, restart, delete, narrow layout and Chinese passed.',
    );
  },
  { agent: { available: () => false } },
);
