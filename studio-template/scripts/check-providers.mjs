import { fixture, pickChatAgent, setChatScope } from './studio-browser.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { codexModels } from '../projects/codex.mjs';
import { agyModels } from '../projects/cli-agents.mjs';
import { builtInModels } from '../projects/chat-models.mjs';

const calls = [],
  pictures = [];
const png = readFileSync('public/harbour-target.png');
const models = codexModels({
  models: ['Astra', 'Sol', 'Luna'].map((name, i) => ({
    visibility: 'list',
    slug: 'sample-' + i,
    display_name: 'Studio ' + name,
    input_modalities: ['text', 'image'],
    default_reasoning_level: 'medium',
    supported_reasoning_levels: ['low', 'medium', 'high', 'xhigh'].map((effort) => ({ effort })),
  })),
});
let loaded = false;
function stub(id) {
  return {
    id,
    available: () => true,
    async discover() {
      if (id === 'agy') loaded = true;
      return this.models();
    },
    models: () =>
      id === 'codex'
        ? models
        : id === 'agy' && loaded
          ? agyModels('neon-low\tGemini Neon (Low)\nneon-high\tGemini Neon (High)')
          : builtInModels[id],
    check: async () => {
      if (id === 'agy') loaded = true;
      return { version: 'local fixture', images: id !== 'agy' };
    },
    run: async (input) => {
      calls.push({ id, input });
      return {
        decision: 'answer',
        reply: 'Offline result ' + id,
        checks: [],
        ...(input.context.project ? { operations: null } : { nextX: null }),
      };
    },
    artwork: async () => {
      throw Error('unexpected provider');
    },
  };
}
const gemini = {
  available: () => true,
  model: 'gemini-test-image',
  artwork: async (input) => {
    pictures.push(input);
    return png;
  },
};
const fakeKey = 'sk-' + 'fake-studio-test'.repeat(2);
const apiCalls = [];
const deepSeekRequest = async (url, init) => {
  assert.equal(init.headers.Authorization, 'Bearer ' + fakeKey);
  apiCalls.push({ url, body: init.body ? JSON.parse(init.body) : null });
  if (url.endsWith('/models'))
    return Response.json({ data: [{ id: 'deepseek-flash' }, { id: 'deepseek-v4-pro' }] });
  return Response.json({
    choices: [
      {
        finish_reason: 'stop',
        message: {
          content: JSON.stringify({
            reply: 'Offline result deepseek',
            decision: 'answer',
            checks: [],
            nextX: null,
          }),
        },
      },
    ],
  });
};
await fixture(
  async ({ page, root, click, button, shot, save }) => {
    page.setDefaultTimeout(15000);
    const dialog = page.getByRole('dialog').last(),
      header = page.locator('header.studio-top'),
      chat = page.locator('.sf-chat');
    const label = (text, where = page) => where.getByLabel(text, { exact: true });
    const nav = (text) => click(text, header.locator('nav'));
    const set = (name, value, where) => label(name, where).selectOption(value);
    const pref = () => click('Providers', chat.locator('.chat-head'));
    const choose = async (name) => {
      await click('Chat model', chat);
      const search = label('Search models');
      await search.fill(name);
      await search.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.locator('.ct-picker').waitFor({ state: 'hidden' });
    };
    const effort = async (value, n) => {
      await click('Chat model', chat);
      if (n) assert.equal(await chat.locator('.ct-thinking [data-effort]').count(), n);
      await chat.locator('.ct-thinking [data-effort="' + value + '"]').click();
    };
    const fit = async () => {
      for (const loc of [
        chat,
        chat.locator('.chat-head'),
        chat.locator('.chat-input'),
        chat.locator('.chat-bottom'),
      ])
        assert.ok(
          await loc.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          'chat horizontal overflow ' + (await loc.getAttribute('class')),
        );
    };
    const send = async (id) => {
      await label('Chat message').fill('Suggest one design question.');
      await click('Send plan', chat);
      await chat
        .locator('.chat-turn[data-status=answered]')
        .filter({ hasText: 'Offline result ' + id })
        .waitFor();
    };
    await click('My projects');
    await click('New project', dialog);
    await label('Project name', dialog).fill('Riverlight');
    await click('Create project', dialog);
    await page.waitForURL((u) => u.searchParams.has('project'));
    const project = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', project, 'project.json'), 'utf8')).plan;
    await page.locator('.cx-rail').waitFor();
    await nav('Game Bible');
    await click('Settings');
    await click('Dark', dialog);
    await click('Done', dialog);
    await click('Studio chat', header);
    await button('Chat model', chat).waitFor();
    await label('Chat message').fill('For the first room, how can I lead the player to the lantern?');
    const before = read();
    await click('Chat model', chat);
    await label('Search models').waitFor();
    await click('All models', page.locator('.ct-picker'));
    await shot('providers-picker');
    await page.keyboard.press('Escape');
    assert.ok(await chat.isVisible());
    await choose('Studio Astra');
    await effort('xhigh');
    await fit();
    await shot('providers-chat');
    const resize = await label('Resize Studio chat').boundingBox();
    assert.ok(resize);
    await page.mouse.move(resize.x + 1, resize.y + 80);
    await page.mouse.down();
    await page.mouse.move(resize.x - 130, resize.y + 80, { steps: 7 });
    await page.mouse.up();
    await fit();
    await shot('providers-wide');
    assert.match(await label('Chat message').textContent(), /^For the first room/);
    assert.equal(await button('Connect Codex', chat).count(), 0);
    await send('codex');
    assert.equal(calls[0].input.model, 'sample-0');
    assert.equal(calls[0].input.effort, 'xhigh');
    await choose('Opus');
    assert.match(await button('Chat model', chat).innerText(), /Opus/);
    assert.ok(await button('Send plan', chat).isDisabled());
    await effort('max');
    await send('claude');
    assert.equal(calls[1].input.model, 'opus');
    assert.equal(calls[1].input.effort, 'max');
    await pickChatAgent(page, 'agy');
    await choose('Neon');
    await effort('high', 2);
    await send('agy');
    assert.equal(calls[2].input.model, 'neon');
    assert.equal(calls[2].input.effort, 'high');
    await pickChatAgent(page, 'deepseek', 'deepseek-flash');
    await click('Set API key', chat);
    await label('DeepSeek API key', dialog).fill(fakeKey);
    await click('Use key', dialog);
    await button('Forget key', dialog).waitFor();
    assert.equal(apiCalls.length, 0);
    await set('Chat model', 'deepseek-v4-pro', dialog);
    await set('Reasoning effort', 'none', dialog);
    await set('Default image provider', 'gemini', dialog);
    await set('Default 3D provider', 'manual', dialog);
    await set('Default audio provider', 'local', dialog);
    await click('Configure DeepSeek', dialog);
    await shot('providers-settings');
    await label('Search providers', dialog).fill('Antigravity');
    assert.equal(await dialog.locator('.pc-tool').count(), 2);
    await click('Image', dialog.locator('.pc-filters'));
    assert.equal(await dialog.locator('.pc-tool').count(), 1);
    assert.ok(await label('Antigravity Image', dialog).isChecked());
    await label('Search providers', dialog).clear();
    await label('Meshy CLI', dialog).waitFor();
    assert.equal(await dialog.locator('.pc-tool').count(), 5);
    await shot('studio-provider-images');
    await click('3D', dialog.locator('.pc-filters'));
    await label('Meshy CLI', dialog).waitFor();
    assert.equal(await dialog.locator('.pc-tool').count(), 2);
    await click('Done', dialog);
    await setChatScope(page, 'selection');
    await send('deepseek');
    assert.equal(apiCalls.length, 2);
    assert.equal(apiCalls[1].body.model, 'deepseek-v4-pro');
    assert.equal(apiCalls[1].body.thinking.type, 'disabled');
    assert.deepEqual(read(), before);
    assert.ok(!JSON.stringify(await page.context().storageState()).includes(fakeKey));
    await shot('providers-history');
    await pref();
    await click('Configure DeepSeek', dialog);
    await click('Forget key', dialog);
    await button('Forget key', dialog).waitFor({ state: 'hidden' });
    await click('Done', dialog);
    await button('Set API key', chat).waitFor();
    await pickChatAgent(page, 'codex', 'sample-0');
    await click('Close chat', chat);
    await page.reload();
    await click('Studio chat', header);
    await button('Chat model', chat).waitFor();
    await chat.locator('.pc-model').filter({ hasText: 'Studio Astra' }).waitFor();
    assert.match(await button('Chat model', chat).innerText(), /Studio Astra/);
    assert.match(await button('Chat model', chat).innerText(), /Extra high/);
    await chat.locator('.chat-turn[data-status=answered]').nth(3).waitFor();
    await pref();
    await label('Claude Code', dialog).uncheck();
    await click('Done', dialog);
    await save();
    await click('Chat model', chat);
    await click('All models', chat);
    assert.ok(await chat.locator('.ct-picker [data-agent="claude"]').first().isDisabled());
    await page.keyboard.press('Escape');
    await pref();
    await click('Check setup · Codex', dialog);
    await button('Disconnect · Codex', dialog).waitFor();
    await label('Codex Image', dialog).uncheck();
    await save();
    assert.deepEqual(read().disabledTools, ['claude', 'codex:image']);
    assert.ok(await label('Codex', dialog).isChecked());
    await click('Done', dialog);
    await pref();
    await button('Disconnect · Codex', dialog).waitFor();
    await label('Codex Image', dialog).check();
    await label('Codex', dialog).uncheck();
    await save();
    assert.ok(await label('Codex Image', dialog).isChecked());
    assert.deepEqual(read().disabledTools, ['claude', 'codex:chat']);
    await click('Done', dialog);
    await button('Disabled in project', chat).waitFor();
    assert.ok(await button('Send plan', chat).isDisabled());
    await pref();
    await label('Codex', dialog).check();
    await save();
    await click('Done', dialog);
    await pickChatAgent(page, 'local');
    assert.match(await button('Chat model', chat).innerText(), /Local planner/);
    await click('Close chat', chat);
    await nav('Assets');
    await page.getByRole('heading', { name: 'Asset library', exact: true }).waitFor();
    async function add(kind, name) {
      await click('New asset', page.locator('.as-root header'));
      await click(kind, dialog);
      await label('Asset name', dialog).fill(name);
      await label('Design brief', dialog).fill('Made in the isolated workshop');
      await click('Create asset', dialog);
      await save();
    }
    await add('Image', 'Lantern');
    await click('Prompt & handoff');
    assert.equal(await label('Provider', dialog).inputValue(), 'gemini');
    await shot('providers-image');
    await click('Generate with Gemini', dialog);
    await dialog.waitFor({ state: 'hidden' });
    await save();
    assert.equal(pictures.length, 1);
    assert.equal(read().assets[0].versions[0].source, 'gemini');
    await add('3D model', 'Bridge');
    assert.match(await button('Import GLB').getAttribute('class'), /primary/);
    await add('Audio', 'Signal');
    await click('Sounds Lab', page.locator('.as-actions'));
    await set('Sound preset', 'step', dialog);
    await click('Save audio candidate', dialog);
    await dialog.waitFor({ state: 'hidden' });
    await save();
    assert.equal(read().assets[0].versions[0].format, 'wav');
    assert.equal(read().assets[0].versions[0].source, 'local');
    await click('Settings');
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('服務供應商', dialog);
    await set('對話服務', 'codex', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await shot('providers-zh');
    await click('完成', dialog);
    await page.getByRole('button', { name: 'Studio 對話', exact: true }).first().click();
    await page.locator('.chat-bottom').waitFor();
    await fit();
    await shot('providers-zh-chat');
    assert.equal(apiCalls.length, 2);
    assert.equal(calls.length, 3);
    console.log(
      'Verified offline model choices, effort, switching, text-only AGY, DeepSeek session key, history, permissions, defaults, scene-free assets and narrow Chinese layout.',
    );
  },
  {
    agent: stub('codex'),
    agents: { claude: stub('claude'), agy: stub('agy') },
    gemini,
    deepSeekKey: '',
    deepSeekRequest,
  },
);
