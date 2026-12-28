import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
const forbidden =
  /Webcam Mocap|Pixel Studio|Dossier|Voice Lab|Thariq|Ferry Gate|ferry example|Canvas example|Demo ·|Demo changes|Demo Gallery|Office demo|Mocap demo|Sounds demo|The Last Lantern|Space Hoops|Tower Build Wheel|Mech #21|Keeper greeting|Crossing at dusk|At the teahouse|Offering a wish|Lantern ignition|Hotaru|Akari|Traveler · Four-way walk|Keeper · Idle/i;
const calls = [];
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
      reply: 'Project checked.',
      checks: [],
      ...(input.context.project ? { operations: null } : { nextX: null }),
    };
  },
};
await fixture(
  async ({ root, page, click, button, save, shot, url }) => {
    page.setDefaultTimeout(13000);
    const header = page.locator('header.studio-top'),
      main = page.locator('main').first(),
      dialog = page.getByRole('dialog').last();
    const nav = async (name) => {
      await click(name, header.locator('nav'));
      await page.locator('[data-loading-workspace]').waitFor({ state: 'hidden' });
    };
    const label = (name, scope = page) => scope.getByLabel(name, { exact: true });
    const projectId = () => new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', projectId(), 'project.json'), 'utf8'));
    async function create(name) {
      const old = projectId();
      await click('My projects');
      await click('New project', dialog);
      assert.equal(await label('Project name').getAttribute('placeholder') ?? '', '');
      await label('Project name').fill(name);
      await click('Create project', dialog);
      await page.waitForURL(
        (loc) => loc.searchParams.has('project') && loc.searchParams.get('project') !== old,
      );
      await page.locator('.cx-rail').waitFor();
    }
    const clean = async () => {
      await page.locator('[data-loading-workspace]').waitFor({ state: 'hidden' });
      assert.doesNotMatch(await main.innerText(), forbidden);
      assert.equal(
        await page
          .locator('.studio-demo-notice,[data-pixel-office],[data-cue],img[src*="hotaru-poses"]')
          .count(),
        0,
      );
      assert.ok(await main.evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
    };
    await create('Blank game');
    const id = projectId(),
      before = read(),
      requests = [];
    page.on('request', (r) => {
      const path = new URL(r.url()).pathname;
      if (/hotaru|last-lantern|space-hoops|teahouse|asset-office|sh-mech/i.test(path)) requests.push(path);
    });
    await click('Toggle light or dark mode');
    await page.setViewportSize({ width: 1920, height: 1000 });
    for (const [tab, action] of [
      ['Game UI', 'New screen'],
      ['Sounds', 'New sound'],
      ['Assets', 'New asset'],
      ['Animations', 'Open Assets'],
      ['Tasks', 'New task'],
      ['Canvas', 'New Board'],
      ['Game Bible', 'Add section'],
    ]) {
      await nav(tab);
      await button(action).first().waitFor();
      await clean();
      assert.doesNotMatch(await button(tab, header).getAttribute('title'), forbidden);
      assert.equal(await button('Close walkthrough').count(), 0);
      await click('Module Tour', header);
      const guide = page.getByRole('dialog', { name: tab + ' · Tour', exact: true });
      await guide.waitFor();
      assert.doesNotMatch(await guide.innerText(), forbidden);
      if (tab === 'Game UI' || tab === 'Sounds') assert.equal(await guide.locator('h3').innerText(), action);
      await click('Got it', guide);
      if (tab === 'Game UI' || tab === 'Sounds')
        await shot(tab === 'Game UI' ? 'project-ui-empty' : 'project-audio-empty');
      assert.equal(projectId(), id);
    }
    await page.setViewportSize({ width: 1024, height: 640 });
    for (const tab of ['Game Bible', 'Canvas', 'Assets', 'Game UI', 'Sounds', 'Tasks']) {
      await nav(tab);
      await click('Studio chat', header);
      await page.locator('.sf-chat').waitFor();
      const workspace = page.locator('[data-workspace-view]');
      assert.equal(await workspace.getAttribute('inert'), null, tab);
      if (tab === 'Canvas') {
        const rail = workspace.locator('.canvas-tool-rail');
        await rail.waitFor();
        await page.waitForFunction(() => {
          const r = document.querySelector('.canvas-tool-rail')?.getBoundingClientRect();
          return r && r.bottom <= innerHeight - 4;
        });
      }
      if (tab === 'Assets' || tab === 'Sounds') {
        const content = workspace.locator('.as-content');
        assert.ok(await content.evaluate((n) => n.firstElementChild.clientWidth >= n.clientWidth - 2));
      }
      await clean();
      await click('Close chat', page.locator('.sf-chat'));
    }
    await page.setViewportSize({ width: 1920, height: 1000 });
    await nav('Game Bible');
    await page.getByTitle('Open docked Review Queue beside workspace').click();
    await page.getByText('Your queue is empty. Use Queue note on a Pink Note in Canvas to add a draft.').waitFor();
    await click('Close Review Queue');
    await click('Project connections', header);
    assert.doesNotMatch(await dialog.innerText(), forbidden);
    await dialog.getByText('Import scene settings', { exact:true }).waitFor();
    assert.equal(await dialog.locator('input[type=file]').count(), 1);
    await click('Close', dialog);
    await nav('Assets');
    await click('Character sprites', main);
    await click('New character', main);
    assert.equal(await label('Character name', dialog).inputValue(), '');
    assert.doesNotMatch(await dialog.innerText(), forbidden);
    assert.ok(await button('Generate animation', dialog).isDisabled());
    await click('Close', dialog);
    await nav('Tasks');
    await click('New task', main);
    assert.doesNotMatch(await label('Linked to', dialog).innerText(), forbidden);
    await click('Close', dialog);
    await page.keyboard.press('Control+k');
    await page.getByPlaceholder(/Jump to any tab/).fill('Keeper greeting');
    assert.equal(await page.getByText('Keeper greeting', { exact: true }).count(), 0);
    await page.keyboard.press('Escape');
    await nav('Sounds');
    await click('Studio chat', header);
    const chat = page.locator('.sf-chat');
    assert.equal(await chat.locator('[data-chat-scope]').count(), 0);
    await label('Chat message').fill('Check project');
    await click('Send plan', chat);
    await chat.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(calls.length, 1);
    assert.doesNotMatch(JSON.stringify(calls), forbidden);
    assert.ok(!calls[0].context.project?.rows?.some((row) => row.kind === 'sound' || row.kind === 'hud'));
    await click('Close chat', chat);
    assert.deepEqual(read(), before);
    assert.deepEqual(requests, []);
    await nav('Game UI');
    await click('New screen', main);
    await label('Screen name', dialog).fill('Party settings');
    await label('Description', dialog).fill('Place formation controls to the left of the portrait.');
    await click('Create screen', dialog);
    await save();
    await main.locator('.screen-design h2').filter({ hasText: 'Party settings' }).waitFor();
    await label('Add reference file', main).setInputFiles('public/harbour-target.png');
    await main.locator('.as-preview img').waitFor();
    await save();
    const source = read().plan.sections.find((s) => s.title === 'Party settings');
    assert.equal(source.object.kind, 'interface');
    assert.equal(source.media.length, 1);
    assert.equal(read().plan.hud, undefined);
    await page.reload();
    await main.locator('.as-preview img').waitFor();
    await clean();
    await click('Studio chat', header);
    await chat.locator('[data-chat-scope=section]').filter({ hasText: 'Party settings' }).waitFor();
    await click('Close chat', chat);
    await click('Game Bible', main.locator('.screen-design'));
    const title = label('Section title').last();
    await title.fill('Squad settings');
    await title.blur();
    await save();
    await nav('Game UI');
    await main.locator('.screen-design h2').filter({ hasText: 'Squad settings' }).waitFor();
    await shot('project-ui-owned');
    await click('Compare', main.locator('.screen-design'));
    assert.equal(await label('Review name', dialog).inputValue(), 'Squad settings');
    assert.equal(await label('Game camera', dialog).count(), 0);
    await click('Create review', dialog);
    await save();
    const review = read().plan.reviews.at(-1);
    assert.equal(review.versions[0].blob, source.media[0].blob);
    assert.equal(review.target, review.versions[0].id);
    assert.deepEqual(review.sections, [source.id]);
    await nav('Sounds');
    await click('New sound', main);
    await label('Sound name', dialog).fill('Confirm action');
    await label('Design brief', dialog).fill('Short low click.');
    await click('Create sound', dialog);
    await save();
    await click('Sounds Lab', main);
    assert.doesNotMatch(await dialog.innerText(), forbidden);
    await label('Sound preset', dialog).selectOption('close');
    await click('Save audio candidate', dialog);
    await main.locator('audio').waitFor();
    await save();
    const saved = read();
    assert.equal(saved.plan.assets.length, 1);
    assert.equal(saved.plan.assets[0].versions[0].format, 'wav');
    assert.equal(saved.plan.sounds, undefined);
    await page.reload();
    await main.locator('audio').waitFor();
    await clean();
    assert.equal(await main.locator('.as-audio .so-wave i').count(), 48);
    assert.ok(
      await main.locator('audio').evaluate(async (el) => {
        if (!el.readyState) await new Promise((r) => (el.onloadedmetadata = r));
        return el.duration > 0;
      }),
    );
    await shot('project-audio-owned');
    await click('Studio chat', header);
    await chat.locator('[data-chat-scope=asset]').filter({ hasText: 'Confirm action' }).waitFor();
    await click('Close chat', chat);
    await nav('Assets');
    await main.locator('.as-browser').getByText('Confirm action', { exact: true }).waitFor();
    for (const tab of ['Game UI', 'Sounds', 'Animations', 'Assets', 'Tasks']) {
      await nav(tab);
      await page.setViewportSize({ width: 1024, height: 640 });
      await clean();
    }
    assert.deepEqual(read(), saved);
    await create('Another game');
    const other = projectId(),
      fresh = read();
    await nav('Sounds');
    await button('New sound', main).waitFor();
    await clean();
    assert.doesNotMatch(await main.innerText(), /Confirm action/);
    await nav('Game UI');
    await button('New screen', main).waitFor();
    await clean();
    assert.doesNotMatch(await main.innerText(), /Squad settings/);
    await page.goto(url + '?project=' + other + '&tab=3d-inspect&game=space-hoops&asset=sh-mech-v2');
    await button('New asset', main).first().waitFor();
    await clean();
    assert.deepEqual(read(), fresh);
    await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
    await page.goto(url + '?project=' + other + '&tab=ui-hud');
    await button('新增畫面', main).waitFor();
    await click('模組導覽', header);
    const guide = page.getByRole('dialog', { name: '遊戲介面 · 導覽' });
    await guide.getByText('新增畫面', { exact: true }).waitFor();
    assert.match(await guide.innerText(), /玩家可執行的操作/);
    await page.keyboard.press('Escape');
    await guide.waitFor({ state: 'hidden' });
    assert.deepEqual(read(), fresh);
    assert.equal(calls.length, 1);
    console.log(
      'Blank projects have no demo data across all seven tabs. Verified read-only navigation, UI references, Chat and search scope, WAV candidates, reload, deep links and project isolation.',
    );
  },
  { agent },
);
