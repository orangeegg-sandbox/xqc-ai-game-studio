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
      await click('新增專案');
      await page.getByLabel('專案名稱').fill(name);
      await click('建立專案');
      await page.waitForURL(
        (url) => url.searchParams.has('project') && url.searchParams.get('project') !== oldId,
      );
      await button('Overview').waitFor();
      return new URL(page.url()).searchParams.get('project');
    }
    await click('我的專案');
    const first = await create('First private project');
    await click('Overview');
    await page.getByLabel('一句話構思').fill('Unique optional pitch');
    await click('完成');
    await click('Game Bible');
    await click('新增段落');
    await page.getByLabel('設計要求和驗收條件').fill('Selected design');
    await click('Compare');
    await click('建立審閱');
    await page.getByLabel('上載 A檔案', { exact: true }).setInputFiles('public/harbour-target.png');
    await page.locator('.sf-plane img').waitFor();
    await click('圖釘');
    await page.locator('.sf-plane').click({ position: { x: 70, y: 80 } });
    await page.getByLabel('批註留言').fill('One mark');
    await save();
    await click('加入對話');
    await click('連接 Codex');
    await page.getByRole('alert').filter({ hasText: 'sign in' }).waitFor();
    assert.equal(inputs.length, 0);
    loggedIn = true;
    await click('連接 Codex');
    await button('中斷連接').waitFor();
    const area = page.getByLabel('對話訊息');
    await click('用這則留言起草，送出前可修改');
    assert.equal(await area.inputValue(), 'One mark');
    assert.equal(inputs.length, 0);
    async function submit(text) {
      await area.fill(text);
      await page.getByLabel(/同意把這次/).check();
      await click('送出 Plan · 0 張圖');
    }
    await submit('stop');
    await click('停止處理');
    await page.locator('.chat-turn[data-status=cancelled]').waitFor();
    assert.equal(inputs[0].images.length, 0);
    assert.equal(inputs[0].context.mark.comment, 'One mark');
    assert.ok(!inputs[0].context.design);
    await submit('disconnect');
    await page.locator('.chat-turn[data-status=blocked]').waitFor();
    await page.reload();
    await click('Studio chat');
    await page.locator('.chat-turn[data-status=blocked]').waitFor();
    assert.equal(inputs.length, 2);
    await click('連接 Codex');
    await button('中斷連接').waitFor();
    await page.getByLabel('附上設計摘要').check();
    await click('核對內容');
    await page
      .getByRole('dialog')
      .getByText(/Unique optional pitch/)
      .waitFor();
    await click('關閉', page.getByRole('dialog'));
    await submit('discuss');
    await page.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(inputs[2].context.design.pitch, 'Unique optional pitch');
    assert.equal(inputs[2].context.design.sections.length, 0);
    assert.deepEqual(inputs[2].history, []);
    await click('引用這次問答');
    await submit('again');
    await page.locator('.chat-turn[data-status=answered]').nth(1).waitFor();
    assert.deepEqual(inputs[3].history, [{ user: 'discuss', reply: '測試文字回覆' }]);
    await click('我的專案');
    const second = await create('Another private project');
    assert.notEqual(second, first);
    await click('Studio chat');
    await button('連接 Codex').waitFor();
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
