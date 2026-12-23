import assert from 'node:assert/strict';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';

await fixture(async ({ page, root, url, button, click, save, shot }) => {
  page.setDefaultTimeout(12000);
  const store = createStore(root),
    p = store.create('Night Express');
  const id = () => crypto.randomUUID();
  const idea = id(),
    note = id(),
    ref = id(),
    source = id();
  const notes =
    '## At the station\n\n1. Find the **conductor**.\n2. Check the timetable.\n3. Enter the night train.';
  const pink = '## Waiting room\n\n- Check the clock\n- Ask about the missing ticket\n- 確認月台編號';
  const agent =
    '### Playtest notes\n\n1.\nRead the *station* name.\n2.\nFind the exit.\n3.\nBoard the **train**.';
  const plan = {
    ...p.plan,
    sections: [
      { id: source, title: 'Station rules', text: '## Platform\n\n**Read** the signs.\n\n1. Wait\n2. Go' },
    ],
  };
  const board = plan.boards[0];
  board.cards = [
    {
      id: idea,
      title: 'Boarding',
      text: notes,
      x: 0,
      y: 0,
      width: 304,
      color: 'ink',
      image: null,
      kind: 'idea_card',
      comments: [{ id: id(), author: 'codex', text: agent, created: Date.now(), resolved: false }],
    },
    {
      id: note,
      title: 'Note',
      text: pink,
      x: 422,
      y: 0,
      width: 300,
      color: 'rose',
      image: null,
      kind: 'sticky_note',
    },
    {
      id: ref,
      title: 'Sign',
      text: '',
      reference: source,
      x: 422,
      y: 266,
      width: 300,
      color: 'lilac',
      image: null,
      kind: 'idea_card',
    },
  ];
  board.edges = [{ id: id(), from: idea, to: note, label: '' }];
  const before = store.save(p.id, p.revision, plan);
  const current = () => store.get(p.id);
  const header = page.locator('.studio-top'),
    article = page.locator('[data-bible]'),
    dialog = page.getByRole('dialog').last();
  const enter = () => page.keyboard.press('Enter');
  const type = (text) => page.keyboard.type(text);
  const editor = article.locator('.ProseMirror');
  const card = (key) => page.locator('[data-card-box="' + key + '"]');
  const paths = () => page.locator('path[marker-end="url(#thariq-arrow)"]').first().getAttribute('d');
  const clickTab = (name) => click(name, header.locator('nav'));
  async function paste(el, raw) {
    await el.evaluate((item, text) => {
      const transfer = new DataTransfer();
      transfer.setData('text/plain', text);
      transfer.setData('text/html', '<img src="https://example.invalid/unwanted" onerror="window.bad=true">');
      item.dispatchEvent(
        new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }),
      );
    }, raw);
  }
  async function aligned(where, n = 3) {
    const rows = where.locator('ol > li');
    assert.equal(await rows.count(), n);
    assert.ok(
      await rows.evaluateAll((items) =>
        items.every((li) => {
          const el = li.querySelector('p') || li;
          const range = document.createRange();
          range.selectNodeContents(el);
          const first = range.getClientRects()[0],
            bounds = li.getBoundingClientRect();
          return (
            first &&
            Math.abs(first.top - bounds.top) < 10 &&
            li.innerText.trim().length > 1 &&
            getComputedStyle(li).listStyleType === 'decimal'
          );
        }),
      ),
      'Number and first text line share a row',
    );
  }
  await page.goto(url + '?project=' + p.id + '&tab=canvas');
  await card(idea).locator('ol').waitFor();
  await click('Fit All');
  await click('Toggle light or dark mode', header);
  await aligned(card(idea));
  assert.equal(await card(note).locator('li').count(), 3);
  assert.equal(await card(ref).locator('li').count(), 2);
  const font = await card(note)
    .locator('.cx-prose')
    .evaluate((e) => {
      const style = getComputedStyle(e);
      return [style.fontFamily, style.fontStyle, style.fontWeight];
    });
  assert.match(font[0], /Inter/);
  assert.doesNotMatch(font[0], /cursive|Caveat|Print/);
  assert.deepEqual(font.slice(1), ['normal', '400']);
  await shot('canvas-typography');
  const start = await paths();
  assert.deepEqual(current(), before);
  await card(idea).locator('.cx-prose strong').click();
  const content = card(idea).getByRole('textbox', { name: 'Content', exact: true });
  await content.waitFor();
  assert.equal(await content.locator('strong').innerText(), 'conductor');
  await aligned(content);
  await content.press('Control+End');
  await enter();
  await type('Inspect the last platform.');
  await save();
  assert.equal(await content.locator('ol li').count(), 4);
  await aligned(content, 4);
  await content.press('Tab');
  await content.locator('ol ol li').filter({ hasText: 'Inspect the last platform.' }).waitFor();
  assert.ok(await content.evaluate((node) => node === document.activeElement));
  await content.press('Shift+Tab');
  assert.equal(await content.locator('ol ol').count(), 0);
  await save();
  assert.notEqual(await paths(), start);
  const text = current().plan.boards[0].cards[0].text;
  assert.match(text, /4\. Inspect the last platform/);
  assert.match(text, /\*\*conductor\*\*/);
  await card(note).locator('li').first().click();
  const memo = card(note).getByRole('textbox', { name: 'Note', exact: true });
  await memo.waitFor();
  await memo.press('Control+End');
  await enter();
  await type('Plan a ');
  await memo.press('Tab');
  await memo.locator('ul ul li').filter({ hasText: 'Plan a' }).waitFor();
  await memo.press('Shift+Tab');
  assert.equal(await memo.locator('ul ul').count(), 0);
  await memo.press('Control+b');
  await type('delay');
  await memo.press('Control+b');
  await save();
  assert.equal(await memo.locator('strong').innerText(), 'delay');
  await memo.blur();
  await card(note).locator('[data-card-markdown] strong').waitFor();
  await click('Status and comments · Boarding');
  await dialog.locator('.ca-log .cx-prose').waitFor();
  await aligned(dialog.locator('.ca-log'));
  await shot('canvas-agent-notes');
  await click('Done', dialog);
  await page.reload();
  await card(idea).locator('ol').waitFor();
  await aligned(card(idea), 4);
  assert.equal(await card(note).locator('strong').innerText(), 'delay');
  await clickTab('Game Bible');
  await editor.waitFor();
  assert.equal(await editor.locator('h2').innerText(), 'Platform');
  await editor.click();
  await editor.press('Control+a');
  await type('1.');
  await enter();
  await type('Stay with the number');
  await aligned(editor, 1);
  await editor.press('Control+a');
  await editor.press('Backspace');
  await type('## Overview');
  await editor.locator('h2').filter({ hasText: 'Overview' }).waitFor();
  await enter();
  await type('The **last train** leaves at ');
  await type(String.fromCharCode(96) + 'midnight' + String.fromCharCode(96) + '.');
  await enter();
  await enter();
  await type('1. Read the timetable');
  await enter();
  await type('Choose a route');
  await enter();
  await type('Board');
  await aligned(editor);
  assert.equal(await editor.locator('strong').innerText(), 'last train');
  assert.equal(await editor.locator('code').innerText(), 'midnight');
  assert.equal(await editor.evaluate((el) => el === document.activeElement), true);
  assert.equal(await article.locator('textarea').count(), 0);
  await save();
  await page.evaluate(() => document.fonts.ready);
  assert.match(
    await editor.locator('code').evaluate((node) => getComputedStyle(node).fontFamily),
    /JetBrains Mono/,
  );
  await shot('bible-direct-typing');
  const last = current().plan.sections[0].text;
  assert.ok(last.includes('## Overview') && last.includes('**last train**'));
  await click('Preview', article);
  assert.equal(await article.locator('.ProseMirror').count(), 0);
  await aligned(article);
  await click('Edit Document', article);
  await editor.waitFor();
  await editor.locator('strong').click();
  await editor.press('Control+End');
  await enter();
  await enter();
  await type('A new passenger');
  await save();
  await page.reload();
  await editor.waitFor();
  const passenger = editor.getByText('A new passenger', { exact: true });
  await passenger.waitFor();
  await passenger.click();
  await passenger.selectText();
  await page.keyboard.press('Control+k');
  const link = dialog.getByLabel('Link URL', { exact: true });
  await link.fill('javascript:bad');
  assert.ok(await button('Save link', dialog).isDisabled());
  await link.fill('https://example.org/station');
  await click('Save link', dialog);
  await editor.locator('a[href="https://example.org/station"]').waitFor();
  await save();
  assert.ok(current().plan.sections[0].text.includes('[A new passenger](https://example.org/station)'));
  await aligned(editor);
  const section = article.locator('section').first();
  await editor.press('Control+End');
  await enter();
  await click('Table', page.getByRole('toolbar', { name: 'Visual document formatting toolbar' }));
  await editor.locator('td').first().waitFor();
  await editor.locator('th').first().click();
  await type('Station');
  await click('Add row');
  assert.equal(await editor.locator('tr').count(), 4);
  await click('Add column');
  assert.equal(await editor.locator('th').count(), 3);
  await save();
  await editor.press('Control+a');
  await editor.press('Control+a');
  await editor.evaluate((el) => {
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
  await page.waitForTimeout(80);
  await paste(editor, agent);
  await section.getByRole('heading', { name: 'Playtest notes', exact: true }).waitFor();
  await aligned(editor);
  assert.equal(await page.locator('img[src*="example.invalid"]').count(), 0);
  assert.equal(await page.evaluate(() => window.bad), undefined);
  await save();
  await clickTab('Canvas');
  await card(ref).locator('strong').filter({ hasText: 'train' }).waitFor();
  await aligned(card(ref));
  await page.setViewportSize({ width: 1024, height: 640 });
  await click('Fit All');
  await shot('canvas-writing-small');
  console.log(
    'Rich editing stayed in place across typing, paste, tables and reload. Checked numbered lists, arrow reflow, Inter notes, comments and linked Game Bible cards.',
  );
});
