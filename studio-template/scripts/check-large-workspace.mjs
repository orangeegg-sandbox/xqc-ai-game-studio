import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { digest } from '../projects/files.mjs';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';

function largePlan() {
  const p = emptyPlan('Lantern Harbour · Systems and environment design');
  p.documents = Array.from({ length: 96 }, (_, i) => ({
    id: uid(),
    title: 'Pier ' + (i + 1) + ' · ' + ['Approach', 'Characters', 'Encounters', 'Rewards'][i % 4],
    slug: 'pier-' + (i + 1),
    parentId: 'overview',
  }));
  for (let i = 1; i < p.documents.length; i++)
    if (i % 4) p.documents[i].parentId = p.documents[i - (i % 4)].id;
  for (let i = 0; i < 160; i++) {
    const doc = i === 0 ? undefined : p.documents[(i - 1) % 96];
    const next = p.documents[(i + 6) % 96],
      link = p.documents[(i + 3) % 96];
    const text =
      'Check the tide and signal the last boat.\n\n## Navigation\n\n' +
      'Follow the harbour lights to [[' +
      next.title +
      ']]. Read the route notes in [[' +
      link.title +
      ']].\n\n' +
      Array.from({ length: 5 }, (_, n) =>
        [
          '### Checkpoint ' + (n + 1),
          'Use **the amber lamp** to signal from the landing. The ferryman turns toward the pier before slowing the boat. Keep the bridge and the landing visible together.',
          '- Talk to the gate keeper about the crossing.\n- Recover a lost pass and update the journal.\n- Reach the next station before the water rises.',
          '每次漲潮都會改變小船停靠的位置。留意橋頭的警示燈，黃燈亮起時才登船。',
        ].join('\n\n'),
      ).join('\n\n');
    p.sections.push({ id: uid(), title: 'Landing ' + (i + 1), text, ...(doc ? { document: doc.id } : {}) });
  }
  p.boards = Array.from({ length: 10 }, (_, n) => {
    const cards = Array.from({ length: n ? 80 : 180 }, (_, i) => ({
      id: uid(),
      title: 'Landing ' + (n + 1) + ' · ' + (i + 1),
      text: '**Signal the ferry**\n\n1. Check the tide.\n2. Meet the keeper.\n3. Choose a route.',
      image: null,
      x: (i % 15) * 340 + 80,
      y: Math.floor(i / 15) * 260 + 70,
      kind: 'idea_card',
      width: 275,
      color: ['mint', 'lilac', 'apricot'][i % 3],
      ...(i % 8 === 7 ? { reference: p.sections[(i + n) % 160].id } : {}),
    }));
    const edges = cards.slice(1).map((card, i) => ({
      id: uid(),
      from: cards[i].id,
      to: card.id,
      tone: 'human',
      label: 'Route ' + (i + 1),
    }));
    return {
      id: uid(),
      title: 'Route ' + (n + 1) + ' · Pier connections',
      cards,
      edges,
      camera: { scale: 1, pan: { x: 52, y: 40 } },
    };
  });
  return p;
}

const observe = () => {
  const blank = () => ({ events: {}, long: [] });
  window.__check = blank();
  const observer = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__check.long.push(e.duration);
  });
  observer.observe({ type: 'longtask' });
  for (const key of ['keydown', 'input', 'click', 'mousemove'])
    window.addEventListener(
      key,
      (e) => {
        if (key === 'mousemove' && !e.buttons) return;
        const target = window.__check;
        const start = e.timeStamp;
        // A lazy tab can paint a loading indicator before any cards or
        // document text exist. Measure the actual destination separately.
        if (key === 'click' && e.target.closest('.studio-top nav button')) {
          const tab = e.target.closest('button').textContent.trim();
          const selector = tab === 'Canvas' ? '[data-card-box]' : '[data-bible-pane] .ProseMirror';
          if (tab === 'Canvas' || tab === 'Game Bible') {
            const ready = () => {
              if (window.__check !== target) return;
              if (!document.querySelector('[data-workspace-view] ' + selector))
                return requestAnimationFrame(ready);
              setTimeout(() => {
                const elapsed = performance.now() - start;
                (target.events[tab] ??= []).push(elapsed);
                (target.events.workspace ??= []).push(elapsed);
              }, 0);
            };
            requestAnimationFrame(ready);
          }
        }
        requestAnimationFrame(() =>
          setTimeout(() => {
            (target.events[key] ??= []).push(performance.now() - start);
          }, 0),
        );
      },
      true,
    );
};

