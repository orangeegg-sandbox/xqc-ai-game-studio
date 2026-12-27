import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';

const folder = mkdtempSync(join(tmpdir(), 'studio-code-game-'));
const path = join(folder, 'guard.js');
const original = 'export const guardCost = 10;\nexport const cooldown = 20;\n';
writeFileSync(join(folder, 'index.html'), '<title>Lantern Harbour</title>');
writeFileSync(path, original);
const calls = [];
try {
  await fixture(
    async ({ root, page, url, click, shot }) => {
      const store = createStore(root),
        plan = emptyPlan('Lantern Harbour');
      const section = {
        id: uid(),
        title: 'Lantern guard',
        text: 'Guarding costs 15 stamina. Block an incoming strike without changing the cooldown.',
      };
      const hidden = { id: uid(), title: 'Private ideas', text: 'Draft mechanic' };
      plan.sections = [section, hidden];
      plan.humanOnly = [hidden.id];
      const item = store.make(plan);
      await page.goto(url + '?project=' + item.id + '&tab=bible&view=bible&section=' + section.id);
      const panel = page.locator('.gc-work');
      const button = (name) => click(name, panel);
      const field = (name) => panel.getByLabel(name, { exact: true });
      const open = async () => {
        await click('Implement in game');
        await field('Find game files').fill('guard');
        await panel.getByRole('checkbox', { name: 'guard.js' }).check();
        await button('Review files');
      };
      await click('Implement in game');
      await button('Connect game folder');
      const bridge = page.locator('.eb-root');
      await bridge.getByRole('combobox', { name: 'Engine', exact: true }).selectOption('three');
      await bridge.getByRole('textbox', { name: 'Game folder', exact: true }).fill(folder);
      await click('Connect game', bridge);
      await bridge.getByRole('combobox', { name: 'Game Bible requirement' }).selectOption(section.id);
      await click('Implement with Codex', bridge);
      await panel.getByRole('checkbox', { name: 'guard.js' }).check();
      await button('Review files');
      assert.equal(calls.length, 0);
      await button('Draft with Codex');
      await panel.getByText('Suggested checks').waitFor();
      assert.equal(calls.length, 1);
      assert.equal(calls[0].context.implementation.design.title, section.title);
      assert.ok(!JSON.stringify(calls).includes(hidden.text));
      assert.equal(readFileSync(path, 'utf8'), original);
      await shot('game-code-review');
      await button('Apply reviewed changes');
      await panel.getByText('Changes applied').waitFor();
      assert.equal(readFileSync(path, 'utf8'), original.replace('10', '15'));
      await button('Done');
      await click('Implement in game');
      await button('Restore original files');
      await button('Confirm restore');
      await field('Find game files').waitFor();
      assert.equal(readFileSync(path, 'utf8'), original);
      await click('Close', page.getByRole('dialog').last());
      await page.setViewportSize({ width: 1024, height: 640 });
      await open();
      await button('Edit locally');
      await field('Source text').fill('export const ;');
      await button('Review changes');
      await panel.getByRole('alert').waitFor();
      await field('Source text').fill(original.replace('10', '16'));
      await button('Review changes');
      await panel.getByText('Manual edit', { exact: true }).waitFor();
      writeFileSync(path, original.replace('10', '18'));
      await button('Apply reviewed changes');
      await panel.getByRole('alert').waitFor();
      assert.equal(readFileSync(path, 'utf8'), original.replace('10', '18'));
      await button('Reload files');
      await field('Find game files').waitFor();
      assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
      await click('Close', page.getByRole('dialog').last());
      await click('Toggle light or dark mode');
      await click('Settings', page.locator('header.studio-top'));
      await page.getByRole('dialog').getByLabel('Interface language').selectOption('zh-Hant');
      await click('完成', page.getByRole('dialog'));
      await click('在遊戲中實作');
      await panel.getByRole('checkbox', { name: 'guard.js' }).check();
      await button('檢閱檔案');
      await panel.getByRole('textbox', { name: '給 Codex 的需求' }).waitFor();
      await shot('game-code-zh');
      assert.equal(calls.length, 1);
      console.log(
        'Game code: scoped preview, explicit application, rollback, syntax, external edit conflict, narrow view and Chinese passed.',
      );
    },
    {
      agent: {
        id: 'codex',
        available: () => true,
        run: async (input) => {
          calls.push(input);
          return {
            summary: 'Raise the guard cost to 15 stamina. The cooldown stays at 20 frames.',
            checks: [
              'Block once with 15 stamina and confirm the meter reaches zero.',
              'Try blocking again with 14 stamina. The strike should connect.',
            ],
            edits: [{ file: 1, find: 'guardCost = 10', replace: 'guardCost = 15' }],
          };
        },
      },
    },
  );
} finally {
  rmSync(folder, { recursive: true, force: true });
}
