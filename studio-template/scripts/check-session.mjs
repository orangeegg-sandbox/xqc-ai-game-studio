import assert from 'node:assert/strict';
import { fixture } from './studio-browser.mjs';
import { StudioError } from '../projects/files.mjs';

const inputs = [];
let loggedIn = false;
const agent = {
  id: 'codex',
  available: () => true,
  async check() {
    if (!loggedIn) throw new StudioError('Test · sign in first', 403);
    return { version: 'TEST · TEXT', images: false, transport: 'stub' };
  },
  async run(input, { signal, emit }) {
    inputs.push(input);
    emit('thread', '已連線');
    if (input.prompt === 'stop')
      return new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(new Error('cancelled'))),
      );
    if (input.prompt === 'disconnect') throw Error('provider disconnected');
    return { reply: '測試文字回覆', decision: 'answer', nextX: null, checks: [] };
  },
};

await fixture(
  async ({ page, click, save, button, context, url }) => {
    async function create(name) {
      const oldId = new URL(page.url()).searchParams.get('project');
      await click('New project');
      await page.getByLabel('Project name').fill(name);
      await click('Create project');
      await page.waitForURL(
        (url) => url.searchParams.has('project') && url.searchParams.get('project') !== oldId,
      );
      await button('Overview').waitFor();
      return new URL(page.url()).searchParams.get('project');
    }
    await click('My projects');
    const first = await create('First private project');
    await click('Overview');
    await page.getByLabel('One-line pitch').fill('Unique optional pitch');
    await click('Done');
    await click('Game Bible');
    await click('Add section');
    await page.getByLabel('Design requirements and acceptance criteria').fill('Selected design');
    await click('Compare');
    await click('Create review');
    await page.getByLabel('Upload A file', { exact: true }).setInputFiles('public/harbour-target.png');
    await page.locator('.sf-plane img').waitFor();
    await click('Pin');
    await page.locator('.sf-plane').click({ position: { x: 70, y: 80 } });
    await page.getByLabel('Annotation comment').fill('One mark');
    await save();
    await click('Add to chat');
    await page.getByLabel('Chat message').fill('Check this mark.');
    await click('Send plan');
    await page.getByRole('alert').filter({ hasText: 'sign in' }).waitFor();
    assert.equal(inputs.length, 0);
    assert.equal(await page.getByLabel('Chat message').textContent(), 'Check this mark.');
    loggedIn = true;
    await click('Send plan');
    await page.getByRole('alert').filter({ hasText: 'text only' }).waitFor();
    assert.equal(inputs.length, 0);
    await page.getByLabel('Chat message').fill('');
    const area = page.getByLabel('Chat message');
    await click('Review message');
    await click('Use this comment as the draft');
    assert.equal(await area.textContent(), 'One mark');
    assert.equal(inputs.length, 0);
    async function submit(text) {
      await area.fill(text);
      await click('Send plan');
    }
    await submit('stop');
    await click('Stop');
    await page.locator('.chat-turn[data-status=cancelled]').waitFor();
    assert.equal(inputs[0].images.length, 0);
    assert.equal(inputs[0].context.marks[0].comment, 'One mark');
    assert.ok(!inputs[0].context.design);
    await submit('disconnect');
    await page.locator('.chat-turn[data-status=blocked]').waitFor();
    await page.reload();
    await click('Studio chat');
    await page.locator('.chat-turn[data-status=blocked]').waitFor();
    assert.equal(inputs.length, 2);
    await click('Review message');
    await page.getByRole('checkbox', { name: 'Include design summary', exact: true }).check();
    await page
      .getByRole('dialog')
      .getByText(/Unique optional pitch/)
      .waitFor();
    await click('Close', page.getByRole('dialog'));
    await submit('discuss');
    // On a fresh session the test provider unexpectedly loses image support.
    // Confirm that no picture or prompt was sent until the author reviews it.
    await page.getByRole('alert').filter({ hasText: 'text only' }).waitFor();
    assert.equal(inputs.length, 2);
    assert.equal(await area.textContent(), 'discuss');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(inputs[2].context.design.pitch, 'Unique optional pitch');
    assert.equal(inputs[2].context.design.sections.length, 1);
    assert.deepEqual(inputs[2].history, []);
    await click('Quote this exchange');
    await submit('again');
    await page.locator('.chat-turn[data-status=answered]').nth(1).waitFor();
    assert.deepEqual(inputs[3].history, [{ user: 'discuss', reply: '測試文字回覆' }]);
    await click('My projects');
    const second = await create('Another private project');
    assert.notEqual(second, first);
    await click('Studio chat');
    await button('Chat model').waitFor();
    assert.equal(await button('Connect Codex').count(), 0);
    assert.equal(await page.locator('.chat-turn').count(), 0);
    assert.equal(inputs.length, 4);
    await page.goto(url + '?project=' + first);
    await click('Studio chat');
    await page.locator('.chat-turn').nth(3).waitFor();
    assert.equal(inputs.length, 4);
    console.log(
      'Studio sessions: login error, text-only, consent preview, cancellation, disconnect, explicit follow-up, cross-project isolation, and no replay passed.',
    );
  },
  { agent },
);
