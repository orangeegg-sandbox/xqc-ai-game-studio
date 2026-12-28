import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture, pickChatAgent } from './studio-browser.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';

await fixture(
  async ({ page, url, root, click, button, shot }) => {
    const store = createStore(root);
    const plan = emptyPlan('Lantern Harbour');
    const section = {
      id: randomUUID(),
      title: 'Boarding bell',
      text: '## Signal from the pier\n\nPlayers can board when the amber lantern lights up.\n\n- Dim the lantern until the ferry is close.\n- Light it when the gate opens.\n- Keep the cue visible with the sound off.',
    };
    plan.sections = [section];
    plan.documents = [
      'Station keeper',
      'Signals, tickets and the last train across the inlet',
      'Ferry schedule',
    ].map((title, i) => ({ id: randomUUID(), slug: 'page-' + i, title, parentId: 'overview' }));
    const item = store.make(plan);
    const turn = randomUUID();
    const work = join(store.folder(item.id), 'work', turn);
    mkdirSync(work, { recursive: true });
    const created = Date.now();
    writeFileSync(
      join(work, 'record.json'),
      JSON.stringify({
        id: turn,
        thread: randomUUID(),
        project: item.id,
        workspace: 'bible',
        status: 'answered',
        agent: 'local',
        mode: 'Ask',
        created,
        updated: created + 1200,
        context: {},
        images: [],
        prompt: 'How can the player spot the last ferry without sound?',
        reply:
          '### Make the boarding signal visible\n\nUse the **same lantern** on the pier and the ticket screen. Change the shape as well as the colour.\n\n| Signal | Player action |\n| --- | --- |\n| Shutter closed | Wait on the pier |\n| Lantern raised | Board the ferry |\n| Lantern lowered | Find another route |\n\nFor the next playtest, mute the game and ask the player when it is safe to board.',
        events: [{ stage: 'turn', time: created + 1000, label: 'Reviewed boarding cue' }],
      }),
    );
    const address = url + '?project=' + item.id + '&tab=bible&section=' + section.id + '&notour=1';
    const header = page.locator('.studio-top');
    const chat = page.locator('.sf-chat');
    const tree = page.locator('.bn-sidebar');
    const contents = page.locator('.bp-grid');
    const separator = (name, target = page) => target.getByRole('separator', { name, exact: true });
    const nav = 'Resize Game Bible table of contents';
    const talk = 'Resize Studio chat';
    const waitFrame = (target = page) =>
      target.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
          ),
      );
    const width = async (el) => Math.round((await el.boundingBox()).width);
    const drag = async (label, dx, target = page) => {
      const el = separator(label, target);
      await el.waitFor();
      const { x, y, width: w, height: h } = await el.boundingBox();
      const start = x + w / 2,
        top = y + h / 2;
      await target.mouse.move(start, top);
      await target.mouse.down();
      await target.mouse.move(start + dx, top, { steps: 6 });
      await target.mouse.up();
      await waitFrame(target);
    };
    const open = async () => {
      await page.goto(address);
      await page.locator('.bn-inspector').waitFor();
      await click('Collapse inspector');
      await click('Studio chat', header);
      await chat.getByLabel('Chat message', { exact: true }).waitFor();
      await waitFrame();
    };
    await page.setViewportSize({ width: 1920, height: 1080 });
    await open();
    const size = async (label, panel, expected, target = page) => {
      await waitFrame(target);
      const visible = await width(panel);
      const reported = Number(await separator(label, target).getAttribute('aria-valuenow'));
      assert.equal(visible, expected, label + ' visible width');
      assert.equal(reported, visible, label + ' handle is out of sync');
    };
    const screen = async (width, height = 900, target = page) => {
      await target.setViewportSize({ width, height });
      await waitFrame(target);
    };
    const fit = async (target = page) => {
      const outside = await target.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.bn-sidebar,.bn-inspector,.bp-grid,.sf-chat,.ch-rail,.cx-rail,.ct-window,.chat-input,.ch-bar,.cx-inspector,.bible-dock',
          ),
        ].flatMap((el) => {
          const r = el.getBoundingClientRect();
          return r.width && (r.x < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
            ? [[el.className, r.x, r.width, el.scrollWidth, innerWidth]]
            : [];
        }),
      );
      assert.deepEqual(outside, []);
    };
    const input = chat.getByLabel('Chat message', { exact: true });
    const draft = 'Keep the boarding action visible while the player reads the ticket.';
    await click('Toggle light or dark mode', header);
    await pickChatAgent(page, 'local');
    await input.fill(draft);
    await drag(talk, -610);
    await size(talk, chat, 982);
    await drag(nav, 330);
    await size(nav, tree, 580);
    assert.equal(await width(contents), 344);
    await fit();
    await shot('panel-limits');
    await drag(nav, -160);
    await size(nav, tree, 420);
    await drag(talk, 122);
    await size(talk, chat, 860);
    await fit();
    await page.mouse.move(2, 2);
    await shot('panel-docks');
    await click('Settings', header);
    const settings = page.getByRole('dialog').last();
    await settings.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成', settings);
    await fit();
    await shot('panel-docks-zh');
    await click('設定', header);
    await settings.getByLabel('介面語言').selectOption('en');
    await click('Done', settings);
    const editor = await input.elementHandle();
    await screen(1010, 720);
    await size(talk, chat, 659);
    await fit();
    await screen(1920, 1080);
    await size(talk, chat, 860);
    await size(nav, tree, 420);
    await screen(1010, 720);
    await drag(talk, 10);
    await size(talk, chat, 649);
    await screen(1920, 1080);
    await size(talk, chat, 649);
    await separator(talk).press('Shift+ArrowLeft');
    await size(talk, chat, 650);
    await separator(talk).press('ArrowLeft');
    await size(talk, chat, 666);
    assert.ok(await editor.evaluate((el) => el.isConnected));
    assert.equal(await input.innerText(), draft);
    await click('Maximize chat', chat);
    const history = 'Resize chat history';
    const rail = page.locator('.ch-rail');
    await rail.waitFor();
    await drag(history, 280);
    await size(history, rail, 574);
    await fit();
    await shot('panel-history');
    await screen(880, 710);
    await size(history, rail, 497);
    await fit();
    await screen(760, 710);
    await rail.waitFor({ state: 'hidden' });
    await screen(1920, 1080);
    await size(history, rail, 574);
    await click('Restore chat to side', chat);
    await separator(talk).waitFor();
    await size(talk, chat, 666);
    assert.equal(await input.innerText(), draft);
    await open();
    await size(talk, chat, 666);
    await size(nav, tree, 420);
    await chat.locator('.dr-note').waitFor();
    assert.equal(await input.innerText(), draft);
    await separator(talk).press('End');
    await size(talk, chat, 1569);
    assert.equal(await width(contents), 344);
    await separator(talk).press('Home');
    await size(talk, chat, 306);
    await separator(talk).dblclick();
    await size(talk, chat, 372);
    await drag(nav, 560);
    await size(nav, tree, 980);
    await separator(nav).dblclick();
    await size(nav, tree, 254);
    await screen(390, 760);
    await size(talk, chat, 359);
    await drag(talk, 32);
    await size(talk, chat, 327);
    await fit();
    await screen(1920, 1080);
    await separator(talk).dblclick();
    await click('Close chat', chat);
    await click('Expand inspector');
    const inspector = page.locator('.bn-inspector');
    await drag('Resize document inspector', -500);
    await size('Resize document inspector', inspector, 766);
    await drag(nav, 400);
    await size(nav, tree, 654);
    await fit();
    await separator('Resize document inspector').dblclick();
    await separator(nav).dblclick();
    await click('Canvas', header.locator('nav'));
    const boards = page.locator('.cx-rail');
    await drag('Resize boards sidebar', 320);
    await size('Resize boards sidebar', boards, 544);
    await click('Open Game Bible alongside', header);
    await drag('Resize Game Bible drawer', -520);
    await size('Resize Game Bible drawer', page.locator('.bible-dock').locator('..'), 1020);
    await fit();
    await click('Close Game Bible drawer');
    await click('Inspector', header);
    await drag('Resize selection inspector', -410);
    await size('Resize selection inspector', page.locator('.cx-inspector'), 724);
    await click('Close inspector');
    await header.getByTitle('Open docked Review Queue beside workspace').click();
    await drag('Resize Review Queue', -500);
    await size('Resize Review Queue', page.getByLabel('Review Queue', { exact: true }), 920);
    await click('Close Review Queue');
    await size('Resize boards sidebar', boards, 544);
    assert.equal(store.get(item.id).revision, item.revision);
    await separator('Resize boards sidebar').dblclick();
    await click('Project tools', boards);
    await click('Flow', boards);
    await click('Expand story & rules sidebar');
    await drag('Resize story and rules sidebar', 240);
    await size('Resize story and rules sidebar', page.getByLabel('Story and mechanics navigator'), 468);
    const direction = 'Resize direction panel';
    await drag(direction, -230);
    await size(direction, separator(direction).locator('+ div'), 590);
    await click('Tasks', header.locator('nav'));
    await click('New task');
    const dialog = page.getByRole('dialog').last();
    await dialog.getByLabel('Task title').fill('Check the dock signs');
    await click('Create task', dialog);
    await drag('Resize task details', -430);
    await size('Resize task details', page.locator('.tk-detail'), 748);
    await separator('Resize task details').dblclick();
    await size('Resize task details', page.locator('.tk-detail'), 318);
    if (process.argv.includes('--hotaru')) {
      await click('My projects', header);
      await click('Open Hotaru Crossing');
      await page.locator('.rv-proof').waitFor({ timeout: 36000 });
      await click('Game UI', header.locator('nav'));
      await page.locator('.gu-stage').waitFor();
      await drag('Resize screens sidebar', 240);
      await size('Resize screens sidebar', page.locator('.gu-rail'), 446);
      await drag('Resize UI direction panel', -430);
      await size('Resize UI direction panel', page.locator('.gu-right'), 714);
      assert.ok((await width(page.locator('.gu-middle'))) >= 460);
      await click('Animations', header.locator('nav'));
      await click('Load game sprites');
      await page.locator('.an-strip').waitFor();
      await drag('Resize animation panel', -460);
      await size('Resize animation panel', page.locator('.an-side'), 745);
      await click('Sounds', header.locator('nav'));
      await page.locator('[data-cue]').first().waitFor();
      await drag('Resize sounds sidebar', 220);
      await size('Resize sounds sidebar', page.locator('.so-rail'), 422);
      await drag('Resize sound panel', -410);
      await size('Resize sound panel', page.locator('.so-right'), 720);
      assert.ok((await width(page.locator('.so-main'))) >= 536);
      console.log('Resized the sample UI, sprite timeline and sound mixer panels.');
    }
    console.log(
      'Panel dragging, minimum editor width, narrow layouts, keyboard, reset and persistent widths passed.',
    );
  },
  { agent: { available: () => false } },
  { development: process.argv.includes('--dev') },
);
