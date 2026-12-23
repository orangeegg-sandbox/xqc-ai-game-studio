import { fixture, pickChatAgent, pickMode } from './studio-browser.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { claudeModels, agyModels } from '../projects/cli-agents.mjs';
import { codexModels } from '../projects/codex.mjs';

const calls = [],
  checks = [],
  stages = [];
const answer = [
  '## A playable first encounter',
  'The bridge is narrow enough that **positioning matters**. Give the player one clear decision before the first swing.',
  '',
  '### What works',
  '- **Read the lantern.** The glow is a cue to guard.',
  '- **Choose a tile.** Let the player see where the strike lands.',
  '  - Step to the bank for cover.',
  '  - Hold the centre for a counter.',
  '',
  '| Action | Timing |',
  '| --- | ---: |',
  '| Guard | 160 ms |',
  '| Counter | 420 ms |',
  '',
  'Try changing `guard_ms` in the next test.',
  '```gdscript',
  'const GUARD_MS := 160',
  '```',
].join('\n');
const claudeList = ['opus-5-6', 'sonnet-5-6', 'fable-5-2', 'haiku-5-5'].map((slug) => ({
  value: slug.split('-')[0],
  resolvedModel: 'claude-' + slug,
  supportsEffort: true,
  supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
}));
const available = {
  codex: codexModels({
    models: [
      {
        slug: 'gpt-6.3-astra',
        display_name: 'GPT-6.3-Astra',
        visibility: 'list',
        input_modalities: ['text', 'image'],
        supported_reasoning_levels: ['low', 'medium', 'high', 'xhigh'].map((effort) => ({ effort })),
      },
    ],
  }),
  claude: claudeModels([{ ...claudeList[0], value: 'default' }, ...claudeList]),
  agy: agyModels('gemini-demo-high\tGemini Demo (High)\ngemini-demo-low\tGemini Demo (Low)'),
};
let release;
function agent(id) {
  return {
    id,
    models: () => available[id],
    available: () => true,
    check: async () => {
      checks.push(id);
      return { name: id, version: 'offline fixture', images: id !== 'agy' };
    },
    run: async (input, { emit }) => {
      calls.push({ id, input });
      if (input.prompt.startsWith('Review my')) {
        emit('turn', 'Reviewing the bridge sketch');
        await new Promise((ok) => {
          release = ok;
        });
      }
      const reply =
        input.prompt === 'unsafe'
          ? '**Safe text** <img src="https://invalid.example/hidden"> ![hidden](https://invalid.example/a) [bad](javascript:alert(1))'
          : answer;
      return {
        decision: 'answer',
        checks: [],
        reply,
        ...(input.context.project ? { operations: null } : { nextX: null }),
      };
    },
  };
}
await fixture(
  async ({ page, button, click, shot, root, save }) => {
    page.setDefaultTimeout(14000);
    const header = page.locator('header.studio-top'),
      chat = page.locator('.sf-chat');
    const area = chat.getByLabel('Chat message', { exact: true });
    const picker = page.locator('.ct-picker');
    const files = chat.getByLabel('Chat files', { exact: true });
    const screenshot = async (id) => {
      stages.push(id);
      await shot('chat-v2-' + id);
    };
    const textFile = {
      name: 'guard-rules.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# Guard\nWindow = 160 ms'),
    };
    const photo = {
      name: 'lantern.png',
      mimeType: 'image/png',
      buffer: readFileSync('public/harbour-target.png'),
    };
    await click('My projects');
    await click('New project');
    await page.getByLabel('Project name').fill('Riverlight');
    await click('Create project');
    await page.waitForURL((u) => u.searchParams.has('project'));
    const project = new URL(page.url()).searchParams.get('project');
    await click('Game Bible', header.locator('nav'));
    await click('Add section');
    await page.getByLabel('Section title', { exact: true }).last().fill('The lantern guard');
    await page
      .getByLabel('Design requirements and acceptance criteria')
      .fill('Read the lantern in time to defend the bridge.');
    await save();
    await click('Settings');
    await click('Dark');
    await click('Done');
    await click('Studio chat', header);
    await area.waitFor();
    const grip = await page.getByLabel('Resize Studio chat', { exact: true }).boundingBox();
    await page.mouse.move(grip.x + 1, grip.y + 38);
    await page.mouse.down();
    await page.mouse.move(grip.x - 160, grip.y + 38, { steps: 6 });
    await page.mouse.up();
    assert.equal(await button('Connect Codex', chat).count(), 0);
    await area.fill('Review my first encounter. How can I show the player when to guard?');
    await click('Chat model', chat);
    await click('All models', picker);
    await click('Claude Code', picker);
    await screenshot('versions');
    await picker.locator('[data-model="claude-opus-5-6"]').click();
    assert.match(await button('Chat model', chat).innerText(), /Opus 5.6/);
    await click('Chat model', chat);
    await screenshot('effort');
    await picker.locator('[data-effort="xhigh"]').click();
    await click('Approval mode', chat);
    await screenshot('permissions');
    await click('Ask', chat);
    await files.setInputFiles([photo, textFile]);
    await chat.locator('.chat-input .ct-file').nth(1).waitFor();
    assert.equal(calls.length, 0);
    assert.equal(checks.length, 0);
    await button('Preview · guard-rules.md', chat).click();
    await page
      .getByRole('dialog')
      .getByText(/Window = 160 ms/)
      .waitFor();
    await page.keyboard.press('Escape');
    await screenshot('composer');
    await area.press('Shift+Enter');
    assert.equal(calls.length, 0);
    await area.press('Enter');
    await chat.locator('.ct-progress').filter({ hasText: 'Reviewing the bridge sketch' }).waitFor();
    await chat.locator('.ct-progress summary').click();
    await screenshot('progress');
    release();
    const first = chat.locator('.chat-turn').first();
    await first.locator('.ct-rich h4').waitFor();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].id, 'claude');
    assert.equal(calls[0].input.model, 'claude-opus-5-6');
    assert.equal(calls[0].input.effort, 'xhigh');
    assert.equal(calls[0].input.mode, 'Ask');
    assert.equal(calls[0].input.images.length, 1);
    assert.equal(calls[0].input.documents[0].text, textFile.buffer.toString());
    assert.equal(await first.locator('.ct-rich ul ul li').count(), 2);
    assert.equal(await first.locator('.ct-rich strong').count(), 3);
    assert.equal(await first.locator('.ct-rich table td').count(), 4);
    assert.equal(await first.locator('.ct-rich pre code').textContent(), 'const GUARD_MS := 160');
    assert.equal(await chat.locator('.chat-input .ct-file').count(), 0);
    await first.locator('.ct-progress[open] summary').click();
    await page.setViewportSize({ width: 1440, height: 1060 });
    await chat.locator('.chat-log').evaluate((el) => (el.scrollTop = 0));
    await screenshot('reply');
    await page.setViewportSize({ width: 1440, height: 900 });
    await first.locator('.ct-file img').waitFor();
    await click('Preview · lantern.png', first);
    await page.locator('dialog[open] img.ct-file-preview').waitFor();
    await page.keyboard.press('Escape');
    await pickMode(page, 'Plan');
    await pickChatAgent(page, 'codex', 'gpt-6.3-astra');
    await area.fill('unsafe');
    await click('Send plan', chat);
    const second = chat.locator('.chat-turn[data-status=answered]').nth(1);
    await second.waitFor();
    assert.equal(await second.locator('.ct-rich img,.ct-rich a,.ct-rich script').count(), 0);
    assert.equal(calls[1].input.images.length, 0);
    assert.equal(calls[1].input.documents, undefined);
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File(['[battle]\nenergy=3'], 'combat.ini', { type: 'text/plain' }));
      document
        .querySelector('.ct-draft [role="textbox"]')
        .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    await click('Remove attachment · combat.ini', chat);
    await files.setInputFiles({
      name: 'bad.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from([254, 255, 0]),
    });
    await chat.getByRole('alert').filter({ hasText: 'UTF-8' }).waitFor();
    await click('Dismiss', chat);
    await area.evaluate(async (el) => {
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 40;
      c.getContext('2d').fillRect(0, 0, 8, 8);
      const b = await new Promise((resolve) => c.toBlob(resolve));
      const dt = new DataTransfer();
      dt.items.add(new File([b], 'paste.png', { type: 'image/png' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await button('Remove attachment · paste.png', chat).waitFor();
    await pickChatAgent(page, 'agy', 'gemini-demo');
    await area.fill('Another guard idea');
    assert.ok(await button('Send plan', chat).isDisabled());
    await click('Remove attachment · paste.png', chat);
    await click('Send plan', chat);
    await chat.locator('.chat-turn[data-status=answered]').nth(2).waitFor();
    await click('Chat model', chat);
    await picker.locator('[data-agent="claude"]').first().click();
    await area.fill('Can we simplify this?');
    await click('Send plan', chat);
    await chat.locator('.chat-turn[data-status=answered]').nth(3).waitFor();
    assert.deepEqual(checks, ['claude', 'codex', 'agy']);
    assert.equal(calls.length, 4);
    const saved = JSON.parse(readFileSync(join(root, 'projects', project, 'project.json'), 'utf8'));
    assert.doesNotMatch(JSON.stringify(saved), /guard-rules|lantern\.png|paste\.png/);
    await page.reload();
    await click('Studio chat', header);
    await button('Preview · guard-rules.md', chat).waitFor();
    await click('Preview · guard-rules.md', chat);
    await page
      .getByRole('dialog')
      .getByText(/Window = 160 ms/)
      .waitFor();
    await page.keyboard.press('Escape');
    assert.equal(calls.length, 4);
    await page.setViewportSize({ width: 1024, height: 640 });
    await screenshot('narrow');
    const title = page.locator('[data-bible] section h2').first();
    const readable = () =>
      title.evaluate(
        (el) => el.clientWidth > 160 && el.clientHeight < 2.8 * parseFloat(getComputedStyle(el).lineHeight),
      );
    assert.ok(await readable(), 'Game Bible heading fits beside Chat');
    await click('Settings', header);
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成');
    assert.ok(await readable(), 'Translated actions wrap below the heading');
    for (const loc of [chat, chat.locator('.chat-bottom'), chat.locator('.chat-log')])
      assert.ok(await loc.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Chat is too wide');
    console.log(
      'Verified version pins, effort, Ask, automatic connections, no replay, progress, formatted answers, paste, drop, reviews and persistent attachment previews.',
      stages.length,
    );
  },
  { agent: agent('codex'), agents: { claude: agent('claude'), agy: agent('agy') }, deepSeekKey: '' },
);
