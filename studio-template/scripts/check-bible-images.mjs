import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';

await fixture(async ({ page, root, url, click, shot, save }) => {
  page.setDefaultTimeout(10000);
  const store = createStore(root);
  const item = store.create('Lantern Harbour');
  const id = crypto.randomUUID();
  const lead = 'Follow the light to the last ferry.';
  const tail = 'Keep the station sign visible through the rain.';
  const original = lead + 'PLACE' + tail;
  store.save(item.id, item.revision, {
    ...item.plan,
    sections: [{ id, title: 'Arrival at the pier', text: original }],
  });
  const route = (key) => url + '?project=' + key + '&tab=bible&view=bible';
  const current = () => store.get(item.id).plan;
  const body = () => current().sections[0].text;
  const folder = store.folder(item.id);
  const bible = join(folder, '.gamestudio', 'game-bible');
  const file = () => readFileSync(join(bible, 'Overview & Core Loop.md'), 'utf8');
  const article = page.locator('article[data-bible]');
  const editor = article.locator('.ProseMirror');
  const source = article.locator('textarea[data-markdown-source]');
  const photo = article.locator('.bm-prose .bm-image img');
  const dialog = page.getByRole('dialog');
  const uploads = [];
  const reads = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/images')) uploads.push(request.url());
    if (request.method() === 'GET' && request.url().includes('/images/')) reads.push(request.url());
  });
  // Supply the same simultaneous clipboard representations as a browser
  // screenshot without reading or overwriting the owner's system clipboard.
  async function paste(field, names = ['image.png']) {
    await field.focus();
    await field.evaluate(async (el, names) => {
      const data = new DataTransfer();
      data.setData('text/plain', 'Do not paste this URL');
      data.setData('text/html', '<img src="https://example.invalid/pixel">');
      const png = await (await fetch('/harbour-target.png')).blob();
      for (const name of names) {
        const type = name.endsWith('.gif') ? 'image/gif' : 'image/png';
        data.items.add(new File([name.startsWith('broken') ? 'bad' : png], name, { type }));
      }
      if (
        el.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
        )
      )
        throw Error('Native paste was not handled');
    }, names);
  }

  await page.goto(route(item.id));
  await editor.waitFor();
  await editor.evaluate((el) => {
    el.focus();
    const text = el.querySelector('p').firstChild;
    const start = text.textContent.indexOf('PLACE');
    getSelection().setBaseAndExtent(text, start, text, start + 5);
  });
  await paste(editor);
  await photo.waitFor();
  await save();
  assert.equal(uploads.length, 1);
  const pasted = body();
  const match = /!\[Pasted image\]\((\.\.\/\.\.\/media\/([0-9a-f]{64})\.png)\)/.exec(pasted);
  assert.ok(match, pasted);
  assert.equal(pasted, lead + match[0] + tail);
  assert.ok(file().includes(pasted));
  assert.doesNotMatch(file(), /data:|blob:|example.invalid|Do not paste/);
  assert.equal(current().sections[0].media, undefined);
  const [, path, blob] = match;
  assert.deepEqual(readFileSync(resolve(bible, path)), store.image(item.id, blob));
  assert.ok((await photo.getAttribute('src')).startsWith('blob:'));
  await shot('bible-image-edit');
  await editor.press('Control+z');
  await photo.waitFor({ state: 'detached' });
  await save();
  assert.equal(body(), original);
  await editor.press('Control+y');
  await photo.waitFor();
  const beforeFormatting = reads.length;
  await photo.click();
  await dialog.getByLabel('Alternative text').fill('Harbour [dusk] 海港');
  await dialog.getByLabel('Width (px)').fill('360');
  await dialog.getByLabel('Height (px)').fill('200');
  await click('Align center', dialog);
  assert.ok(
    await dialog.locator('.bm-image-sample').evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
  );
  await shot('bible-image-settings');
  await click('Save', dialog);
  await dialog.waitFor({ state: 'detached' });
  await photo.waitFor();
  await save();
  const resized = body();
  assert.equal(
    resized,
    lead + '![Harbour \\[dusk\\] 海港](' + path + ' "width=360 height=200 align=center")' + tail,
  );
  assert.ok(file().includes(resized));
  async function checkSize() {
    await photo.waitFor();
    const box = await photo.boundingBox();
    assert.equal(box.width, 360);
    assert.equal(box.height, 200);
    assert.equal(await photo.getAttribute('alt'), 'Harbour [dusk] 海港');
    assert.equal(await article.locator('.bm-prose .bm-image').getAttribute('data-align'), 'center');
  }
  await checkSize();
  await click('Markdown', article);
  assert.equal(await source.inputValue(), resized);
  await checkSize();
  await shot('bible-image-markdown');
  await click('Preview', article);
  await checkSize();
  assert.equal(reads.length, beforeFormatting);
  assert.equal(await article.locator('.bm-image button').count(), 0);
  await page.reload();
  await editor.locator('.bm-image button').waitFor();
  await checkSize();
  await photo.click();
  await click('Remove image', dialog);
  await photo.waitFor({ state: 'detached' });
  await save();
  assert.ok(!body().includes('media/'));
  await editor.press('Control+z');
  await checkSize();
  await save();
  assert.equal(body(), resized);
  await click('Markdown', article);
  await source.evaluate((el) => {
    el.focus();
    el.setSelectionRange(0, 6);
  });
  await paste(source, ['Approach.png']);
  await photo.nth(1).waitFor();
  assert.equal(await source.inputValue(), '![Approach](' + path + ')' + resized.slice(6));
  await save();
  assert.deepEqual(readdirSync(join(folder, 'media')), [blob + '.png']);
  await source.press('Control+z');
  await photo.nth(1).waitFor({ state: 'detached' });
  await save();
  assert.equal(body(), resized);
  await paste(source, ['animation.gif']);
  await page
    .locator('.sf-error')
    .filter({ hasText: 'Choose a PNG, JPG or WebP file up to 16 MB.' })
    .waitFor();
  assert.equal(await source.inputValue(), resized);
  assert.equal(uploads.length, 2);
  const error = page.locator('.sf-error');
  await click('Close', error);
  await paste(source, ['broken.png']);
  await error.filter({ hasText: 'Cannot read image' }).waitFor();
  await click('Close', error);
  assert.equal(await source.inputValue(), resized);
  // Keep multiple pictures in clipboard order and preserve separate layouts
  // even when all of them share the same on-disk PNG.
  const beforeMultiple = reads.length;
  await source.press('Control+End');
  await paste(source, ['First.png', 'Second.png']);
  await photo.nth(2).waitFor();
  assert.equal(await source.inputValue(), resized + '![First](' + path + ')\n\n![Second](' + path + ')');
  await click('Edit Document', article);
  await editor.locator('.bm-image button').nth(2).waitFor();
  await photo.nth(1).click();
  await dialog.getByLabel('Height (px)').fill('90');
  await click('Align right', dialog);
  await click('Save', dialog);
  await editor.locator('.bm-image[data-align="right"] img').waitFor();
  await save();
  const dimensions = await photo.evaluateAll((images) =>
    images.map((img) => [img.alt, img.width, img.height, img.naturalWidth, img.naturalHeight]),
  );
  assert.deepEqual(
    dimensions.map((row) => row[0]),
    ['Harbour [dusk] 海港', 'First', 'Second'],
  );
  assert.equal(dimensions[1][2], 90);
  assert.equal(dimensions[1][1], Math.round((90 * dimensions[1][3]) / dimensions[1][4]));
  assert.match(body(), /height=90 align=right/);
  assert.equal(readdirSync(join(folder, 'media')).length, 1);
  await click('Markdown', article);
  await source.fill(resized);
  await save();
  assert.equal(reads.length, beforeMultiple);
  // An upload that finishes after another edit must not replace new text.
  let release;
  const pause = new Promise((done) => {
    release = done;
  });
  await page.route('**/images', async (route) => {
    await pause;
    await route.continue();
  });
  const posted = page.waitForRequest(
    (request) => request.url().endsWith('/images') && request.method() === 'POST',
  );
  await paste(source, ['Slow.png']);
  await posted;
  await source.fill('Newer text');
  release();
  await error.filter({ hasText: 'The section changed.' }).waitFor();
  await click('Close', error);
  await page.unroute('**/images');
  assert.equal(await source.inputValue(), 'Newer text');
  const uploadsBeforeCode = uploads.length;
  const code = '~~~js\nconst tide = 1;\n~~~';
  await source.fill(code);
  await source.evaluate((el) => el.setSelectionRange(8, 8));
  await paste(source);
  await error.filter({ hasText: 'Paste the image outside the code block.' }).waitFor();
  await click('Close', error);
  assert.equal(await source.inputValue(), code);
  await click('Edit Document', article);
  await editor.locator('pre code').click();
  await paste(editor);
  await error.filter({ hasText: 'Paste the image outside the code block.' }).waitFor();
  await click('Close', error);
  assert.equal(uploads.length, uploadsBeforeCode);
  await click('Markdown', article);
  assert.equal(await source.inputValue(), code);
  await source.fill('');
  await click('Edit Document', article);
  await paste(editor, ['Lighthouse.png']);
  await editor.locator('.bm-image img').waitFor();
  await save();
  assert.equal(body(), '![Lighthouse](' + path + ')');
  await editor.press('ArrowLeft');
  await editor.press('Enter');
  await dialog.getByLabel('Width (px)').fill('270');
  await click('Save', dialog);
  await save();
  assert.equal(body(), '![Lighthouse](' + path + ' "width=270")');
  await editor.press('Control+End');
  await page.keyboard.type('Night watch.');
  await save();
  assert.equal(body(), '![Lighthouse](' + path + ' "width=270")Night watch.');
  await click('Markdown', article);
  await source.fill(resized);
  await save();
  const restored = store.copy(store.backup(item.id, current()));
  await page.goto(route(restored.id));
  await editor.locator('.bm-image button').waitFor();
  await checkSize();
  assert.equal(store.get(restored.id).plan.sections[0].text, resized);
  await page.setViewportSize({ width: 1024, height: 640 });
  await click('Toggle light or dark mode', page.locator('header.studio-top'));
  await click('Settings', page.locator('header.studio-top'));
  await page.getByLabel('Interface language').selectOption('zh-Hant');
  await click('完成', dialog);
  await photo.click();
  await page.getByRole('dialog', { name: '圖片設定' }).waitFor();
  await click('重設大小', dialog);
  await click('靠右對齊', dialog);
  assert.ok(
    await dialog.locator('.bm-image-sample').evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
  );
  await shot('bible-image-zh');
  await click('儲存', dialog);
  await photo.waitFor();
  assert.ok(await article.evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
  console.log('Game Bible clipboard, image layout, undo, local files, restore and language passed');
});
