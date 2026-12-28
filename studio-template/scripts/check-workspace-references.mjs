import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { agentPlan } from '../projects/audience.mjs';

const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('No model requests');
  },
};
await fixture(
  async ({ root, page, url, click, button, shot, save }) => {
    page.setDefaultTimeout(11000);
    const store = createStore(root);
    const plan = emptyPlan('Lantern procession');
    const cue = id(),
      sky = id(),
      second = id(),
      palette = id(),
      parent = id(),
      child = id(),
      lamp = id(),
      sign = id(),
      card = id();
    plan.documents = [
      { id: parent, title: 'Art direction', slug: 'art-direction' },
      { id: child, title: 'Lanterns', slug: 'lanterns' },
    ];
    plan.sections = [
      {
        id: cue,
        title: 'Market entrance',
        text: 'Players should see the market gate from the bridge, even without the sound cue.',
      },
      {
        id: sky,
        title: 'Lighting cue',
        text: 'Raise the lantern before opening the gate. Keep its silhouette clear against the sky.',
      },
      { id: second, title: 'Sign lettering', text: 'Test readability at one tile away.', document: parent },
      {
        id: palette,
        title: 'Amber glow',
        text: 'Frame the entrance using warm paper lanterns.',
        document: child,
      },
    ];
    plan.assets = [
      [lamp, 'Market lantern'],
      [sign, 'Gate sign'],
    ].map(([id, name]) => ({
      id,
      name,
      kind: 'sprite',
      brief: 'One frame, transparent background.',
      sections: [],
      scenes: [],
      versions: [],
      selected: null,
    }));
    plan.boards[0].title = 'Market square';
    plan.boards[0].cards = [
      {
        id: card,
        title: 'Night market',
        text: 'Keep the entrance clear.',
        image: null,
        color: 'lilac',
        kind: 'idea_card',
        x: 12,
        y: 20,
      },
    ];
    plan.boards.push({ id: id(), title: 'Bridge approach', cards: [], edges: [] });
    plan.humanOnly = [sign];
    const item = store.make(plan);
    const read = () => store.get(item.id).plan;
    const link = (title) => button('Link reference · ' + title);
    const picker = page.getByRole('dialog', { name: 'Link reference' });
    const nav = page.locator('header.studio-top nav');
    const toast = page.locator('.wr-toast');
    const go = (area) => button(area, nav);
    const board = page.locator('[data-peer-board]');
    await page.goto(url + '?project=' + item.id + '&tab=bible&view=bible&notour=1');
    const tree = page.locator('.bn-tree');
    await button('Lanterns', tree).dragTo(button('Art direction', tree));
    await save();
    assert.equal(read().documents[1].parentId, parent);
    await button('Lanterns', tree).dragTo(go('Assets'));
    await click('Link here · Market lantern', picker);
    await save();
    assert.deepEqual(read().assets[0].sections, [palette]);
    assert.equal(read().documents[1].parentId, parent);
    // The same picker is reachable from the document's keyboard menu.
    const overview = button('Overview & Core Loop', tree);
    await overview.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'Link reference' }).click();
    await picker.getByLabel('Section to link').selectOption(cue);
    await button('Pin here · Market square', picker).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(read().boards[0].cards.length, 1);
    await button('Overview & Core Loop', tree).click();
    await page.keyboard.press('Control+k');
    const quick = page.getByRole('combobox', { name: 'Search Studio' });
    await quick.fill('Link current selection');
    await page.getByRole('option', { name: /Link current selection/ }).waitFor();
    await quick.press('Enter');
    await picker.waitFor();
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'hidden' });
    // A cross-tab drag highlights an eligible destination and leaves the
    // current workspace in place until the author explicitly opens the result.
    await link('Market entrance').hover();
    await page.mouse.down();
    await go('Canvas').hover();
    await go('Canvas').hover();
    await nav.locator('[data-reference-tab="canvas"][data-reference-over]').waitFor();
    await shot('reference-drag');
    await page.mouse.up();
    await picker.waitFor();
    await shot('reference-destination');
    await click('Pin here · Bridge approach', picker);
    await save();
    assert.equal(read().boards[1].cards[0].reference, cue);
    await click('Undo', toast);
    await save();
    assert.equal(read().boards[1].cards.length, 0);
    await go('Canvas').click();
    const handle = link('Night market');
    assert.match(await page.locator('[data-card-count]').innerText(), /1 card\b/);
    const originalCard = page.locator('[data-card-box="' + card + '"]');
    await click('Fit All', board);
    // An external drag of a matching MIME type carries no authority.
    const forged = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.setData('application/x-studio-reference', crypto.randomUUID());
      return data;
    });
    await board.dispatchEvent('drop', { dataTransfer: forged });
    assert.equal(await picker.count(), 0);
    await forged.dispose();
    await originalCard.hover({ position: { x: 85, y: 10 } });
    const box = await originalCard.boundingBox();
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 100, { steps: 7 });
    await page.mouse.up();
    await page.waitForFunction(
      (x) => document.querySelector('[data-card-box]').getBoundingClientRect().x > x + 80,
      box.x,
    );
    await save();
    assert.ok(read().boards[0].cards[0].x > plan.boards[0].cards[0].x);
    await page.keyboard.press('Control+z');
    await save();
    assert.deepEqual(read().boards[0].cards[0], plan.boards[0].cards[0]);
    const transfer = await page.evaluateHandle(async () => {
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 16;
      const blob = await new Promise((ok) => c.toBlob(ok));
      const data = new DataTransfer();
      data.items.add(new File([blob], 'paper.png', { type: 'image/png' }));
      return data;
    });
    await board.dispatchEvent('drop', { dataTransfer: transfer, clientX: 912, clientY: 440 });
    await link('paper').waitFor();
    await save();
    assert.equal(read().boards[0].cards.at(-1).kind, 'image_ref');
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(read().boards[0].cards.length, 1);
    await transfer.dispose();
    await handle.dragTo(go('Game Bible'));
    await picker.getByLabel('Find a reference').fill('lighting');
    await click('Link here · Lighting cue', picker);
    await save();
    assert.deepEqual(read().intelligence.dependencies, [{ subject: card, depends: sky, reason: '' }]);
    assert.equal(await handle.getAttribute('data-linked'), 'true');
    assert.deepEqual(read().boards[0].cards[0], plan.boards[0].cards[0]);
    await handle.press('Enter');
    await click('Linked 1', picker);
    await shot('reference-card');
    await click('Unlink · Lighting cue', picker);
    await click('Confirm unlink', picker);
    await save();
    assert.equal(read().intelligence.dependencies.length, 0);
    await click('Undo', toast);
    await save();
    assert.equal(read().intelligence.dependencies.length, 1);
    await click('Open Game Bible alongside', nav);
    await link('Market entrance').dragTo(page.locator('[data-card-box="' + card + '"]'));
    await save();
    assert.ok(read().intelligence.dependencies.some((d) => d.subject === card && d.depends === cue));
    await link('Lighting cue').dragTo(board, { targetPosition: { x: 444, y: 330 } });
    await save();
    const pin = read().boards[0].cards.find((c) => c.reference === sky);
    assert.ok(pin);
    await page.locator('[data-source="' + sky + '"]').waitFor();
    await click('Close', toast);
    await shot('reference-alongside');
    await handle.dragTo(page.locator('section[data-section-id="' + sky + '"]'));
    await toast.getByText(/Already linked/).waitFor();
    assert.equal(read().intelligence.dependencies.length, 2);
    await click('Close', toast);
    await go('Assets').click();
    const asset = page.locator('[data-reference-source="asset"][data-reference-asset="' + sign + '"]');
    if (await button('Open Game Bible alongside', nav).isVisible())
      await click('Open Game Bible alongside', nav);
    await link('Lighting cue').dragTo(asset);
    await save();
    assert.deepEqual(read().assets[1].sections, [sky]);
    await click('Undo', toast);
    await save();
    assert.deepEqual(read().assets[1].sections, []);
    await asset.dragTo(go('Game Bible'));
    await click('Link here · Sign lettering', picker);
    await save();
    assert.deepEqual(read().assets[1].sections, [second]);
    await asset.dragTo(go('Canvas'));
    await click('Pin here · Bridge approach', picker);
    await save();
    assert.equal(read().boards[1].cards[0].reference, sign);
    await click('Open linked item', toast);
    await page.locator('[data-source="' + sign + '"]').waitFor();
    await page.reload();
    const hiddenPin = page.locator('[data-source="' + sign + '"]');
    await hiddenPin.waitFor();
    assert.ok(
      await hiddenPin.evaluate(
        (el) =>
          el.matches('.group:has(> [data-human-only="true"])') &&
          getComputedStyle(el).borderStyle === 'dashed',
      ),
    );
    assert.equal(agentPlan(read()).boards[1].cards.length, 0);
    assert.ok(!agentPlan(read()).assets.some((asset) => asset.id === sign));
    assert.equal(read().boards[0].cards[0].text, 'Keep the entrance clear.');
    assert.equal(agentPlan(read()).intelligence.dependencies.length, 2);
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Settings');
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('深色');
    await click('完成');
    await page.locator('[data-reference-source="card"]').first().press('Enter');
    await page.getByRole('dialog', { name: '連結參考' }).waitFor();
    await click('Game Bible', page.getByRole('dialog').last());
    await shot('reference-zh');
    await page.setViewportSize({ width: 390, height: 640 });
    const panel = page.getByRole('dialog').last();
    assert.ok(
      await panel.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.getBoundingClientRect().right <= innerWidth &&
          el.querySelector('.wr-items').scrollWidth <= el.querySelector('.wr-items').clientWidth,
      ),
    );
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    console.log(
      'References verified across Game Bible, Canvas and Assets. Document moves, native card dragging, file drops, live pins, duplicate handling, keyboard, undo, reload and narrow Chinese layout passed.',
    );
  },
  { agent },
  { development: process.argv.includes('--dev') },
);
