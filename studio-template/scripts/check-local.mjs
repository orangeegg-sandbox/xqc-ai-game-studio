import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

async function checkPlainPaste(editor) {
  await editor.click();
  const result = await editor.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'Local scene notes');
    clipboardData.setData('text/html', '<b>Formatted alternative</b>');
    const paste = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
    const drop = new DragEvent('drop', { dataTransfer: clipboardData, bubbles: true, cancelable: true });
    return [el.dispatchEvent(paste), el.dispatchEvent(drop), el.textContent];
  });
  assert.deepEqual(result, [false, false, 'Local scene notes']);
}

async function checkCredits(page, origin) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Studio settings' });
  const [credits] = await Promise.all([
    page.waitForEvent('popup'),
    settings.getByRole('link', { name: 'Credits and licences' }).click(),
  ]);
  await credits.getByRole('heading', { name: 'Credits and licences' }).waitFor();
  assert.equal(credits.url(), origin + '/?credits=1');
  assert.equal(await credits.evaluate(() => window.opener), null);
  const nav = credits.getByRole('navigation', { name: 'On this page' });
  await nav.getByRole('link', { name: 'MIT licence' }).click();
  assert.equal(new URL(credits.url()).hash, '#mit');
  const normalise = (s) => s.replaceAll('\r\n', '\n').trim();
  const read = (file) => normalise(readFileSync(new URL(file, import.meta.url), 'utf8'));
  assert.equal(normalise(await credits.locator('#mit pre').innerText()), read('../../LICENSE'));
  const links = await credits.locator('a[target="_blank"]').evaluateAll((items) =>
    items.map((a) => ({ href: a.href, safe: a.relList.contains('noopener') && a.relList.contains('noreferrer') })),
  );
  assert.ok(links.every((link) => link.safe));
  const repository = 'https://github.com/orangeegg-sandbox/xqc-ai-game-studio';
  assert.equal(await credits.locator('header a[target="_blank"]').getAttribute('href'), repository);
  assert.ok(links.some((link) => link.href === repository + '/blob/main/studio-template/package-lock.json'));
  assert.ok(links.some((link) => link.href === origin + '/?credits=1#mit'));
  for (const file of ['third-party-licenses.txt', 'editor-licenses.txt']) {
    const url = origin + '/' + file;
    assert.ok(links.some((link) => link.href === url));
    const response = await credits.request.get(url, { maxRedirects: 0 });
    assert.equal(response.status(), 200);
    assert.equal(normalise(await response.text()), read('../public/' + file));
  }
  await settings.getByRole('button', { name: 'Dark', exact: true }).click();
  await settings.getByLabel('Interface language').selectOption('zh-Hant');
  await credits.setViewportSize({ width: 360, height: 740 });
  await credits.reload();
  await credits.getByRole('heading', { name: '鳴謝及授權' }).waitFor();
  await credits.locator('html.studio-dark[lang="zh-Hant"] #mit').waitFor();
  assert.ok(await credits.locator('.credits-page').evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert.ok(await credits.locator('nav').evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert.ok(await credits.locator('#mit').evaluate((el) => el.getBoundingClientRect().top < innerHeight));
  await credits.close();
}

// Use a disposable browser. No real clipboard, game project, or AI provider is needed.
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const mode of ['preview', 'dev']) {
    const prod = mode === 'preview';
    const server = prod
      ? await preview({ preview: { port: 0, strictPort: false } })
      : await createServer({ cacheDir: 'node_modules/.vite-check', server: { port: 0, strictPort: false } });
    try {
      if (!prod) await server.listen();
      const { address, port } = server.httpServer.address();
      assert.equal(address, '127.0.0.1');
      const origin = 'http://' + address + ':' + port;
      const page = await browser.newPage({
        viewport: { width: 1600, height: 960 },
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(8500);
      const unexpected = [];
      page.context().on('weberror', (error) => unexpected.push(error.error().message));
      page.context().on('console', (msg) => {
        if (/Content Security Policy/i.test(msg.text())) unexpected.push(msg.text());
      });
      await page.context().route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin === origin && request.method() === 'GET') return route.continue();
        unexpected.push(request.method() + ' ' + url.origin);
        return route.abort();
      });
      const open = async (tab) => {
        const response = await page.goto(origin + '/?notour=1&tab=' + tab);
        assert.equal(response.status(), 200);
        assert.equal(response.headers()['referrer-policy'], 'no-referrer');
        assert.match(response.headers()['content-security-policy'], /frame-ancestors 'none'/);
        assert.equal(response.headers()['access-control-allow-origin'], undefined);
        await page.locator('header').first().waitFor();
      };

      await open('canvas');
      const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
      assert.ok(policy.includes("default-src 'none'"));
      assert.ok(policy.includes("script-src 'self' 'wasm-unsafe-eval';"));
      assert.ok(!policy.includes('https:'));

      await page.getByRole('button', {name:'Library',exact:true}).click();
      const library=page.getByRole('dialog',{name:'Resource library'});
      const search=library.getByLabel('Search resources');
      await search.fill('screen-space-reflections');
      await library.getByRole('heading',{name:'Screen-space reflections',exact:true}).waitFor();
      await search.fill('鏡頭震動');
      await library.getByRole('heading',{name:/Camera shake/}).first().waitFor();
      await library.getByRole('button',{name:/Modern Web Guidance/}).click();
      await search.fill('無障礙');
      await library.getByRole('heading',{name:'Accessibility Coding Guidelines'}).waitFor();
      await library.getByRole('button',{name:'Check for updates'}).click();
      assert.equal(await library.getByRole('button',{name:'Check GitHub'}).count(),3);
      await library.getByLabel('Close library').click();

      await page.getByRole('button', { name: 'Canvas example' }).click();
      const image = page.getByRole('dialog').locator('img');
      await image.evaluate((img) => img.decode());
      assert.equal(await page.locator('iframe').count(), 0);
      await page.getByRole('button', { name: 'Close example' }).click();

      await page.getByRole('button', { name: 'Draft', exact: true }).click();
      await page.getByPlaceholder('Draft a note for local review...').fill('Compare the two scenes.');
      await page.getByLabel('Queue question locally').click();
      await page.getByTitle('Open docked Review Queue beside workspace').click();
      await page.getByText('Review text for manual copy', { exact: true }).click();
      const handoff = page.getByLabel('Review notes for manual copy');
      const text = await handoff.inputValue();
      const notes = JSON.parse(text).notes;
      assert.ok(notes.some((entry) => entry.note === 'Compare the two scenes.'));
      assert.ok(notes.every((entry) => !('attachments' in entry)));
      await page.getByRole('button', { name: 'Close preview', exact: true }).click();
      await page.getByText('Review text for manual copy', { exact: true }).click();
      assert.equal(await handoff.inputValue(), text);

      await open('bible');
      await page.getByText('Edit Document', { exact: true }).click();
      const editor = page.locator('p[contenteditable="true"]').first();
      await checkPlainPaste(editor);
      await page.getByText('Done Editing', { exact: true }).click();
      await page.getByText('Local scene notes', { exact: true }).first().waitFor();
      for (const tab of ['gallery', '3d-inspect', 'ui-hud', 'systems', 'anim-mocap', 'kanban', 'sounds']) {
        await open(tab);
        if (tab === 'systems') await checkPlainPaste(page.locator('[data-seg-idx][contenteditable="true"]').first());
        if (tab === 'anim-mocap') await checkPlainPaste(page.locator('span[contenteditable="true"]').first());
      }
      await checkCredits(page, origin);
      assert.deepEqual(unexpected, []);
      await page.close();
      console.log(mode + ' passed: loopback, offline library and credits, nine tabs, tutorial, queue and paste.');
    } finally {
      await server.close();
    }
  }
} finally {
  await browser.close();
}
