import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { fixture, pickChatAgent, pickMode } from './studio-browser.mjs';
import { lanternSheet, wave } from './creative-fixture.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { digest } from '../projects/files.mjs';
import { createObject } from '../projects/objects.mjs';
import { emptyScreen, makeLayer } from '../projects/screen-layout.mjs';
import { checkWave } from '../projects/hotaru-audio.mjs';

const announced = [];
process.env.NODE_ENV ??= 'development';

await fixture(
  async ({ root, url, page, context, save, click, button, shot }) => {
    const store = createStore(root),
      plan = emptyPlan('Lantern Harbour');
    const screen = createObject(plan, { kind: 'interface', title: 'Departure gate', body: '' });
    const image = readFileSync('public/harbour-target.png'),
      hash = digest(image);
    const frame = (screen.layout = emptyScreen());
    const action = {
      ...makeLayer(frame, 'button', 'Board ferry'),
      x: 868,
      y: 540,
      width: 320,
      height: 92,
      fill: '#584ba6',
    };
    frame.layers = [makeLayer(frame, 'image', 'Pier', hash, true), action];
    const item = store.make(plan, new Map([[hash, image]]));
    const read = () => store.get(item.id).plan;
    const c = () => read().creative;
    page.setDefaultTimeout(15000);
    await page.goto(url + '?project=' + item.id + '&tab=anim-mocap&notour=1');
    const header = page.locator('.studio-top'),
      main = page.locator('.mc-root'),
      dialog = page.getByRole('dialog').last();
    const field = (name, scope = main) => scope.getByLabel(name, { exact: true });
    const number = async (name, n, scope) => {
      const node = field(name, scope);
      await node.fill(String(n));
      await node.blur();
    };
    const nav = async (title) => click(title, header.locator('nav'));
    const download = async (name, p = page) => {
      const result = p.waitForEvent('download');
      await click(name, p.getByRole('dialog').last());
      const data = await result;
      assert.equal(await data.failure(), null);
      return readFileSync(await data.path());
    };
    await button('Open Assets', main).waitFor();
    await nav('Sounds');
    await click('Event mixer');
    await button('New event', main).waitFor();
    assert.equal(c(), undefined);
    await nav('Animations');
    await click('New clip', main);
    await field('Sprite sheet file', dialog).setInputFiles({
      name: 'Signal lantern.png',
      mimeType: 'image/png',
      buffer: lanternSheet(4),
    });
    await page.waitForFunction(() => document.querySelector('[aria-label="Columns"]')?.value === '8');
    await click('Create clip', dialog);
    const canvas = field('Sprite preview');
    await canvas.waitFor();
    assert.equal(await canvas.evaluate((c) => c.width), 256, 'Atlas cell size must survive import.');
    await save();
    assert.equal(c().clips[0].times.length, 8);
    assert.equal(read().assets[0].selected, null);
    assert.equal(c().clips[0].sheet, read().assets[0].versions[0].id);
    await number('Last cell', 7);
    await save();
    assert.equal(c().clips[0].times.length, 7);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(c().clips[0].times.length, 8);
    await click('Frame 3', main);
    await button('Frame 5', main).click({ modifiers: ['Shift'] });
    await number('Frame duration (ms)', 185);
    await save();
    assert.deepEqual(c().clips[0].times, [100, 100, 185, 185, 185, 100, 100, 100]);
    await click('All frames', main);
    assert.equal(await field('Frame duration (ms)').inputValue(), '');
    await number('Frame duration (ms)', 100);
    await save();
    assert.ok(c().clips[0].times.every((ms) => ms === 100));
    await page.keyboard.press('Control+z');
    await save();
    assert.deepEqual(c().clips[0].times, [100, 100, 185, 185, 185, 100, 100, 100]);
    await click('Frame 4', main);
    await click('Play animation', main);
    await page.waitForFunction(() =>
      ['1', '2'].includes(document.querySelector('.mc-sprite canvas').dataset.frame),
    );
    await click('Pause animation', main);
    await click('Frame 3', main);
    await shot('creative-clip');
    await click('Studio chat', header);
    await page.locator('[data-chat-scope=clip]').filter({ hasText: 'Signal lantern' }).waitFor();
    await click('Close chat');
    await click('Bind event', main);
    await field('Event name', dialog).fill('Boarding chime');
    await click('Create event', dialog);
    await button('Play event', main).waitFor();
    await save();
    assert.equal(c().events[0].clip, c().clips[0].id);
    assert.equal(c().events[0].frame, 2);
    const track = async (key, name) => {
      const count = await main.locator('.mc-track').count();
      await field('Track file').setInputFiles({ name, mimeType: 'audio/wav', buffer: wave(key) });
      await main.locator('.mc-track').nth(count).waitFor();
      await main.locator('.mc-track .so-wave').nth(count).locator('i').first().waitFor();
      await save();
    };
    await track('light', 'Departure bell.wav');
    await track('step', 'Ticket stamp.wav');
    const second = main.locator('.mc-track').nth(1);
    await number('Delay (ms)', 328, second);
    await number('Pitch (st)', 4, second);
    await field('Volume', second).fill('56');
    await field('Master volume').fill('67');
    await field('Screen').selectOption(screen.id);
    await field('Target layer').selectOption(action.id);
    await field('Effect').selectOption('shake');
    await field('UI cue preview').waitFor();
    await click('Mute track', second);
    await save();
    assert.equal(c().events[0].tracks[1].muted, true);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(c().events[0].tracks[1].muted, false);
    assert.equal(c().events[0].master, 67);
    assert.equal(c().events[0].tracks[1].pitch, 4);
    assert.equal(c().events[0].tracks[1].delay, 328);
    const before = read();
    await click('Toggle light or dark mode', header);
    await shot('creative-event');
    await click('Play event', main);
    await page.waitForFunction(
      () => document.querySelector('.mc-ui-preview canvas[aria-hidden]')?.getAnimations().length,
    );
    await page.waitForFunction(() => Number(document.querySelector('.mc-sprite canvas')?.dataset.frame) > 3);
    await click('Stop', main);
    assert.deepEqual(read(), before);
    await page.reload();
    await field('Event name').waitFor();
    assert.equal(await field('Event name').inputValue(), 'Boarding chime');
    assert.equal(await field('Target layer').inputValue(), action.id);
    await click('Studio chat', header);
    await page.locator('[data-chat-scope=cue]').filter({ hasText: 'Boarding chime' }).waitFor();
    await click('Close chat');
    await click('Export engine pack', main);
    assert.equal(await button('Download ZIP', dialog).count(), 0);
    await click('Select for export', dialog);
    await save();
    assert.ok(read().assets.every((a) => a.selected === a.versions[0].id));
    const zip = unzipSync(await download('Download ZIP'));
    const meta = JSON.parse(Buffer.from(zip['cue.json']).toString('utf8'));
    assert.ok(zip['project.godot'] && zip['godot/Example.tscn'] && zip['godot/StudioCue.gd']);
    assert.ok(zip[meta.clip.sheet + '.import'] && zip['mix.wav.import']);
    assert.equal(meta.event.atMs, 200);
    assert.equal(meta.event.ui.effect, 'shake');
    assert.equal(meta.event.ui.layer, action.id);
    assert.equal(meta.event.tracks.length, 2);
    assert.equal(meta.event.tracks[1].gain, 56);
    assert.ok(checkWave(zip['mix.wav']));
    await click('Export engine pack', main);
    assert.deepEqual(await download('Mix WAV'), Buffer.from(zip['mix.wav']));
    const example = await context.newPage();
    const base = url + '__studio_cue_example__/';
    await example.route(base + '**', async (route) => {
      const path = route.request().url().slice(base.length);
      assert.ok(Object.hasOwn(zip, path), path);
      await route.fulfill({
        body: Buffer.from(zip[path]),
        contentType: {
          html: 'text/html',
          mjs: 'text/javascript',
          json: 'application/json',
          png: 'image/png',
          wav: 'audio/wav',
        }[path.split('.').at(-1)],
      });
    });
    await example.goto(base + 'index.html');
    await example.getByText('Ready').waitFor();
    await click('Play', example);
    await example.getByText('Triggered').waitFor();
    assert.equal(
      await example.locator('#sprite').evaluate(
        (c) =>
          c.width === 256 &&
          c
            .getContext('2d')
            .getImageData(0, 0, c.width, c.height)
            .data.some((n) => n > 0),
      ),
      true,
    );
    await example.getByText('Ready').waitFor({ timeout: 9000 });
    await example.close();
    await page.bringToFront();
    await click('Duplicate event', main);
    await save();
    assert.equal(c().events.length, 2);
    await click('Delete event', main);
    await click('Delete', dialog);
    await save();
    assert.equal(c().events.length, 1);
    await click('Human only', main);
    await save();
    await click('Export engine pack', main);
    await dialog.getByText('Human only items stay out of engine packs.').waitFor();
    await click('Close', dialog);
    await click('Human only', main);
    await save();
    await click('Edit clip', main);
    await click('Export engine pack', main);
    const clip = unzipSync(await download('Download ZIP'));
    assert.ok(clip['player.mjs']);
    assert.ok(clip['godot/StudioCue.gd']);
    assert.equal(clip['mix.wav.import'], undefined);
    assert.equal(clip['mix.wav'], undefined);
    await click('Delete clip', main);
    await click('Delete', dialog);
    await save();
    assert.equal(c().events[0].clip, null);
    assert.equal(c().events[0].tracks.length, 2);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(c().events[0].clip, c().clips[0].id);
    await main.locator('.mc-binding').first().click();
    await field('Master volume').waitFor();
    await click('Create task', main);
    assert.match(await dialog.locator('select option:checked').innerText(), /Event mixer · Boarding chime/);
    await click('Create task', dialog);
    await click('Open linked item');
    await field('Master volume').waitFor();
    await save();
    const chat = page.locator('.sf-chat');
    await click('Studio chat', header);
    await pickChatAgent(page, 'local');
    await pickMode(page, 'Plan');
    await click('Project access', chat);
    await click('Edit project', chat.locator('.ct-access-options'));
    await field('Chat message', chat).fill('Set track 2 volume to 42%');
    await click('Send plan', chat);
    await button('Approve plan', chat).waitFor();
    assert.equal(c().events[0].tracks[1].gain, 56);
    await click('Approve plan', chat);
    await chat.locator('.chat-turn[data-status=updated]').waitFor();
    assert.equal(c().events[0].tracks[1].gain, 42);
    await click('Undo this change', chat);
    await click('Confirm restore');
    await chat.locator('.chat-turn[data-status=restored]').waitFor();
    assert.equal(c().events[0].tracks[1].gain, 56);
    await click('Close chat', chat);
    await click('Edit clip', main);
    await click('Studio chat', header);
    await pickMode(page, 'Auto');
    await field('Chat message', chat).fill('設定第1至2幀為120毫秒');
    await click('Run Auto', chat);
    await chat.locator('.chat-turn[data-status=updated]').last().waitFor();
    assert.deepEqual(c().clips[0].times.slice(0, 2), [120, 120]);
    await click('Close chat', chat);
    await main.locator('.mc-binding').first().click();
    await field('Master volume').waitFor();
    const saved = read();
    await click('Settings', header);
    await field('Interface language', dialog).selectOption('zh-Hant');
    await click('關閉', dialog);
    await page.setViewportSize({ width: 1024, height: 640 });
    await shot('creative-event-zh');
    await checkEditor();
    await click('Studio 對話', header);
    for (const width of [1024, 892, 1370]) {
      await page.setViewportSize({ width, height: 680 });
      await checkEditor();
    }
    await click('收起對話');
    await click('編輯片段', main);
    await page.setViewportSize({ width: 1024, height: 640 });
    await shot('creative-clip-zh');
    await field('片段名稱').waitFor();
    await checkEditor();
    assert.deepEqual(read(), saved);
    async function checkEditor() {
      assert.equal(await main.evaluate((n) => getComputedStyle(n).containerName), 'creative');
      assert.ok(await main.evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
      assert.ok(await main.locator('.mc-editor').evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
      assert.ok(
        await main.locator('.mc-inspector').evaluate((n) => {
          const boxes = [...n.querySelectorAll('input,select')].map((input) => input.getBoundingClientRect());
          return boxes.every((a, i) =>
            boxes
              .slice(i + 1)
              .every((b) => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom),
          );
        }),
        'Inspector controls must stay clear of each other.',
      );
    }
    await page.setViewportSize({ width: 1366, height: 840 });
    await click('設定', header);
    await dialog
      .locator('select')
      .filter({ has: page.locator('option[value=en]') })
      .first()
      .selectOption('en');
    await click('Collaboration', dialog);
    assert.equal(await dialog.getByRole('switch', { name: 'Guest AI access' }).isChecked(), false);
    await click('Host session', dialog);
    await page.getByLabel('Invite link', { exact: true }).waitFor({ timeout: 90000 });
    const invite = await page.getByLabel('Invite link', { exact: true }).inputValue();
    assert.equal(new URL(invite).hostname, '127.0.0.1');
    const guest = await context.newPage();
    guest.setDefaultTimeout(18000);
    await guest.goto(invite);
    await guest.getByLabel('Display name').fill('Morgan');
    await guest.getByLabel('Access code').fill(announced.at(-1).split(' · ').at(-1));
    await click('Join Studio', guest);
    const guestTop = guest.locator('.studio-top');
    await click('Sounds', guestTop.locator('nav'));
    await click('Event mixer', guest);
    await field('Event name', guest).fill('Ferry departure');
    await guest.locator('.sf-save').filter({ hasText: 'Saved' }).waitFor();
    assert.equal(c().events[0].name, 'Ferry departure');
    await click('Export engine pack', guest);
    const guestZip = unzipSync(await download('Download ZIP', guest));
    assert.equal(JSON.parse(Buffer.from(guestZip['cue.json']).toString()).event.name, 'Ferry departure');
    await click('End session', dialog);
    await click('End now', dialog);
    await button('Host session', page).waitFor();
    await guest.close();
    console.log(
      'Creative checks passed for idle tabs, pixel-exact sheet sizes, timing, two tracks, UI cues, linked tasks, offline Plan and Auto, undo, privacy, approved WAV/ZIP, standalone player, a local guest editor and bilingual narrow docks.',
    );
  },
  {
    agent: { available: () => false },
    collaboration: {
      announce: (text) => announced.push(text),
      tunnel: () => {
        throw Error('No external services');
      },
    },
  },
);
