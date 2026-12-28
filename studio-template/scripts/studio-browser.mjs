import { createServer, preview } from 'vite';
import { chromium } from 'playwright';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { demoPreviews } from '../demo/previews.mjs';
import { studioPlugin } from '../projects/server.mjs';
import { codex } from '../projects/codex.mjs';
import { libraryPlugin } from '../library/server.mjs';
import assert from 'node:assert/strict';

export async function pickChatAgent(page, agent, model = 'default') {
  const chat = page.locator('.sf-chat'),
    picker = chat.locator('.ct-picker');
  await chat.getByRole('button', { name: 'Chat model', exact: true }).click();
  await picker.getByRole('button', { name: 'All models', exact: true }).click();
  await picker
    .locator('[data-agent="' + agent + '"]' + (agent === 'local' ? '' : '[data-model="' + model + '"]'))
    .click();
}
export async function pickMode(page, mode) {
  const chat = page.locator('.sf-chat');
  await chat.getByRole('button', { name: 'Approval mode', exact: true }).click();
  await chat.getByRole('button', { name: mode, exact: true }).click();
}
export async function setChatScope(page, scope) {
  const chat = page.locator('.sf-chat');
  await chat.getByRole('button', { name: 'Review message', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'This message' });
  await dialog.getByLabel('Context scope', { exact: true }).selectOption(scope);
  await dialog.getByRole('button', { name: 'Done', exact: true }).click();
}

// Offline browser fixtures never query an actual external model list.
const absent = { available: () => false };
export async function fixture(run, options = {}, { development = false, detached = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'studio-ui-'));
  const shots = resolve('../.studio/checks');
  mkdirSync(shots, { recursive: true });
  let server, browser;
  async function start() {
    if (server) await server.close();
    const config = {
      configFile: false,
      envDir: false,
      plugins: [
        libraryPlugin(),
        demoPreviews(),
        studioPlugin({
          storageRoot: root,
          // Never contact signed-in accounts when an offline fixture opens Chat.
          agent: { ...codex, usage: undefined },
          deepSeekKey: '',
          deepSeekRequest: async () => {
            throw Error('Unmocked DeepSeek request');
          },
          ...options,
          agents: { claude: absent, agy: absent, ...options.agents },
        }),
      ],
    };
    const local = { host: '127.0.0.1', port: 0, cors: false };
    if (development) {
      // Exercise React's development lifecycle with the same disposable
      // storage and offline providers. Never load a personal Studio service.
      const { default: react } = await import('@vitejs/plugin-react');
      const { default: css } = await import('@tailwindcss/vite');
      server = await createServer({
        ...config,
        plugins: [react(), css(), ...config.plugins],
        cacheDir: join(root, 'vite-cache'),
        optimizeDeps: { include: ['fflate'] },
        server: { ...local, hmr: false },
      });
      // Vite 6 interprets dev port 0 as 5173. Never present a disposable
      // test project or simulated provider at the user's usual Studio URL.
      await server.listen(30000 + process.pid % 14000);
    } else server = await preview({ ...config, preview: local });
    return server.resolvedUrls.local[0];
  }
  try {
    const url = await start(),
      contextErrors = [];
    // Context-wide interception stalls local fonts in Chromium's about:blank
    // popup. As in check-studio-ux, keep its traffic offline with a dead proxy.
    browser = await chromium.launch({
      channel: 'chrome',
      ...(detached ? { proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1' } } : {}),
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: 'block',
      acceptDownloads: true,
    });
    context.setDefaultTimeout(6500);
    // Cold Vite transforms can take longer than a UI interaction, especially
    // while .NET is building the desktop package. Keep action timeouts tight.
    if (development) context.setDefaultNavigationTimeout(25000);
    context.on('page', (page) => {
      page.on('pageerror', (err) => contextErrors.push(err.message));
      page.on('console', (msg) => {
        if (/Content Security Policy/i.test(msg.text())) contextErrors.push(msg.text().slice(0, 100));
      });
    });
    if (detached) context.on('request', (r) => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== '127.0.0.1')
        contextErrors.push('External request');
    });
    else await context.route('**/*', (route) => {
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
