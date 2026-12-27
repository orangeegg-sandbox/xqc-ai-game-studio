import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture, pickChatAgent } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';

// Exercise a production host bundle with the same environment inherited
// by the guest build under Studio.cmd and npm run dev.
process.env.NODE_ENV ??= 'development';
const calls = [];
let pictures = 0;
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ images: true, version: 'Simulated' }),
  async artwork() {
    pictures++;
    return readFileSync('public/teahouse-study.png');
  },
  async run(input) {
    calls.push(input);
    return {
      decision: 'project',
      reply: 'Set the first playtest goal.',
      checks: [],
      operations: [
        { tool: 'editOverview', field: 'core', append: false, value: 'Cross before the tide turns.' },
      ],
    };
  },
};
const announced = [];
await fixture(
  async ({ page, root, url, click, button, shot, save, context }) => {
    const store = createStore(root);
    const plan = emptyPlan('Lantern Harbour');
    const section = (title, text) => ({ id: randomUUID(), title, text });
    plan.sections = [
      section('Arriving at the pier', 'Find the last ferry.'),
      section('Lantern signals', 'Light the way to the bridge.'),
    ];
    plan.scenes = [
      {
        id: randomUUID(),
        title: 'North Pier',
        action: 'Raise the lantern.',
        kind: 'story',
        intent: 'Find the ferry',
        outcome: 'Cross the bay',
        grants: '',
        x: 0,
        y: 0,
        image: null,
      },
    ];
    plan.start = plan.scenes[0].id;
    const item = store.make(plan);
    const read = () => store.get(item.id).plan;
    const guest = await context.newPage();
    const failures = [];
    guest.on('response', (r) => {
      const path = new URL(r.url()).pathname;
      if (r.status() >= 400 && ![401, 409].includes(r.status()) && !path.endsWith('/join'))
        failures.push([r.status(), path.replace(/[a-f0-9-]{36}/g, 'id')]);
    });
    const header = (p) => p.locator('header.studio-top');
    const dialog = (p) => p.getByRole('dialog').last();
    const source = (p, i) => p.locator('textarea[data-markdown-source="section"]').nth(i);
    const saved = async (p) => p.locator('.sf-save').filter({ hasText: 'Saved' }).waitFor();
    const waitText = (p, i, text) =>
      p.waitForFunction(
        ([index, value]) =>
          document.querySelectorAll('textarea[data-markdown-source="section"]')[index]?.value === value,
        [i, text],
      );
    const hostPath = url + '?project=' + item.id + '&tab=bible&notour=1';
    const screen = async (name, p = guest) => {
      await p.evaluate(() => document.fonts.ready);
      await p.mouse.move(1, 1);
      await p.screenshot({ path: join('../.studio/checks', name + '.png') });
    };
    page.setDefaultTimeout(12000);
    guest.setDefaultTimeout(12000);
    await page.goto(hostPath);
    await page.locator('.ProseMirror').first().waitFor();
    await click('Settings', header(page));
    await shot('settings');
    await click('Collaboration', dialog(page));
    const guestAI = dialog(page).getByRole('switch', { name: 'Guest AI access' });
    assert.equal(await guestAI.isChecked(), false);
    await shot('collaboration-start');
    await click('Host session', dialog(page));
    await page.getByLabel('Invite link', { exact: true }).waitFor({ timeout: 90000 });
    const invite = await page.getByLabel('Invite link', { exact: true }).inputValue();
    assert.equal(new URL(invite).hostname, '127.0.0.1');
    assert.equal(announced.length, 1);
    const getCode = () => announced.at(-1).split(' · ').at(-1);
    assert.ok(!invite.includes(getCode()));
    await click('Show code', dialog(page));
    await page.waitForFunction(
      (code) => document.querySelector('.co-code code')?.innerText === code,
      getCode(),
    );
    await click('Hide code', dialog(page));
    await guest.goto(invite);
    await guest.getByRole('heading', { name: 'Join a workspace' }).waitFor();
    await guest.setViewportSize({ width: 820, height: 610 });
    await screen('collaboration-join');
    await guest.setViewportSize({ width: 365, height: 704 });
    await click('繁體中文', guest);
    await guest.getByRole('heading', { name: '加入工作區' }).waitFor();
    assert.equal(await guest.locator('form').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    await guest.setViewportSize({ width: 820, height: 610 });
    await screen('collaboration-join-zh');
    await click('English', guest);
    await guest.setViewportSize({ width: 1440, height: 900 });
    await guest.getByLabel('Display name').fill('Mira');
    await guest.getByLabel('Access code').fill('not valid');
    await click('Join Studio', guest);
    await guest.getByText('Incorrect access code.').waitFor();
    await guest.getByLabel('Access code').fill(getCode());
    await click('Join Studio', guest);
    await header(guest).waitFor();
    assert.equal(await button('My projects', guest).count(), 0);
    assert.ok(!(await guest.evaluate(() => document.cookie.includes('studio_guest'))));
    await click('Settings', header(guest));
    const [credits] = await Promise.all([
      guest.waitForEvent('popup'),
      dialog(guest).getByRole('link', { name: 'Credits and licences' }).click(),
    ]);
    await credits.getByRole('heading', { name: 'Credits and licences', exact: true }).waitFor();
    for (const file of ['third-party-licenses.txt', 'editor-licenses.txt']) {
      const response = await credits.request.get(new URL('/' + file, invite).href);
      assert.equal(await response.text(), readFileSync('public/' + file, 'utf8'));
    }
    await credits.close();
    await click('Close', dialog(guest));
    for (const surface of [page, guest]) {
      for (const width of [1024, 1280, 1366, 1440]) {
        await surface.setViewportSize({ width, height: 900 });
        assert.ok(
          await header(surface)
            .locator('nav')
            .evaluate(
              (el) =>
                el.clientWidth >= el.scrollWidth - 1 &&
                el.parentElement.clientWidth >= el.parentElement.scrollWidth - 1,
            ),
          'Shared tabs clipped at ' + width,
        );
      }
    }
    await click('Game Bible', header(guest));
    await click('Markdown', guest.locator('[data-bible-pane]').first());
    await waitText(guest, 0, plan.sections[0].text);
    await dialog(page).getByText('Mira', { exact: true }).first().waitFor();
    await click('Close', dialog(page));
    await click('Markdown', page.locator('[data-bible-pane]').first());
    await source(page, 1).waitFor();
    console.log('Guest joined the shared project.');
    const left = 'Follow the white flags to the ferry.';
    const right = 'An amber light means the bridge is open.';
    await Promise.all([source(page, 0).fill(left), source(guest, 1).fill(right)]);
    await Promise.all([waitText(page, 1, right), waitText(guest, 0, left)]);
    assert.deepEqual(
      read().sections.map((s) => s.text),
      [left, right],
    );
    await guest.locator('body').click({ position: { x: 3, y: 2 } });
    await guest.keyboard.press('Control+z');
    await waitText(page, 1, plan.sections[1].text);
    assert.equal(read().sections[0].text, left);
    await guest.keyboard.press('Control+y');
    await waitText(page, 1, right);
    await guest.reload();
    await header(guest).waitFor();
    if (!(await source(guest, 0).isVisible()))
      await click('Markdown', guest.locator('[data-bible-pane]').first());
    await waitText(guest, 0, left);
    console.log('Independent edits, remote refresh, undo and redo passed.');

    // Withhold the guest save until the competing host save has committed.
    const key = '**/projects/' + item.id;
    let send;
    const gate = new Promise((resolve) => {
      send = resolve;
    });
    await guest.route(key, async (route) => {
      if (route.request().method() === 'POST') await gate;
      await route.continue();
    });
    const attempted = guest.waitForRequest(
      (req) => req.method() === 'POST' && req.url().endsWith('/' + item.id),
    );
    await source(guest, 0).fill('Board the ferry at dawn.');
    await attempted;
    await source(page, 0).fill('Board the ferry at sunset.');
    await save();
    send();
    const review = guest.getByRole('dialog', { name: 'Review simultaneous changes' });
    await review.waitFor();
    await guest.unroute(key);
    await screen('collaboration-conflict');
    assert.equal(read().sections[0].text, 'Board the ferry at sunset.');
    await review.getByLabel('My draft').check();
    await click('Apply choices', review);
    await waitText(page, 0, 'Board the ferry at dawn.');
    await saved(guest);
    await guest.locator('body').click({ position: { x: 3, y: 2 } });
    await guest.keyboard.press('Control+z');
    await waitText(page, 0, 'Board the ferry at sunset.');
    await guest.keyboard.press('Control+y');
    await waitText(page, 0, 'Board the ferry at dawn.');
    console.log('Same section conflict and resolution undo preserved both versions.');

    // A separate local writer changes the order while the guest edits the
    // second section. The edit must still belong to the original section ID.
    const headers = { 'X-Studio-Client': 'local', Origin: new URL(url).origin };
    const api = url + 'api/studio/';
    headers['X-Studio-Session'] = (await (await page.request.get(api + 'session', { headers })).json()).token;
    const target = api + 'projects/' + item.id;
    const before = store.get(item.id);
    const moving = 'Wait for two flashes before crossing.';
    const waiting = guest.waitForRequest(
      (req) => req.method() === 'POST' && req.url().endsWith('/' + item.id),
    );
    let release;
    const editing = new Promise((resolve) => {
      release = resolve;
    });
    await guest.route(key, async (route) => {
      if (route.request().method() === 'POST') await editing;
      await route.continue();
    });
    await source(guest, 1).fill(moving);
    await waiting;
    const move = async (item) =>
      page.request.post(target, {
        headers,
        data: {
          revision: item.revision,
          plan: { ...item.plan, sections: [...item.plan.sections].reverse() },
        },
      });
    assert.equal((await move(before)).status(), 200);
    release();
    await waitText(page, 0, moving);
    await guest.unroute(key);
    assert.equal(read().sections[0].id, plan.sections[1].id);
    assert.equal((await move(store.get(item.id))).status(), 200);
    await waitText(guest, 1, moving);
    await waitText(page, 1, moving);
    console.log('Concurrent section reorder kept edits attached to their original IDs.');

    await click('Canvas', header(guest).locator('nav'));
    await click('Idea Card', guest.locator('.ca-empty'));
    await guest.getByLabel('Card name', { exact: true }).fill('Check the ferry schedule');
    await saved(guest);
    await click('Canvas', header(page).locator('nav'));
    const hostCard = page.getByLabel('Card name', { exact: true });
    await hostCard.waitFor();
    await page.waitForFunction(
      () => document.querySelector('[aria-label="Card name"]')?.value === 'Check the ferry schedule',
    );
    await hostCard.fill('Check the last ferry');
    await save();
    await guest.waitForFunction(
      () => document.querySelector('[aria-label="Card name"]')?.value === 'Check the last ferry',
    );
    await click('Game Bible', header(page));
    console.log('Canvas card edits reached both workspaces.');

    await click('Assets', header(guest).locator('nav'));
    await click('New asset', guest.locator('.as-root header'));
    await click('Image', dialog(guest));
    await dialog(guest).getByLabel('Asset name').fill('Signal reference');
    await dialog(guest).getByLabel('Design brief').fill('A coastal warning light.');
    await click('Create asset', dialog(guest));
    await guest.getByLabel('Candidate file').setInputFiles('public/harbour-target.png');
    await button('Select for export', guest).waitFor();
    await saved(guest);
    assert.ok(read().assets[0].versions[0].blob);
    await click('Prompt & handoff', guest);
    await dialog(guest).getByText('The host allows Local planner only.').waitFor();
    assert.equal(await button('Generate with Codex', dialog(guest)).count(), 0);
    await click('Close', dialog(guest));
    await click('Studio chat', header(guest));
    const chat = guest.locator('.sf-chat');
    await chat.getByText('Local planner only').waitFor();
    await chat.getByLabel('Chat message', { exact: true }).fill('Summarize the current project.');
    await click('Send plan', chat);
    await chat.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(calls.length, 0);
    await click('Participants', header(page));
    await guestAI.click();
    await button('Chat model', chat).waitFor();
    await dialog(page).getByRole('switch', { name: 'Guest AI access', checked: true }).waitFor();
    await pickChatAgent(guest, 'codex');
    await click('Close', dialog(page));
    await click('Close chat', chat);
    await click('Prompt & handoff', guest);
    await dialog(guest).getByLabel('Provider', { exact: true }).selectOption('codex');
    assert.equal(pictures, 0);
    await click('Generate with Codex', dialog(guest));
    await guest.getByLabel('Candidate version').locator('option').nth(1).waitFor({ state: 'attached' });
    await saved(guest);
    assert.equal(read().assets[0].versions.length, 2);
    assert.equal(read().assets[0].selected, null);
    assert.equal(pictures, 1);
    console.log('Guest uploaded an image to the host asset library.');

    await click('Studio chat', header(guest));
    await chat.getByText('Shared chat', { exact: true }).waitFor();
    await click('Project access', chat);
    await click('Edit project', chat.locator('.ct-access-options'));
    await chat.getByLabel('Chat message', { exact: true }).fill('Set the first playtest goal.');
    await click('Send plan', chat);
    await button('Approve plan', chat).waitFor();
    await click('Maximize chat', chat);
    await button('Restore chat to side', chat).waitFor();
    assert.equal(await guest.locator('.ch-rail').count(), 0);
    assert.equal(await button('Chat history', chat).count(), 0);
    assert.equal(calls.length, 1);
    assert.equal(read().core, '');
    await click('Approve plan', chat);
    await chat.locator('.chat-turn[data-status=updated]').waitFor();
    await click('Restore chat to side', chat);
    assert.equal(read().core, 'Cross before the tide turns.');
    await click('Studio chat', header(page));
    const hostChat = page.locator('.sf-chat');
    await click('Shared chat', hostChat);
    await hostChat.locator('.chat-turn[data-status=updated]').waitFor();
    await click('Close chat', hostChat);
    await click('Participants', header(page));
    await guestAI.click();
    await chat.getByText('Local planner only').waitFor();
    await dialog(page).getByRole('switch', { name: 'Guest AI access', checked: false }).waitFor();
    await click('Close', dialog(page));
    await click('Close chat', chat);
    console.log('Shared simulated AI request and approval passed.');

    await click('Preview', header(guest));
    const popup = guest.waitForEvent('popup');
    await click('Play story preview', dialog(guest));
    const player = await popup;
    await player.locator('html[data-scene]').waitFor();
    assert.equal(await player.locator('#title').innerText(), 'North Pier');
    assert.equal(await player.evaluate(() => self.origin), 'null');
    await player.close();
    await click('Close', dialog(guest));
    console.log('Sandboxed Three.js story ran in the guest browser.');

    // Revoking the grant leaves the shared editor and offline proposals usable.
    await click('Game UI', header(page).locator('nav'));
    await click('New screen', page.locator('[data-project-screens]'));
    await dialog(page).getByLabel('Screen name', { exact: true }).fill('Boarding pass');
    await click('Create screen', dialog(page));
    await save();
    await click('Game UI', header(guest).locator('nav'));
    await click('Start layout', guest.locator('.screen-design'));
    await click('Studio chat', header(guest));
    await chat.getByText('Local planner only').waitFor();
    await click('Project access', chat);
    await click('Edit project', chat.locator('.ct-access-options'));
    await chat.getByLabel('Chat message', { exact: true }).fill('Add button "Show ticket"');
    await click('Send plan', chat);
    await click('Approve plan', chat);
    await click('Close chat', chat);
    await page.locator('.sl-layers').getByText('Show ticket', { exact: true }).waitFor();
    await click('Show ticket', page.locator('.sl-layers'));
    await page.getByLabel('Display text', { exact: true }).fill('Present ticket');
    await save();
    await click('Show ticket', guest.locator('.sl-layers'));
    await guest.waitForFunction(
      () => document.querySelector('.sl-inspector textarea')?.value === 'Present ticket',
    );
    assert.equal(calls.length, 1);
    assert.equal(pictures, 1);
    console.log('Guest used the offline planner after revocation and edited the same screen as the host.');

    await click('Participants', header(guest));
    assert.equal(await button('Show code', guest).count(), 0);
    await click('Close', dialog(guest));
    await click('Toggle light or dark mode', header(page));
    await click('Participants', header(page));
    await dialog(page).locator('summary').click();
    assert.equal(await dialog(page).getByText('Used Local planner', { exact: true }).count(), 2);
    assert.equal(await dialog(page).getByText('Sent an AI request', { exact: true }).count(), 1);
    await dialog(page).getByText('Edited a screen layout', { exact: false }).first().waitFor();
    await shot('collaboration-host');
    await click('Close', dialog(page));
    await click('Settings', header(page));
    await dialog(page).getByLabel('Interface language').selectOption('zh-Hant');
    await click('協作', dialog(page));
    await dialog(page).locator('summary').click();
    await shot('collaboration-host-zh');
    await page.setViewportSize({ width: 414, height: 720 });
    await dialog(page).waitFor();
    assert.ok(
      await dialog(page)
        .locator('.sf-dialog-body')
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await click('關閉', dialog(page));
    await click('設定', header(page));
    await dialog(page).getByLabel('介面語言').selectOption('en');
    await click('Collaboration', dialog(page));
    await click('Disconnect · Mira', dialog(page));
    await click('Disconnect', dialog(page));
    await guest.getByRole('heading', { name: 'Join a workspace' }).waitFor();
    assert.equal(announced.length, 2);
    await guest.getByLabel('Display name').fill('Mira');
    await guest.getByLabel('Access code').fill(getCode());
    await click('Join Studio', guest);
    await header(guest).waitFor();
    await click('Participants', header(guest));
    await click('Leave session', dialog(guest));
    await click('Leave now', dialog(guest));
    await guest.getByRole('heading', { name: 'Join a workspace' }).waitFor();
    await dialog(page)
      .getByRole('region', { name: 'Participants' })
      .getByText('Mira')
      .waitFor({ state: 'hidden' });
    await click('End session', dialog(page));
    await click('End now', dialog(page));
    await button('Host session', page).waitFor();
    assert.equal(await guestAI.isChecked(), false);
    await page.goto(hostPath);
    await page.locator('article[data-bible]').first().waitFor();
    assert.equal(read().sections[0].text, 'Board the ferry at dawn.');
    assert.equal(read().core, 'Cross before the tide turns.');
    assert.equal(read().boards[0].cards[0].title, 'Check the last ferry');
    assert.equal(pictures, 1);
    assert.equal(calls.length, 1);
    assert.deepEqual(failures, []);
    console.log('Participant revocation, session shutdown and reopen passed.');
  },
  {
    agent,
    collaboration: {
      announce: (text) => announced.push(text),
      tunnel: () => {
        throw Error('No external services');
      },
    },
  },
);
