import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { builtInModels } from '../projects/chat-models.mjs';
import { fixture, pickChatAgent, pickMode } from './studio-browser.mjs';

const prompt = 'Add a section for the lantern at the river crossing.';
const reply = 'The lantern will mark the start of the crossing.';
const ops = [{ tool: 'writeSection', document: 'overview', title: 'Lantern', text: 'Walk to the light.' }];
const calls = [];
const first = Promise.withResolvers();
const claude = {
  id: 'claude',
  available: () => true,
  models: () => builtInModels.claude,
  check: async () => ({ images: true, version: 'Offline fixture' }),
  async run(input) {
    calls.push(input.prompt);
    if (calls.length === 1) await first.promise;
    return { decision: 'project', operations: ops, reply, checks: [] };
  },
};

await fixture(
  async ({ root, page, url, click, button, shot }) => {
    page.setDefaultTimeout(12000);
    const store = createStore(root);
    const item = store.create('River crossing');
    const current = () => store.get(item.id);
    const header = page.locator('header.studio-top');
    const chat = page.locator('.sf-chat');
    const input = chat.getByLabel('Chat message', { exact: true });
    const blocked = chat.locator('[data-status="blocked"]');
    const openChat = async () => {
      await header.waitFor();
      if (!(await chat.isVisible())) await click('Studio chat', header);
      await input.waitFor();
    };
    await page.goto(url + '?project=' + item.id + '&view=canvas&tab=canvas&notour=1');
    await openChat();
    await pickChatAgent(page, 'claude');
    await pickMode(page, 'Auto');
    await click('Project access', chat);
    await click('Edit project', chat.locator('.ct-access-options'));
    await input.fill(prompt);
    await click('Run Auto', chat);
    await button('Stop', chat).waitFor();

    // Another editor wins the revision race while the provider is busy.
    const saved = store.save(item.id, item.revision, { ...item.plan, pitch: 'Human edit in another tab' });
    first.resolve();
    await blocked.getByText(reply, { exact: true }).waitFor();
    await blocked.getByText(/The project changed while the agent was working/).waitFor();
    assert.equal(await chat.locator('.cp-diff').count(), 0);
    assert.equal(await button('Approve plan', chat).count(), 0);
    assert.deepEqual(current(), saved);
    assert.deepEqual(calls, [prompt]);

    // Replay a real pre-fix shape from disk. It must stay readable through
    // project history, the initial events and a page refresh.
    const turn = await blocked.getAttribute('data-turn');
    const file = join(store.folder(item.id), 'work', turn, 'record.json');
    const data = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(data.proposal, undefined);
    const legacy = JSON.stringify({ ...data, proposal: { ops, ids: [] } });
    writeFileSync(file, legacy);
    await page.reload();
    await openChat();
    await blocked.getByText(reply, { exact: true }).waitFor();
    await click('Close chat', chat);
    await openChat();
    await blocked.getByText(prompt, { exact: true }).waitFor();
    assert.equal(readFileSync(file, 'utf8'), legacy);

    // Also cover a still-running older local service that sends the raw
    // incomplete preview back to a newly refreshed client.
    await page.route('**/agent/history/*', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.jobs = [{ ...JSON.parse(legacy), updated: data.updated + 1, reply: 'Legacy reply' }];
      await route.fulfill({ response, json });
    });
    await page.reload();
    const history = page.waitForResponse((response) => response.url().includes('/agent/history/'));
    await openChat();
    await history;
    await blocked.getByText('Legacy reply', { exact: true }).waitFor();
    const reuse = button('Reuse prompt', blocked);
    await input.fill('Preserve my current draft.');
    assert.equal(await reuse.isDisabled(), true);
    await input.fill('');
    await reuse.click();
    assert.equal(await input.innerText(), prompt);
    assert.deepEqual(calls, [prompt]);
    assert.deepEqual(current(), saved);
    assert.equal(await chat.locator('.cp-diff').count(), 0);
    await shot('chat-recovered');
    await page.unroute('**/agent/history/*');

    // A new explicit send gets a fresh proposal against the latest revision.
    await pickMode(page, 'Plan');
    await click('Project access', chat);
    await click('Edit project', chat.locator('.ct-access-options'));
    await click('Send plan', chat);
    await chat.locator('.cp-diff').getByText('Lantern', { exact: true }).waitFor();
    await click('Approve plan', chat);
    await chat.locator('[data-status="updated"]').waitFor();
    assert.equal(current().plan.sections.at(-1).title, 'Lantern');
    assert.equal(current().plan.pitch, saved.plan.pitch);
    assert.deepEqual(calls, [prompt, prompt]);
    await page.reload();
    await openChat();
    await blocked.getByText(reply, { exact: true }).waitFor();
    await chat.locator('[data-status="updated"] .cp-diff').waitFor();
    assert.equal(readFileSync(file, 'utf8'), legacy);
    // Even a mislabeled waiting preview cannot expose approval or rehearsal.
    await page.route('**/agent/history/*', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.jobs.push({
        ...data,
        id: crypto.randomUUID(),
        updated: Date.now(),
        created: Date.now(),
        status: 'waiting',
        error: undefined,
        proposal: { ops, ids: [], playable: true, world: item.id },
      });
      await route.fulfill({ response, json });
    });
    await page.reload();
    await openChat();
    const incomplete = chat.locator('[data-status="waiting"]');
    await incomplete.getByText(/This preview is incomplete/).waitFor();
    for (const name of ['Approve plan', 'Rehearse before approval', 'Try proposed rooms'])
      assert.equal(await button(name, incomplete).count(), 0);
    await input.waitFor();
    await click('Settings', header);
    const dialog = page.getByRole('dialog').last();
    await click('Dark', dialog);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await blocked.getByText(/這次請求的改動未有套用/).waitFor();
    await incomplete.getByText(/預覽不完整/).waitFor();
    await button('重用提示詞', blocked).press('Enter');
    assert.equal(await chat.getByLabel('對話訊息', { exact: true }).innerText(), prompt);
    assert.ok(await chat.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    assert.deepEqual(calls, [prompt, prompt]);
    console.log(
      'Recovered a stale Auto turn, reopened legacy chat, protected drafts and approved a fresh plan offline.',
    );
  },
  { agents: { claude } },
);
