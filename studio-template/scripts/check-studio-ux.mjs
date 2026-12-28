import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { fixture, pickMode } from './studio-browser.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';

const calls = [];
const hold = Promise.withResolvers();
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'test', images: true }),
  async run(input, { emit }) {
    calls.push(input);
    emit('turn', 'Reviewing the pier');
    await hold.promise;
    return {
      decision: 'answer',
      reply: '**Boarding signal**\n\nRaise the amber lantern when the ferry is ready.',
      checks: [],
      ...(input.context.project ? { operations: null } : { nextX: null }),
    };
  },
};
const byName = (node, name) => node.getByRole('button', { name, exact: true });
const click = (node, name) => byName(node, name).click();
const editor = (node) => node.locator('.sf-chat').getByLabel('Chat message', { exact: true });
const photo = readFileSync(new URL('../public/harbour-target.png', import.meta.url));
const file = 'Keep the lantern in frame 3.';
const note = 'Should the lantern glow before the ferry arrives?';
const screens = resolve('../.studio/checks');
const shot = async (page, key) => {
  await page.evaluate(() =>
    Promise.race([document.fonts.ready.then(() => true), new Promise((ok) => setTimeout(ok, 1600))]),
  );
  await page.waitForTimeout(260);
  await page.screenshot({ path: join(screens, key + '.png'), timeout: 6000 });
};
const fit = async (page) => {
  const failures = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.ct-window,.ch-bar,.chat-input,.ct-heading,dialog[open],.dr-entry,.studio-top,.ch-rail,.sc-bindings,.cmd-row,.sf-guard,.sf-guard section,.sf-guard .sf-line',
      ),
    ].flatMap((el) => {
      const r = el.getBoundingClientRect();
      return r.width && (r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
        ? [el.className]
        : [];
    }),
  );
  assert.deepEqual(failures, []);
};
await fixture(
  async ({ root, url }) => {
    const store = createStore(root);
    const plan = emptyPlan('Lantern Harbour');
    const focus = {
      id: randomUUID(),
      title: 'Boarding signal',
      text: 'Players can board the ferry when the amber lantern lights up.',
    };
    const second = { id: randomUUID(), title: 'Ticket booth', text: 'The keeper collects one ticket.' };
    plan.sections = [second, focus];
    const item = store.make(plan);
    const other = store.create('Winter Garden');
    const address = url + '?project=' + item.id;
    const selected = address + '&view=bible&tab=bible&section=' + focus.id;
    const profile = join(root, 'chrome-fixture');
    let browser, page;
    const errors = [];
    async function start(location) {
      browser = await chromium.launchPersistentContext(profile, {
        channel: 'chrome',
        headless: true,
        // Chromium stalls about:blank font requests when Playwright intercepts
        // the whole context. Block external traffic at the proxy instead.
        proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1' },
        viewport: { width: 1380, height: 860 },
        serviceWorkers: 'block',
      });
      browser.setDefaultTimeout(10500);
      browser.setDefaultNavigationTimeout(28000);
      browser.on('request', (r) => {
        if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== '127.0.0.1')
          errors.push('Unexpected remote request');
      });
      browser.on('page', (p) => {
        p.on('pageerror', (e) => errors.push(e.message));
        p.on('console', (m) => {
          if (m.text().includes('conditional-use-of-use')) errors.push(m.text());
        });
      });
      page = await browser.newPage();
      await page.goto(location);
      await page.locator('header.studio-top').waitFor();
    }
    const openChat = async (target = page) => {
      await target.locator('#studio-chat-toggle').click({ modifiers: ['Shift'] });
      await editor(target).waitFor();
    };
    const restored = async (target = page) => {
      await target.locator('.dr-note').waitFor();
      assert.equal(await editor(target).innerText(), note);
      await byName(target, 'Remove attachment · timing.md').waitFor();
      await byName(target, 'Remove attachment · glow.png').waitFor();
    };
    try {
      await start(selected);
      await openChat();
      await page.locator('[data-chat-scope]').getByText(focus.title).waitFor();
      await editor(page).fill(note);
      await page
        .locator('.sf-chat')
        .getByLabel('Chat files', { exact: true })
        .setInputFiles([
          { name: 'timing.md', mimeType: 'text/markdown', buffer: Buffer.from(file) },
          { name: 'glow.png', mimeType: 'image/png', buffer: photo },
        ]);
      await byName(page, 'Remove attachment · glow.png').waitFor();
      await pickMode(page, 'Auto');
      const revision = store.get(item.id).revision;
      assert.equal(revision, item.revision);
      assert.equal(calls.length, 0);
      await browser.close();
      await start(address);
      await page.locator('header.studio-top .bible-main[aria-pressed=true]').waitFor();
      await openChat();
      await restored();
      await page.locator('[data-chat-scope]').getByText(focus.title).waitFor();
      assert.equal(await byName(page, 'Run Auto').count(), 0);
      await fit(page);
      await shot(page, 'studio-recovered-draft');
      console.log(
        'Restored the saved view, selection, private text, image and Markdown after quitting Chrome.',
      );
      // Real popup, same editor, same unsent files, and a working native popover.
      const win = page.waitForEvent('popup');
      await click(page, 'Open Chat in a separate window');
      const child = await win;
      // The divider belongs to the popup's document, which can be larger
      // than Studio and can cross the compact sidebar breakpoint separately.
      await child.setViewportSize({ width: 1600, height: 790 });
      const grip = child.getByRole('separator', { name: 'Resize chat history' });
      const rail = child.locator('.ch-rail');
      await grip.waitFor();
      await child.waitForFunction(() => document.querySelector('.ch-rail')?.clientWidth >= 290);
      const box = await grip.boundingBox();
      await child.mouse.move(box.x + 3, box.y + 40);
      await child.mouse.down();
      await child.mouse.move(box.x + 433, box.y + 40, {steps:5});
      await child.mouse.up();
      const railWidth = (width) => child.waitForFunction(
        (expected) => document.querySelector('.ch-rail')?.offsetWidth === expected, width,
      );
      await railWidth(724);
      await child.setViewportSize({ width: 850, height: 790 });
      await railWidth(467);
      await fit(child);
      await child.setViewportSize({ width: 740, height: 790 });
      await rail.waitFor({state:'hidden'});
      await restored(child);
      assert.equal(await page.locator('.sf-chat').count(), 0);
      assert.equal(await page.locator('[data-workspace-view]').evaluate((el) => el.inert), false);
      await click(child, 'Chat model');
      const popup = child.getByRole('dialog', { name: 'Choose chat model' });
      await popup.waitFor();
      const bounds = await popup.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 741);
      await child.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
      await editor(child).click();
      await editor(child).press('End');
      await child.keyboard.type(' Check timing.');
      assert.match(await editor(child).innerText(), /Check timing\./);
      await pickMode(child, 'Ask');
      await click(child, 'Send question');
      await byName(child, 'Stop').waitFor();
      hold.resolve();
      await child.locator('.chat-turn[data-status=answered]').waitFor();
      await editor(child).fill('Use the same cue when audio is muted.');
      await fit(child);
      await shot(child, 'studio-chat-window');
      assert.ok(
        await child.evaluate(() =>
          [...document.fonts].some((f) => f.family === 'Inter Variable' && f.status === 'loaded'),
        ),
      );
      assert.equal(calls.length, 1);
      assert.equal(calls[0].documents[0].text, file);
      await child.close();
      await editor(page).waitFor();
      assert.equal(await editor(page).innerText(), 'Use the same cue when audio is muted.');
      assert.equal(await page.locator('.ct-files [aria-label^="Remove attachment"]').count(), 0);
      await page.locator('.chat-turn[data-status=answered]').waitFor();
      assert.equal(calls.length, 1);
      console.log('Detached Chat typed, changed mode, sent once with media, and returned on close.');
      await page.goto(url + '?project=' + other.id);
      await openChat();
      assert.equal(await editor(page).textContent(), '');
      await click(page, 'Local drafts');
      await page.getByText('No local drafts', { exact: true }).waitFor();
      await page.goto(address);
      await openChat();
      await page.locator('.dr-note').waitFor();
      await click(page, 'Local drafts');
      await click(page, 'Clear drafts');
      await click(page, 'Confirm clear drafts');
      await page.getByText('No local drafts', { exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await page.reload();
      await openChat();
      assert.equal(await editor(page).textContent(), '');
      assert.equal(await page.locator('[aria-label^="Remove attachment"]').count(), 0);
      assert.equal(store.get(item.id).revision, revision);
      assert.equal(calls.length, 1);
      await pickMode(page, 'Ask');
      // Stop the POST before the service accepts it. A retry must remain a
      // human choice and recovery must include the original attachment.
      await page.route('**/agent/tasks', (r) => r.abort('failed'), { times: 1 });
      await editor(page).fill('Try another light signal.');
      await page
        .locator('.sf-chat')
        .getByLabel('Chat files', { exact: true })
        .setInputFiles({
          name: 'timing.md',
          mimeType: 'text/markdown',
          buffer: Buffer.from(file),
        });
      await byName(page, 'Remove attachment · timing.md').waitFor();
      await click(page, 'Send question');
      await page
        .locator('.sf-chat')
        .getByText(/Studio is offline/)
        .waitFor();
      await page.reload();
      await openChat();
      await page.locator('.dr-note').waitFor();
      assert.equal(await editor(page).innerText(), 'Try another light signal.');
      await byName(page, 'Remove attachment · timing.md').waitFor();
      const concurrent = await browser.newPage();
      await concurrent.goto(address);
      await openChat(concurrent);
      await concurrent.locator('.dr-note').waitFor();
      await editor(page).fill('Keep the amber glow and ring the bell.');
      await click(page, 'Local drafts');
      await page.locator('.dr-entry').filter({ hasText: 'amber glow' }).waitFor();
      await keyEscape(page);
      await editor(concurrent).fill('Raise a red flag when the boat arrives.');
      await concurrent
        .locator('.dr-note')
        .getByText(/Another window/)
        .waitFor();
      await click(concurrent, 'Local drafts');
      const earlier = concurrent.locator('.dr-entry').filter({ hasText: 'amber glow' });
      await earlier.waitFor();
      await concurrent.locator('.dr-entry').filter({ hasText: 'red flag' }).waitFor();
      await click(earlier, 'Preview draft');
      await click(earlier, 'Preview · timing.md');
      await concurrent.getByRole('dialog', { name: 'timing.md', exact: true }).getByText(file).waitFor();
      await keyEscape(concurrent);
      await shot(concurrent, 'studio-drafts');
      await click(concurrent, 'Clear drafts');
      await click(concurrent, 'Confirm clear drafts');
      await concurrent.getByText('No local drafts', { exact: true }).waitFor();
      await page.waitForFunction(
        () => document.querySelector('.ct-draft [role=textbox]')?.textContent === '',
      );
      await concurrent.close();
      assert.equal(await page.locator('[aria-label^="Remove attachment"]').count(), 0);
      const unavailable = await browser.newPage();
      await unavailable.addInitScript(() =>
        Object.defineProperty(window, 'indexedDB', {
          get: () => {
            throw Error('Storage unavailable');
          },
        }),
      );
      await unavailable.goto(address);
      await openChat(unavailable);
      await unavailable.getByText(/Draft storage unavailable/).waitFor();
      await editor(unavailable).fill('Still editable in this session.');
      assert.equal(await editor(unavailable).innerText(), 'Still editable in this session.');
      await unavailable.close();
      const missingChat = await browser.newPage();
      const chatUrl = /\/(?:src\/projects\/Chat\.tsx|assets\/Chat-[^/?]+\.js)(?:\?.*)?$/;
      await missingChat.setViewportSize({ width: 840, height: 640 });
      await missingChat.route(chatUrl, (route) => route.abort('failed'));
      await missingChat.goto(selected);
      await missingChat.locator('#studio-chat-toggle').click();
      const recovery = missingChat.locator('.sf-guard');
      await recovery.getByText('Chat could not open').waitFor();
      await fit(missingChat);
      await click(recovery, 'Close chat');
      await recovery.waitFor({ state: 'hidden' });
      await missingChat.locator('article[data-bible]').waitFor();
      await missingChat.close();
      // With a workspace module offline, the other surface and its unsent
      // message remain available. A deliberate reload can recover the view.
      await click(page, 'Restore chat to side');
      await editor(page).fill('Keep this while the asset library is offline.');
      const moduleUrl = /\/(?:src\/projects\/AssetLibrary\.tsx|assets\/AssetLibrary-[^/?]+\.js)(?:\?.*)?$/;
      // A production module can be requested as a preload and then imported.
      // Keep the simulated outage in force for both requests.
      await page.route(moduleUrl, (route) => route.abort('failed'));
      await click(page.locator('.studio-top nav'), 'Assets');
      await page.locator('.sf-guard').getByText('This view could not open', { exact: true }).waitFor();
      assert.equal(await page.locator('.studio-top').count(), 1);
      await click(page.locator('.studio-top nav'), 'Game Bible');
      await page.locator('.sf-guard').waitFor({ state: 'hidden' });
      await page.locator('[data-chat-scope]').getByText(focus.title).waitFor();
      assert.equal(await editor(page).innerText(), 'Keep this while the asset library is offline.');
      await click(page.locator('.studio-top nav'), 'Assets');
      await page.unroute(moduleUrl);
      await click(page, 'Save and reopen');
      await page.locator('.as-root').waitFor();
      assert.equal(store.get(item.id).revision, revision);
      console.log(
        'A missing workspace bundle left navigation, Chat and unsent text usable. Save and reopen recovered it.',
      );
      assert.equal(calls.length, 1);
      assert.deepEqual(errors, []);
      console.log(
        'Private drafts, clearing, project isolation, interrupted send, two-window conflict and unavailable storage passed.',
      );
      async function keyEscape(p) {
        await p.keyboard.press('Escape');
      }
    } catch (e) {
      console.error(errors, e);
      for (const [n, p] of (browser?.pages() ?? []).entries())
        if (!p.isClosed())
          await p
            .screenshot({ path: join(screens, 'ux-error-' + n + '.png'), timeout: 5000 })
            .catch(() => {});
      throw e;
    } finally {
      hold.resolve();
      await browser?.close();
    }
  },
  { agent },
  { development: process.argv.includes('--dev') },
);
