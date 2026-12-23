import assert from 'node:assert/strict';
import { fixture, pickChatAgent } from './studio-browser.mjs';
import { builtInModels } from '../projects/chat-models.mjs';
import { agyModels } from '../projects/cli-agents.mjs';
import { codexUsage, claudeUsage, agyUsage } from '../projects/usage.mjs';

const calls = [],
  turns = [];
const key = 'sk-' + 'fixture-only'.repeat(2);
let mode = 'full';
const reset = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
function sample(id, read, models = builtInModels[id]) {
  return {
    id,
    available: () => true,
    models: () => models,
    discover: async () => models,
    usage: async (...args) => {
      assert.equal(args.length, 0);
      calls.push(id);
      return read();
    },
    check: async () => ({ version: 'Test', images: false }),
    run: async (input) => {
      turns.push(id);
      await new Promise((resolve) => setTimeout(resolve, 350));
      return {
        decision: 'answer',
        reply: 'Offline result',
        checks: [],
        ...(input.context.project ? { operations: null } : { nextX: null }),
      };
    },
  };
}
const codex = sample('codex', () => {
  if (mode === 'offline') throw Error('secret diagnostic');
  const weekly = { windowDurationMins: 10080, usedPercent: 42, resetsAt: Date.parse(reset(3870)) / 1000 };
  return codexUsage({
    rateLimits: {
      primary:
        mode === 'weekly'
          ? weekly
          : {
              windowDurationMins: 300,
              usedPercent: turns.length ? 94 : 88,
              resetsAt: Date.parse(reset(mode === 'expired' ? -1 : 97)) / 1000,
            },
      secondary: mode === 'weekly' ? null : weekly,
    },
  });
});
const claude = sample('claude', () =>
  claudeUsage({
    rate_limits: {
      five_hour: { utilization: 8, resets_at: reset(211) },
      seven_day: { utilization: 17, resets_at: reset(5400) },
      seven_day_opus: { utilization: 100, resets_at: reset(1310) },
    },
  }),
);
const agy = sample(
  'agy',
  () =>
    agyUsage({
      command: {
        data: {
          groups: [
            {
              name: 'Gemini Models',
              buckets: [
                { id: 'gemini-weekly', window: 'weekly', remaining_fraction: 1, reset_time: reset(743) },
                { id: 'gemini-5h', window: '5h', remaining_fraction: 0.72, reset_time: reset(180) },
              ],
            },
            {
              name: 'Claude and GPT models',
              buckets: [
                { id: '3p-weekly', window: 'weekly', remaining_fraction: 0.36 },
                { id: '3p-5h', window: '5h', remaining_fraction: 0.15 },
              ],
            },
          ],
        },
      },
    }),
  agyModels('gemini-light\tGemini Light\nclaude-sky\tClaude Sky'),
);

