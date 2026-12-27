import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { projectVersions } from '../projects/versions.mjs';

const base = mkdtempSync(join(tmpdir(), 'studio-link-ui-'));
const owner = createStore(join(base, 'owner'));
const item = owner.create('Evening market', { parent: base, folder: 'Studio & 夜市' });
const root = owner.folder(item.id),
  file = join(root, 'project.json');
const current = owner.save(item.id, item.revision, {
  ...item.plan,
  sections: [{ id: randomUUID(), title: 'Lanterns', text: 'Leave at dusk.' }],
});
projectVersions(owner, item.id, { action: 'save', label: 'Before closing', revision: current.revision });
const bible = join(root, '.gamestudio', 'game-bible');
const pagePath = join(
  bible,
  readdirSync(bible).find((n) => n.endsWith('.md')),
);
const markdown = readFileSync(pagePath, 'utf8').replace('Leave at dusk.', 'Leave at dawn.');
writeFileSync(pagePath, markdown);
const thread = randomUUID(),
  turn = randomUUID(),
  dir = join(root, 'work', turn);
mkdirSync(dir);
const record = JSON.stringify({
  id: turn,
  thread,
  project: item.id,
  mode: 'plan',
  agent: 'local',
  prompt: 'Where does the market open?',
  reply: 'At the **bridge**.',
  created: Date.now(),
  updated: Date.now(),
  status: 'waiting',
  proposal: { changes: [] },
  context: { project: {} },
  planHash: 'x',
});
writeFileSync(join(dir, 'record.json'), record);
writeFileSync(
  join(root, 'work', thread + '.chat.json'),
  JSON.stringify({
    title: 'Arrival notes',
    project: item.id,
    thread,
    revision: randomUUID(),
    pinned: false,
    category: 'Lighting',
  }),
);
let count = 0;
try {
  await fixture(
    async ({ page, root: host, click, button, shot }) => {
      page.setDefaultTimeout(16000);
      const header = page.locator('header.studio-top');
      const dialog = page.getByRole('dialog').last();
      const chat = page.locator('.sf-chat');
      const links = () => createStore(host).list();
      const openForm = async () => {
        await click('Open Studio folder', dialog);
        await dialog.getByLabel('Project folder', { exact: true }).waitFor();
      };
      const verify = async () => {
        await click('Review folder', dialog);
        await button('Link and open', dialog).waitFor();
        await dialog.getByText('Evening market', { exact: true }).waitFor();
        assert.equal(links().length, 0);
      };
      const attach = async () => {
        await click('Link and open', dialog);
        await page.waitForURL((url) => url.searchParams.get('project') === item.id);
        await button('Review files').waitFor();
        assert.ok(links()[0].linked);
      };
      await click('My projects', header);
      await openForm();
      await click('Browse', dialog);
      const field = dialog.getByLabel('Project folder', { exact: true });
      await page.waitForFunction((value) => document.querySelector('#sp-open-path')?.value === value, root);
      assert.equal(count, 1);
      await verify();
      await click('Back', dialog);
      await field.fill(join(base, 'owner'));
      await click('Review folder', dialog);
      await dialog.getByRole('alert').waitFor();
      assert.equal(links().length, 0);
      await field.fill(root);
      await verify();
      await page.setViewportSize({ width: 414, height: 720 });
      assert.ok(
        await dialog.locator('.sf-dialog-body').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await page.setViewportSize({ width: 1280, height: 800 });
      await shot('existing-studio-review');
      const original = readFileSync(file, 'utf8');
      await attach();
      await page.reload();
      await button('Review files').waitFor();
      await click('Studio chat', header);
      await click('Chat history', chat);
      await dialog.getByText('Arrival notes', { exact: true }).click();
      await chat.locator('[data-status=archived]').getByText('Read-only history').waitFor();
      await chat.getByText('bridge', { exact: true }).waitFor();
      assert.equal(await button('Approve plan', chat).count(), 0);
      await click('Close chat', chat);
      await click('My projects', header);
      await click('Project actions · Evening market', dialog);
      const menu = dialog.getByRole('menu');
      assert.equal(await menu.getByText('Delete project and files').count(), 0);
      await menu.getByRole('menuitem', { name: 'Detach folder', exact: true }).click();
      await click('Detach folder', dialog);
      await page.waitForURL((url) => url.searchParams.get('projects') === '1');
      await button('Open Studio folder', dialog).waitFor();
      assert.equal(links().length, 0);
      assert.equal(readFileSync(file, 'utf8'), original);
      assert.equal(readFileSync(pagePath, 'utf8'), markdown);
      assert.equal(readFileSync(join(dir, 'record.json'), 'utf8'), record);
      await openForm();
      await field.fill(root);
      await verify();
      await attach();
      await click('Review files');
      await click('Sync now', dialog);
      await dialog.getByText('Last sync', { exact: false }).waitFor();
      assert.equal(owner.get(item.id).plan.sections[0].text, 'Leave at dawn.');
      assert.equal(projectVersions(owner, item.id, { action: 'list' }).versions[0].label, 'Before closing');
      console.log(
        'Reviewed and linked an external folder via Browse and paste. Verified read-only chat, safe detach and explicit first Markdown sync.',
      );
    },
    {
      agent: { available: () => false },
      desktop: {
        choose: async (_, purpose) => {
          assert.equal(purpose, 'studio');
          count++;
          return root;
        },
      },
    },
  );
} finally {
  rmSync(base, { recursive: true, force: true });
}
