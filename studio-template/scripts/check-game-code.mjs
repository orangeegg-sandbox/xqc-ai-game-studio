import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fixture, pickMode } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { saveStandard } from '../projects/standards.mjs';
import { codex } from '../projects/codex.mjs';

// Optional one-turn test. Only the disposable requirement and guard.js below
// are in scope. The default check remains entirely offline.
const live = process.argv.includes('--with-codex-code');

const folder = mkdtempSync(join(tmpdir(), 'studio-code-game-'));
const path = join(folder, 'guard.js');
const original = 'export const guardCost = 10;\nexport const cooldown = 20;\n';
writeFileSync(
  join(folder, 'index.html'),
  '<title>Lantern Harbour</title><output></output><script type="module">import {guardCost,cooldown} from "./guard.js";document.querySelector("output").textContent=guardCost+" stamina / "+cooldown+" frames";</script>',
);
writeFileSync(path, original);
const calls = [];
try {
  await fixture(
    async ({ root, page, context, url, click, shot }) => {
      page.setDefaultTimeout(15000);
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
      const item = store.make(live ? plan : saveStandard(plan, {
        standard: {key:'Guard cost',value:'15',aliases:'guardCost'}, newDocument:'Balance',
        reason:'Leave enough stamina to counter.',
      }));
      await page.goto(url + '?project=' + item.id + '&tab=bible&view=bible&section=' + section.id);
      const panel = page.locator('.gc-work');
      const button = (name) => click(name, panel);
      const field = (name) => panel.getByLabel(name, { exact: true });
      const implement = async (chinese = false) => {
        const menu = page.getByRole('button', {
          name: (chinese ? '段落操作' : 'Section actions') + ' · ' + section.title,
          exact: true,
        });
        const action = page.getByRole('button', {
          name: chinese ? '在遊戲中實作' : 'Implement in game',
          exact: true,
        });
        await menu.or(action).first().waitFor();
        if (!(await action.isVisible())) await menu.click();
        await action.click();
      };
      const open = async () => {
        await implement();
        await field('Find game files').fill('guard');
        await panel.getByRole('checkbox', { name: 'guard.js' }).check();
        await button('Review files');
      };
      const bridge = page.locator('.eb-root');
      const connect = async (start = implement) => {
        await start();
        await button('Connect game folder');
        await bridge.getByRole('combobox', { name: 'Engine', exact: true }).selectOption('three');
        await bridge.getByRole('textbox', { name: 'Game folder', exact: true }).fill(folder);
        await click('Connect game', bridge);
        await bridge.getByRole('combobox', { name: 'Game Bible requirement' }).selectOption(section.id);
        await click('Implement in game', bridge);
      };
      await connect();
      await panel.getByRole('checkbox', { name: 'guard.js' }).check();
      await button('Review files');
      assert.equal(calls.length, 0);
      if (!live) {
        await panel.locator('.gc-impact summary').click();
        await panel.locator('.gc-hit').filter({hasText:'guard.js · Line 1'}).waitFor();
        assert.doesNotMatch(await panel.locator('.gc-impact').innerText(),/Private ideas|Draft mechanic/);
        await panel.getByRole('textbox', { name:'Request to Codex' }).fill('Set guard cost to 22');
        assert.equal(await panel.getByRole('button',{name:'Draft with Codex'}).isDisabled(),true);
        await button('Follow rule');
        assert.equal(await panel.getByRole('textbox', {name:'Request to Codex'}).inputValue(),'Set guard cost to 15');
        await field('Code provider').selectOption('claude');
        await panel.getByRole('textbox', { name: 'Request to Claude Code' }).waitFor();
        assert.equal(await field('Selected source').inputValue(),'0');
        await shot('project-code-impact');
        assert.equal(calls.length,0);
        await field('Code provider').selectOption('codex');
      }
      if (live)
        await panel
          .getByRole('textbox', { name: 'Request to Codex' })
          .fill(
            'Change only the guardCost constant from 10 to 15. Preserve every other character and suggest an in-game check.',
          );
      await button('Draft with Codex');
      await panel.getByText('Suggested checks').waitFor({ timeout: live ? 180000 : 15000 });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].context.implementation.design.title, section.title);
      if (!live) assert.equal(calls[0].context.implementation.guidance.rules[0].value,'15');
      assert.ok(!JSON.stringify(calls).includes(hidden.text));
      assert.equal(readFileSync(path, 'utf8'), original);
      assert.equal(await panel.locator('.gc-file details pre').textContent(), original.replace('10', '15'));
      await shot(live ? 'game-code-live' : 'game-code-review');
      await button('Apply reviewed changes');
      await panel.getByText('Changes applied').waitFor();
      assert.equal(readFileSync(path, 'utf8'), original.replace('10', '15'));
      await button('Inspect scenes');
      await click('Run & compare', bridge);
      await bridge.getByRole('checkbox').check();
      const popup = context.waitForEvent('page');
      await click('Play scene', bridge);
      const player = await popup;
      await player.getByText('15 stamina / 20 frames', { exact: true }).waitFor();
      await player.close();
      await click('Stop preview', bridge);
      await click('Close', page.getByRole('dialog').last());
      await page.reload();
      await connect();
      await button('Restore original files');
      await panel.locator('.gc-undo .gc-file').waitFor();
      await shot('game-code-recovery');
      await button('Confirm restore');
      await field('Find game files').waitFor();
      await panel.getByRole('status').filter({ hasText: 'Original files restored.' }).waitFor();
      assert.equal(readFileSync(path, 'utf8'), original);
      await click('Close', page.getByRole('dialog').last());

      // A Chat draft stays local until the user chooses files and requests a proposal.
      const chat = page.locator('.sf-chat');
      const draft = chat.getByLabel('Chat message', { exact: true });
      const request = 'Use 15 stamina for guarding. Keep the 20-frame cooldown.';
      const access = async (name) => {
        await click('Project access', chat);
        await click(name, chat.locator('.ct-access-options'));
      };
      await click('Studio chat', page.locator('header.studio-top'));
      await pickMode(page, 'Ask');
      await access('Read project');
      await draft.fill(request);
      const shortcut = chat.getByRole('button', { name: 'Implement in game', exact: true });
      assert.equal(await shortcut.count(), 0);
      await access('Edit project');
      await shortcut.waitFor();
      await click('Review message', chat.locator('.chat-bottom'));
      await click('Implement in game', page.getByRole('dialog').last());
      await panel.getByRole('checkbox', { name: 'guard.js' }).check();
      await button('Review files');
      assert.equal(await panel.getByRole('textbox', { name: 'Request to Codex' }).inputValue(), request);
      assert.equal(calls.length, 1);
      await click('Close', page.getByRole('dialog').last());
      assert.equal(await draft.innerText(), request);
      // The first connection must keep the draft too. Later entry from the Bible
      // must not reuse text from an earlier Chat.
      await click('Project connections', page.locator('header.studio-top'));
      await click('Three.js · Inspect scenes', page.getByRole('dialog').last());
      await click('Disconnect', bridge);
      await bridge.getByRole('textbox', { name: 'Game folder', exact: true }).waitFor();
      await click('Close', page.getByRole('dialog').last());
      await connect(() => shortcut.click());
      await panel.getByRole('checkbox', { name: 'guard.js' }).check();
      await button('Review files');
      assert.equal(await panel.getByRole('textbox', { name: 'Request to Codex' }).inputValue(), request);
      await click('Close', page.getByRole('dialog').last());
      await click('Close chat', chat);
      assert.equal(readFileSync(path, 'utf8'), original);

      await page.setViewportSize({ width: 1024, height: 640 });
      await open();
      assert.notEqual(await panel.getByRole('textbox', { name: 'Request to Codex' }).inputValue(), request);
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
      await implement(true);
      await panel.getByRole('checkbox', { name: 'guard.js' }).check();
      await button('檢閱檔案');
      await panel.getByRole('textbox', { name: '給 Codex 的需求' }).waitFor();
      await shot('game-code-zh');
      assert.equal(calls.length, 1);
      console.log(
        'Game code: scoped preview, Chat handoff, explicit application, rollback, syntax, external edit conflict, narrow view and Chinese passed.',
      );
    },
    {
      agents: { claude: {
        id: 'claude', available: () => !live,
        async run() { throw Error('No model should run on a provider switch'); },
      }},
      agent: {
        id: 'codex',
        available: () => true,
        run: async (input, control) => {
          calls.push(input);
          if (live) {
            assert.equal(calls.length, 1);
            assert.deepEqual(
              input.context.implementation.files.map((f) => f.path),
              ['guard.js'],
            );
            assert.equal(input.context.implementation.files[0].text, original);
            assert.ok(!JSON.stringify(input).includes('Draft mechanic'));
            return codex.run(input, control);
          }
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
