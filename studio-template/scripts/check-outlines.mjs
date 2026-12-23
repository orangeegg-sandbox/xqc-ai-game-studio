import assert from 'node:assert/strict';
import { fixture } from './studio-browser.mjs';
import { createStore } from '../projects/store.mjs';

const prompts = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ name: 'Codex', version: 'Offline test', images: true }),
  async run({ prompt, context }) {
    prompts.push(prompt);
    return {
      decision: 'answer',
      reply:
        '### Before the crossing\n1. Give the player **one** goal.\n   - Look for the red lantern.\n   - Watch the river.',
      checks: ['**Verify** the timing in game.'],
      ...(context.project ? { operations: null } : { nextX: null }),
    };
  },
};

await fixture(
  async ({ page, root, url, click, save, shot }) => {
    page.setDefaultTimeout(12000);
    const store = createStore(root);
    const p = store.create('Meadow Crossing');
    const opening = '- Opening goals\n  1. Explore the town\n  2. Form a party\n- Systems';
    const systems = ['Town interactions', 'Characters', 'Party', 'Battle'];
    const numbered = systems.map((name, i) => i + 1 + '. ' + name);
    const source = opening + '\n\n' + numbered.join('\n');
    const nested = opening + '\n  ' + numbered.join('\n  ');
    const section = { id: crypto.randomUUID(), title: 'My comments', text: source };
    store.save(p.id, p.revision, { ...p.plan, sections: [section] });
    const saved = () => store.get(p.id).plan.sections[0].text;
    const header = page.locator('header.studio-top');
    const article = page.locator('[data-bible]');
    const rich = article.locator('.ProseMirror');
    const raw = article.locator('textarea[data-markdown-source]');
    const press = (key) => page.keyboard.press(key);
    const type = (text) => page.keyboard.type(text);
    async function focusIn(el) {
      assert.ok(await el.evaluate((n) => n === document.activeElement), 'Editing focus was lost');
    }
    async function paste(el, text) {
      await el.press('Control+a');
      await el.evaluate((node, value) => {
        const data = new DataTransfer();
        data.setData('text/plain', value);
        node.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
        );
      }, text);
    }
    const checkList = async (parent, items) => {
      const list = parent.locator('ul > li').filter({ hasText: 'Systems' }).locator('ol > li');
      assert.deepEqual(await list.allTextContents(), items);
    };
    await page.goto(url + '?project=' + p.id + '&tab=bible&notour=1');
    await rich.waitFor();
    await click('Toggle light or dark mode', header);
    await rich.getByText(systems[0], { exact: true }).click();
    await press('Tab');
    await focusIn(rich);
    await checkList(rich, systems.slice(0, 1));
    await press('Shift+Tab');
    await focusIn(rich);
    assert.deepEqual(await rich.locator(':scope > ol > li').allTextContents(), systems);
    await press('Home');
    await press('Control+Shift+End');
    await press('Tab');
    await focusIn(rich);
    await checkList(rich, systems);
    await save();
    assert.equal(saved(), nested);
    await press('Shift+Tab');
    assert.deepEqual(await rich.locator(':scope > ol > li').allTextContents(), systems);
    await press('Control+z');
    await checkList(rich, systems);
    await save();
    await page.reload();
    await rich.waitFor();
    await checkList(rich, systems);
    await click('Preview', article);
    await checkList(article.locator('.bm-prose'), systems);
    await click('Markdown', article);
    assert.equal(await raw.inputValue(), nested);
    await raw.focus();
    await raw.evaluate((el) => el.setSelectionRange(el.value.indexOf('1. Town'), el.value.length));
    await press('Shift+Tab');
    await focusIn(raw);
    assert.ok((await raw.inputValue()).endsWith('\n' + numbered.join('\n')));
    await press('Tab');
    await focusIn(raw);
    assert.equal(await raw.inputValue(), nested);
    await raw.fill('10. Arrive at the station\n11. Buy a ticket\n12. Find a carriage');
    await raw.evaluate((el) => el.setSelectionRange(el.value.indexOf('11.'), el.value.length));
    await press('Tab');
    assert.equal(
      await raw.inputValue(),
      '10. Arrive at the station\n    1. Buy a ticket\n    2. Find a carriage',
    );
    await press('Control+z');
    assert.equal(await raw.inputValue(), '10. Arrive at the station\n11. Buy a ticket\n12. Find a carriage');
    await raw.fill('- Places\n  - ');
    await press('Enter');
    assert.equal(await raw.inputValue(), '- Places\n- ');
    await raw.fill('~~~text\n1. Literal source');
    await press('Enter');
    assert.equal(await raw.inputValue(), '~~~text\n1. Literal source\n');
    await raw.fill('- Map\n- Forest\n  - Trail\n- Lake');
    await raw.evaluate((el) => el.setSelectionRange(10, 10));
    await press('Tab');
    assert.equal(await raw.inputValue(), '- Map\n  - Forest\n    - Trail\n- Lake');
    await press('Shift+Tab');
    assert.equal(await raw.inputValue(), '- Map\n- Forest\n  - Trail\n- Lake');
    await raw.fill('One line');
    await click('Edit Document', article);
    await rich.click();
    await press('End');
    await press('Tab');
    await type(' of prose');
    await focusIn(rich);
    assert.equal(await rich.textContent(), '\u2003One line of prose');
    await press('Shift+Tab');
    assert.equal(await rich.textContent(), 'One line of prose');
    await paste(rich, '- ABC');
    await rich.press('Control+End');
    await press('Enter');
    await press('Tab');
    await type('Second level');
    await press('Enter');
    await press('Tab');
    await type('Third level');
    assert.equal(await rich.locator('ul ul ul li').innerText(), 'Third level');
    await press('Shift+Tab');
    assert.equal(await rich.locator('ul ul li').count(), 2);
    await paste(rich, '- [ ] Test\n- [ ] Log');
    await rich.getByText('Log', { exact: true }).click();
    await press('Tab');
    await focusIn(rich);
    assert.equal(await rich.locator('ul ul li').count(), 1);
    await press('Shift+Tab');
    assert.equal(await rich.locator('ul ul').count(), 0);
    await paste(rich, '~~~js\nexample\n~~~');
    await rich.locator('pre').click();
    await press('Home');
    await press('Tab');
    await focusIn(rich);
    assert.equal(await rich.locator('pre').textContent(), '  example');
    await press('Shift+Tab');
    assert.equal(await rich.locator('pre').textContent(), 'example');
    await paste(rich, '| A | B |\n| --- | --- |\n| X | Y |');
    await rich.locator('td').first().click();
    await press('Tab');
    assert.equal(
      await page.evaluate(() => window.getSelection()?.anchorNode?.parentElement?.closest('td')?.innerText),
      'Y',
    );
    await click('Markdown', article);
    await raw.fill(nested);
    await click('Edit Document', article);
    await save();

    await click('Studio chat', header);
    const chat = page.locator('.sf-chat');
    const field = chat.getByLabel('Chat message', { exact: true });
    await field.click();
    await type('## Travel plan');
    await press('Shift+Enter');
    await type('- Visit the **village**');
    await press('Shift+Enter');
    await press('Tab');
    await focusIn(field);
    await type('Ask about a ferry');
    await press('Shift+Enter');
    await type('Find the keeper');
    await press('Shift+Enter');
    await press('Shift+Tab');
    await type('Cross the bridge');
    assert.equal(await field.locator('h2').innerText(), 'Travel plan');
    assert.equal(await field.locator('strong').innerText(), 'village');
    assert.equal(await field.locator('ul ul li').count(), 2);
    await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229 });
    assert.equal(prompts.length, 0);
    await shot('outlines-chat');
    const prompt =
      '## Travel plan\n\n- Visit the **village**\n  - Ask about a ferry\n  - Find the keeper\n- Cross the bridge';
    await click('Edit message as Markdown', chat);
    assert.equal(await field.inputValue(), prompt);
    await field.press('Control+End');
    await press('Shift+Enter');
    await type('Go home');
    await press('Tab');
    assert.equal(await field.inputValue(), prompt + '\n  - Go home');
    await press('Shift+Tab');
    await click('Edit formatted message', chat);
    await field.locator('strong').waitFor();
    await click('Review message', chat);
    const review = page.getByRole('dialog', { name: 'This message' });
    assert.equal(await review.locator('.ct-prompt-source').innerText(), prompt + '\n- Go home');
    await click('Done', review);
    await field.press('Enter');
    const turn = chat.locator('.chat-turn[data-status="answered"]').first();
    await turn.waitFor();
    await focusIn(field);
    assert.equal(await chat.locator('.ch-title span').innerText(), 'Travel plan');
    assert.deepEqual(prompts, [prompt + '\n- Go home']);
    assert.equal(await turn.locator('.chat-user ul ul li').count(), 2);
    assert.equal(await turn.locator('.ct-answer ol ul li').count(), 2);
    assert.equal(await turn.locator('.chat-user strong').innerText(), 'village');
    assert.equal(await turn.locator('.ct-answer strong').innerText(), 'one');
    await turn.locator('summary').filter({ hasText: 'Suggested checks' }).click();
    await turn.locator('details .ct-rich strong').filter({ hasText: 'Verify' }).waitFor();
    assert.equal(await field.textContent(), '');
    await field.press('Control+z');
    assert.equal(await field.textContent(), '', 'Undo must not restore a sent message');
    await click('View sent content', turn);
    assert.equal(await page.getByRole('dialog').locator('.ct-prompt-source').innerText(), prompts[0]);
    await press('Escape');
    await page.reload();
    await click('Studio chat', header);
    await turn.locator('.chat-user ul ul').waitFor();
    assert.equal(prompts.length, 1);
    assert.equal(await chat.locator('.ch-title span').innerText(), 'Travel plan');
    await click('Chat history', chat);
    await page.getByRole('dialog').getByRole('button', { name: 'Travel plan', exact: true }).waitFor();
    await press('Escape');
    await shot('outlines-history');
    const literal = 'Compare file_name.gd and C:\\game\\player.gd at x < 2.';
    await field.click();
    await type(literal);
    await press('Enter');
    await chat.locator('.chat-turn[data-status="answered"]').nth(1).waitFor();
    assert.equal(prompts[1], literal);
    const unsafe =
      'See **this** <img src="https://invalid.example/a"> ![note](https://invalid.example/b) [bad](javascript:alert(1))';
    await paste(field, unsafe);
    assert.equal(await field.locator('img[src], script, a[href^="javascript:"]').count(), 0);
    await field.press('Enter');
    const third = chat.locator('.chat-turn[data-status="answered"]').nth(2);
    await third.waitFor();
    assert.equal(prompts[2], unsafe);
    assert.equal(await third.locator('.chat-user img, .chat-user script, .chat-user a').count(), 0);
    await field.press('Escape');
    await press('Tab');
    await focusIn(chat.getByRole('button', { name: 'Edit message as Markdown' }));
    await field.click();
    await press('Control+b');
    await type('Bridge');
    await press('Control+b');
    await type(' ideas ');
    await press('Control+i');
    await type('for tomorrow');
    await press('Control+i');
    assert.equal(await field.locator('strong').innerText(), 'Bridge');
    assert.equal(await field.locator('em').innerText(), 'for tomorrow');
    await paste(field, 'A'.repeat(5001));
    await chat.getByRole('alert').filter({ hasText: 'too long' }).waitFor();
    assert.equal(await field.locator('strong').innerText(), 'Bridge');
    await paste(field, '## 渡口\n\n- 抵達\n  - 先去茶屋\n  - 了解橋的歷史');
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Settings', header);
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('完成');
    const chinese = chat.getByLabel('對話訊息', { exact: true });
    await chinese.locator('ul ul').waitFor();
    await chinese.press('Control+End');
    await press('Shift+Enter');
    await press('Shift+Tab');
    await page.keyboard.insertText('離開');
    await focusIn(chinese);
    assert.equal(await chinese.locator(':scope > ul > li').count(), 2);
    for (const row of [chat, chat.locator('.ct-draft'), chat.locator('.chat-bottom')])
      assert.ok(
        await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        String(row) + ' exceeds its width',
      );
    await shot('outlines-chinese');
    await click('編輯訊息的 Markdown 原文', chat);
    assert.match(await chinese.inputValue(), /\n- 離開$/);
    assert.equal(prompts.length, 3);
    assert.equal(saved(), nested);
    console.log(
      'Verified mixed outlines, indentation, undo, saved Markdown, tables and code, Chat drafts, literal prompts and safe history with an offline provider.',
    );
  },
  { agent },
);
