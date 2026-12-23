import assert from 'node:assert/strict';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';

const calls = [],
  folders = [];
const parent = mkdtempSync(join(tmpdir(), 'studio-catalogue-'));
const agent = {
  id: 'codex',
  available: () => true,
  async check() {
    return { name: 'Codex', version: 'fixture', images: true };
  },
  async run(input) {
    calls.push(input);
    return {
      decision: 'answer',
      reply: input.prompt.startsWith('Study')
        ? 'Try a **saffron** outline.'
        : 'Use the release as the timing cue.',
      checks: [],
      ...(input.context.project ? { operations: null } : { nextX: null }),
    };
  },
};
let cancelled = false,
  pause = false,
  aborted = false,
  started;
const pickerReady = new Promise((resolve) => {
  started = resolve;
});
const desktop = {
  choose: async (signal) =>
    pause
      ? new Promise((resolve) => {
          signal.addEventListener(
            'abort',
            () => {
              aborted = true;
              resolve(null);
            },
            { once: true },
          );
          started();
        })
      : cancelled
        ? null
        : parent,
  reveal: async (path) => folders.push(path),
};
try {
  await fixture(
    async ({ page, button, click, save, start, shot, root }) => {
      page.setDefaultTimeout(12000);
      const header = page.locator('header.studio-top'),
        dialog = page.getByRole('dialog').last(),
        chat = page.locator('.sf-chat'),
        input = chat.getByLabel('Chat message', { exact: true }),
        title = button('Chat history', chat),
        turns = chat.locator('.chat-turn[data-status=answered]'),
        label = (name, where = dialog) => where.getByLabel(name, { exact: true }),
        field = (name) => label(name),
        id = () => new URL(page.url()).searchParams.get('project');
      const noOverflow = async () => {
        for (const item of [dialog, dialog.locator('.sf-dialog-body'), dialog.locator('.ch-results')]) {
          if (await item.count()) assert.ok(await item.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
        }
      };
      const catalog = async () => {
        await click('Chat history', chat);
        await dialog.locator('.ch-results[aria-busy=false]').waitFor();
      };
      const row = (name) => dialog.getByRole('listitem').filter({ has: button(name) });
      const nav = (name) => click(name, header.locator('nav'));
      const firstPrompt = 'Study the outline of the platform signs';
      const secondPrompt = 'How long should the parry window be?';
      const name = 'Night Express';
      const folder = 'Station design & 企劃';
      const location = join(parent, folder);
      await click('My projects');
      await click('New project', dialog);
      await field('Project name').fill(name);
      await click('Browse', dialog);
      await field('Folder name').waitFor();
      assert.equal(await field('Save in').inputValue(), parent);
      assert.equal(await field('Folder name').inputValue(), name);
      await field('Folder name').fill(folder);
      assert.ok((await dialog.innerText()).includes(location));
      await shot('project-location-form');
      cancelled = true;
      await click('Browse', dialog);
      await page.waitForFunction(() => !document.querySelector('#sp-parent')?.disabled);
      assert.equal(await field('Folder name').inputValue(), folder);
      pause = true;
      await click('Browse', dialog);
      await pickerReady;
      await click('Cancel picker', dialog);
      await field('Save in').fill(parent);
      assert.equal(await field('Folder name').inputValue(), folder);
      assert.equal(await dialog.getByRole('alert').count(), 0);
      await click('Use default location', dialog);
      assert.equal(await field('Save in').inputValue(), '');
      await field('Save in').fill(parent);
      await field('Folder name').fill(folder);
      await click('Create project', dialog);
      await page.waitForURL((v) => v.searchParams.has('project'));
      const key = id();
      assert.ok(aborted);
      assert.ok(existsSync(join(location, 'project.json')));
      assert.equal(existsSync(join(root, 'projects', key, 'project.json')), false);
      await click('Overview', header);
      await dialog.getByText(location, { exact: true }).waitFor();
      await button('Copy project path', dialog).waitFor();
      const reveal = async (where, expected, fromMenu = false) => {
        const count = folders.length;
        const response = page.waitForResponse((r) => r.url().endsWith('/open-folder'));
        if (fromMenu) {
          await click('Project actions · ' + name, where);
          await where.getByRole('menuitem', { name: 'Open in File Explorer' }).click();
        } else await click('Open in File Explorer', where);
        assert.equal((await response).status(), 200);
        assert.equal(folders.length, count + 1);
        assert.equal(folders.at(-1), expected);
      };
      await reveal(dialog, location);
      await field('One-line pitch').fill('Ride the last train home.');
      await click('Done', dialog);
      await save();
      const plan = () => JSON.parse(readFileSync(join(location, 'project.json'), 'utf8'));
      assert.equal(plan().plan.pitch, 'Ride the last train home.');
      await click('My projects', header);
      await field('Search projects').fill('Station design');
      await dialog.getByText(location, { exact: true }).waitFor();
      await reveal(dialog, location, true);
      await click('New project', dialog);
      await field('Project name').fill('Conflicting name');
      await field('Save in').fill(parent);
      await field('Folder name').fill(folder);
      await click('Create project', dialog);
      await dialog.getByRole('alert').filter({ hasText: 'already exists' }).waitFor();
      assert.equal(plan().plan.name, name);
      await click('Cancel', dialog);
      await click('Close', dialog);

      await nav('Game Bible');
      await click('Add section');
      await page.getByLabel('Section title', { exact: true }).last().fill('Station signs');
      await page
        .getByLabel('Design requirements and acceptance criteria')
        .fill('Distinguish routes at a glance.');
      await save();
      const before = plan();
      await click('Studio chat', header);
      await input.waitFor();
      await catalog();
      await dialog.getByText('No chats yet').waitFor();
      await click('Close', dialog);
      async function send(prompt, n) {
        await input.fill(prompt);
        await click('Send plan', chat);
        await turns
          .nth(n - 1)
          .filter({ hasText: prompt })
          .waitFor();
        assert.equal(await turns.count(), n);
      }
      await send(firstPrompt, 1);
      assert.match(await title.innerText(), /Study the outline/);
      await input.fill('Unsent sign idea');
      await label('Chat files', chat).setInputFiles({
        name: 'sketch.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('A local draft'),
      });
      await button('Remove attachment · sketch.md', chat).waitFor();
      await click('New chat', chat);
      assert.equal(await turns.count(), 0);
      assert.equal(await input.textContent(), '');
      assert.equal(await button('Remove attachment · sketch.md', chat).count(), 0);
      await nav('Canvas');
      if (!(await input.isVisible())) await click('Studio chat', header);
      await send(secondPrompt, 1);
      assert.deepEqual(calls[1].history, []);
      assert.equal(calls[1].documents, undefined);
      assert.ok(!JSON.stringify(calls[1]).includes('Unsent sign idea'));
      await catalog();
      const change = async (previous, next, category) => {
        await click('Edit chat', row(previous));
        await field('Chat title').fill(next);
        await field('Category').fill(category);
        await click('Save changes', dialog);
        await row(next).waitFor();
        await dialog.locator('.ch-results[aria-busy=false]').waitFor();
      };
      await change(secondPrompt, 'Parry timing', 'Combat');
      await click('Pin chat', row('Parry timing'));
      await button('Unpin chat', row('Parry timing')).waitFor();
      await change(firstPrompt, 'Platform signage', 'Art direction');
      await click('Combat', dialog);
      assert.equal(await dialog.getByRole('listitem').count(), 1);
      await click('All chats', dialog);
      await noOverflow();
      await shot('chat-catalogue');
      await field('Workspace').selectOption('Game Bible');
      assert.equal(await dialog.getByRole('listitem').count(), 1);
      assert.match(await dialog.innerText(), /Platform signage/);
      await field('Workspace').selectOption('');
      await field('Search chats').fill('SAFFRON');
      await row('Parry timing').waitFor({ state: 'hidden' });
      await row('Platform signage')
        .getByText(/saffron/)
        .waitFor();
      await click('Platform signage', dialog);
      await turns.first().filter({ hasText: firstPrompt }).waitFor();
      assert.equal(await turns.count(), 1);
      assert.equal(calls.length, 2);
      await nav('Game Bible');
      if (!(await input.isVisible())) await click('Studio chat', header);
      assert.equal(await input.textContent(), 'Unsent sign idea');
      await click('Remove attachment · sketch.md', chat);
      await input.fill('');
      await click('Quote this exchange', chat);
      await catalog();
      await click('Parry timing', dialog);
      await turns.first().filter({ hasText: secondPrompt }).waitFor();
      assert.equal(await button('Remove quoted exchange', chat).count(), 0);
      await send('Check the recovery frames', 2);
      assert.deepEqual(calls[2].history, []);
      assert.ok(!JSON.stringify(calls[2]).includes('saffron'));
      await shot('chat-current-thread');
      assert.deepEqual(plan(), before);
      const work = join(location, 'work');
      const records = readdirSync(work, { withFileTypes: true }).filter((entry) => entry.isDirectory());
      assert.equal(records.length, 3);
      const original = records
        .map((f) => JSON.parse(readFileSync(join(work, f.name, 'record.json'), 'utf8')))
        .find((r) => r.prompt === firstPrompt);
      for (let i = 1; i <= 83; i++) {
        const id = randomUUID();
        mkdirSync(join(work, id));
        writeFileSync(
          join(work, id, 'record.json'),
          JSON.stringify({
            ...original,
            id,
            created: original.created + i,
            updated: original.updated + i,
            prompt: 'Design question ' + i,
            reply: 'Follow-up ' + i,
          }),
        );
      }
      await page.reload();
      await click('Studio chat', header);
      await turns.nth(1).waitFor();
      assert.equal(await title.innerText(), 'Parry timing');
      await catalog();
      await field('Search chats').fill('saffron');
      await row('Parry timing').waitFor({ state: 'hidden' });
      await click('Platform signage', dialog);
      await turns.first().filter({ hasText: firstPrompt }).waitFor();
      await click('Quote this exchange', turns.first());
      await click('Return to latest messages', chat);
      await turns.last().filter({ hasText: 'Design question 83' }).waitFor();
      await chat.locator('.sf-quoted').filter({ hasText: firstPrompt }).waitFor();
      await click('Remove quoted exchange', chat);
      await click('Load earlier messages', chat);
      await turns.nth(83).waitFor();
      assert.equal(await turns.count(), 84);
      assert.equal(calls.length, 3);
      const url = await start();
      await page.goto(url + '?project=' + key + '&tab=bible');
      await click('Studio chat', header);
      await catalog();
      await row('Platform signage').waitFor();
      await button('Unpin chat', row('Parry timing')).waitFor();
      await page.setViewportSize({ width: 1024, height: 640 });
      await noOverflow();
      await click('Close', dialog);
      await click('Settings', header);
      await dialog.getByLabel('Interface language').selectOption('zh-Hant');
      await click('完成', dialog);
      await click('對話紀錄', chat);
      await dialog.locator('.ch-results[aria-busy=false]').waitFor();
      await dialog.getByText('未分類', { exact: true }).waitFor();
      await noOverflow();
      await shot('chat-catalogue-zh');
      await click('關閉', dialog);
      await click('設定', header);
      await dialog.getByLabel('介面語言').selectOption('en');
      await click('Done', dialog);
      await click('My projects', header);
      await click('New project', dialog);
      await field('Project name').fill('Another project');
      await click('Create project', dialog);
      await page.waitForURL((u) => u.searchParams.has('project') && u.searchParams.get('project') !== key);
      await click('Studio chat', header);
      await catalog();
      await dialog.getByText('No chats yet').waitFor();
      assert.doesNotMatch(await dialog.innerText(), /Combat|saffron|signage/);
      await click('Close', dialog);
      await click('Overview', header);
      await reveal(dialog, join(root, 'projects', id()));
      assert.deepEqual(plan(), before);
      assert.equal(calls.length, 3);
      await click('Done', dialog);
      await click('Close chat', chat);
      await nav('Game UI');
      await click('New screen', page.locator('main').first());
      await field('Screen name').fill('Arrival board');
      await click('Create screen', dialog);
      await save();
      if (!(await input.isVisible())) await click('Studio chat', header);
      await send('Review the layout', 1);
      await click('New chat', chat);
      await click('Close chat', chat);
      await nav('Sounds');
      await click('New sound', page.locator('main').first());
      await field('Sound name').fill('Train whistle');
      await click('Create sound', dialog);
      await save();
      if (!(await input.isVisible())) await click('Studio chat', header);
      await send('Is the cue noticeable?', 1);
      await catalog();
      await field('Workspace').selectOption('Game UI');
      await row('Review the layout').waitFor();
      assert.equal(await dialog.getByRole('listitem').count(), 1);
      await field('Workspace').selectOption('Sounds');
      await row('Is the cue noticeable?').waitFor();
      assert.equal(await dialog.getByRole('listitem').count(), 1);
      await field('Workspace').selectOption('Game Bible');
      await dialog.getByText('No matching chats').waitFor();
      assert.equal(calls.length, 5);
      assert.ok(calls.every((call) => !('workspace' in call) && !('thread' in call)));
      console.log(
        'Verified typed and selected locations, folder reveal, duplicate protection, restart, independent threads, drafts, quotes, search beyond 80, labels, pins, bilingual layout and project isolation.',
      );
    },
    { agent, desktop },
  );
} finally {
  rmSync(parent, { recursive: true, force: true });
}
