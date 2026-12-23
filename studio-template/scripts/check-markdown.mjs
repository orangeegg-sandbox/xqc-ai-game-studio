import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';

const source = [
  '## Overview',
  '',
  '**Working title:** Night Express',
  '**Genre:** Tactical adventure',
  '',
  'A mail train crosses a sleeping city. *Every delivery* changes which stations open before sunrise.',
  '',
  '## The crew',
  '',
  '- **Conductor** guides the team.',
  '- **Scout** marks a clear path.',
  '  - Signals last for two turns.',
  '- **Mechanic** repairs the engine.',
  '',
  '### Turns',
  '',
  '1. Choose a destination.',
  '2. Plan the route.',
  '3. Resolve the encounter.',
  '',
  '> Every character must have a reason to be on board.',
  '',
  '## Battle rules',
  '',
  '| Action | Cost | Result |',
  '| :--- | ---: | --- |',
  '| Guard | 2 | Reduce damage |',
  '| Advance | 1 | Move one tile |',
  '',
  '- [x] Station signs',
  '- [ ] Encounter timing',
  '',
  'Read [[Balance|the tuning notes]] and use `speed` in the prototype.',
  '',
  '```js',
  'const speed = 3 < 4 ? 2 : 0;',
  '```',
  '',
  '---',
  '',
  'Keep ~~old directions~~ out of the final draft.',
].join('\n');

