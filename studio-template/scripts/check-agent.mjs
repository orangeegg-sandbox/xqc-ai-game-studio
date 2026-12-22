import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { digest } from '../projects/files.mjs';

// Default tests have no model access. The separately requested live check uses
// only the freshly created fixture and two human-approved requests.
const live = process.argv.includes('--with-codex-ferry');
const tag = live ? 'real' : 'fixture';
const sent = [];
const fake = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'TEST · isolated adapter', images: true, transport: 'stub' }),
  run: async (input, { emit }) => {
    sent.push(input);
    emit('turn', 'Test turn');
    return {
      decision: 'move',
      nextX: 6.37,
      reply: '測試替身 · 僅在工作副本把裝飾木箱移到右邊。',
      checks: ['核對燈光', '走兩條通道'],
    };
  },
};
await fixture(
  async ({ page, click, button, save, root, shot }) => {
    page.setDefaultTimeout(28000);
    await click('My projects');
    await click('Create example and capture');
    await page.locator('.rv-proof summary').filter({ hasText: '0/15' }).waitFor();
    const project = new URL(page.url()).searchParams.get('project');
    const dir = join(root, 'projects', project);
    const read = () => JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
    const getReview = () => read().plan.reviews[0];
    const bytes = () => readFileSync(join(dir, 'game', 'dock.scene.json'));
    const original = bytes();
    const jobs = () => page.locator('.chat-turn');
    const status = async (index, value) => {
      await page.waitForFunction(
        ([n, state]) => {
          const status = document.querySelectorAll('.chat-turn')[n]?.dataset.status;
          return status === state || ['blocked', 'answered', 'cancelled'].includes(status);
        },
        [index, value],
        { timeout: live ? 180000 : 40000 },
      );
      const row = jobs().nth(index);
      if ((await row.getAttribute('data-status')) !== value)
        console.log((await row.innerText()).slice(0, 840));
      assert.equal(await row.getAttribute('data-status'), value);
    };
    const markCrate = async () => {
      const plane = page.locator('.side-B .sf-plane');
      await plane.waitFor();
      const { x, y, width: w, height: h } = await plane.boundingBox();
      await page.mouse.move(x + w * 0.648, y + h * 0.389);
      await page.mouse.down();
      await page.mouse.move(x + w * 0.774, y + h * 0.617, { steps: 12 });
      await page.mouse.up();
      await page.getByLabel('Annotation comment').fill('木箱遮住引路燈，保留相機和通道。');
      await save();
    };
    async function attach() {
      await click('Add to chat');
      await page.locator('.compare-chip').waitFor();
      assert.equal(await page.locator('.chat-compose input[type=checkbox]').count(), 0);
    }
    async function submit(mode) {
      await click(mode);
      await page
        .getByLabel('Chat message')
        .fill(
          '請將右側圈選的裝飾木箱向右移到 X=6.37 米，令整盞引路燈可見，保留角色起點、鏡頭和碰撞設定。回覆先簡短說明你從兩張圖看到的差異。',
        );
      await click('Review message');
      await page.locator('.compare-previews img').nth(1).waitFor();
      await page.getByRole('checkbox', { name:'Allow moving the ferry crate', exact:true }).check();
      await click('Done');
      await page
        .getByRole('button', { name: new RegExp(mode === 'Plan' ? 'Send plan' : 'Run Auto') })
        .click();
    }
    await click('Pin');
    const img = page.locator('.side-B .sf-plane');
    await img.click({ position: { x: 110, y: 105 } });
    await page.getByLabel('Annotation comment').fill('留待下一輪討論色溫。');
    await click('Circle');
    await markCrate();
    await attach();
    if (!live) {
      for (const [width, height] of [
        [1024, 640],
        [1366, 768],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width, height });
        const frame = await page.locator('.side-B .sf-frame').boundingBox();
        const chat = await page.locator('.sf-chat').boundingBox();
        const submit = await button('Send plan').boundingBox();
        const permission = await page.locator('.compare-chip').boundingBox();
        assert.ok(frame.x + frame.width <= chat.x, 'Chat must not obscure the reviewed image');
        assert.ok(submit.y + submit.height <= height && permission.y >= 0);
      }
    }
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    await shot(tag + '-draft');
    await submit('Plan');
    await status(0, 'waiting');
    assert.deepEqual(bytes(), original);
    assert.equal(getReview().versions.length, 2);
    await page.locator('.chat-plan-image').waitFor();
    await shot(tag + '-plan');
    if (!live) {
      assert.equal(sent.length, 1);
      assert.deepEqual(
        sent[0].images.map((i) => i.kind),
        ['left', 'right'],
      );
      assert.equal(sent[0].context.focus, 2);
      assert.equal(sent[0].context.marks.length, 2);
      assert.match(JSON.stringify(sent[0].context.marks), /色溫/);
    }
    await click('New message');
    await click('Auto');
    assert.deepEqual(bytes(), original);
    await click('Game Bible');
    await click('Compare');
    assert.deepEqual(bytes(), original);
    await page.reload();
    await click('Studio chat');
    await status(0, 'waiting');
    assert.deepEqual(bytes(), original);
    if (!live) assert.equal(sent.length, 1);
    await click('Approve plan');
    await status(0, 'applied');
    await page.locator('.rv-proof summary').filter({ hasText: '15/15' }).waitFor();
    const changed = bytes();
    assert.equal(JSON.parse(changed).prop.crate_02.x, 6.37);
    assert.equal(getReview().notes[0].status, 'open');
    assert.equal(getReview().notes[1].status, 'verify');
    assert.equal(getReview().versions.length, 3);
    await shot(tag + '-applied');
    await click('Undo this change');
    await click('Confirm restore');
    await status(0, 'restored');
    await page.locator('.rv-proof summary').filter({ hasText: '0/15' }).waitFor();
    assert.deepEqual(bytes(), original);
    assert.equal(getReview().versions.length, 4);
    await markCrate();
    await attach();
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    await submit('Auto');
    await status(1, 'applied');
    await page.locator('.rv-proof summary').filter({ hasText: '15/15' }).waitFor();
    assert.deepEqual(bytes(), changed);
    assert.equal(await button('Approve plan').count(), 0);
    assert.equal(getReview().versions.length, 5);
    await click('Compare captures');
    await shot(tag + '-comparison');
    await page.locator('.rv-history').scrollIntoViewIfNeeded();
    await page.getByRole('checkbox', { name: 'All versions' }).check();
    await page.locator('.rv-comment').last().click();
    await click('Resolved');
    await save();
    assert.equal(getReview().notes.at(-1).status, 'resolved');
    assert.equal(getReview().notes[0].status, 'open');
    const versions = getReview().versions;
    const checks = versions
      .filter((v) => v.captureId)
      .map((v) => {
        const proof = JSON.parse(readFileSync(join(dir, 'evidence', v.captureId + '.json')));
        assert.equal(proof.blob, v.blob);
        assert.equal(proof.paths.west.won && proof.paths.east.won, true);
        return {
          build: proof.build,
          light: proof.light,
          paths: proof.paths,
          view: proof.view,
          seed: proof.seed,
          time: proof.time,
          width: proof.size[0],
          height: proof.size[1],
        };
      });
    assert.deepEqual(
      checks.map((c) => c.light.visible),
      [0, 15, 0, 15],
    );
    const record = {
      provider: live ? 'Codex CLI (ChatGPT)' : 'fixture',
      before: digest(original),
      after: digest(changed),
      checks,
    };
    writeFileSync(resolve('../.studio/checks', tag + '-acceptance.json'), JSON.stringify(record, null, 2));
    console.log(
      tag +
        ' verified: no writes before Plan approval, no replay on reconnect, real keyboard paths, 0→15→0→15 visible, exact undo and Auto, one note resolved.',
    );
  },
  live ? {} : { agent: fake },
);
