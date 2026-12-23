import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { defaultRoom, makeFeature } from '../projects/world.mjs';
import { fixture, pickChatAgent } from './studio-browser.mjs';

const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('An offline walkthrough cannot call a model');
  },
};
await fixture(
  async ({ page, button, click, save, shot, root, url }) => {
    page.setDefaultTimeout(8500);
    page.on('pageerror', (err) => console.error('Page error:', err.message));
    const dialog = page.getByRole('dialog');
    const nav = (tab) => click(tab, page.locator('header.studio-top nav'));
    const label = (name, node = page) => node.getByLabel(name, { exact: true });
    await click('My projects');
    await click('New project');
    await page.getByLabel('Project name').fill('Garden of Echoes');
    await click('Create project');
    await button('Overview').waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'), 'utf8'));
    await nav('Canvas');
    await click('Project tools');
    await click('World Editor');
    await click('Sketch routes');
    await label('Game concept').fill('Carry the lantern to a quiet temple.');
    await click('Use example');
    await click('Create world');
    await page.locator('.wm-room').nth(3).waitFor();
    await save();
    const started = read().plan;
    assert.deepEqual(
      [
        started.scenes.length,
        started.boards[0].cards.length,
        started.sections.length,
        started.links.length,
        started.storyboard.length,
      ],
      [4, 4, 5, 4, 4],
    );
    const [start, bridge, temple] = started.scenes;
    assert.equal(temple.kind, 'ending');
    assert.equal(start.kind, 'choice');
    await shot('world-outline');
    const map = page.locator('.wm-overview');
    await click('Connect rooms');
    await map.locator('[data-room="' + temple.id + '"]').click();
    await save();
    const link = read().plan.links.at(-1);
    assert.equal(link.to, temple.id);
    assert.equal(link.from, start.id);
    assert.equal(read().plan.boards[0].edges.at(-1).route, link.id);
    await click('Undo');
    await save();
    assert.deepEqual(read().plan, started);
    await click('Edit room');
    const tile = async (x, y) => {
      const b = await page.getByLabel('Room grid').boundingBox();
      return { x: b.x + ((x + 0.5) * b.width) / 20, y: b.y + ((y + 0.5) * b.height) / 12 };
    };
    const at = async (x, y) => {
      const p = await tile(x, y);
      await page.mouse.click(p.x, p.y);
    };

    await click('Objective', page.locator('.wm-tray'));
    await at(7, 6);
    await label('Object name').fill('Pick up the lantern');
    await label('Interaction or notes').fill('The lantern is yours.');
    await save();
    const objective = read().plan.scenes[0].room.features[0];
    assert.equal(objective.x, 7);
    assert.equal(objective.y, 6);
    const target = await tile(8, 6);
    const source = await tile(7, 6);
    await page.mouse.move(source.x, source.y);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 4 });
    await page.mouse.up();
    await save();
    assert.equal(read().plan.scenes[0].room.features[0].x, 8);
    await click('Undo');
    await save();
    assert.equal(read().plan.scenes[0].room.features[0].x, 7);
    await click('Redo');
    await save();
    await click('Wall', page.locator('.wm-tray'));
    await at(10, 2);
    await label('Object name').fill('Garden fence');
    await click('Camera', page.locator('.wm-tray'));
    await at(4, 4);
    await click('Preview frame');
    await dialog.locator('.wm-crop .wm-floor').waitFor();
    assert.equal(await dialog.locator('.wm-crop .wm-floor').getAttribute('viewBox'), '160 160 240 160');
    await shot('world-camera');
    await click('Close', dialog);
    await click('Character', page.locator('.wm-tray'));
    await at(6, 3);
    await label('Object name').fill('Keeper');
    await save();
    await shot('world-room');
    await click('World brief');
    const brief = await label('Prompt preview', dialog).inputValue();
    assert.match(brief, /Garden fence/);
    assert.match(brief, /map 0, 0/);
    assert.match(brief, /Pick up the lantern/);
    await click('Close', dialog);
    await click('Play world');
    await page.locator('[data-current-room="' + start.id + '"]').waitFor();
    await page.keyboard.press('d');
    await at(8, 6);
    await page.getByRole('button', { name: /E.*Pick up the lantern/ }).waitFor();
    await page.waitForFunction(() => !document.querySelector('.wm-foot .primary')?.disabled);
    await page.keyboard.press('e');
    await page.getByText('Completed', { exact: true }).waitFor();
    await shot('world-walk');
    async function walkTo(name, key) {
      const link = page.locator('.wm-run aside button').filter({ hasText: name }).first();
      await link.click();
      await page.waitForFunction(() => !document.querySelector('.wm-foot .primary')?.disabled);
      await page.keyboard.press('e');
      await page.locator('[data-current-room="' + key + '"]').waitFor();
    }
    await walkTo('Bridge', bridge.id);
    await walkTo('Temple', temple.id);
    await page.getByText('Ending reached').waitFor();
    await click('Back');
    await page.locator('[data-current-room="' + bridge.id + '"]').waitFor();
    await click('Restart');
    await page.locator('[data-current-room="' + start.id + '"]').waitFor();
    await page.getByText('Required', { exact: true }).waitFor();
    await click('Stop test');
    await click('Project Intelligence');
    await page.getByText('Shortest route to an ending', { exact: true }).waitFor();
    await shot('world-checks');
    await click('Studio chat');
    await pickChatAgent(page, 'local');
    await click('Check project');
    await click('Send plan');
    await page.locator('.chat-turn').getByText('4/4 rooms reached', { exact: false }).waitFor();
    assert.equal(read().plan.scenes.length, 4);
    console.log(
      'Sketch, map links, camera, placement, world brief, routing, required objectives, offline project check and undo passed.',
    );
  },
  { agent },
);

await fixture(
  async ({ root, url, page, click }) => {
    const p = emptyPlan('Stage test');
    const id = () => crypto.randomUUID();
    for (let i = 0; i < 500; i++) {
      const room = defaultRoom(i);
      for (let t = 0; t < 6; t++) room.features.push(makeFeature('prop', 'Prop ' + t, t + 1, 4));
      p.scenes.push({
        id: id(),
        title: 'Room ' + i,
        action: 'Explore',
        intent: 'Focus',
        kind: i === 499 ? 'ending' : 'story',
        outcome: 'Done',
        grants: '',
        image: null,
        x: i,
        y: 0,
        room,
      });
      if (i)
        p.links.push({
          id: id(),
          from: p.scenes[i - 1].id,
          to: p.scenes[i].id,
          label: 'Continue',
          requires: '',
          both: false,
        });
    }
    p.start = p.scenes[0].id;
    const key = createStore(root).make(p);
    page.setDefaultTimeout(20000);
    const start = performance.now();
    await page.goto(url + '?project=' + key.id + '&view=world');
    await page.locator('.wm-room').last().waitFor();
    const ms = performance.now() - start;
    await page.getByLabel('Current room').selectOption(p.scenes[418].id);
    await click('Focus room');
    const b = await page.locator('[data-room="' + p.scenes[418].id + '"]').boundingBox();
    console.log('Loaded in', Math.round(ms), 'ms, focused room width', b.width, 'px.');
    await click('Project Intelligence');
    await page.getByText('Shortest route to an ending').waitFor();
    assert.match(await page.locator('.pi-big').innerText(), /500 rooms reached/);
    assert.ok(b.width >= 160);
  },
  { agent: { id: 'codex', available: () => false } },
);