await fixture(async ({ root, url, page, button, click, shot, save }) => {
  page.setDefaultTimeout(9500);
  const header = page.locator('header.studio-top');
  const article = page.locator('article[data-bible]');
  const block = article.locator('.bm-prose');
  const area = page.getByLabel('Markdown source', { exact: true });
  const input = page.getByLabel('Design requirements and acceptance criteria', { exact: true });
  const title = page.getByLabel('Section title', { exact: true });
  const file = page.getByLabel('Markdown file', { exact: true });
  const preview = async () => {
    await click('Preview', article);
    await page.locator('[data-bible=read]').waitFor();
  };
  const markdown = async () => {
    await click('Markdown', article);
    await area.waitFor();
  };
  const edit = async () => click('Edit Document', article);
  const selectText = async (locator, text) => {
    await locator.evaluate((el, text) => {
      const start = el.value.indexOf(text);
      if (start < 0) throw Error('Missing selection');
      el.focus();
      el.setSelectionRange(start, start + text.length);
    }, text);
  };
  const paste = async (loc, text) => {
    await loc.focus();
    await loc.evaluate((el, text) => {
      const store = new DataTransfer();
      store.setData('text/plain', text);
      el.dispatchEvent(
        new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: store }),
      );
    }, text);
  };
  const noOverflow = async () => {
    for (const target of [
      article,
      article.locator('section').first(),
      article.locator('.bm-source').first(),
    ]) {
      if (await target.count())
        assert.ok(
          await target.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
          'No horizontal article overflow',
        );
    }
  };
  const store = createStore(root);
  const item = store.create('Night Express');
  const doc = crypto.randomUUID(),
    linked = crypto.randomUUID(),
    section = crypto.randomUUID();
  const original = {
    ...item.plan,
    documents: [{ id: doc, title: 'Balance', slug: 'balance' }],
    sections: [
      { id: section, title: '1. Introduction', text: '' },
      { id: linked, document: doc, title: 'Tuning', text: 'Movement costs one point.' },
    ],
  };
  store.save(item.id, item.revision, original);
  const current = () => store.get(item.id);
  const savedBody = () => current().plan.sections[0];
  const route = url + '?project=' + item.id + '&tab=bible&view=bible';
  const requests = [];
  page.on('request', (q) => {
    if (q.method() === 'POST') requests.push(new URL(q.url()).pathname);
  });
  await page.goto(route);
  await title.first().waitFor();
  await click('Toggle light or dark mode', header);
  await paste(input, source);
  await block.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
  await save();
  assert.equal(savedBody().text, source);
  assert.ok(!savedBody().rich);
  assert.equal(await block.locator('ul ul li').count(), 1);
  assert.equal(await block.locator('ol li').count(), 3);
  assert.equal(await block.locator('li[data-checked=true]').count(), 1);
  assert.equal(await block.locator('li[data-checked=false]').count(), 1);
  assert.equal(await block.locator('table td').count(), 6);
  assert.equal(await block.locator('blockquote').count(), 1);
  assert.equal(await block.locator('s,del').innerText(), 'old directions');
  assert.equal(await block.locator('pre code').innerText(), 'const speed = 3 < 4 ? 2 : 0;');
  assert.equal(await block.locator('code').first().innerText(), 'speed');
  assert.equal(await block.locator('em').innerText(), 'Every delivery');
  assert.equal(await page.locator('.bm-outline').count(), 4);
  assert.doesNotMatch(await block.innerText(), /## Overview|\*\*Working|\[\[Balance/);
  const saved = current();
  await shot('bible-rich-edit');
  await preview();
  await shot('bible-md-preview');
  await noOverflow();
  await click('Battle rules', page.locator('nav[aria-label="Document sections"]'));
  await page.waitForTimeout(800);
  await block.getByRole('button', { name: 'the tuning notes', exact: true }).click();
  await article.getByText('Movement costs one point.').waitFor();
  await click('Overview & Core Loop', page.locator('nav[aria-label="Vault documents"]'));
  await markdown();
  assert.equal(await area.inputValue(), source);
  await shot('bible-md-source');
  const pending = page.waitForEvent('download');
  await click('Download Markdown', article);
  const downloaded = await pending;
  assert.equal(readFileSync(await downloaded.path(), 'utf8'), source);
  await click('Live preview', article);
  assert.equal(await block.count(), 0);
  await click('Live preview', article);
  await block.waitFor();
  await edit();
  assert.deepEqual(current(), saved);

  const body = block.locator('p').filter({ hasText: 'A mail train' });
  await body.click();
  await body.selectText();
  await page.keyboard.type('A quiet train leaves at midnight.');
  await block.getByText('A quiet train leaves at midnight.').waitFor();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Control+Shift+ArrowLeft');
  await click('Bold');
  await block.locator('strong').filter({ hasText: 'midnight' }).waitFor();
  assert.equal(await article.locator('textarea').count(), 0);
  await block.getByRole('heading', { name: 'Overview' }).waitFor();
  assert.equal(await block.locator('ol li').count(), 3);
  await save();
  const after = savedBody().text;
  assert.ok(after.includes('**midnight**'));
  assert.ok(after.includes('[[Balance|the tuning notes]]'));
  assert.ok(after.includes('## Overview'));
  assert.match(after, /const speed = 3 < 4/);
  await page.reload();
  await block.locator('strong').filter({ hasText: 'midnight' }).waitFor();
  await markdown();
  assert.equal(await area.inputValue(), after);
  await selectText(area, 'Night Express');
  await click('Bold');
  await save();
  assert.ok(savedBody().text.includes('**Night Express**'));
  await area.press('Control+z');
  await save();
  assert.equal(savedBody().text, after);
  await selectText(area, 'Night Express');
  await area.press('Control+i');
  await save();
  assert.ok(savedBody().text.includes('*Night Express*'));
  await area.fill('Rules\n\nFirst\nSecond');
  await selectText(area, 'First\nSecond');
  await click('Bullet');
  assert.equal(await area.inputValue(), 'Rules\n\n- First\n- Second');
  await area.press('Control+End');
  await area.press('Enter');
  assert.equal(await area.inputValue(), 'Rules\n\n- First\n- Second\n- ');
  await area.press('Enter');
  assert.equal(await area.inputValue(), 'Rules\n\n- First\n- Second\n');
  await area.fill('Rules');
  await selectText(area, 'Rules');
  await click('Heading');
  assert.equal(await area.inputValue(), '## Rules');
  await area.press('Control+End');
  await click('Table');
  await block.locator('table th').first().waitFor();
  await save();
  assert.equal(savedBody().table, undefined);
  await area.fill('');
  await file.setInputFiles({ name: 'intro.md', mimeType: 'text/markdown', buffer: Buffer.from(source) });
  await block.locator('ol li').first().waitFor();
  assert.equal(await area.inputValue(), source);
  await save();
  const unchanged = current();
  await file.setInputFiles({ name: 'bad.md', mimeType: 'text/markdown', buffer: Buffer.from([255, 254, 0]) });
  await article.getByRole('alert').waitFor();
  assert.deepEqual(current(), unchanged);
  const dangerous = [
    '## Safe content',
    '',
    '<script>window.xss = 1</script>',
    '',
    '<img src="https://example.invalid/test.png" onerror="alert(1)">',
    '',
    '[Action](javascript:alert%281%29) ![External](https://example.invalid/test.png)',
    '',
    '[Read](https://example.org/guide)',
  ].join('\n');
  await area.fill(dangerous);
  await edit();
  await input.waitFor();
  // ProseMirror adds a source-less caret separator beside inline atoms.
  assert.equal(
    await block
      .locator('img[src],img:not(.ProseMirror-separator),script,iframe,style,object,a[href^="javascript:"]')
      .count(),
    0,
  );
  await preview();
  assert.equal(await block.locator('img,script,iframe,style,object').count(), 0);
  assert.equal(await block.locator('a').count(), 1);
  assert.equal(await block.locator('a').getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await page.evaluate(() => window.xss), undefined);
  await markdown();
  await area.fill('### 舊站\n\n- 招牌\n- 站長');
  await save();
  await selectText(area, '招牌');
  await click('Export brief', header);
  const prompt = page.getByRole('dialog').getByLabel('Prompt preview');
  assert.match(await prompt.inputValue(), /招牌/);
  assert.doesNotMatch(await prompt.inputValue(), /站長/);
  await click('Close', page.getByRole('dialog'));
  await click('Human only', article);
  await save();
  await selectText(area, '招牌');
  await click('Export brief', header);
  assert.doesNotMatch(await prompt.inputValue(), /招牌|站長/);
  await click('Close', page.getByRole('dialog'));
  await click('Human only', article);
  await save();
  await page.setViewportSize({ width: 1024, height: 640 });
  await noOverflow();
  await click('Settings', header);
  await page.getByLabel('Interface language').selectOption('zh-Hant');
  await click('完成', page.getByRole('dialog'));
  await page.getByLabel('Markdown 原文', { exact: true }).waitFor();
  await noOverflow();
  await shot('bible-md-zh');
  await click('預覽', article);
  await block.getByRole('heading', { name: '舊站' }).waitFor();
  await noOverflow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await click('設定', header);
  await page.getByLabel('介面語言').selectOption('en');
  await click('Light', page.getByRole('dialog'));
  await click('Done', page.getByRole('dialog'));

  const existing = store.create('Legacy design');
  const legacy = {
    id: crypto.randomUUID(),
    title: 'The crew',
    rich: true,
    text: '## Overview<br><br><b>Working title:</b> Crossing<br>Genre:&nbsp;Strategy<br><br>Premise<br>Leave the harbour before dawn.<br><br>Party<br>- Red<br>- Blue<br><br><h3>Rules</h3>Guard <i>early</i>.',
    bullets: [{ id: 'rule', lead: 'Limit', text: 'Two moves' }],
    table: {
      headers: ['Area', 'Notes'],
      alignments: ['left', 'right'],
      rows: [{ id: 'row', cells: ['Port', 'Seen'] }],
    },
  };
  const before = store.save(existing.id, existing.revision, { ...existing.plan, sections: [legacy] });
  await page.goto(url + '?project=' + existing.id + '&tab=bible&view=bible');
  await block.getByRole('heading', { name: 'Overview' }).waitFor();
  assert.equal(await block.locator('ul li').count(), 2);
  assert.equal(await block.locator('strong').innerText(), 'Working title:');
  await markdown();
  assert.match(await area.inputValue(), /^## Overview\n\n\*\*Working title:\*\* Crossing\nGenre: Strategy/);
  await preview();
  await edit();
  assert.deepEqual(store.get(existing.id), before);
  const firstLine = input.locator('p').filter({ hasText: 'Premise' });
  await firstLine.click();
  await firstLine.evaluate((el) => {
    const sel = window.getSelection();
    sel.collapse(el.firstChild, 2);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await click('Heading');
  await input.getByRole('heading', { name: 'Premise', exact: true }).waitFor();
  await input.locator('p').filter({ hasText: 'Leave the harbour before dawn.' }).waitFor();
  const party = block.getByText('Party', { exact: true });
  await party.click();
  await party.selectText();
  await click('Heading');
  await block.getByRole('heading', { name: 'Party' }).waitFor();
  await save();
  const updated = store.get(existing.id).plan.sections[0];
  assert.ok(updated.text.includes('## Party'));
  assert.deepEqual(updated.table, legacy.table);
  assert.deepEqual(updated.bullets, legacy.bullets);
  assert.equal(updated.rich, false);
  await click('Canvas', header.locator('nav'));
  await click('Open Game Bible alongside', header);
  await page.locator('.bible-dock [data-markdown-preview] li').first().waitFor();
  await click('Edit', page.locator('.bible-dock header').first());
  await click('Markdown', page.getByRole('toolbar', { name: 'Visual document formatting toolbar' }));
  await area.waitFor();
  await noOverflow();
  await shot('bible-md-dock');
  assert.ok(!requests.some((path) => path.includes('/agent') || path.includes('/characters/art')));
  console.log(
    'Verified live Markdown, rich-text compatibility, wiki links and outline, block edits, formatting and undo, safe URLs, source import/export, Chinese, docked and compact layouts.',
  );
});
