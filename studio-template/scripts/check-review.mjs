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
      .getByLabel(label + '檔案')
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
  const mark = (n) => button('記號 ' + n);
  async function aligned() {
    const p = await page.locator('.side-B .sf-plane').boundingBox();
    const circle = await page.locator('.side-B ellipse').first().boundingBox();
    assert.ok(Math.abs((circle.x + circle.width / 2 - p.x) / p.width - 0.75) < 0.01);
    assert.ok(Math.abs((circle.y + circle.height / 2 - p.y) / p.height - 0.5) < 0.01);
  }

  await click('我的專案');
  await click('新增專案');
  await page.getByLabel('專案名稱').fill('海港');
  await click('建立專案');
  await button('Overview').waitFor();
  await click('Game Bible');
  await click('新增段落');
  await page.getByLabel('段落標題').fill('地標');
  await click('Close Game Bible drawer');
  await click('Story & Rules');
  await click('新增場景');
  await page.getByLabel('場景名稱').fill('碼頭');
  await click('Compare');
  await page.getByRole('checkbox', { name: '地標' }).check();
  await click('建立審閱');
  await upload('上載 A', 'reference.png', 1600, 900, '#123456');
  await upload('上載 B', 'arrival.png', 1600, 900, '#253050');
  await click('A 定稿');
  await drag('A', 0.26, 0.7, 0.1, 0.12);
  await page.getByLabel('批註留言').fill('保留輪廓');
  await drag('B', 0.75, 0.5, 0.1, 0.15);
  await page.getByLabel('批註留言').fill('修正燈位');
  await page.getByLabel('配對記號').selectOption({ index: 1 });
  await aligned();
  await click('圖釘');
  await drag('B', 0.42, 0.24, 0, 0);
  await page.getByLabel('批註留言').fill('其他意見');
  await mark(2).click();
  await click('加入對話');
  await page.getByText('A + B 對照 · 3 個標記', { exact: true }).waitFor();
  await aligned();
  await click('核對內容');
  await page.locator('.compare-previews img').nth(1).waitFor();
  assert.equal(await page.locator('.compare-previews img').count(), 2);
  assert.equal(await page.locator('.compare-list p').count(), 3);
  await page
    .locator('.compare-list')
    .getByText(/其他意見/)
    .waitFor();
  await click('完成');
  await page.getByTitle('放大', { exact: true }).click();
  await page.setViewportSize({ width: 1200, height: 780 });
  await aligned();
  await page.getByTitle('重設視角').click();
  await click('滑動');
  await page.getByLabel('比較位置').fill('40');
  await click('疊圖');
  await click('並排');
  await click('收起對話');
  await click('Game Bible');
  await click('Compare', page.getByRole('article'));
  await mark(2).click();
  assert.equal(await page.getByLabel('批註留言').inputValue(), '修正燈位');
  await click('刪除記號');
  assert.equal(await mark(2).count(), 0);
  await click('復原');
  await mark(2).waitFor();
  await save();
  await page.reload();
  await mark(2).waitFor();
  await aligned();
  await page.setViewportSize({ width: 1440, height: 900 });
  await upload('上載 B', 'return.png', 800, 600, '#324764');
  await page.getByText(/兩圖比例不同/).waitFor();
  assert.ok(await button('滑動').isDisabled());
  assert.equal(await mark(2).count(), 0);
  await page.getByRole('checkbox', { name: '所有版本' }).check();
  await page.locator('.rv-comment').filter({ hasText: '修正燈位' }).waitFor();
  await click('新增審閱');
  await page.getByLabel('審閱名稱').fill('碼頭 · 回望');
  await page.getByRole('combobox', { name: '實機視角' }).selectOption('return');
  await page.getByRole('checkbox', { name: '碼頭' }).check();
  await click('建立審閱');
  await save();
  const download = page.waitForEvent('download');
  await click('匯出備份');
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
  await click('我的專案');
  await page
    .getByLabel('匯入備份檔案')
    .setInputFiles({ name: 'review.json', mimeType: 'application/json', buffer: data });
  await page.waitForURL(
    (u) => u.searchParams.get('project') !== sourceProject && !!u.searchParams.get('project'),
  );
  await click('Game Bible');
  await click('Compare', page.getByRole('article'));
  await page.getByLabel('B 圖片版本').selectOption({ label: 'arrival.png' });
  await mark(2).waitFor();
  await aligned();
  await click('Story & Rules');
  await page.locator('[data-story-node]').click();
  await click('Compare');
  await mark(2).waitFor();
  await shot('compare');
  console.log(
    'Shared review passed: full-size circle, pairing, version isolation, scaling, two views, undo, selected attachments, import/reopen and both entry points.',
  );
});
