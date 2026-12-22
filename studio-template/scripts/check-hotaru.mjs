// Real external game + real WebGL captures. Only the chat adapter is a test
// double. No model calls, account tokens, private projects or writes to game files.
import { fixture } from './studio-browser.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { externalScene, hotaruRoot } from '../projects/hotaru.mjs';
import { digest, pngInfo } from '../projects/files.mjs';

const snapshot = externalScene();
const concept = digest(readFileSync(join(hotaruRoot, 'design', 'concept.png')));
const received = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ name: 'Codex', version: 'Test only', images: true, transport: 'fixture' }),
  run: async (input) => {
    received.push(input);
    return { reply: '測試完成', decision: 'answer', nextX: null, checks: [] };
  },
};

await fixture(
  async ({ page, url, root, button, click, save, shot }) => {
    page.setDefaultTimeout(16000);
    const origin = new URL(url).origin;
    const nav = (label) =>
      page
        .getByRole('navigation', { name: 'Primary workspace views' })
        .getByRole('button', { name: new RegExp('^' + label) })
        .click();
    const open = page.waitForEvent('popup', { timeout: 42000 });
    await click('Play · Hotaru Crossing');
    const game = await open;
    await game.waitForSelector('html[data-ready=true]', { timeout: 42000 });
    assert.notEqual(new URL(game.url()).origin, origin);
    assert.equal(await game.evaluate(() => window.opener === null && window.hotaru === undefined), true);
    await page.locator('.rv-proof summary').waitFor({ timeout: 42000 });
    const project = new URL(page.url()).searchParams.get('project');
    const dir = join(root, 'projects', project);
    const read = () => JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8')).plan.reviews[0];
    const initialPlan = JSON.parse(readFileSync(join(dir, 'project.json'),'utf8')).plan;
    const artBoard = initialPlan.boards.find((b)=>b.title==='山驛 · Art direction');
    const arrival = initialPlan.sections.find((s)=>s.title==='螢火橋 · 入場構圖');
    assert.deepEqual(artBoard.sections,[arrival.id]);
    const frames = () => read().versions;
    const proof = (v) => JSON.parse(readFileSync(join(dir, 'evidence', v.captureId + '.json'), 'utf8'));
    assert.equal(frames().length, 2);
    assert.equal(frames()[0].blob, concept);
    assert.equal(proof(frames()[1]).mode, 'fixed');
    assert.equal(proof(frames()[1]).build, snapshot.build);
    assert.notEqual(frames()[0].blob, frames()[1].blob);
    const keyboard = game.keyboard;
    await game.screenshot({ path: '../.studio/checks/hotaru-play.png' });
    await keyboard.down('KeyD');
    await game.waitForTimeout(360);
    await keyboard.up('KeyD');
    await keyboard.press('KeyR');
    await keyboard.press('KeyH');
    await game.getByRole('dialog').waitFor();
    await keyboard.press('KeyH');
    for (const [action, next] of [
      ['交談', '石燈'],
      ['點亮石燈', '許願'],
      ['許願', '送達'],
    ]) {
      await keyboard.press('KeyE');
      await game.waitForFunction(
        (label) => {
          const action = document.getElementById('action');
          return !action.hidden && action.innerText.includes(label);
        },
        action,
        { timeout: 18000 },
      );
      await keyboard.press('KeyE');
      await game.locator('#message:not([hidden])').waitFor();
      await keyboard.press('KeyE');
      assert.match(await game.locator('#instruction').innerText(), new RegExp(next));
    }
    await game.screenshot({ path: '../.studio/checks/hotaru-complete.png' });
    await keyboard.press('KeyC');
    await page.bringToFront();
    await page.locator('.rv-proof summary').filter({ hasText: 'Playtest capture' }).waitFor();
    assert.equal(frames().length, 3);
    const played = frames()[2];
    assert.equal(proof(played).stage, 3);
    assert.equal(proof(played).mode, 'play');
    assert.notEqual(played.blob, frames()[1].blob);
    assert.equal(read().active, played.id);
    assert.equal(read().target, frames()[0].id);
    await page.setViewportSize({ width: 1217, height: 880 });
    await click('Toggle light or dark mode');
    await click('Pin');
    const pin = async (side, x, y, note) => {
      const plane = page.locator('.side-' + side + ' .sf-plane');
      await plane.scrollIntoViewIfNeeded();
      const rect = await plane.boundingBox();
      await plane.click({ position: { x: x * rect.width, y: y * rect.height } });
      if (note) await page.getByLabel('Annotation comment').fill(note);
      await save();
    };
    await pin('A', 0.22, 0.37, '保留茶屋燈光');
    await pin('B', 0.57, 0.62, 'old frame only');
    await click('Studio chat');
    await page.locator('.compare-summary').filter({ hasText: '2 marks' }).waitFor();
    await click('Capture game');
    await page.locator('.rv-proof summary').filter({ hasText: 'Game capture' }).waitFor();
    assert.equal(frames().length, 4);
    await page.locator('.compare-summary').filter({ hasText: '1 mark' }).waitFor();
    await pin('B', 0.53, 0.55, '石橋弧度');
    await pin('B', 0.83, 0.44, 'resolved only');
    await click('Resolved');
    await pin('B', 0.71, 0.49, '');
    await page.locator('.compare-summary').filter({ hasText: '3 marks' }).waitFor();
    assert.equal(await page.locator('.sf-chat input[type=checkbox]').count(), 0);
    assert.equal(await page.locator('.sf-chat img').count(), 0);
    await shot('hotaru-compact-chat');
    await click('Review message');
    const previews = page.locator('.compare-previews img');
    await previews.nth(1).waitFor();
    assert.equal(await previews.count(), 2);
    assert.equal(await page.locator('.compare-list p').count(), 3);
    assert.doesNotMatch(await page.getByRole('dialog').innerText(), /old frame only|resolved only/);
    await click('Done');
    assert.equal(received.length, 0);
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    assert.equal(received.length, 0);
    // A blank prompt still permits a numbered comparison when the user clicks Send.
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').waitFor();
    assert.equal(received.length, 1);
    const turn = received[0];
    assert.deepEqual(
      turn.context.marks.map((n) => [n.side, n.number]),
      [
        ['A', 1],
        ['B', 3],
        ['B', 5],
      ],
    );
    assert.deepEqual(
      turn.images.map((im) => im.version),
      [read().target, read().active],
    );
    assert.doesNotMatch(JSON.stringify(turn.context), /old frame only|resolved only|editScope/);
    for (const image of turn.images) {
      const source = frames().find((v) => v.id === image.version);
      const pixels = readFileSync(join(dir, 'media', source.blob + '.png'));
      assert.equal(digest(pixels), source.blob);
      assert.notEqual(digest(image.bytes), source.blob);
      assert.deepEqual(pngInfo(image.bytes), pngInfo(pixels));
    }
    await click('Close chat');
    await nav('Tasks');
    await page.getByText('Studio task board').waitFor();
    await page.locator('.tk-inbox button').first().click();
    await page.getByRole('dialog').getByRole('button',{name:'Create task'}).click();
    await button('Close detail drawer').waitFor();
    await click('Open Game Bible alongside');
    await button('Full Page ↗').waitFor();
    assert.equal(await button('Close detail drawer').count(), 0);
    assert.equal(await page.locator('[data-pixel-office]').count(), 0);
    for (const width of [1217, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 1024 ? 640 : 880 });
      await page.waitForFunction(() =>
        [...document.querySelectorAll('[data-task-grid]>div')].every((el) => el.clientWidth > 180),
      );
      if (width === 1217) await shot('hotaru-focus');
    }
    await page.locator('[data-task-grid] button').first().click();
    await button('Close detail drawer').waitFor();
    assert.equal(await button('Close Game Bible drawer').count(), 0);
    await click('My projects');
    await click('Open Hotaru Crossing');
    await page.locator('.rv-proof').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('project'), project);
    assert.equal(read().notes.length, 5);
    assert.equal(snapshot.build, externalScene().build);
    console.log(
      'External RPG passed: one-click Play, keyboard quest, live frame transfer, two numbered frames, no silent send, version isolation and focused Tasks at 1217×880.',
    );
  },
  { agent },
);