const profile = process.argv.includes('--profile');
const recordOnly = process.argv.includes('--baseline');
const development = process.argv.includes('--dev');
const output = {};
const p = (entries, q) =>
  Math.round(
    [...(entries ?? [])].sort((a, b) => a - b)[Math.max(0, Math.ceil((entries?.length ?? 0) * q) - 1)] ?? 0,
  );
await fixture(
  async ({ root, page, url, context, click, button, save, shot }) => {
    const store = createStore(root);
    const plan = largePlan();
    const art = readFileSync('public/harbour-target.png');
    const hash = digest(art),
      remoteCard = plan.boards[0].cards[177];
    remoteCard.image = hash;
    remoteCard.kind = 'image_ref';
    remoteCard.text = '**Lighting** · Match the glow.';
    let artReads = 0;
    page.on('request', (r) => {
      if (r.url().endsWith('/images/' + hash)) artReads++;
    });
    const item = store.make(plan, new Map([[hash, art]]));
    const read = () => store.get(item.id);
    const header = page.locator('.studio-top'),
      tree = page.locator('.bn-tree nav');
    const editor = page.locator('[data-bible-pane] .ProseMirror').first();
    const clip = page.locator('[data-workspace-view]');
    const nav = (name) => click(name, header.locator('nav'));
    page.setDefaultTimeout(24000);
    await page.addInitScript(observe);
    const debug = profile ? await context.newCDPSession(page) : undefined;
    if (debug) await debug.send('Profiler.enable');
    const settle = () =>
      page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 25))),
          ),
      );
    const measure = async (label, event, fn) => {
      await settle();
      if (debug) await debug.send('Profiler.start');
      await page.evaluate(() => {
        window.__check = { events: {}, long: [], start: performance.now() };
      });
      await fn();
      const elapsed = await page.evaluate(() => Math.round(performance.now() - window.__check.start));
      await settle();
      const { events, long } = await page.evaluate(() => window.__check);
      const samples = events[event] ?? [];
      assert.ok(samples.length, label + ' did not record any ' + event + ' events.');
      output[label] = {
        elapsed,
        events: samples.length,
        median: p(samples, 0.5),
        p95: p(samples, 0.95),
        longTasks: long.length,
        worstTask: p(long, 1),
      };
      if (events.Canvas || events['Game Bible']) {
        for (const tab of ['Canvas', 'Game Bible']) {
          const times = events[tab];
          if (times)
            output[label][tab] = { events: times.length, median: p(times, 0.5), p95: p(times, 0.95) };
        }
      }
      console.log(label, JSON.stringify(output[label]));
      if (debug) {
        const timing = (await debug.send('Profiler.stop')).profile;
        writeFileSync('../.studio/checks/large-' + label + '.cpuprofile', JSON.stringify(timing));
      }
    };
    const host = url + '?project=' + item.id + '&view=bible&tab=bible&notour=1';
    console.log('Large project fixture', Buffer.byteLength(JSON.stringify(plan)), 'bytes');
    await page.goto(host);
    await editor.waitFor();
    await tree.waitFor();
    await page.waitForTimeout(900);
    const home = plan.sections[0];
    const target = plan.documents[0];
    const pick = async (doc) => {
      await click(doc.title, tree);
      await page.locator('[data-bible-pane] article h1').filter({ hasText: doc.title }).waitFor();
      await editor.waitFor();
    };
    const tick = async (target, text) => {
      await target.focus();
      await page.keyboard.press('Control+Home');
      await settle();
      await measure(text.startsWith('Pier') ? 'typing' : 'dockedTyping', 'input', () =>
        page.keyboard.type(text, { delay: 6 }),
      );
      await save();
      assert.ok(await target.textContent().then((v) => v.includes(text.trim())), text);
    };
    const words = 'Pier access granted. ';
    await tick(editor, words);
    assert.ok(read().plan.sections[0].text.includes(words.trim()), 'Rich text edit did not save');
    await measure('documents', 'click', async () => {
      for (const index of [0, 1, 2, 3, 0]) await pick(plan.documents[index]);
    });
    await click('Studio chat', header);
    await page.locator('.sf-chat').waitFor();
    await tick(editor, 'Signal received. ');
    assert.ok(
      read()
        .plan.sections.find((s) => s.document === target.id)
        .text.includes('Signal received.'),
      'Docked edit did not save',
    );
    await click('Close chat');
    await measure('toCanvas', 'click', async () => {
      await nav('Canvas');
      await page.locator('[data-card-box]').first().waitFor();
    });
    const card = plan.boards[0].cards[0];
    const node = page.locator('[data-card-box="' + card.id + '"]');
    const viewport = page.getByLabel('Ideas canvas', { exact: true });
    await node.waitFor();
    await page.waitForTimeout(800);
    const cardBox = await node.boundingBox();
    const counts = {
      cards: await page.locator('[data-card-box]').count(),
      dom: await page.locator('*').count(),
    };
    console.log('Mounted cards and DOM nodes', counts);
    if (!recordOnly) assert.equal(artReads, 0, 'Distant cards must not download their images upfront.');
    if (!recordOnly)
      assert.ok(
        counts.cards < 45,
        'Keep offscreen cards available through search without mounting their editors.',
      );
    const x = cardBox.x + 25,
      y = cardBox.y + 7;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await measure('drag', 'mousemove', () => page.mouse.move(x + 90, y + 55, { steps: 18 }));
    if (!recordOnly) {
      await page.waitForTimeout(450);
      assert.equal(
        read().plan.boards[0].cards[0].x,
        card.x,
        'A drag preview must not publish intermediate revisions.',
      );
      assert.equal(Math.round((await node.boundingBox()).x - cardBox.x), 90);
    }
    await page.mouse.up();
    await page.waitForTimeout(80);
    await save();
    const moved = read().plan.boards[0].cards[0];
    assert.equal(moved.x, card.x + 90, 'Card did not move in logical pixels');
    assert.equal(moved.y, card.y + 55);
    await page.keyboard.press('Control+z');
    await save();
    const after = read().plan.boards[0].cards[0];
    if (!recordOnly) assert.deepEqual([after.x, after.y], [card.x, card.y], 'One drag must be one undo step');
    await viewport.focus();
    await page.keyboard.down('Space');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await measure('pan', 'mousemove', () => page.mouse.move(x - 66, y + 70, { steps: 18 }));
    await page.mouse.up();
    await page.keyboard.up('Space');
    await measure('toBible', 'click', async () => {
      await nav('Game Bible');
      await tree.waitFor();
      await editor.waitFor();
    });
    if (!recordOnly) {
      const first = plan.documents[1].title;
      await button(first, tree).focus();
      await page.keyboard.press('Tab');
      assert.ok(
        await button('Add child document · ' + first, tree).evaluate((el) => document.activeElement === el),
      );
      await page.keyboard.press('Tab');
      assert.ok(
        await button('Document actions · ' + first, tree).evaluate((el) => document.activeElement === el),
      );
      const hovered = plan.documents[3].title;
      await button(hovered, tree).hover();
      await click('Document actions · ' + hovered, tree);
      await page.getByRole('menu', { name: 'Document actions' }).waitFor();
      await page.keyboard.press('Escape');
    }
    if (process.argv.includes('--switches')) {
      const revision = read().revision;
      const chat = page.locator('.sf-chat');
      for (const docked of [false, true]) {
        const label = docked ? 'switchesWithChat' : 'switches';
        await measure(label, 'workspace', async () => {
          for (let i = 0; i < 7; i++) {
            // Older builds closed the dock when returning to Game Bible.
            if (docked && !(await chat.isVisible())) {
              await click('Studio chat', header);
              await chat.waitFor();
              await settle();
            }
            await nav('Canvas');
            await node.waitFor();
            await settle();
            assert.equal(await chat.isVisible(), docked);
            await nav('Game Bible');
            await editor.waitFor();
            await settle();
            if (!recordOnly) assert.equal(await chat.isVisible(), docked);
          }
        });
        for (const tab of ['Canvas', 'Game Bible'])
          assert.equal(output[label][tab]?.events, 7, label + ' failed to render ' + tab);
        if (docked && (await chat.isVisible())) await click('Close chat');
      }
      assert.equal(read().revision, revision, 'Changing workspaces must not change the design');
    }
    await click('Toggle light or dark mode', header);
    await click('Studio chat', header);
    await page.locator('.sf-chat').waitFor();
    const issues = [];
    for (const width of [1366, 1100, 1024, 920, 820, 740]) {
      await page.setViewportSize({ width, height: 650 });
      await settle();
      const sizes = await page.evaluate(() => {
        const top = document.querySelector('.studio-top'),
          bar = top.querySelector('nav');
        const editor = document.querySelector('[data-bible-pane] .ProseMirror');
        const pane = document.querySelector('[data-bible-pane]');
        const dock = document.querySelector('.sf-chat');
        const scope = dock.querySelector('.ct-heading .chat-location b');
        const inputs = [...top.querySelectorAll('button')].filter((n) => n.getBoundingClientRect().width);
        const close = dock.querySelector('button[aria-label="Close chat"]');
        const rect = close.getBoundingClientRect();
        return {
          close: close.contains(
            document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2),
          ),
          header: top.scrollWidth - top.clientWidth,
          bar: bar.scrollWidth - bar.clientWidth,
          offscreen: inputs.filter(
            (el) => el.getBoundingClientRect().right > innerWidth + 1 || el.getBoundingClientRect().left < -1,
          ).length,
          pane: pane.clientWidth,
          editor: editor.clientWidth,
          chat: dock.clientWidth,
          clippedTitle: scope.scrollWidth - scope.clientWidth,
          collision: pane.getBoundingClientRect().right - dock.getBoundingClientRect().left,
        };
      });
      console.log('Header and dock', width, sizes);
      if (
        !sizes.close ||
        sizes.header > 1 ||
        sizes.bar > 1 ||
        sizes.offscreen ||
        sizes.clippedTitle > 1 ||
        sizes.collision > 2 ||
        sizes.editor < 170
      )
        issues.push({ width, sizes });
      if (width === 1024 || width === 820) await shot('large-bible-' + width);
    }
    if (recordOnly) await page.setViewportSize({ width: 1024, height: 640 });
    if (!recordOnly) {
      await click('Section actions · Landing 2');
      await button('Record decision').first().waitFor();
      await click('Section actions · Landing 2');
      await click('Expand table of contents');
      await tree.waitFor();
      await pick(plan.documents[4]);
      await tree.waitFor({ state: 'hidden' });
      await click('Expand table of contents');
      await button('Collapse table of contents').click();
      await tree.waitFor({ state: 'hidden' });
      await page.setViewportSize({ width: 610, height: 660 });
      await settle();
      assert.ok(
        await clip.evaluate((n) => n.hasAttribute('inert')),
        'The overlay must not leave covered controls interactive.',
      );
    }
    await click('Close chat');
    await page.setViewportSize({ width: 1440, height: 850 });
    await nav('Canvas');
    await viewport.waitFor();
    const far = plan.boards[0].cards[178];
    const farNode = page.locator('[data-card-box="' + far.id + '"]');
    if (!recordOnly) assert.equal(await farNode.count(), 0);
    await page.getByLabel('Search boards and cards', { exact: true }).fill(far.title);
    await click(far.title, page.locator('.cx-rail'));
    const farEditor = farNode.locator('.ProseMirror');
    await farEditor.waitFor();
    const picture = page.locator('[data-card-box="' + remoteCard.id + '"] img').first();
    await picture.waitFor();
    await picture.evaluate((img) => img.decode());
    assert.ok(artReads > 0, 'Entering a new area loads its pictures.');
    if (!recordOnly) {
      const photo = page.locator('[data-card-box="' + remoteCard.id + '"]');
      await photo.locator('[data-card-markdown] strong').filter({ hasText: 'Lighting' }).waitFor();
      await button('Image caption', photo).press('Enter');
      const caption = photo.locator('.ProseMirror');
      await caption.focus();
      await caption.press('Control+End');
      await page.keyboard.type(' Keep the lamp warm.');
      await save();
      assert.match(read().plan.boards[0].cards[177].text, /Keep the lamp warm/);
      await button('Content', farNode).press('Enter');
    }
    await farEditor.focus();
    await page.keyboard.press('Control+End');
    const more = 'Spot the marker.';
    await measure('cardTyping', 'input', () => page.keyboard.type(' ' + more, { delay: 6 }));
    await save();
    assert.ok(read().plan.boards[0].cards[178].text.includes(more));
    assert.equal(read().plan.boards[0].cards.length, 180);
    const farPosition = async () => {
      const card = await farNode.boundingBox();
      const board = await viewport.boundingBox();
      return [card.x - board.x, card.y - board.y, card.width].map(Math.round);
    };
    const found = await farPosition();
    await nav('Game Bible');
    await editor.waitFor();
    await nav('Canvas');
    await viewport.waitFor();
    if (!recordOnly) {
      await farEditor.waitFor();
      assert.deepEqual(await farPosition(), found, 'Returning to Canvas changed the pan or zoom');
      // A Strict Mode effect replay must not overwrite the previous position.
      await page.reload();
      await farNode.waitFor();
      await page
        .locator('[data-card-box="' + remoteCard.id + '"] [data-card-markdown]')
        .filter({ hasText: 'Keep the lamp warm.' })
        .waitFor();
      await settle();
      assert.deepEqual(await farPosition(), found, 'Refreshing changed the pan or zoom');
    }
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Studio chat', header);
    await page.locator('.sf-chat').waitFor();
    await shot('large-canvas-dock');
    if (!recordOnly) {
      const card = await farNode.boundingBox();
      const board = await viewport.boundingBox();
      assert.equal(Math.round(card.width), found[2], 'A new dock should not shrink a large board.');
      assert.ok(card.x + card.width <= board.x + board.width - 14, 'Chat covered the selected card.');
      assert.ok(
        card.y + card.height <= board.y + board.height - 60,
        'Zoom controls covered the active card.',
      );
    }
    await click('Close chat');
    await nav('Game Bible');
    await editor.waitFor();
    await page.reload();
    await editor.waitFor();
    assert.ok(read().plan.sections[0].text.includes(words.trim()));
    assert.ok(read().plan.boards[0].cards[178].text.includes(more));
    assert.ok(
      read()
        .plan.sections.find((s) => s.document === target.id)
        .text.includes('Signal received.'),
    );
    if (!recordOnly) {
      await page.setViewportSize({ width: 1440, height: 800 });
      await nav('Tasks');
      const tasks = button('Tasks', header.locator('nav'));
      for (const width of [390, 660, 340]) {
        await page.setViewportSize({ width, height: 690 });
        await settle();
        assert.ok(
          await tasks.evaluate((el) => {
            const tab = el.getBoundingClientRect();
            const rail = el.closest('nav').getBoundingClientRect();
            return el.getAttribute('aria-pressed') === 'true' && tab.width > 0 &&
              tab.left >= rail.left && tab.right <= rail.right;
          }),
          'The active tab left the navigation bar at ' + width + ' px.',
        );
      }
    }
    const report = { output, issues, counts };
    writeFileSync(
      '../.studio/checks/large-workspace' + (recordOnly ? '-baseline' : '') + '.json',
      JSON.stringify(report, null, 2),
    );
    if (!recordOnly) assert.deepEqual(issues, []);
    console.log('Large workspace checks finished.');
  },
  {
    agent: {
      available: () => false,
      run() {
        throw Error('No provider calls');
      },
    },
  },
  { development },
);
