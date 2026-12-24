import assert from 'node:assert/strict';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fixture, pickChatAgent } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { builtInModels } from '../projects/chat-models.mjs';

const calls = [];
const claude = {
  id: 'claude',
  available: () => true,
  models: () => builtInModels.claude,
  check: async () => ({ name: 'Claude Code', version: 'Offline test', images: true }),
  async run(input, control) {
    const session = control.nativeClaude;
    calls.push({ input, session });
    session?.confirm(session.id);
    return {
      reply: 'Reviewed the design.',
      checks: [],
      decision: 'answer',
      ...(input.context.project ? { operations: null } : { nextX: null }),
    };
  },
};

await fixture(
  async ({ url, page, click, button, save, shot, root }) => {
    page.setDefaultTimeout(15000);
    const store = createStore(root),
      p = emptyPlan('Meadow Crossing');
    p.sections = ['Introduction', 'Prototype', 'Town Interaction', 'Character', 'Party', 'Battle'].map(
      (name, i) => ({
        id: randomUUID(),
        title: i + 1 + '. ' + name,
        text:
          '## ' + name + '\n\nScope for the crossing.' + (i === 5 ? '\n\n- Stay close\n- Time a guard' : ''),
      }),
    );
    const card = {
      id: randomUUID(),
      title: 'Lantern path',
      text: 'Follow the river.',
      x: 0,
      y: 0,
      color: 'mint',
      image: null,
      kind: 'idea_card',
    };
    p.boards[0].cards.push(card);
    const item = store.make(p);
    const current = () => store.get(item.id);
    const dir = join(store.folder(item.id), '.gamestudio');
    const file = (name) => join(dir, 'game-bible', name + '.md');
    const read = (path) => readFileSync(path, 'utf8');
    await page.goto(url + '?project=' + item.id + '&tab=bible&notour=1');
    const header = page.locator('header.studio-top'),
      nav = header.locator('nav'),
      chat = page.locator('.sf-chat');
    const bible = page.locator('article[data-bible]');
    const pages = page.getByRole('navigation', { name: 'Vault documents' });
    const dialog = page.getByRole('dialog').last();
    const field = chat.getByLabel('Chat message', { exact: true });
    const tags = (who) => click(who);
    await bible.waitFor();
    await click('Settings', header);
    await click('Dark', dialog);
    await click('Done', dialog);
    await tags('Section tags · 2. Prototype');
    await dialog.getByLabel('Tag name').fill('Core');
    await click('#dc2626', dialog);
    await click('Create and apply', dialog);
    await dialog.getByRole('checkbox', { name: 'Core', exact: true }).waitFor();
    await shot('workspace-tags');
    await click('Done', dialog);
    await save();
    let core = current().plan.tags[0];
    assert.equal(core.color, '#dc2626');
    assert.deepEqual(current().plan.tagged[p.sections[1].id], [core.id]);
    await click('Studio chat', header);
    await pickChatAgent(page, 'local');
    const ask = async (text) => {
      await field.fill(text);
      await click('Send plan', chat);
    };
    const split = 'Split sections 3–6 into separate documents and link them from Overview & Core Loop.';
    const before = current().plan;
    await ask(split);
    await button('Approve plan', chat).waitFor();
    assert.deepEqual(current().plan, before);
    await shot('workspace-split-plan');
    await click('Approve plan', chat);
    await chat.locator('.chat-turn[data-status=updated]').waitFor();
    await button('Town Interaction', pages).waitFor();
    assert.ok(existsSync(file('Party')));
    assert.ok(read(file('Overview & Core Loop')).includes('[[Party]]'));
    assert.equal(current().plan.sections.find((s) => s.id === p.sections[5].id).text, p.sections[5].text);
    await click('Undo this change', chat);
    await click('Confirm restore');
    await chat.locator('.chat-turn[data-status=restored]').waitFor();
    assert.deepEqual(current().plan, before);
    assert.equal(existsSync(file('Party')), false);
    await ask(split);
    await click('Approve plan', chat);
    await button('Battle', pages).waitFor();
    await click('Close chat', chat);
    await click('Battle', pages);
    await tags('Document tags');
    await dialog.getByRole('checkbox', { name: 'Core', exact: true }).click();
    await click('Done', dialog);
    await save();
    await click('Filter by tag');
    await page.getByRole('checkbox', { name: 'Core', exact: true }).click();
    await page.keyboard.press('Escape');
    assert.equal(await button('Party', pages).count(), 0);
    await button('Battle', pages).waitFor();
    await click('Remove filter · Core');
    await shot('workspace-bible');
    await click('Canvas', nav);
    await click('Board tags');
    await dialog.getByRole('checkbox', { name: 'Core', exact: true }).click();
    await click('Done', dialog);
    await page.locator('[data-card-box]').first().click();
    await click('Card tags');
    await dialog.getByRole('checkbox', { name: 'Core', exact: true }).click();
    await click('Edit tag · Core', dialog);
    await dialog.getByLabel('Tag name').fill('Essential');
    await click('#2563eb', dialog);
    await click('Save changes', dialog);
    await click('Done', dialog);
    await save();
    core = current().plan.tags[0];
    assert.equal(core.name, 'Essential');
    assert.equal(core.color, '#2563eb');
    assert.equal(Object.keys(current().plan.tagged).length, 4);
    await page.locator('.cx-rail').getByLabel('Filter by tag').selectOption(core.id);
    await page.locator('.cx-rail').getByText('Lantern path', { exact: true }).waitFor();
    await shot('workspace-tags-canvas');
    await page.keyboard.press('Control+k');
    const search = page.getByPlaceholder(/Jump to any tab/);
    await search.fill('#Essential');
    await page.locator('[data-idx]').filter({ hasText: 'Battle' }).waitFor();
    assert.equal(await page.locator('[data-idx]').count(), 4);
    await shot('workspace-filter');
    await page.keyboard.press('Escape');
    await click('Game Bible', nav);
    await click('Studio chat', header);
    await pickChatAgent(page, 'claude');
    await ask('List #Essential');
    await chat.locator('.chat-turn[data-status=answered]').first().waitFor();
    assert.ok(calls[0].session?.id);
    assert.deepEqual(calls[0].input.context.project.filter, ['Essential']);
    assert.ok(!JSON.stringify(calls[0].input.context.project).includes('Town Interaction'));
    await field.fill('/resume');
    await field.press('Enter');
    await dialog.getByText('claude --resume ' + calls[0].session.id).waitFor();
    assert.equal(calls.length, 1);
    await click('Done', dialog);
    await ask('List #Essential');
    await chat.locator('.chat-turn[data-status=answered]').nth(1).waitFor();
    assert.equal(calls[1].session.id, calls[0].session.id);
    assert.ok(calls[1].session.resume);
    await click('Review message', chat);
    await dialog.getByLabel('Keep this chat in Claude Code').uncheck();
    await click('Done', dialog);
    await ask('List #Essential');
    await chat.locator('.chat-turn[data-status=answered]').nth(2).waitFor();
    assert.equal(calls[2].session, undefined);
    await click('Close chat', chat);
    writeFileSync(file('Shops'), '# Shops\n\n## Stall\n\nOffer a lantern before sunset.');
    await button('Shops', pages).waitFor();
    await click('Shops', pages);
    await bible.getByText('Offer a lantern before sunset.', { exact: true }).waitFor();
    const prior = read(file('Shops'));
    const notes = bible.getByLabel('Design requirements and acceptance criteria').first();
    await notes.fill('Studio edit.');
    writeFileSync(file('Shops'), prior.replace('Offer a lantern before sunset.', 'Outside edit.'));
    await save();
    await click('Review files');
    await dialog.getByText('Both versions changed').waitFor();
    await shot('workspace-conflict');
    await click('Use Markdown version', dialog);
    await dialog.getByText(/Up to date/).waitFor();
    await click('Done', dialog);
    await bible.getByText('Outside edit.', { exact: true }).waitFor();
    await page.reload();
    await button('Shops', pages).waitFor();
    assert.equal(current().plan.sections.find((s) => s.title === 'Stall').text, 'Outside edit.');
    await click('Markdown files');
    await dialog.getByText(/Up to date/).waitFor();
    await click('Sync now', dialog);
    await click('Done', dialog);
    await click('Settings', header);
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('文件標籤');
    await dialog.getByLabel('標籤名稱').fill('可選');
    await click('#8655d9', dialog);
    await click('建立並套用', dialog);
    await shot('workspace-tag-chinese');
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    page.once('dialog', (d) => d.accept());
    await click('刪除標籤 · 可選', dialog);
    await click('完成', dialog);
    await page.locator('.sf-save').filter({ hasText: '已儲存' }).waitFor();
    assert.deepEqual(current().plan.tags, [core]);
    await click('Markdown 檔案與同步');
    await dialog.getByText(/最新版本/).waitFor();
    await click('完成', dialog);
    assert.equal(calls.length, 3);
    console.log(
      'Linked documents, real files, auto-import, conflict resolution, tags, filtered searches and native session controls passed offline.',
    );
  },
  { agents: { claude } },
);