await fixture(
  async ({ page, button, click, save, shot, context }) => {
    const chat = page.locator('.sf-chat');
    const header = page.locator('header.studio-top');
    const bar = chat.locator('.qu-summary');
    const panel = chat.locator('.qu-panel');
    const draft = page.getByLabel('Chat message', { exact: true });
    const fit = async () => {
      for (const loc of [chat, bar, panel, ...(await panel.locator('.qu-choices button').all())]) {
        assert.ok(
          await loc.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          await loc.getAttribute('class'),
        );
      }
      const box = await panel.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= page.viewportSize().height);
      assert.ok(await panel.evaluate((el) => el.scrollHeight <= el.clientHeight + 1), 'usage panel clipped');
    };
    const open = async () => {
      await bar.click();
      await panel.waitFor();
    };
    const compare = async () => {
      await click('Compare providers', panel);
      await panel.locator('.qu-choices').waitFor();
    };
    const close = async () => {
      await page.keyboard.press('Escape');
      await panel.waitFor({ state: 'hidden' });
    };
    const read = async (text) => bar.getByText(text, { exact: true }).first().waitFor();
    const choose = async (name) => {
      await click('Switch provider · ' + name, panel);
      await panel.waitFor({ state: 'hidden' });
    };
    await click('My projects');
    await click('New project');
    await page.getByLabel('Project name').fill('Meadow Crossing');
    await click('Create project');
    await page.locator('.cx-rail').waitFor();
    await click('Game Bible', header.locator('nav'));
    assert.deepEqual(calls, []);
    await click('Studio chat', header);
    await read('12%');
    await read('58%');
    assert.deepEqual(calls, ['codex']);
    const text = 'How should I introduce the lantern puzzle?';
    await draft.fill(text);
    await open();
    assert.equal(
      await panel.getByRole('meter', { name: '5 hours', exact: true }).getAttribute('aria-valuenow'),
      '12',
    );
    assert.equal(await panel.getByRole('meter', { name: 'Weekly', exact: true }).count(), 1);
    assert.equal(await panel.getByText(/Resets in/).count(), 2);
    assert.equal(await panel.locator('[data-level=low]').count(), 1);
    await fit();
    await shot('usage-limits');
    await compare();
    await panel.getByText('23.40 USD').waitFor();
    await panel.getByText('92%').waitFor();
    await panel.getByText('72%').waitFor();
    assert.deepEqual(calls.slice().sort(), ['agy', 'claude', 'codex', 'deepseek']);
    await fit();
    await shot('usage-compare');
    await page.keyboard.press('ArrowDown');
    assert.ok(
      await button('Switch provider · Antigravity (AGY)', panel).evaluate(
        (el) => el === document.activeElement,
      ),
    );
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await panel.waitFor({ state: 'hidden' });
    await read('92%');
    await read('83%');
    assert.equal(await draft.textContent(), text);
    await pickChatAgent(page, 'claude', 'opus');
    await read('0%');
    await open();
    assert.equal(await panel.getByRole('meter').count(), 3);
    await compare();
    await choose('Antigravity (AGY)');
    await read('72%');
    await read('36%');
    const handle = await page.getByLabel('Resize Studio chat').boundingBox();
    await page.mouse.move(handle.x + 1, handle.y + 80);
    await page.mouse.down();
    await page.mouse.move(handle.x + 130, handle.y + 80, { steps: 7 });
    await page.mouse.up();
    // The dock's CSS minimum is 306 px, including its border.
    assert.ok((await chat.boundingBox()).width <= 306);
    await open();
    assert.equal(await panel.getByRole('meter').count(), 4);
    await fit();
    await shot('usage-narrow');
    await close();
    const narrow = await page.getByLabel('Resize Studio chat').boundingBox();
    await page.mouse.move(narrow.x + 1, narrow.y + 80);
    await page.mouse.down();
    await page.mouse.move(handle.x + 1, handle.y + 80, { steps: 7 });
    await page.mouse.up();
    await pickChatAgent(page, 'agy', 'claude-sky');
    await read('15%');
    assert.doesNotMatch(await bar.innerText(), /72%/);
    await open();
    await compare();
    await choose('DeepSeek');
    await read('23.40 USD');
    await open();
    assert.equal(await panel.getByRole('meter').count(), 0);
    await compare();
    await choose('Local planner');
    await read('No account usage');
    await open();
    await compare();
    await choose('Codex');
    assert.deepEqual(turns, []);
    assert.equal(await draft.textContent(), text);
    assert.ok(!JSON.stringify(await context.storageState()).includes('23.40'));
    await open();
    const refresh = async (next, expected) => {
      mode = next;
      await click('Refresh usage', panel);
      await panel.getByText(expected, { exact: false }).first().waitFor();
    };
    await refresh('expired', 'Waiting for a fresh reading');
    assert.doesNotMatch(await bar.innerText(), /12%/);
    await refresh('offline', 'Unavailable');
    assert.doesNotMatch(await panel.innerText(), /secret|58%/);
    await refresh('weekly', '58%');
    assert.equal(await panel.getByRole('meter').count(), 1);
    assert.doesNotMatch(await bar.innerText(), /5h/);
    await refresh('full', '12%');
    await close();
    await click('Send plan', chat);
    await chat.locator('.chat-turn[data-status=answered]').waitFor();
    await read('6%');
    assert.deepEqual(turns, ['codex']);
    await click('Providers', chat.locator('.chat-head'));
    const dialog = page.getByRole('dialog').last();
    await dialog.getByLabel('Claude Code', { exact: true }).uncheck();
    await click('Done', dialog);
    await save();
    await open();
    await compare();
    assert.equal(await button('Switch provider · Claude Code', panel).count(), 0);
    await close();
    await click('Settings');
    await click('Dark', dialog);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await open();
    await click('比較供應商', panel);
    await panel.getByText('切換供應商').waitFor();
    await fit();
    await shot('usage-zh');
    await close();
    assert.deepEqual(turns, ['codex']);
    console.log(
      'Verified account limits, scoped models, reset, refresh, no automatic sends, switch with draft, post-turn update, privacy and narrow Chinese layout.',
    );
  },
  {
    agent: codex,
    agents: { claude, agy },
    deepSeekKey: key,
    deepSeekRequest: async (url, opts) => {
      assert.equal(url, 'https://api.deepseek.com/user/balance');
      assert.equal(opts.method, 'GET');
      assert.equal(opts.body, undefined);
      assert.equal(opts.redirect, 'error');
      assert.equal(opts.headers.Authorization, 'Bearer ' + key);
      calls.push('deepseek');
      return Response.json({
        is_available: true,
        balance_infos: [{ currency: 'USD', total_balance: '23.40' }],
      });
    },
  },
);
