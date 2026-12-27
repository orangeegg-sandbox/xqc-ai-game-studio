import { fixture } from './studio-browser.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await fixture(async ({ page, click, button, save, shot }) => {
  async function upload(label, name, w, h, color) {
    const data = await page.evaluate(
      ([w, h, color]) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = color;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'gold';
        g.beginPath();
        g.arc(w * 0.75, h * 0.5, h * 0.13, 0, 2 * Math.PI);
        g.fill();
        return c.toDataURL('image/png').split(',')[1];
      },
      [w, h, color],
    );
    await page
      .getByLabel(label + ' file')
      .setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
    await page.locator('.sf-plane img[alt="' + name + '"]').waitFor();
  }
  async function drag(side, x, y, dx, dy) {
    const plane = page.locator('.rv-slot.side-' + side + ' .sf-plane');
    const { x: left, y: top, width: w, height: h } = await plane.boundingBox();
    await page.mouse.move(left + w * (x - dx), top + h * (y - dy));
    await page.mouse.down();
    await page.mouse.move(left + w * (x + dx), top + h * (y + dy), { steps: 8 });
    await page.mouse.up();
  }
  const mark = (n) => button('Mark ' + n);
  async function aligned() {
    const p = await page.locator('.side-B .sf-plane').boundingBox();
    const circle = await page.locator('.side-B ellipse').first().boundingBox();
    assert.ok(Math.abs((circle.x + circle.width / 2 - p.x) / p.width - 0.75) < 0.01);
    assert.ok(Math.abs((circle.y + circle.height / 2 - p.y) / p.height - 0.5) < 0.01);
  }

  await click('My projects');
  await click('New project');
  await page.getByLabel('Project name').fill('海港');
  await click('Create project');
  await button('Overview').waitFor();
  await click('Open Game Bible alongside');
  await click('Add section');
  await page.getByLabel('Section title').fill('地標');
  await click('Close Game Bible drawer');
  await click('Canvas',page.locator('header.studio-top nav'));if(!await page.locator('.cx-rail').getByRole('button',{name:'Flow',exact:true}).count())await click('Project tools');await click('Flow');
  await click('Add scene');
  await page.getByLabel('Scene name').fill('碼頭');
  await click('Compare');
  await page.getByRole('checkbox', { name: '地標' }).check();
  await click('Create review');
  await upload('Upload A', 'reference.png', 1600, 900, '#123456');
  await upload('Upload B', 'arrival.png', 1600, 900, '#253050');
  await click('Approve A');
  await drag('A', 0.26, 0.7, 0.1, 0.12);
  await page.getByLabel('Annotation comment').fill('保留輪廓');
  await drag('B', 0.75, 0.5, 0.1, 0.15);
  await page.getByLabel('Annotation comment').fill('修正燈位');
  await page.getByLabel('Pair marks').selectOption({ index: 1 });
  await aligned();
  await click('Pin');
  await drag('B', 0.42, 0.24, 0, 0);
  await page.getByLabel('Annotation comment').fill('其他意見');
  await mark(2).click();
  await click('Add to chat');
  await page.getByText('A + B comparison · 3 marks', { exact: true }).waitFor();
  await aligned();
  await click('Maximize chat');
  assert.ok(await page.locator('.review-workspace').evaluate((el) => el.inert));
  await click('Review message');
  await page.locator('.compare-previews img').nth(1).waitFor();
  assert.equal(await page.locator('.compare-previews img').count(), 2);
  assert.equal(await page.locator('.compare-list p').count(), 3);
  await page
    .locator('.compare-list')
    .getByText(/其他意見/)
    .waitFor();
  await click('Done');
  await click('Restore chat to side');
  assert.ok(!(await page.locator('.review-workspace').evaluate((el) => el.inert)));
  await page.getByText('A + B comparison · 3 marks', { exact: true }).waitFor();
  await page.getByTitle('Zoom in', { exact: true }).click();
  await page.setViewportSize({ width: 1200, height: 780 });
  await aligned();
  await page.getByTitle('Reset view').click();
  await click('Wipe');
  await page.getByLabel('Comparison position').fill('40');
  await click('Overlay');
  await click('Side by side');
  await click('Close chat');
  await click('Game Bible');
  await click('Compare', page.getByRole('article'));
  await mark(2).click();
  assert.equal(await page.getByLabel('Annotation comment').inputValue(), '修正燈位');
  await click('Delete mark');
  assert.equal(await mark(2).count(), 0);
  await click('Undo');
  await mark(2).waitFor();
  await save();
  await page.reload();
  await mark(2).waitFor();
  await aligned();
  await page.setViewportSize({ width: 1440, height: 900 });
  await upload('Upload B', 'return.png', 800, 600, '#324764');
  await page.getByText(/different aspect ratios/).waitFor();
  assert.ok(await button('Wipe').isDisabled());
  assert.equal(await mark(2).count(), 0);
  await page.getByRole('checkbox', { name: 'All versions' }).check();
  await page.locator('.rv-comment').filter({ hasText: '修正燈位' }).waitFor();
  await click('Add review');
  await page.getByLabel('Review name').fill('碼頭 · 回望');
  await page.getByRole('combobox', { name: 'Game camera' }).selectOption('return');
  await page.getByRole('checkbox', { name: '碼頭' }).check();
  await click('Create review');
  await save();
  const download = page.waitForEvent('download');
  await click('Export backup');
  const data = readFileSync(await (await download).path());
  const archive = JSON.parse(data);
  assert.equal(archive.plan.reviews.length, 2);
  const review = archive.plan.reviews[0];
  assert.equal(review.notes.length, 3);
  assert.equal(review.notes[0].pair, review.notes[1].id);
  assert.equal(review.approved, review.target);
  assert.equal(review.notes[1].version, review.versions[1].id);
  assert.equal(review.versions[2].source, 'manual');
  assert.ok(!archive.agent && !archive.projectId && !archive.connection);
  const sourceProject = new URL(page.url()).searchParams.get('project');
  await click('My projects');
  await page
    .getByLabel('Import backup file')
    .setInputFiles({ name: 'review.json', mimeType: 'application/json', buffer: data });
  await page.waitForURL(
    (u) => u.searchParams.get('project') !== sourceProject && !!u.searchParams.get('project'),
  );
  await click('Game Bible');
  await click('Compare', page.getByRole('article'));
  await page.getByLabel('B image version').selectOption({ label: 'arrival.png' });
  await mark(2).waitFor();
  await aligned();
  await click('Canvas',page.locator('header.studio-top nav'));if(!await page.locator('.cx-rail').getByRole('button',{name:'Flow',exact:true}).count())await click('Project tools');await click('Flow');
  await page.locator('[data-story-node]').click();
  await click('Compare');
  await mark(2).waitFor();
  await shot('compare');
  console.log(
    'Shared review passed: full-size circle, pairing, version isolation, scaling, two views, undo, selected attachments, import/reopen and both entry points.',
  );
});
