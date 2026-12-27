import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture, pickMode } from './studio-browser.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';

const calls = [];
const hold = Promise.withResolvers();
const first = 'How should we signal that boarding has started?';
const second = 'How long should the bell ring?';
const detailed = 'List the beats for the boarding sequence.';
const beat = (i) => 'Beat ' + i + ' — Keep the gate visible while the light moves across the water.';
const schedule = Array.from({ length: 45 }, (_, i) => beat(i + 1)).join('\n\n');
const answer = [
  '## Make the signal visible from the pier',
  'The **lantern and the button** can change together. The bell adds detail for players with sound on.',
  '',
  '1. Dim the light while the boat approaches.',
  '2. On frame 3, raise the lantern and pulse **Board ferry** once.',
  '3. Leave the button lit until the player boards.',
  '',
  '| Cue | Start | Duration |',
  '| --- | ---: | ---: |',
  '| Lantern | 0 ms | 800 ms |',
  '| Button pulse | 200 ms | 300 ms |',
  '',
  'Try it once on mute. Ask the player what told them it was time to board.',
].join('\n');
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'fixture', images: true }),
  async run(input, { emit }) {
    calls.push(input);
    if (input.prompt === first) {
      emit('turn', 'Reading the boarding sequence');
      await hold.promise;
    }
    return {
      decision: 'answer',
      reply:
        input.prompt === detailed
          ? schedule
          : input.prompt === second
            ? 'Let the bell fade before the **gangway** opens.'
            : answer,
      checks: [],
      ...(input.context.project ? { operations: null } : { nextX: null }),
    };
  },
};

