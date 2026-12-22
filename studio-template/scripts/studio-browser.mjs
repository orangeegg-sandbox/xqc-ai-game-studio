import { preview } from 'vite';
import { chromium } from 'playwright';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { demoPreviews } from '../demo/previews.mjs';
import { studioPlugin } from '../projects/server.mjs';
import { libraryPlugin } from '../library/server.mjs';
import assert from 'node:assert/strict';

export async function fixture(run, options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'studio-ui-'));
  const shots = resolve('../.studio/checks');
  mkdirSync(shots, { recursive: true });
  let server, browser;
  async function start() {
    if (server) await server.close();
    server = await preview({
      configFile: false,
      preview: { host: '127.0.0.1', port: 0, cors: false },
      plugins: [libraryPlugin(), demoPreviews(), studioPlugin({ storageRoot: root, ...options })],
    });
    return server.resolvedUrls.local[0];
  }
  try {
    const url = await start(),
      contextErrors = [];
    browser = await chromium.launch({ channel: 'chrome' });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: 'block',
      acceptDownloads: true,
    });
    context.setDefaultTimeout(6500);
    context.on('page', (page) => {
      page.on('pageerror', (err) => contextErrors.push(err.message));
      page.on('console', (msg) => {
        if (/Content Security Policy/i.test(msg.text())) contextErrors.push(msg.text().slice(0, 100));
      });
    });
    await context.route('**/*', (route) => {
      if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
      contextErrors.push('External request');
      return route.abort();
    });
    const page = await context.newPage();
    const button = (name, node = page) => node.getByRole('button', { name, exact: true });
    const click = (name, node) => button(name, node).click();
    const save = async () => {
      await page.locator('.sf-save').filter({ hasText: 'Saved' }).waitFor();
    };
    const shot = async (key) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(380);
      await page.screenshot({ path: join(shots, key + '.png') });
    };
    await page.goto(url);
    await run({ root, url, page, context, button, click, save, shot, start });
    assert.deepEqual(contextErrors, []);
  } catch (err) {
    if (browser?.isConnected()) {
      const page = browser.contexts()[0]?.pages()[0];
      if (page) await page.screenshot({ path: join(shots, 'failed.png') }).catch(() => {});
    }
    throw err;
  } finally {
    await browser?.close();
    if (server) await server.close();
    rmSync(root, { recursive: true, force: true });
  }
}
