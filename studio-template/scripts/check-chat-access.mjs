import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { builtInModels } from '../projects/chat-models.mjs';
import { fixture, pickMode, pickChatAgent } from './studio-browser.mjs';

const calls = [],
  pictures = [];
const prompt = 'A warm signal lantern in amber glass, side view on a dark background.';
const png = readFileSync('public/harbour-target.png');
const agent = {
  id: 'codex',
  available: () => true,
  models: () => builtInModels.codex,
  check: async () => ({ images: true, version: 'Offline fixture' }),
  async run(input) {
    calls.push(input);
    const project = input.context.project;
    if (input.prompt === 'Check the shared project.')
      return { reply: 'Visible records only.', decision: 'answer', operations: null, checks: [] };
    if (!project) return { reply: 'Selection only', checks: [], decision: 'answer', nextX: null };
    const board = project.rows.find((r) => r.kind === 'board' && r.title === 'Combat');
    const asset = project.rows.find((r) => r.kind === 'asset' && r.title === 'Warning light');
    if (input.prompt.startsWith('Resize'))
      return {
        reply: 'Make an additional 64 by 36 candidate.',
        checks: [],
        decision: 'project',
        operations: [
          {
            tool: 'editMedia',
            asset: asset.id,
            version: asset.versions[0].id,
            change: { kind: 'resize', width: 64, height: 36 },
          },
        ],
      };
    if (input.prompt.startsWith('Prepare'))
      return {
        reply: 'Save the prompt. Review it before generating one image.',
        checks: [],
        decision: 'project',
        operations: [{ tool: 'prepareImage', asset: asset.id, prompt }],
      };
    if (input.prompt.startsWith('Rename'))
      return {
        reply: 'Update the name.',
        checks: [],
        decision: 'project',
        operations: [
          { tool: 'edit', subject: asset.id, field: 'title', value: 'Signal lamp', append: false },
        ],
      };
    return {
      reply: 'Group the two agreed rules and link the board to their section.',
      checks: [],
      decision: 'project',
      operations: [
        { tool: 'document', title: 'Combat Design', linkFrom: 'overview' },
        {
          tool: 'writeSection',
          document: '@document',
          title: 'Perfect Guard',
          text: 'The lantern flashes before impact. The player has **160 ms** to block.',
        },
        { tool: 'linkBoard', board: board.id, section: '@section', enabled: true },
        { tool: 'asset', kind: 'image', title: 'Warning light', brief: 'An amber flash.', scene: null },
        { tool: 'linkAsset', asset: '@asset', subject: '@section', enabled: true },
        { tool: 'editOverview', field: 'core', append: false, value: 'Read the signal and time the block.' },
      ],
    };
  },
  async artwork(input) {
    pictures.push(input);
    return png;
  },
};
await fixture(
  async ({ root, page, click, button, url, save, shot }) => {
    const store = createStore(root),
      p = emptyPlan('Copper Vale');
    const board = p.boards[0];
    board.title = 'Combat';
    const card = (title, text, x) => ({
      id: randomUUID(),
      title,
      text,
      x,
      y: 0,
      kind: 'idea_card',
      color: 'mint',
      image: null,
    });
    board.cards = [
      card('Guard window', '160 ms', 0),
      card('Telegraph', 'Watch the lantern.', 340),
      card('Retired', 'Private test phrase', 680),
    ];
    p.humanOnly = [board.cards[2].id];
    const item = store.make(p),
      current = () => store.get(item.id).plan;
    const doc = join(store.folder(item.id), '.gamestudio', 'game-bible', 'Combat Design.md');
    const chat = page.locator('.sf-chat'),
      header = page.locator('header.studio-top'),
      nav = header.locator('nav');
    const dialog = page.getByRole('dialog').last();
    const draft = chat.getByLabel('Chat message', { exact: true });
    const access = button('Project access', chat);
    const choose = async (name) => {
      await access.click();
      await click(name, chat.locator('.ct-access-options'));
    };
    const send = async (text, buttonName) => {
      await draft.fill(text);
      await click(buttonName, chat);
    };
    const fit = async () => {
      for (const loc of [
        chat,
        chat.locator('.chat-head'),
        chat.locator('.ct-heading'),
        chat.locator('.chat-bottom'),
      ]) {
        if (!(await loc.isVisible())) continue;
        assert.ok(
          await loc.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          await loc.getAttribute('class'),
        );
      }
    };
    await page.goto(url + '?project=' + item.id + '&tab=canvas&notour=1');
    await page.locator('[data-card-box]').first().waitFor();
    await click('Studio chat', header);
    await click('Remove selection', chat);
    await pickMode(page, 'Ask');
    await draft.fill('Group the Combat notes in Game Bible and link the board.');
    await access.click();
    await chat.locator('.ct-access-options').waitFor();
    await shot('access-menu');
    await click('Read project', chat.locator('.ct-access-options'));
    await click('Send question', chat);
    await chat.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(calls[0].context.project.access, 'read');
    assert.equal(calls[0].context.selection, undefined);
    assert.ok(JSON.stringify(calls[0]).includes('160 ms'));
    assert.ok(!JSON.stringify(calls[0]).includes('Private test phrase'));
    assert.equal(await button('Approve plan', chat).count(), 0);
    assert.deepEqual(current(), item.plan);
    await choose('Edit project');
    await send(
      'Group Combat notes in Game Bible, link the board and add the warning light asset.',
      'Send plan',
    );
    await button('Approve plan', chat).waitFor();
    assert.equal(calls.at(-1).mode, 'Ask');
    assert.equal(calls.at(-1).context.project.access, 'edit');
    assert.ok(!existsSync(doc));
    assert.deepEqual(current(), item.plan);
    await shot('access-ask');
    await click('Approve plan', chat);
    await chat.locator('.chat-turn[data-status=updated]').first().waitFor();
    assert.match(readFileSync(doc, 'utf8'), /160 ms/);
    const section = current().sections.find((s) => s.title === 'Perfect Guard');
    assert.deepEqual(current().boards[0].sections, [section.id]);
    assert.deepEqual(current().assets[0].sections, [section.id]);
    assert.equal(current().core, 'Read the signal and time the block.');
    assert.equal(pictures.length, 0);
    await click('Assets', nav);
    await button('Prompt & handoff').waitFor();
    if (!(await chat.isVisible())) await click('Studio chat', header);
    assert.equal(await access.getAttribute('data-access'), 'edit');
    await pickMode(page, 'Plan');
    await send('Rename the warning light', 'Send plan');
    await button('Approve plan', chat).waitFor();
    assert.equal(current().assets[0].name, 'Warning light');
    await click('Cancel plan', chat);
    await chat.locator('.chat-turn[data-status=declined]').waitFor();
    await pickMode(page, 'Auto');
    await send('Prepare an amber lantern image for this asset.', 'Run Auto');
    await button('Review generation', chat).waitFor();
    assert.equal(current().assets[0].generationPrompt, prompt);
    assert.equal(pictures.length, 0);
    await shot('access-prepared');
    await click('Review generation', chat);
    const handoff = page.getByRole('dialog', { name: 'Prompt & handoff' });
    await handoff.waitFor();
    assert.match(await handoff.innerText(), /Warning light/);
    assert.equal(await handoff.getByLabel('Generation prompt').inputValue(), prompt);
    assert.equal(await handoff.getByLabel('Provider', { exact: true }).inputValue(), 'codex');
    await shot('access-generation');
    assert.equal(pictures.length, 0);
    await page.keyboard.press('Escape');
    await handoff.waitFor({ state: 'hidden' });
    assert.equal(pictures.length, 0);
    await click('Prompt & handoff');
    await click('Generate once with Codex', handoff);
    await handoff.waitFor({ state: 'hidden' });
    await save();
    assert.equal(pictures.length, 1);
    assert.equal(pictures[0].prompt, prompt);
    assert.equal(current().assets[0].versions.length, 1);
    assert.equal(current().assets[0].selected, null);
    if (!(await chat.isVisible())) await click('Studio chat', header);
    await send(
      'Resize the first warning light candidate to 64 x 36. Keep the export version unchanged.',
      'Run Auto',
    );
    const chooser = page.getByLabel('Candidate version', { exact: true });
    await chooser.locator('option').nth(1).waitFor({ state: 'attached' });
    const resized = current().assets[0].versions[1];
    assert.equal(await chooser.inputValue(), resized.id);
    const sample = PNG.sync.read(store.image(item.id, resized.blob));
    assert.deepEqual([sample.width, sample.height], [64, 36]);
    assert.equal(current().assets[0].selected, null);
    assert.equal(pictures.length, 1);
    await pickMode(page, 'Ask');
    assert.equal(await access.getAttribute('data-access'), 'read');
    await click('New chat', chat);
    assert.equal(await access.getAttribute('data-access'), 'smart');
    await click('Canvas', nav);
    if (!(await chat.isVisible())) await click('Studio chat', header);
    await draft.fill('Never include this private draft.');
    await page.locator('[data-card-box="' + board.cards[2].id + '"]').click();
    if (!(await chat.isVisible())) await click('Studio chat', header);
    await chat.locator('[data-chat-scope=private]').waitFor();
    assert.equal(await draft.isEditable(), false);
    assert.equal(await button('Send question', chat).isDisabled(), true);
    await choose('Read project');
    assert.doesNotMatch(await draft.textContent(), /private draft/);
    await send('Check the shared project.', 'Send question');
    await chat.getByText('Visible records only.', { exact: true }).waitFor();
    assert.equal(calls.at(-1).context.selection, undefined);
    assert.equal(calls.at(-1).context.project.access, 'read');
    await click('Assets', nav);
    if (!(await chat.isVisible())) await click('Studio chat', header);
    await choose('Edit project');
    await pickChatAgent(page, 'local');
    assert.equal(await access.getAttribute('data-access'), 'smart');
    await choose('Edit project');
    await send('Collect board "Combat" into Game Bible "Playtest notes"', 'Send plan');
    await button('Approve plan', chat).waitFor();
    await click('Approve plan', chat);
    await chat.locator('.chat-turn[data-status=updated]').first().waitFor();
    assert.ok(current().documents.some((d) => d.title === 'Playtest notes'));
    await fit();
    await click('Settings', header);
    await click('Dark', dialog);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('企劃權限', chat);
    await chat.locator('.ct-access-options').waitFor();
    await fit();
    await shot('access-zh');
    await page.keyboard.press('Escape');
    assert.equal(pictures.length, 1);
    assert.equal(calls.length, 6);
    assert.doesNotMatch(JSON.stringify(calls), /Private test phrase|Never include this private draft/);
    console.log(
      'Project access works across modes and tabs, without a selection. Ask reviews, read-only blocks writes, and one generation click delivers one unselected candidate.',
    );
  },
  { agent },
);
