import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';

const home = mkdtempSync(join(tmpdir(), 'studio-actions-'));
const opened = [];
try {
  await fixture(
    async ({ page, button, click, root, shot, context, url }) => {
      page.setDefaultTimeout(11000);
      const header = page.locator('.studio-top');
      const dialog = page.getByRole('dialog').last();
      const project = () => new URL(page.url()).searchParams.get('project');
      const action = (name) => button('Project actions · ' + name, dialog);
      const menu = dialog.getByRole('menu');
      const control = (name) => menu.getByRole('menuitem', { name, exact: true });
      const label = (name) => dialog.getByLabel(name, { exact: true });
      const choose = async (name, command) => {
        await action(name).click();
        await control(command).click();
        await menu.waitFor({ state: 'hidden' });
      };
      const create = async (name, parent) => {
        const last = project();
        await click('New project', dialog);
        await label('Project name').fill(name);
        if (parent) await label('Save in').fill(parent);
        await click('Create project', dialog);
        await page.waitForURL((v) => v.searchParams.has('project') && v.searchParams.get('project') !== last);
        await button('Overview', header).waitFor();
        return project();
      };
      const rename = async (name, next) => {
        await choose(name, 'Rename project');
        assert.equal(await label('Project name').inputValue(), name);
        await label('Project name').fill('    ');
        assert.ok(await button('Save changes', dialog).isDisabled());
        await label('Project name').fill(next);
        await click('Save changes', dialog);
        await action(next).waitFor();
      };
      const deleteForm = async (name) => {
        await choose(name, 'Delete project and files');
        await label('Type the project name to confirm').waitFor();
        assert.ok(await button('Delete permanently', dialog).isDisabled());
      };
      const confirm = async (name) => {
        await label('Type the project name to confirm').fill(name);
        await click('Delete permanently', dialog);
      };
      await click('My projects', header);
      const id = await create('Night market');
      const file = join(root, 'projects', id, 'project.json');
      const plan = () => JSON.parse(readFileSync(file, 'utf8'));
      await click('My projects', header);
      const row = dialog.locator('.sp-project > button:first-child').filter({hasText:'Night market'});
      await row.click({button:'right'});
      await control('Rename project').waitFor();
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'hidden'});
      await row.press('Shift+F10');
      await control('Rename project').waitFor();
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'hidden'});
      await action('Night market').focus();
      await page.keyboard.press('Enter');
      await menu.waitFor();
      assert.deepEqual(await menu.getByRole('menuitem').allTextContents(), [
        'Rename project',
        'Open in File Explorer',
        'Remove from list',
        'Delete project and files',
      ]);
      await page.keyboard.press('ArrowDown');
      assert.ok(await control('Open in File Explorer').evaluate((e) => document.activeElement === e));
      await page.keyboard.press('Escape');
      await menu.waitFor({ state: 'hidden' });
      assert.ok(await dialog.isVisible());
      await rename('Night market', 'Dockyard');
      assert.equal(plan().plan.name, 'Dockyard');
      assert.match(await button('Overview', header).innerText(), /Dockyard/);
      const change = plan();
      await choose('Dockyard', 'Remove from list');
      await action('Dockyard').waitFor({ state: 'hidden' });
      assert.deepEqual(plan(), change);
      await click('Undo', dialog);
      await action('Dockyard').waitFor();
      await choose('Dockyard', 'Remove from list');
      await button('Removed projects', dialog).waitFor();
      await click('Close', dialog);
      await page.reload();
      await click('My projects', header);
      await click('Removed projects', dialog);
      await action('Dockyard').waitFor();
      assert.equal(await button('Create example and capture', dialog).count(), 0);
      await choose('Dockyard', 'Restore to list');
      await action('Dockyard').waitFor({ state: 'hidden' });
      await click('Back to projects', dialog);
      await action('Dockyard').waitFor();
      assert.deepEqual(plan(), change);
      const customId = await create('Lantern river', home);
      const customDir = join(home, 'Lantern river');
      assert.ok(existsSync(join(customDir, 'project.json')));
      assert.equal(project(), customId);
      await click('My projects', header);
      await rename('Dockyard', 'Pier sign');
      assert.equal(plan().plan.name, 'Pier sign');
      await action('Pier sign').click();
      await menu.waitFor();
      await shot('project-menu-sample');
      await menu.screenshot({ path: '../.studio/checks/project-actions.png' });
      await control('Open in File Explorer').click();
      await page.waitForFunction(() => !document.querySelector('.sp-menu:popover-open'));
      assert.deepEqual(opened, [join(root, 'projects', id)]);
      await deleteForm('Pier sign');
      await label('Type the project name to confirm').fill('pier sign');
      assert.ok(await button('Delete permanently', dialog).isDisabled());
      await click('Cancel', dialog);
      assert.equal(plan().plan.name, 'Pier sign');
      await deleteForm('Pier sign');
      const second = await context.newPage();
      await second.goto(url + '?project=' + id);
      await click('Overview', second.locator('.studio-top'));
      await second.getByLabel('One-line pitch').fill('Saved in a second tab');
      await click('Done', second.getByRole('dialog'));
      await second.locator('.sf-save').filter({ hasText: 'Saved' }).waitFor();
      assert.equal(plan().plan.pitch, 'Saved in a second tab');
      await confirm('Pier sign');
      await dialog.getByRole('alert').filter({ hasText: 'files changed' }).waitFor();
      assert.equal(plan().plan.pitch, 'Saved in a second tab');
      await second.close();
      await deleteForm('Pier sign');
      writeFileSync(join(root, 'projects', id, 'unsaved.txt'), 'last minute work');
      await confirm('Pier sign');
      await dialog.getByRole('alert').filter({ hasText: 'files changed' }).waitFor();
      assert.equal(readFileSync(join(root, 'projects', id, 'unsaved.txt'), 'utf8'), 'last minute work');
      await deleteForm('Pier sign');
      await confirm('Pier sign');
      await action('Pier sign').waitFor({ state: 'hidden' });
      await dialog.getByRole('status').filter({ hasText: 'Project deleted' }).waitFor();
      assert.equal(existsSync(join(root, 'projects', id)), false);
      assert.equal(project(), customId);
      await click('Close', dialog);

      await page.setViewportSize({ width: 1024, height: 640 });
      await click('Settings', header);
      await click('Dark', dialog);
      await label('Interface language').selectOption('zh-Hant');
      await click('完成', dialog);
      await click('我的專案', header);
      await click('專案操作 · Lantern river', dialog);
      await menu.waitFor();
      assert.ok(
        await menu.evaluate((el) => {
          const b = el.getBoundingClientRect();
          return b.top >= 0 && b.bottom <= window.innerHeight && b.left >= 0 && b.right <= window.innerWidth;
        }),
      );
      await control('刪除專案及檔案').click();
      await label('輸入完整專案名稱以確認').waitFor();
      await shot('project-delete-sample');
      assert.ok((await dialog.innerText()).includes(customDir));
      await label('輸入完整專案名稱以確認').fill('Lantern river');
      await click('永久刪除', dialog);
      await page.waitForURL((v) => v.searchParams.get('projects') === '1' && !v.searchParams.has('project'));
      await dialog.getByText('本機專案', { exact: true }).waitFor();
      assert.equal(existsSync(customDir), false);
      assert.equal(existsSync(join(root, 'projects', customId + '.location.json')), false);
      assert.equal(await dialog.locator('.sp-project').count(), 0);
      console.log(
        'Project menu verified with keyboard and pointer, open and closed rename, Undo, persistent restore, stale confirmation, custom and default deletion, Chinese dark mode and return to My projects.',
      );
    },
    { desktop: { reveal: async (path) => opened.push(path) } },
  );
} finally {
  rmSync(home, { recursive: true, force: true });
}