await fixture(
  async ({ root, url, page, click, button, shot }) => {
    page.setDefaultTimeout(10500);
    const store = createStore(root),
      plan = emptyPlan('Lantern Harbour');
    const section = {
      id: randomUUID(),
      title: 'Boarding bell',
      text: 'How can the player know when to board if the sound is muted?',
    };
    plan.sections = [section];
    const item = store.make(plan);
    let catalogueReads = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/agent/history')) catalogueReads++;
    });
    const header = page.locator('header.studio-top'),
      chat = page.locator('.sf-chat'),
      sidebar = page.locator('.ch-rail'),
      frame = page.locator('.ct-window'),
      draft = chat.getByLabel('Chat message', { exact: true }),
      dialog = page.getByRole('dialog').last();
    const size = chat.locator('[data-chat-size]');
    const waitFocus = () => page.locator('.ct-draft :is([role=textbox],textarea):focus').waitFor();
    const within = async (full = true) => {
      await page.waitForFunction(
        (full) => document.querySelector('.ct-window')?.dataset.maximized === String(full),
        full,
      );
      const failures = await frame.evaluate((el, full) => {
        const rect = el.getBoundingClientRect(),
          bad = [];
        if (
          full &&
          (rect.x !== 0 ||
            rect.y !== 0 ||
            Math.abs(rect.width - innerWidth) > 1 ||
            Math.abs(rect.height - innerHeight) > 1)
        )
          bad.push('Not full window ' + JSON.stringify(rect));
        for (const node of [
          el,
          ...el.querySelectorAll(
            '.ch-rail,.ch-rail-list,.ch-bar,.ct-heading,.chat-log,.chat-compose,.chat-input,.chat-bottom,.ct-size,.chat-turn,.ct-answer,.ch-thread,.ct-send',
          ),
        ]) {
          const r = node.getBoundingClientRect();
          if (!r.width) continue;
          if (node.scrollWidth > node.clientWidth + 1 || r.right > innerWidth + 1 || r.x < -1)
            bad.push(node.className + ' ' + node.clientWidth + '/' + node.scrollWidth);
          if (node.matches('.ct-size,.ct-send') && (r.bottom > innerHeight || r.top < 0))
            bad.push('unreachable ' + node.className);
        }
        const search = el.querySelector('.ch-rail .sf-search');
        if (search) {
          const field = search.querySelector('input');
          const start = field.getBoundingClientRect().x + parseFloat(getComputedStyle(field).paddingLeft);
          if (search.clientHeight > 48 || search.querySelector('svg').getBoundingClientRect().right >= start)
            bad.push('Search field does not fit its row');
        }
        return bad;
      }, full);
      assert.deepEqual(failures, []);
      assert.equal(await header.evaluate((el) => el.inert), full);
      assert.equal(
        await page.locator('[data-workspace-view]').evaluate((el) => el.inert),
        full || page.viewportSize().width <= 690,
      );
    };
    await page.goto(
      url + '?project=' + item.id + '&tab=bible&view=bible&section=' + section.id + '&notour=1',
    );
    await click('Studio chat', header);
    await waitFocus();
    await chat.locator('.ct-heading').getByText(section.title).waitFor();
    const grip = await page.getByLabel('Resize Studio chat', { exact: true }).boundingBox();
    await page.mouse.move(grip.x + 1, grip.y + 60);
    await page.mouse.down();
    await page.mouse.move(grip.x - 75, grip.y + 60, { steps: 4 });
    await page.mouse.up();
    const width = (await chat.boundingBox()).width;
    assert.ok(width > 420);
    await click('Maximize chat', chat);
    await within();
    await waitFocus();
    await sidebar.getByText('No chats yet').waitFor();
    await within();
    await shot('chat-panel-welcome');
    await click('Restore chat to side', chat);
    await within(false);
    await waitFocus();
    assert.equal((await chat.boundingBox()).width, width);
    await draft.fill(first);
    const editor = await draft.elementHandle();
    await chat.getByLabel('Chat files', { exact: true }).setInputFiles({
      name: 'boarding.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('Button pulse on frame 3.'),
    });
    await button('Remove attachment · boarding.md', chat).waitFor();
    await click('Maximize chat', chat);
    await waitFocus();
    assert.ok(await editor.evaluate((el) => el.isConnected), 'Toggling Chat recreated the editor.');
    assert.equal(await draft.innerText(), first);
    await button('Remove attachment · boarding.md', chat).waitFor();
    await pickMode(page, 'Ask');
    await click('Send question', chat);
    await button('Stop', chat).waitFor();
    await chat.getByText('Reading the boarding sequence').first().waitFor({ state: 'attached' });
    await click('Restore chat to side', chat);
    await waitFocus();
    await page.keyboard.press('Control+Shift+Enter');
    await within();
    await button('Stop', chat).waitFor();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].documents.length, 1);
    await shot('chat-panel-working');
    hold.resolve();
    await chat.locator('.chat-turn[data-status=answered] table').waitFor();
    await sidebar.getByRole('button', { name: first, exact: true }).waitFor();
    const row = (title) => sidebar.getByRole('listitem').filter({ has: button(title) });
    const rename = async (prompt, title, category) => {
      await row(prompt).hover();
      await click('Edit chat', row(prompt));
      await dialog.getByLabel('Chat title').fill(title);
      await dialog.getByLabel('Category', { exact: true }).fill(category);
      await click('Save changes', dialog);
      await row(title).waitFor();
    };
    await rename(first, 'Boarding signal', 'Game UI');
    await row('Boarding signal').hover();
    await click('Pin chat', row('Boarding signal'));
    await button('Unpin chat', row('Boarding signal')).waitFor({ state: 'attached' });
    const note = 'Keep the gold outline for keyboard focus.';
    await click('Chat history', chat);
    await dialog.getByLabel('Search chats').waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await within();
    await chat.locator('.chat-input').click({ position: { x: 8, y: 24 } });
    await waitFocus();
    await draft.fill(note);
    await click('New chat', sidebar);
    await waitFocus();
    assert.equal(await draft.textContent(), '');
    await draft.fill(second);
    await click('Send question', chat);
    await chat.getByText('gangway', { exact: true }).waitFor();
    await rename(second, 'Bell timing', 'Audio');
    await click('Boarding signal', sidebar);
    await chat.getByRole('table').waitFor();
    await waitFocus();
    assert.equal(await draft.innerText(), note);
    await page.mouse.move(680, 16);
    await within();
    await shot('chat-panel');
    await sidebar.locator('[aria-busy=false]').waitFor();
    const reads = catalogueReads;
    await draft.press('End');
    await page.keyboard.type(' Keep it subtle.', { delay: 16 });
    assert.equal(catalogueReads, reads, 'Typing must not poll history');
    await draft.fill(note);
    const search = sidebar.getByRole('searchbox');
    await search.fill('gangway');
    await sidebar.locator('mark').getByText('gangway').waitFor();
    assert.equal(await row('Boarding signal').count(), 0);
    await click('Bell timing', sidebar);
    await chat.getByText('gangway', { exact: true }).waitFor();
    await search.clear();
    await sidebar.getByLabel('Chat categories').selectOption('cat:Game UI');
    await row('Boarding signal').waitFor();
    assert.equal(await row('Bell timing').count(), 0);
    await sidebar.getByLabel('Chat categories').selectOption('all');
    await click('Boarding signal', sidebar);
    await waitFocus();
    await click('Hide chat sidebar', chat);
    assert.equal(await sidebar.count(), 0);
    await click('Show chat sidebar', chat);
    await row('Boarding signal').waitFor();
    await click('Chat model', chat);
    await page.keyboard.press('Escape');
    await within();
    await click('Review message', chat.locator('.chat-bottom'));
    await dialog.waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await within();
    await page.keyboard.press('Control+Alt+i');
    await waitFocus();
    await page.keyboard.press('Escape');
    await within(false);
    await click('Close chat', chat);
    await chat.waitFor({ state: 'hidden' });
    assert.ok(await header.locator('#studio-chat-toggle').evaluate((el) => el === document.activeElement));
    await page.keyboard.press('Control+Alt+i');
    await waitFocus();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await waitFocus();
    assert.equal(await draft.innerText(), note);
    await click('Edit message as Markdown', chat);
    const source = chat.locator('.ct-draft textarea');
    await source.evaluate((el) => el.setSelectionRange(5, 13));
    await page.keyboard.press('Control+Shift+Enter');
    await within();
    await waitFocus();
    assert.deepEqual(await source.evaluate((el) => [el.selectionStart, el.selectionEnd]), [5, 13]);
    await click('Edit formatted message', chat);
    await waitFocus();
    await click('New chat', sidebar);
    await waitFocus();
    await draft.fill(detailed);
    await click('Send question', chat);
    const middle = chat.getByText(beat(13), { exact: true });
    await middle.waitFor();
    await middle.evaluate((el) => {
      const scroll = el.closest('.chat-log');
      scroll.scrollTop += el.getBoundingClientRect().top - scroll.getBoundingClientRect().top + 4;
    });
    await button('Jump to latest', chat).waitFor();
    const offset = () =>
      middle.evaluate(
        (el) => el.getBoundingClientRect().top - el.closest('.chat-log').getBoundingClientRect().top,
      );
    const saved = await offset();
    for (const full of [false, true]) {
      await size.click();
      await within(full);
      assert.ok(
        Math.abs((await offset()) - saved) < 4,
        'Changing width should preserve the current paragraph',
      );
    }
    await click('Jump to latest', chat);
    await button('Jump to latest', chat).waitFor({ state: 'hidden' });
    await size.click();
    await within(false);
    assert.ok(
      await chat.locator('.chat-log').evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 3),
    );
    await size.click();
    await click('Boarding signal', sidebar);
    await chat.getByRole('table').waitFor();
    await waitFocus();
    await page.mouse.move(670, 24);
    await shot('chat-panel-en');
    await click('Close chat', chat);
    const body = page.getByLabel('Design requirements and acceptance criteria', { exact: true }).first();
    await body.click();
    await page.keyboard.press('Control+Alt+i');
    await waitFocus();
    assert.equal(await body.textContent(), section.text);
    assert.equal(await body.locator('pre').count(), 0);
    assert.equal(await draft.innerText(), note);
    await shot('chat-panel-dock-en');
    await click('Close chat', chat);
    await click('Toggle light or dark mode', header);
    await click('Settings', header);
    await dialog.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', dialog);
    await header.locator('#studio-chat-toggle').click({ modifiers: ['Shift'] });
    await waitFocus();
    await within();
    await sidebar.getByText('Boarding signal').waitFor();
    for (const [width, height] of [
      [1024, 640],
      [820, 640],
      [690, 580],
      [390, 710],
      [1450, 940],
    ]) {
      await page.setViewportSize({ width, height });
      await sidebar.waitFor({ state: width >= 830 ? 'visible' : 'hidden' });
      await within();
      if (width === 1024 || width === 390 || width === 1450) await shot('chat-panel-zh-' + width);
    }
    await size.click();
    await within(false);
    await waitFocus();
    await shot('chat-panel-dock-zh');
    // Open directly from Canvas before the rich editor has been mounted.
    // On the dev server Strict Mode replays the editor's layout effect.
    const other = store.create('Second workspace');
    await page.evaluate(() => localStorage.setItem('studio:language', 'en'));
    await page.goto(url + '?project=' + other.id + '&tab=canvas&notour=1');
    await page.locator('.cx-rail').waitFor();
    await header.locator('#studio-chat-toggle').click({ modifiers: ['Shift'] });
    await sidebar.getByText('No chats yet').waitFor();
    await waitFocus();
    await page.keyboard.type('Leave this unsent.');
    for (let cycle = 0; cycle < 3; cycle++) {
      await click('Close chat', chat);
      await page.keyboard.press('Control+Alt+i');
      await waitFocus();
      await page.keyboard.press('Control+Shift+Enter');
      await within();
      await waitFocus();
      assert.equal(await draft.innerText(), 'Leave this unsent.');
    }
    assert.equal(calls.length, 3);
    assert.equal(store.get(item.id).revision, item.revision);
    console.log(
      'Chat panel: preserved editor, scroll and source selection, no provider replay or polling on input, history editing, keyboard, modals, themes and window sizes passed.',
    );
  },
  { agent },
  { development: process.argv.includes('--dev') },
);
