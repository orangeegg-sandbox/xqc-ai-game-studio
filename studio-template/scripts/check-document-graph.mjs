import assert from 'node:assert/strict';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { randomUUID as id } from 'node:crypto';
const initial = (root) => {
  const store = createStore(root);
  const p = emptyPlan('Model Traveller');
  const names = ['Town Interaction System', 'Character System', 'Party System', 'Battle System'];
  p.documents = names.map((title) => ({ id: id(), title, slug: title.toLowerCase().replaceAll(' ', '-') }));
  p.sections = [
    {
      id: id(),
      title: '1. Introduction',
      text: '## Working title: Model Traveller\n\nCollect the stories of a town before its last train leaves. **Each companion** remembers a different version of the journey.',
    },
    { id: id(), title: 'Related documents', text: names.map((n) => '- [[' + n + ']]').join('\n') },
    ...p.documents.map((d, i) => ({
      id: id(),
      document: d.id,
      title: ['Town life', 'Companions', 'Making a party', 'Attack and defence'][i],
      text: [
        'Walk between the small towns.',
        'Meet the **station keeper**.',
        'Choose up to three companions.',
        '## Timing\n\nUse the [[Character System]] stats to calculate attack damage.',
      ][i],
    })),
  ];
  p.tags = ['Core', 'Loop', 'Gameplay', 'Combat', 'Draft'].map((name, i) => ({
    id: id(),
    name,
    color: ['#8779e6', '#d69e14', '#158d84', '#c44b65', '#ba8140'][i],
  }));
  p.tagged = {
    overview: [p.tags[0].id, p.tags[1].id],
    [p.documents[0].id]: [p.tags[2].id],
    [p.documents[1].id]: [p.tags[1].id],
    [p.sections.at(-1).id]: [p.tags[0].id],
    [p.documents[3].id]: [p.tags[3].id],
  };
  const item = store.make(p);
  return { store, item, names, p };
};

