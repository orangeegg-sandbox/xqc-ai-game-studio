import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';

await fixture(async ({ page, click, button, root, save, shot }) => {
  const navigation = page.getByRole('navigation', { name: 'Primary workspace views' });
  const rail = navigation.locator('button[aria-pressed]');
  const go = (label) => navigation.getByRole('button', { name: new RegExp('^' + label) }).click();
  await page.getByLabel('Ideas canvas').waitFor();
  assert.deepEqual(
    await rail.evaluateAll((nodes) => nodes.map((b) => b.innerText.replace(/[0-9]/g, '').trim())),
    ['Game Bible', 'Canvas', 'Assets', 'Game UI', 'Animations', 'Sounds', 'Tasks'],
  );
  const checkNav = async () => {
    for (const width of [1920, 1550, 1511, 1440, 1421, 1366, 1301, 1280, 1024]) {
      await page.setViewportSize({ width, height: width === 1024 ? 640 : 900 });
      await page.evaluate(() => document.fonts.ready);
      assert.ok(
        await navigation.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.parentElement.scrollWidth <= el.parentElement.clientWidth + 1,
        ),
        'Workspace tabs clipped at ' + width,
      );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  };
  const checkPreviews = async () => {
    const images = page.locator('[aria-label="Ideas canvas"] img');
    assert.ok((await images.count()) >= 5);
    await images.evaluateAll((elements) => Promise.all(elements.map((el) => el.decode())));
  };
  await checkPreviews();
  await checkNav();
  await shot('original-shell');
  await page.getByRole('tab', { name: /Space Hoops/ }).click();
  await checkPreviews();
  await go('Assets');
  await page.getByText('Mech #21', { exact: true }).first().waitFor();
  await page.setViewportSize({width:1217,height:880});
  await click('Open Game Bible alongside');
  await button('Return to the workspace').waitFor();
  assert.ok(await page.locator('main > [inert]').count());
  await page.keyboard.press('Escape');
  await button('Return to the workspace').waitFor({state:'hidden'});
  await page.setViewportSize({width:1440,height:900});
  await go('Canvas');
  await click('My projects');
  await click('New project');
  await page.getByLabel('Project name').fill('原版工作台 · 隔離檢查');
  await click('Create project');
  await button('Overview').waitFor();
  const id = new URL(page.url()).searchParams.get('project');
  const file = join(root, 'projects', id, 'project.json');
  const state = () => JSON.parse(readFileSync(file, 'utf8'));
  await checkNav();
  await click('Add Idea Card');
  await page.getByLabel('Card name').fill('Local-only compass');
  await page.getByLabel('Card name').blur();
  await save();
  const before = state();
  assert.equal(before.plan.boards[0].cards[0].title, 'Local-only compass');
  for (const tab of ['Tasks', 'Assets', 'Game UI', 'Animations', 'Sounds']) {
    await go(tab);
    if (tab === 'Assets') {
      await page.getByRole('heading', { name: 'Character sprites', exact: true }).waitFor();
      await click('Demo Gallery');
    }
    if (tab === 'Tasks') await click('Office demo');
    if (tab === 'Animations') await click('Mocap demo');
    if (tab === 'Sounds') {await click('Sound options');await click('Sounds demo');}
    await page.locator('.studio-demo-notice').waitFor();
    await page.locator('[data-loading-workspace]').waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.get('project'), id);
    assert.ok(
      await page
        .locator('main')
        .first()
        .evaluate((el) => el.innerText.trim().length > 40),
    );
    await page.keyboard.press('Control+z');
  }
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder(/Jump to any tab/).fill('Local-only compass');
  await page.keyboard.press('Enter');
  await page.getByLabel('Card name').waitFor();
  assert.equal(await page.getByLabel('Card name').inputValue(), 'Local-only compass');
  await save();
  assert.deepEqual(state(), before);
  await page.getByTitle('Open docked Review Queue beside workspace').click();
  assert.equal(await page.getByTitle('View example playtest notes').count(), 0);
  await click('Close Review Queue');
  await click('Toggle light or dark mode');
  assert.ok(await page.locator('html').evaluate((el) => el.classList.contains('studio-dark')));
  await click('My projects');
  await click('Create example and capture');
  await page.locator('.rv-proof summary').waitFor({ timeout: 45000 });
  await go('Canvas');
  await click('Flow');
  for (const width of [1024, 1366, 1440]) {
    await page.setViewportSize({ width, height: width === 1024 ? 640 : 850 });
    await page.waitForFunction(() => {
      const board = document.querySelector('[data-story-board]');
      if (!board) return false;
      const view = board.parentElement.getBoundingClientRect();
      const cards = board.querySelectorAll('[data-story-node]');
      return (
        cards.length === 4 &&
        [...cards].every((c) => {
          const rect = c.getBoundingClientRect();
          return (
            rect.left >= view.left &&
            rect.right <= view.right &&
            rect.top >= view.top &&
            rect.bottom <= view.bottom
          );
        })
      );
    });
  }
  await click('Open Game Bible alongside');
  await button('Full Page ↗').waitFor();
  await shot('native-dock');
  await click('Full Page ↗');
  await page.getByRole('tab', { name: 'Map', exact: true }).click();
  await page.getByLabel('Visual Concept Map').waitFor();
  await page.getByRole('tab', { name: 'Doc', exact: true }).click();
  await click('Compare', page.getByRole('article'));
  await page.locator('.rv-proof summary').waitFor();
  await shot('native-dark-review');
  console.log(
    'Original workbench passed: both samples, seven primary views, project search, dock, map, dark theme, fully visible story routes and read-only demo navigation.',
  );
});
