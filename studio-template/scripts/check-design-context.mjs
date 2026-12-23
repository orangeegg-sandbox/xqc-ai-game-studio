import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { fixture } from './studio-browser.mjs';
import { digest } from '../projects/files.mjs';

const messages = [],
  pictures = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'test', images: true }),
  run: async (input) => {
    messages.push(input);
    return input.context.project
      ? { decision: 'answer', reply: 'Use the lantern as the signal.', operations: null, checks: [] }
      : { decision: 'answer', reply: 'Selected text reviewed.', nextX: null, checks: [] };
  },
  artwork: async (input) => {
    pictures.push(input);
    return readFileSync('public/harbour-target.png');
  },
};
const gemini = { model: 'test-only', available: () => true, artwork: agent.artwork };
const shelved = /Static snare|violet coil|Crystal overload|magenta crown|Arcade bloom|Cyan lightning/iu;
await fixture(
  async ({ page, root, button, click, save, shot }) => {
    page.on('pageerror', (e) => console.log('Page error', e.message));
    page.setDefaultTimeout(12000);
    const label = (name, where = page) => where.getByLabel(name, { exact: true });
    const dialog = page.getByRole('dialog').last(),
      toolbar = page.locator('.cx-toolbar'),
      rail = page.locator('.cx-rail');
    const nav = (name) => click(name, page.locator('header.studio-top nav'));
    const board = (name) => click(name, rail);
    const close = () => click('Close', dialog);
    const card = (id) => page.locator('[data-instance="' + id + '"]');
    await click('My projects');
    await click('Create Lantern Guard example');
    await page.waitForURL((u) => u.searchParams.has('project'));
    await rail.waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    const original = read(),
      [system, flow, timeline, art] = original.boards;
    const [, guard, , snare] = system.cards;
    const source = original.sections.find((s) => s.id === original.artDirection);
    const data = source.media[0].blob;
    assert.equal(art.cards[1].reference, source.id);
    assert.ok(original.humanOnly.includes(snare.reference));
    assert.equal(await page.locator('.ca-badge[data-human-only=true]').count(), 2);
    await shot('guard-system');
    await click('Board brief', toolbar);
    const brief = await label('Prompt preview', dialog).inputValue();
    assert.match(brief, /160 ms/);
    assert.match(brief, /Open counter/);
    assert.doesNotMatch(brief, shelved);
    await close();
    await card(snare.id).locator('.cx-card-top').click();
    assert.ok(await button('Ask agent', toolbar).isDisabled());
    await click('Studio chat');
    await page.locator('[data-chat-scope=private]').waitFor();
    assert.ok(await label('Chat message').isDisabled());
    await click('Close chat');
    await click('Status and comments · Static snare');
    assert.equal(await button('Human only', dialog).getAttribute('aria-pressed'), 'true');
    await shot('guard-private');
    await click('Done', dialog);
    await card(guard.id).locator('.cx-card-top').click();
    await click('Ask agent', toolbar);
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    const msg = label('Chat message');
    await msg.fill('Check project');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').first().waitFor();
    assert.equal(messages.length, 1);
    assert.doesNotMatch(JSON.stringify(messages[0]), shelved);
    assert.match(JSON.stringify(messages[0]), /Perfect guard/);
    await click('Close chat');
    await board(flow.title);
    await click('Follow flow', toolbar);
    await click('Read cue', dialog);
    await shot('guard-rehearse');
    await click('Too soon', dialog);
    await dialog.locator('h2').filter({ hasText: 'Early guard' }).waitFor();
    await click('Back', dialog);
    await click('Last beat', dialog);
    await dialog.locator('.cx-slide h2').filter({ hasText: 'Open counter' }).waitFor();
    await click('Done', dialog);
    await board(timeline.title);
    await click('Edit timeline', toolbar);
    await label('Event', dialog).selectOption(timeline.cards[1].id);
    assert.equal(await label('Duration (ms)', dialog).inputValue(), '160');
    await shot('guard-timing');
    await close();
    await board(art.title);
    await page.locator('.da-tag').waitFor();
    await shot('guard-art');
    await card(art.cards[2].id).locator('.cx-card-top').click();
    await click('Ask agent', toolbar);
    await msg.fill('Design a lantern for the guard.');
    await click('Review message');
    await dialog.locator('details.chat-context').last().locator('summary').first().click();
    await dialog
      .getByText(/#FFC56B/)
      .first()
      .waitFor({ state: 'attached' });
    await click('Done', dialog);
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').nth(1).waitFor();
    const con = messages[1].context.project;
    assert.equal(con.artDirection, source.id);
    assert.match(con.rows.find((r) => r.id === source.id).summary, /#FFC56B/);
    assert.doesNotMatch(JSON.stringify(messages[1]), shelved);
    assert.equal(messages[1].images.length, 0);
    await msg.fill('Which highlights would work here?');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').nth(2).waitFor();
    assert.equal(messages[2].context.project, undefined);
    assert.equal(messages[2].context.artDirection.id, source.id);
    assert.match(messages[2].context.artDirection.text, /#FFC56B/);
    await label('Context scope').selectOption('selection');
    await msg.fill('Which highlights would work here?');
    await click('Send plan');
    await page.locator('.chat-turn[data-status=answered]').nth(3).waitFor();
    assert.deepEqual(Object.keys(messages[3].context), ['selection']);
    assert.doesNotMatch(JSON.stringify(messages[3]), /#FFC56B|indigo shadow/);
    await click('Close chat');
    await nav('Assets');
    const prompt = () => click('Prompt & handoff');
    const full = () => dialog.locator('.da-exact pre').textContent();
    const handoff = async () => {
      const wait = page.waitForEvent('download');
      await click('Handoff ZIP', dialog);
      return unzipSync(readFileSync(await (await wait).path()));
    };
    await prompt();
    assert.equal(await label('Reference image', dialog).inputValue(), 'none');
    const ready = await full();
    assert.match(ready, /handheld warning lantern/);
    assert.match(ready, /#FFC56B/);
    assert.doesNotMatch(ready, shelved);
    await dialog.locator('.da-use summary').click();
    await shot('guard-prompt');
    let pack = await handoff();
    assert.equal(Buffer.from(pack['BRIEF.md']).toString(), ready);
    assert.ok(!pack['reference.png']);
    await label('Reference image', dialog).selectOption('guide');
    pack = await handoff();
    assert.equal(digest(pack['reference.png']), data);
    await label('Use art direction', dialog).uncheck();
    pack = await handoff();
    assert.doesNotMatch(Buffer.from(pack['BRIEF.md']).toString(), /indigo shadow|#FFC56B/);
    assert.ok(!pack['reference.png']);
    await label('Use art direction', dialog).check();
    await label('Reference image', dialog).selectOption('guide');
    await label('Provider', dialog).selectOption('gemini');
    await click('Generate with Gemini', dialog);
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await save();
    assert.equal(pictures.length, 1);
    assert.equal(pictures[0].prompt, ready);
    assert.equal(digest(pictures[0].images[0].bytes), data);
    assert.equal(pictures[0].images.length, 1);
    const version = read().assets[0].versions[0];
    assert.equal(version.reference, data);
    assert.equal(version.prompt, ready);
    for (const [n, has] of [
      ['Guard · wind-up', true],
      ['Bridge post', true],
      ['Guard · parry', false],
    ]) {
      await page.locator('.as-root button').filter({ hasText: n }).first().click();
      await prompt();
      assert.equal(await label('Use art direction', dialog).count(), has ? 1 : 0);
      if (has) assert.match(await full(), /indigo shadow/);
      await close();
    }
    await nav('Canvas');
    await board(art.title);
    await click('Lantern dusk', card(art.cards[1].id));
    const sec = page.locator('[id="' + source.id + '"]').first();
    await sec.waitFor();
    await shot('guard-bible');
    await click('Human only · Document');
    await save();
    assert.ok(read().humanOnly.includes(source.document));
    assert.ok(await button('Human only', sec).isDisabled());
    await click('Human only · Document');
    await save();
    assert.ok(!read().humanOnly.includes(source.document));
    await click('Human only', sec);
    await save();
    assert.ok(read().humanOnly.includes(source.id));
    await nav('Assets');
    await prompt();
    assert.equal(await label('Use art direction', dialog).count(), 0);
    await close();
    await nav('Canvas');
    await board(art.title);
    assert.equal(await card(art.cards[1].id).locator('.ca-badge').getAttribute('data-human-only'), 'true');
    await click('Studio chat');
    assert.equal(await button('Quote this exchange').count(), 0);
    await click('Close chat');
    await click('Status and comments · Lantern dusk');
    await click('Human only', dialog);
    await click('Done', dialog);
    await save();
    assert.ok(!read().humanOnly.includes(source.id));
    await click('Art direction', toolbar);
    assert.equal(await label('Source section', dialog).inputValue(), source.id);
    await click('Use art direction', dialog);
    await save();
    assert.equal(read().boards[3].cards.length, 4);
    await board(system.title);
    await click('Board discussion', toolbar);
    await click('Human only', dialog);
    await click('Done', dialog);
    await save();
    await board(flow.title);
    assert.ok(await button('Ask agent', toolbar).isDisabled());
    await click('Board discussion', toolbar);
    assert.ok(await button('Human only', dialog).isDisabled());
    await click('Done', dialog);
    await board(system.title);
    await click('Board discussion', toolbar);
    await click('Human only', dialog);
    await click('Done', dialog);
    await save();
    assert.deepEqual(read().humanOnly, original.humanOnly);
    await page.reload();
    await rail.waitFor();
    assert.equal(await page.locator('.ca-badge[data-human-only=true]').count(), 2);
    assert.equal(read().artDirection, source.id);
    assert.equal(messages.length, 4);
    assert.equal(pictures.length, 1);

    console.log(
      'Verified both guard outcomes, human-only sources and branches, real prompt construction, selected PNG, opt-out, scoped history and independent asset kinds using offline substitutes.',
    );
  },
  { agent, gemini },
);

// Build a direction from scratch, then make sure the same source follows a
// second board, can be changed once, and can be cleared without deleting it.
await fixture(
  async ({ page, button, click, root, save, shot }) => {
    page.setDefaultTimeout(10000);
    const dialog = page.getByRole('dialog').last(),
      toolbar = page.locator('.cx-toolbar'),
      rail = page.locator('.cx-rail');
    const label = (name, where = page) => where.getByLabel(name, { exact: true });
    const nav = (name) => click(name, page.locator('header.studio-top nav'));
    await click('My projects');
    await click('New project');
    await label('Project name').fill('Night ferry');
    await click('Create project');
    await page.waitForURL((u) => u.searchParams.has('project'));
    await rail.waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    await click('Art direction', toolbar);
    await label('Section title', dialog).fill('Moon over water');
    await label('Visual rules', dialog).fill(
      'Keep the moon ivory #F4E5BA and water blue #25677F. Avoid sun flares.',
    );
    await label('Add reference image file', dialog).setInputFiles('public/teahouse-study.png');
    await dialog.locator('img').waitFor();
    await click('Use and pin', dialog);
    await page.locator('.da-tag').waitFor();
    await save();
    const first = read(),
      sid = first.artDirection;
    assert.equal(first.sections.length, 1);
    assert.equal(first.sections[0].media.length, 1);
    assert.equal(first.boards[0].cards[0].reference, sid);
    await click('New Board', rail);
    await label('New board name', dialog).fill('Evening palette');
    await click('Create board', dialog);
    await save();
    await click('Art direction', toolbar);
    await click('Use and pin', dialog);
    await page.locator('.da-tag').waitFor();
    await save();
    assert.equal(read().boards[1].cards[0].reference, sid);
    await click('Moon over water', page.locator('.cx-reference'));
    const source = page.locator('[id="' + sid + '"]').first();
    await label('Design requirements and acceptance criteria', source).fill(
      'Keep a single ivory moon. No gradients.',
    );
    await save();
    await nav('Canvas');
    await page
      .locator('.cx-reference')
      .getByText(/single ivory moon/)
      .waitFor();
    await click('Ideas', rail);
    await page
      .locator('.cx-reference')
      .getByText(/single ivory moon/)
      .waitFor();
    await click('Art direction', toolbar);
    await click('Clear art direction', dialog);
    await save();
    assert.equal(read().artDirection, undefined);
    assert.equal(read().sections[0].id, sid);
    assert.equal(read().boards[0].cards[0].reference, sid);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(read().artDirection, sid);
    await click('Add Idea Card');
    await label('Card name').fill('Rain on slate');
    await label('Content').fill('Fine diagonal rain on slate roofs. Cool blue #24486A.');
    await click('Art direction', toolbar);
    assert.equal(await label('Source section', dialog).inputValue(), 'idea');
    await click('Use art direction', dialog);
    await save();
    const second = read().artDirection;
    assert.notEqual(second, sid);
    assert.equal(read().sections.length, 2);
    assert.equal(read().boards[0].cards.length, 2);
    await click('Status and comments · Rain on slate');
    await click('Human only', dialog);
    await click('Done', dialog);
    await save();
    assert.ok(read().humanOnly.includes(second));
    await click('Rain on slate', page.locator('[data-source="' + second + '"]'));
    const secret = page.locator('[id="' + second + '"]').first();
    await label('Design requirements and acceptance criteria', secret).focus();
    await page.keyboard.press('Control+a');
    await click('Export brief', page.locator('header.studio-top'));
    assert.doesNotMatch(await label('Prompt preview', dialog).inputValue(), /diagonal rain|Rain on slate/);
    await click('Close', dialog);
    await click('Human only', secret);
    await save();
    assert.ok(!read().humanOnly?.includes(second));
    await nav('Canvas');
    await page.setViewportSize({ width: 1024, height: 640 });
    await click('Settings');
    await page.getByLabel('Interface language').selectOption('zh-Hant');
    await click('深色');
    await click('完成');
    await page.locator('.cx-toolbar .da-direction').click();
    await dialog.locator('.da-current').waitFor();
    await shot('guard-directions-small');
    assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    console.log(
      'Verified new art direction, optional picture, reused pins and updates, clear, undo, promotion, private highlighted text and Chinese compact layout.',
    );
  },
  { agent },
);