await fixture(async ({ page, root, click, button, url, save, shot }) => {
  page.setDefaultTimeout(10000);
  const { store, item, names, p } = initial(root);
  const [town, character, party, battle] = names;
  const overview = 'Overview & Core Loop';
  const current = () => store.get(item.id);
  const route = url + '?project=' + item.id + '&tab=bible&notour=1';
  const header = page.locator('header.studio-top'),
    bar = page.locator('.bn-sidebar'),
    nav = bar.locator('nav');
  const article = page.locator('article[data-bible]'),
    inspector = page.locator('.bn-inspector');
  const dialog = page.getByRole('dialog');
  const frame = page.locator('.bn-frame'),
    search = bar.getByRole('searchbox');
  const card = (name) => button(name, frame);
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const go = async () => {
    await page.goto(route);
    await bar.waitFor();
  };
  const tick = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  const fit = async () => {
    await tick();
    for (const box of [article, bar, frame, inspector])
      if (await box.isVisible()) {
        assert.ok(
          await box.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
          await box.getAttribute('class'),
        );
      }
  };
  const lines = async () => {
    await tick();
    // Sample actual SVG geometry in world coordinates, including rounded bends.
    assert.equal(
      await frame.evaluate((el) => {
        const cards = [...el.querySelectorAll('.bn-card')].map((c) => [
          c.offsetLeft,
          c.offsetTop,
          c.offsetWidth,
          c.offsetHeight,
        ]);
        for (const path of el.querySelectorAll('path[data-from]')) {
          const length = path.getTotalLength();
          for (let step = 1; step < length; step += 3) {
            const p = path.getPointAtLength(step);
            if (
              cards.some(([x, y, w, h]) => p.x > x + 1 && p.x < x + w - 1 && p.y > y + 1 && p.y < y + h - 1)
            )
              return false;
          }
        }
        return true;
      }),
      true,
      'No link should pass behind a document card',
    );
  };
  await go();
  await click('Toggle light or dark mode', header);
  await article.locator('.ProseMirror').first().waitFor();
  assert.equal(await bar.getByRole('navigation', { name: 'Document sections' }).count(), 0);
  await inspector.locator('.bm-outline').waitFor();
  await shot('document-inspector');
  await click('Settings', header);
  await dialog.getByLabel('Interface language').selectOption('zh-Hant');
  await click('完成', dialog);
  await fit();
  await shot('document-inspector-zh');
  await button(battle, nav).press('Shift+F10');
  await page.getByRole('menuitem', { name: '移動文件' }).click();
  await dialog.getByLabel('上層文件').waitFor();
  await shot('document-move-zh');
  await click('取消', dialog);
  assert.equal(current().plan.documents[3].parentId, undefined);
  await tab('關係圖');
  await frame.waitFor();
  await fit();
  await shot('document-map-hant');
  await click('設定', header);
  await dialog.getByLabel('介面語言').selectOption('en');
  await click('Done', dialog);
  await frame.waitFor();
  assert.equal(await article.locator('.bm-modes').count(), 0);
  assert.equal(await frame.locator('path[data-cross=false]').count(), 4);
  assert.equal(await frame.locator('path[data-cross=true]').count(), 1);
  await lines();
  const siblings = await frame
    .locator('.bn-card[data-rank="1"]')
    .evaluateAll((all) => all.map((c) => c.offsetTop));
  assert.equal(siblings.length, 4);
  assert.equal(new Set(siblings).size, 1);
  await page.mouse.move(8, 8);
  await shot('document-map');
  await page.setViewportSize({ width: 1190, height: 820 });
  await fit();
  await shot('document-map-compact');
  await card(battle).hover();
  await frame.locator('[data-relation="out"]').waitFor();
  assert.equal(await card(town).getAttribute('data-dim'), 'true');
  assert.equal(await card(character).getAttribute('data-relation'), 'out');
  assert.equal(await card(overview).getAttribute('data-relation'), 'in');
  await card(battle).click();
  await inspector.getByText(battle, { exact: true }).waitFor();
  assert.equal(await button(battle, nav).getAttribute('aria-current'), 'page');
  await click('Local', article);
  assert.equal(await frame.locator('.bn-card').count(), 3);
  await click('Left to right', article);
  await lines();
  await click('Project', article);
  await lines();
  const columns = await frame
    .locator('.bn-card[data-rank="1"]')
    .evaluateAll((all) => all.map((c) => c.offsetLeft));
  assert.equal(new Set(columns).size, 1);
  await click('Show cross-links', frame);
  assert.equal(await frame.locator('path[data-cross=true]').count(), 0);
  await click('Show cross-links', frame);
  const scale = frame.locator('.bn-scale');
  const before = await scale.innerText();
  await click('Zoom in', frame);
  assert.ok(parseInt(await scale.innerText()) > parseInt(before));
  await click('Actual size', frame);
  const viewport = await frame.boundingBox();
  await page.mouse.move(viewport.x + 8, viewport.y + 10);
  await page.mouse.down();
  await page.mouse.move(viewport.x + 8, viewport.y + viewport.height - 10, { steps: 6 });
  await page.mouse.up();
  await click(town, nav);
  await tick();
  const selected = await card(town).boundingBox();
  assert.ok(selected.y >= viewport.y && selected.y + selected.height <= viewport.y + viewport.height);
  await click(battle, nav);
  await click('Fit', frame);
  assert.equal(await scale.innerText(), before);
  await click('Top to bottom', article);
  await click('Collapse inspector');
  assert.equal(await inspector.count(), 0);
  await click('Expand inspector');
  await click('Open Doc', inspector);
  await article.locator('.ProseMirror h2').waitFor();
  await tab('Map');
  await card(character).dblclick();
  await article.locator('.bm-modes').waitFor();
  assert.equal(await article.locator('h1').innerText(), character);
  await click(overview, nav);
  await tab('Map');
  await click('Local', article);
  await tick();
  // Two clicks at one screen position, with time to render the first selection.
  const leaf = await card(town).boundingBox();
  await page.mouse.click(leaf.x + leaf.width / 2, leaf.y + leaf.height / 2);
  await inspector.getByText(town, { exact: true }).waitFor();
  await tick();
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await article.locator('.bm-modes').waitFor();
  assert.equal(await article.locator('h1').innerText(), town);
  await tab('Map');
  await card(overview).click();
  await card(battle).waitFor();
  await click('Project', article);
  await tab('Doc');
  await click(overview, nav);
  await click('Collapse · ' + overview, bar);
  assert.equal(await button(party, nav).count(), 0);
  await page.reload();
  await search.waitFor();
  assert.equal(await button(party, nav).count(), 0);
  await search.fill('Battle System');
  await button(battle, nav).waitFor();
  assert.equal(await nav.locator('[data-ancestor=true]').count(), 1);
  await search.fill('');
  assert.equal(await button(battle, nav).count(), 0);
  await click('Filter by tag', bar);
  const filter = page.getByRole('group', { name: 'Document filters' });
  for (const tag of ['Core', 'Combat'])
    await filter.getByRole('checkbox', { name: tag, exact: true }).click();
  await page.keyboard.press('Escape');
  assert.equal(await nav.locator('.bn-page').count(), 2);
  await tab('Map');
  assert.equal(await card(party).getAttribute('data-dim'), 'true');
  assert.equal(await card(battle).getAttribute('data-dim'), 'false');
  await shot('document-filters');
  await click('Remove filter · Combat', bar);
  await click('Filter by tag', bar);
  await filter.getByRole('checkbox', { name: 'Untagged' }).click();
  await page.keyboard.press('Escape');
  await button(party, nav).waitFor();
  assert.equal(await button(battle, nav).count(), 0);
  await search.fill('nothing matches');
  await nav.getByText('No matching documents').waitFor();
  await click('Clear filters', nav);
  await click('Expand · ' + overview, bar);
  assert.deepEqual(current(), item, 'Browsing and filtering do not edit the plan');
  await click('Remove document tag · Core', article);
  await save();
  assert.deepEqual(current().plan.tagged.overview, [p.tags[1].id]);
  await page.keyboard.press('Control+z');
  await save();
  assert.deepEqual(current().plan, item.plan);
  await button(battle, nav).hover();
  await click('Add child document · ' + battle, nav);
  await bar.getByLabel('Document name').fill('Guard timing');
  await bar.getByLabel('Document name').press('Enter');
  await article.getByRole('heading', { level: 1, name: 'Guard timing' }).waitFor();
  await save();
  const guard = button('Guard timing', nav);
  assert.equal(current().plan.documents.at(-1).parentId, p.documents[3].id);
  assert.equal(await guard.evaluate((el) => el.closest('li').dataset.depth), '2');
  const move = async (from, to) => button(from, nav).dragTo(button(to, nav));
  await move(battle, 'Guard timing');
  assert.equal(current().plan.documents[3].parentId, undefined);
  await move('Guard timing', character);
  await save();
  assert.equal(current().plan.documents.at(-1).parentId, p.documents[1].id);
  await page.reload();
  await guard.waitFor();
  await guard.press('Shift+F10');
  await page.getByRole('menuitem', { name: 'Move document' }).click();
  await dialog.getByLabel('Parent document').selectOption('root');
  await click('Save changes', dialog);
  await save();
  assert.equal(current().plan.documents.at(-1).parentId, null);
  await page.keyboard.press('Control+z');
  await save();
  assert.equal(current().plan.documents.at(-1).parentId, p.documents[1].id);
  assert.equal(current().plan.sections[1].text, p.sections[1].text);
  await tab('Map');
  await lines();
  await card(battle).click();
  await click('Timing', inspector);
  await article.locator('.ProseMirror h2').waitFor();
  await page.setViewportSize({ width: 1024, height: 640 });
  await button('Expand inspector').waitFor();
  await click('Expand inspector');
  await inspector.waitFor();
  await click('Collapse inspector');
  await click('Toggle light or dark mode', header);
  await tab('Map');
  await fit();
  await shot('document-map-light');
  await click('Settings', header);
  await dialog.getByLabel('Interface language').selectOption('zh-Hant');
  await click('完成', dialog);
  await search.fill('Guard timing');
  await fit();
  await shot('document-map-zh');
  const deep = emptyPlan('Nested references');
  deep.documents = Array.from({ length: 60 }, (_, i) => ({
    id: id(),
    slug: 'page-' + i,
    title: 'Page ' + i,
  }));
  deep.sections = deep.documents.map((d, i) => ({
    id: id(),
    title: d.title,
    document: d.id,
    text: '[[Page ' + ((i + 11) % 60) + ']] [[Page 0]]',
  }));
  for (const [i, doc] of deep.documents.entries())
    doc.parentId = i < 12 ? 'overview' : deep.documents[i - 12].id;
  const many = store.make(deep);
  await page.goto(url + '?project=' + many.id + '&tab=bible&notour=1');
  await page.locator('.bm-header [role=tablist] button').last().click();
  await frame.waitFor();
  assert.equal(await frame.locator('.bn-card').count(), 61);
  await lines();
  await article.locator('.bn-segment').last().locator('button').last().click();
  await lines();
  await search.fill('Page 59');
  assert.equal(await nav.locator('.bn-page').count(), 6);
  console.log(
    'Verified the tree, filters, persisted moves, undo, inspector, map routing, scope, dark, light, bilingual and 61-page layouts.',
  );
});
