import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { digest } from '../projects/files.mjs';

const announced = [];
const dialog = (p) => p.getByRole('dialog').last();
const header = (p) => p.locator('header.studio-top');
const assertFits = async (p, selector = 'html') => {
  const widths = await p
    .locator(selector)
    .evaluateAll((els) => els.map((el) => [el.scrollWidth, el.clientWidth]));
  for (const [width, available] of widths)
    assert.ok(width <= available + 1, selector + ' overflows: ' + width + ' > ' + available);
};
await fixture(
  async ({ page, root, url, click, button, context, save }) => {
    const store = createStore(root);
    const plan = emptyPlan('Hotaru Crossing');
    const art = readFileSync('public/teahouse-study.png');
    const blob = digest(art);
    const entry = {
      id: randomUUID(),
      title: 'At the teahouse',
      text: '## A quiet arrival\n\nKeep the lanterns visible behind the traveller.',
    };
    const hidden = { id: randomUUID(), title: 'Unannounced ending', text: 'This is for Human only.' };
    plan.sections = [entry, hidden];
    plan.humanOnly = [hidden.id];
    plan.boards[0].title = 'Mountain pass';
    const card = {
      id: randomUUID(),
      title: 'Paper lanterns',
      text: 'A warm spot under the eaves.',
      x: 0,
      y: 0,
      image: blob,
      color: 'ink',
    };
    plan.boards[0].cards = [card];
    const version = {
      id: randomUUID(),
      side: 'A',
      label: 'Evening study',
      blob,
      source: 'manual',
      captureId: null,
      created: Date.now(),
    };
    const review = {
      id: randomUUID(),
      name: 'Night lighting',
      route: 'arrival',
      sections: [entry.id],
      scenes: [],
      versions: [version],
      target: version.id,
      active: null,
      notes: [],
    };
    plan.reviews = [review];
    const item = store.make(plan, new Map([[blob, art]]));
    const read = () => store.get(item.id);
    const guest = await context.newPage(),
      failures = [],
      requested = [];
    let closing = false;
    guest.on('response', (r) => {
      const path = new URL(r.url()).pathname;
      const revoked = closing && r.status() === 401 && path.endsWith('/presence');
      if (r.status() >= 400 && !revoked && !(r.status() === 403 && path.endsWith('/presence/pointers')))
        failures.push([path, r.status()]);
      if (path.includes('/api/guest/')) requested.push(path.split('/').slice(4).join('/'));
    });
    const screen = async (name, p = guest) => {
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: join('../.studio/checks', name + '.png') });
    };
    page.setDefaultTimeout(14000);
    guest.setDefaultTimeout(14000);
    try {
      await page.goto(url + '?project=' + item.id + '&tab=bible&notour=1');
      await page.locator('.ProseMirror').first().waitFor();
      await click('Settings', header(page));
      await click('Collaboration', dialog(page));
      await dialog(page).getByLabel('Invitation role').selectOption('reviewer');
      await click('Host session', dialog(page));
      await page.getByLabel('Invite link', { exact: true }).waitFor({ timeout: 90000 });
      const link = await page.getByLabel('Invite link', { exact: true }).inputValue();
      assert.equal(new URL(link).hostname, '127.0.0.1');
      const code = announced.at(-1).split(' · ').at(-1);
      await guest.goto(link);
      await guest.getByLabel('Display name').fill('Mira');
      await guest.getByLabel('Access code').fill(code);
      await click('Join Studio', guest);
      await guest.getByRole('heading', { name: entry.title }).waitFor();
      assert.equal(await guest.getByText(hidden.title).count(), 0);
      assert.equal(await header(guest).count(), 0);
      const input = guest.getByLabel('New comment');
      const send = async (text) => {
        await input.fill(text);
        await click('Post comment', guest);
        await guest.locator('.gr-comment').getByText(text, { exact: true }).waitFor();
        await guest.locator('.gr-area[data-refreshing=false]').waitFor();
      };
      await send('Move the lantern closer to the door.');
      await click('Close', dialog(page));
      const discuss = button('Comments · ' + entry.title, page);
      await discuss.filter({ hasText: '1' }).waitFor();
      await discuss.click();
      await dialog(page).getByText('Mira', { exact: true }).waitFor();
      await dialog(page).getByLabel('New comment').fill('Keep the stone pathway clear.');
      await click('Post comment', dialog(page));
      await save();
      await guest.locator('.gr-comment').getByText('Keep the stone pathway clear.').waitFor();
      await click('Close', dialog(page));
      await click('Canvas', guest);
      await guest.locator('.gr-list').getByText(card.title).click();
      await send('Use amber for the paper.');
      assert.equal(read().plan.boards[0].cards[0].comments[0].reviewer, 'Mira');
      await click('Compare', guest);
      await guest.getByRole('button', { name: 'Place pin · A' }).click({ position: { x: 90, y: 60 } });
      await send('Keep the sign legible in low light.');
      const pin = read().plan.reviews[0].notes[0];
      assert.equal(pin.author, 'Mira');
      assert.equal(pin.version, version.id);
      assert.ok(pin.x > 0 && pin.x < 1 && pin.y > 0 && pin.y < 1);
      await guest.locator('.gr-pin').first().waitFor();
      await screen('reviewer-pin');
      await click('Enlarge image', guest);
      assert.ok(await guest.locator('.gr-image-scroll').evaluate((el) => el.scrollWidth > el.clientWidth));
      await click('Fit image', guest);
      await click('Toggle light or dark mode', guest);
      await click('Interface language', guest);
      for (const width of [1024, 820, 414, 360]) {
        await guest.setViewportSize({ width, height: 720 });
        await assertFits(guest, 'html, .gr-area, .gr-header, .gr-detail, .gr-page, .gr-thread');
        if (width === 414) await screen('reviewer-phone-zh');
      }
      await guest.setViewportSize({ width: 1240, height: 800 });
      await guest.locator('.gr-header .sf-btn').click();
      await click('Participants', guest);
      assert.equal(await button('Show code', guest).count(), 0);
      await click('Close', dialog(guest));
      await click('Participants', header(page));
      const role = dialog(page).getByLabel('Role · Mira', { exact: true });
      const change = async (next) => {
        await role.selectOption(next);
        await click('Change role', dialog(page));
        await page.waitForFunction(
          (value) => document.querySelector('[aria-label="Role · Mira"]')?.value === value,
          next,
        );
      };
      await change('viewer');
      await guest.locator('.gr-role').getByText('Viewer').waitFor();
      assert.equal(await input.count(), 0);
      assert.equal(await guest.locator('.gr-target').count(), 0);
      await guest.reload();
      await guest.getByRole('heading', { name: entry.title }).waitFor();
      assert.equal(await guest.locator('.gr-comments').getByText('Mira').count(), 1);
      assert.equal(await input.count(), 0);
      assert.deepEqual(
        requested.filter(
          (path) =>
            !(
              /^(session|join|presence)$/.test(path) ||
              /\/(review-space|feedback|images\/[a-f0-9]{64})$/.test(path)
            ),
        ),
        [],
      );
      console.log(
        'Reviewer pins and comments, host replies, mobile layout, privacy and downgraded reader passed.',
      );
      await change('editor');
      await header(guest).waitFor();
      const permission = dialog(page).getByLabel('AI permission · Mira');
      assert.equal(await permission.inputValue(), 'local');
      await permission.selectOption('room');
      await page.waitForFunction(
        () => document.querySelector('[aria-label="AI permission · Mira"]')?.value === 'room',
      );
      assert.equal(await dialog(page).getByRole('switch', { name: 'Guest AI access' }).isChecked(), false);
      await click('Close', dialog(page));
      await click('Game Bible', header(guest));
      const revision = read().revision;
      const section = (p) => p.locator('section[data-section-id="' + entry.id + '"]').first();
      const cursor = page.locator('.co-cursor').getByText('Mira', { exact: true });
      await section(guest).hover({ position: { x: 80, y: 45 } });
      await cursor.waitFor();
      await section(guest).locator('.ProseMirror').first().click();
      await guest.keyboard.press('Home');
      await page.locator('.co-cursor').getByText('Mira · Editing').waitFor();
      await screen('collaboration-caret', page);
      await click('Canvas', header(page).locator('nav'));
      await click('Canvas', header(guest).locator('nav'));
      const cardBox = (p) => p.locator('[data-peer-plane] img').first();
      await cardBox(page).waitFor();
      await cardBox(guest).hover({ position: { x: 70, y: 60 } });
      await cursor.waitFor();
      await page.waitForFunction(() => {
        const b = document.querySelector('[data-peer-plane] img')?.getBoundingClientRect();
        const cursor = document.querySelector('.co-cursor')?.getBoundingClientRect();
        return (
          cursor &&
          b &&
          cursor.left >= b.left &&
          cursor.left <= b.right &&
          cursor.top >= b.top &&
          cursor.top <= b.bottom
        );
      });
      await click('Participants', header(guest));
      await dialog(guest).getByRole('switch', { name: 'Share my cursor' }).click();
      await click('Close', dialog(guest));
      await cardBox(guest).hover();
      await cursor.waitFor({ state: 'hidden' });
      await page.waitForResponse((r) => r.url().endsWith('presence/pointers'));
      assert.equal(await page.locator('.co-cursor').count(), 0);
      assert.equal(read().revision, revision);
      console.log(
        'Promoted editor stays local by default. Bible caret, Canvas cursor and opt-out passed without design writes.',
      );
      await click('Participants', header(page));
      await change('reviewer');
      await guest.locator('.gr-role').getByText('Reviewer').waitFor();
      closing = true;
      await click('End session', dialog(page));
      await click('End now', dialog(page));
      await button('Host session', dialog(page)).waitFor();
      assert.equal(read().plan.sections[0].comments.length, 2);
      assert.equal(read().plan.reviews[0].notes[0].author, 'Mira');
      assert.deepEqual(failures, []);
    } catch (e) {
      await screen('failed-guest');
      throw e;
    }
  },
  {
    agent: { available: () => false },
    collaboration: {
      announce: (line) => announced.push(line),
      tunnel: () => {
        throw Error('No external services');
      },
    },
  },
);
