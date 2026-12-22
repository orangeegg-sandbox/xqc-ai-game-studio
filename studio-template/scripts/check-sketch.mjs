import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { digest } from '../projects/files.mjs';
const calls = [];
const agent = {
  id: 'codex',
  available: () => true,
  check: async () => ({ version: 'fixture', images: true }),
  run: async (input) => {
    calls.push(input);
    if (!input.context.project)
      return {
        decision: 'answer',
        reply: 'Keep the bridge visible from the square.',
        nextX: null,
        checks: [],
      };
    return {
      decision: 'project',
      reply: 'Open question for the village.',
      operations: [
        {
          tool: 'feedback',
          subject: input.context.project.selected[0],
          status: 'discuss',
          comment: 'Can the player see the shrine from the bridge?',
        },
      ],
      checks: [],
    };
  },
};
await fixture(
  async ({ page, root, click, button, save, shot }) => {
    page.on('pageerror', (e) => console.log('pageerror', e.message));
    page.setDefaultTimeout(10000);
    const label = (key, scope = page) => scope.getByLabel(key, { exact: true });
    const dialog = page.getByRole('dialog').last(),
      toolbar = page.locator('.cx-toolbar');
    const draw = async (tool, x, y, u, v) => {
      await click(tool, dialog);
      const bounds = await label('Sketch canvas', dialog).boundingBox();
      assert.ok(bounds.width > 300 && bounds.height > 130, JSON.stringify(bounds));
      await page.mouse.move(bounds.x + x * bounds.width, bounds.y + y * bounds.height);
      await page.mouse.down();
      await page.mouse.move(bounds.x + u * bounds.width, bounds.y + v * bounds.height, { steps: 7 });
      await page.mouse.up();
    };
    await click('My projects');
    await click('New project');
    await label('Project name').fill('Willowbank');
    await click('Create project');
    await label('Ideas canvas').waitFor();
    await page.waitForURL((u) => u.searchParams.has('project'));
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    const card = () => read().boards[0].cards[0],
      first = () => card().attachments[0];
    const media = (blob) => readFileSync(join(root, 'projects', id, 'media', blob + '.png'));
    await click('Add to board', toolbar);
    await click('Sketch', dialog);
    await click('Village layout', dialog);
    await shot('village-sketch');
    await draw('Pencil', 0.1, 0.3, 0.21, 0.34);
    await draw('Line', 0.2, 0.14, 0.25, 0.24);
    await draw('Rectangle', 0.05, 0.12, 0.28, 0.19);
    await draw('Ellipse', 0.3, 0.55, 0.43, 0.65);
    await draw('Arrow', 0.7, 0.51, 0.75, 0.65);
    await click('Text', dialog);
    await label('Label text', dialog).fill('Lantern');
    const paper = label('Sketch canvas', dialog);
    await paper.click({ position: { x: 360, y: 98 } });
    await click('Undo', dialog);
    await click('Redo', dialog);
    await draw('Eraser', 0.1, 0.3, 0.1, 0.3);
    await click('Save sketch', dialog);
    await page.locator('.ca-thumbs img').first().waitFor();
    await save();
    assert.equal(first().drawing.marks.length, 105);
    assert.equal(first().drawing.marks.at(-1).text, 'Lantern');
    assert.equal(first().base, undefined);
    const original = first();
    await page.reload();
    await page.locator('.ca-thumbs img').waitFor();
    await click('Open reference · Willowbank village');
    await click('Edit sketch · Willowbank village', dialog);
    await click('Clear sketch', dialog);
    assert.ok(await button('Save sketch', dialog).isDisabled());
    await click('Cancel', dialog);
    await click('Keep editing', dialog);
    await click('Undo', dialog);
    await draw('Line', 0.25, 0.8, 0.33, 0.93);
    await click('Save sketch', dialog);
    await label('New comment', dialog).waitFor();
    await save();
    assert.equal(first().id, original.id);
    assert.notEqual(first().blob, original.blob);
    assert.equal(first().drawing.marks.length, 106);
    await label('New comment', dialog).fill('Unposted idea');
    await click('Attach image', dialog);
    await label('Card image files', dialog).setInputFiles([
      'projects/harbour/foil.png',
      'projects/harbour/course.png',
    ]);
    await click('Draw on image · foil.png', dialog);
    await draw('Arrow', 0.15, 0.2, 0.64, 0.38);
    await click('View original', dialog);
    assert.ok(await button('Save sketch', dialog).isDisabled());
    await click('Show marks', dialog);
    await label('Sketch name', dialog).fill('Crossing boat');
    await shot('village-overlay');
    await click('Save sketch', dialog);
    await label('New comment', dialog).waitFor();
    await save();
    assert.equal(await label('New comment', dialog).inputValue(), 'Unposted idea');
    await click('Close', dialog);
    await click('Keep editing', dialog);
    assert.equal(await label('New comment', dialog).inputValue(), 'Unposted idea');
    const [map, boat, course] = card().attachments;
    assert.equal(boat.base, digest(media(boat.base)));
    assert.notEqual(boat.blob, boat.base);
    assert.equal(boat.drawing.marks.length, 1);
    await click('Open reference · Crossing boat', dialog);
    const down = page.waitForEvent('download');
    await click('PNG', dialog);
    assert.equal(digest(readFileSync(await (await down).path())), boat.blob);
    await click('Close', dialog);
    await click('Partly implemented', dialog);
    await label('New comment', dialog).fill('Keep the river crossing in view.');
    await click('Post comment', dialog);
    await shot('village-discussion');
    await click('Ask agent', dialog);
    const msg = label('Chat message');
    await msg.waitFor();
    await click('Connect Codex');
    await button('Disconnect').waitFor();
    assert.equal(await msg.inputValue(), 'Develop this idea');
    const selected = page.locator('.ca-chips button[aria-pressed=true]');
    assert.equal(await selected.count(), 3);
    await click('Remove from message · course.png');
    await click('Review message');
    assert.equal(await dialog.locator('.ca-preview figure').count(), 2);
    await click('Done', dialog);
    assert.equal(calls.length, 0);
    await msg.fill('Develop this idea and leave a comment.');
    await click('Close chat');
    await click('New Board');
    await label('New board name', dialog).fill('Other');
    await click('Create board', dialog);
    await click('Studio chat');
    assert.equal(await msg.inputValue(), '');
    assert.equal(await selected.count(), 0);
    await msg.fill('Separate board draft');
    await click('Ideas', page.locator('.cx-rail'));
    await label('Card name').focus();
    await page.locator('[data-chat-scope=cards]').waitFor();
    assert.equal(await msg.inputValue(), 'Develop this idea and leave a comment.');
    assert.equal(await selected.count(), 2);
    await click('Remove selection');
    assert.equal(await selected.count(), 0);
    await click('Use current selection');
    await label('Agent').selectOption('local');
    await page.locator('.ca-text-only').waitFor();
    assert.equal(await selected.count(), 0);
    await label('Agent').selectOption('codex');
    await shot('village-message');
    await click('Send plan');
    await button('Approve plan').waitFor();
    assert.equal(calls.length, 1);
    const [call] = calls;
    assert.deepEqual(
      call.images.map((v) => v.kind),
      ['sketch', 'sketch'],
    );
    assert.deepEqual(
      call.images.map((v) => digest(v.bytes)),
      [map.blob, boat.blob],
    );
    assert.deepEqual(
      call.context.visuals.map((v) => v.title),
      ['Willowbank village', 'Crossing boat'],
    );
    assert.equal(call.context.selection.cards[0].comments[0].text, 'Keep the river crossing in view.');
    assert.equal(call.context.selection.cards[0].status, 'partial');
    assert.ok(!call.images.some((v) => v.blob === course.blob || v.blob === boat.base));
    assert.equal(card().status, 'partial');
    await click('Approve plan');
    await page.locator('.chat-turn[data-status=updated]').waitFor();
    assert.equal(card().status, 'discuss');
    assert.equal(card().comments.at(-1).author, 'codex');
    await click('Close chat');
    await click('Card discussion', toolbar);
    await dialog.getByText('Can the player see the shrine from the bridge?').waitFor();
    await click('Done', dialog);
    await click('Studio chat');
    assert.equal(await selected.count(), 0);
    await msg.fill('What stands out?');
    await click('Send plan');
    await click('Save reply as comment');
    await button('Saved as comment').waitFor();
    await save();
    assert.equal(calls.length, 2);
    assert.equal(calls[1].images.length, 0);
    assert.equal(card().comments.at(-1).text, 'Keep the bridge visible from the square.');
    await click('Close chat');
    await label('Card name').fill('Willowbank map');
    await save();
    await click('Card discussion', toolbar);
    await click('Remove image · course.png', dialog);
    await click('Confirm deletion', dialog);
    await click('Done', dialog);
    await save();
    assert.equal(card().attachments.length, 2);
    assert.equal(card().comments.length, 3);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(card().attachments.length, 3);
    await click('Card discussion', toolbar);
    await click('Edit sketch · Crossing boat', dialog);
    await click('Clear sketch', dialog);
    await click('Restore original', dialog);
    await button('Draw on image · Crossing boat', dialog).waitFor();
    await save();
    assert.equal(card().attachments[1].blob, boat.base);
    assert.equal(card().attachments[1].drawing, undefined);
    await dialog
      .locator('article[data-author="codex"]')
      .last()
      .getByRole('button', { name: 'Delete comment' })
      .click();
    await click('Confirm deletion', dialog);
    await click('Done', dialog);
    await save();
    assert.equal(card().comments.length, 2);
    await page.keyboard.press('Control+z');
    await save();
    assert.equal(card().comments.length, 3);
    await page.keyboard.press('Control+z');
    await save();
    assert.deepEqual(card().attachments[1], boat);
    await click('Fit All');
    const block = page
      .locator('.group')
      .filter({ has: label('Card name') })
      .last();
    const box = await block.boundingBox(),
      before = card();
    await page.mouse.move(box.x + 27, box.y + 15);
    await page.mouse.down();
    await page.mouse.move(box.x + 75, box.y + 61, { steps: 6 });
    await page.mouse.up();
    await save();
    assert.notEqual(card().x, before.x);
    assert.deepEqual(card().attachments, before.attachments);
    assert.deepEqual(card().comments, before.comments);
    await click('Other', page.locator('.cx-rail'));
    await click('Studio chat');
    assert.equal(await msg.inputValue(), 'Separate board draft');
    await click('Close chat');
    const chooser = page.waitForEvent('filechooser');
    await click('Reference image', page.locator('.ca-empty'));
    await (await chooser).setFiles('projects/harbour/signal.png');
    await label('Image title').waitFor();
    await save();
    await page.locator('.ca-badge').click();
    await dialog.getByRole('button', { name: /Draw on image/ }).click();
    await draw('Rectangle', 0.22, 0.25, 0.5, 0.6);
    await click('Save sketch', dialog);
    await label('New comment', dialog).waitFor();
    await save();
    const other = read().boards[1].cards[0];
    assert.equal(other.image, other.attachments[0].base);
    await click('Ask agent', dialog);
    await msg.waitFor();
    assert.equal(await selected.count(), 1);
    assert.equal(calls.length, 2);
    await click('Close chat');
    await click('Selection brief', toolbar);
    await label('Instructions', dialog).fill('Separate handoff to another agent.');
    const brief = await label('Prompt preview', dialog).inputValue();
    await click('To chat', dialog);
    assert.equal(await msg.inputValue(), brief);
    assert.equal(await selected.count(), 0);
    await click('Ask agent', toolbar);
    await button('Resume brief').waitFor();
    assert.equal(await msg.inputValue(), 'Develop this idea');
    assert.equal(await selected.count(), 1);
    await click('Resume brief');
    assert.equal(await msg.inputValue(), brief);
    assert.equal(await selected.count(), 0);
    await click('Brief only ×');
    await click('Close chat');
    await click('Edit sketch', toolbar);
    await button('View original', dialog).waitFor();
    await click('Clear sketch', dialog);
    await click('Restore original', dialog);
    await label('New comment', dialog).waitFor();
    await click('Done', dialog);
    await save();
    assert.equal(read().boards[1].cards[0].attachments.length, 0);
    assert.equal(read().boards[1].cards[0].image, other.image);
    await click('Canvas example');
    await click('Open sketch tools', dialog);
    await click('Village layout', dialog);
    await click('Cancel', dialog);
    await click('Discard changes', dialog);
    await page
      .getByRole('button', { name: /Branch right from/ })
      .first()
      .click();
    await click('Sketch', page.locator('.ca-branch'));
    await draw('Arrow', 0.16, 0.2, 0.75, 0.6);
    await click('Save sketch', dialog);
    await page.locator('.ca-thumbs img').waitFor();
    await save();
    assert.equal(read().boards[1].cards.length, 2);
    assert.equal(read().boards[1].edges[0].from, other.id);
    assert.equal(read().boards[1].edges[0].to, read().boards[1].cards[1].id);
    console.log(
      'Verified editable village layout, sketch tools, upload, image overlays, download, undo, card drag, isolated drafts and exact image bytes with an offline agent fixture.',
    );
  },
  { agent },
);

// Check a shared card that already has its own asset in a separate project.
await fixture(
  async ({ root, page, button, click, save }) => {
    page.setDefaultTimeout(12000);
    const dialog = page.getByRole('dialog').last(),
      toolbar = page.locator('.cx-toolbar');
    await click('My projects');
    await click('Create racing example');
    await page.locator('.cx-reference .cx-card-top').first().click();
    await page.waitForURL((u) => u.searchParams.has('project'));
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'))).plan;
    const first = read().boards[0].cards.find((c) => c.reference === read().sections[0].id);
    const card = () => read().boards[0].cards.find((c) => c.id === first.id);
    await click('Attach image', toolbar);
    const options = dialog.locator('button.ca-picture');
    await options.nth(1).waitFor();
    await options.last().click();
    await button('Done', dialog).waitFor();
    await save();
    assert.equal(card().attachments.length, 1);
    const emit = async (mode, count, offset = 0) =>
      page.locator('.ca-drop').evaluate(
        async (el, { mode, count, offset }) => {
          const dt = new DataTransfer();
          for (let i = 0; i < count; i++) {
            const cv = document.createElement('canvas');
            cv.width = 80;
            cv.height = 60;
            const ctx = cv.getContext('2d');
            ctx.fillStyle = 'hsl(' + (i + offset) * 27 + ' 80% 40%)';
            ctx.fillRect(0, 0, 80, 60);
            const png = await new Promise((resolve) => cv.toBlob(resolve));
            dt.items.add(new File([png], 'sketch-' + (i + offset) + '.png', { type: 'image/png' }));
          }
          el.dispatchEvent(
            mode === 'drop'
              ? new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })
              : new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }),
          );
        },
        { mode, count, offset },
      );
    await click('Attach image', dialog);
    await emit('paste', 2);
    await button('Done', dialog).waitFor();
    await save();
    assert.equal(card().attachments.length, 3);
    await click('Attach image', dialog);
    await emit('drop', 4, 2);
    await button('Done', dialog).waitFor();
    await save();
    assert.equal(card().attachments.length, 7);
    await click('Attach image', dialog);
    await emit('drop', 6, 6);
    await dialog.getByText('Choose fewer images.').waitFor();
    assert.equal(card().attachments.length, 7);
    await emit('drop', 5, 6);
    await button('Done', dialog).waitFor();
    await save();
    assert.equal(card().attachments.length, 12);
    assert.ok(await button('Attach image', dialog).isDisabled());
    await click('Ask agent', dialog);
    const chips = page.locator('.ca-chips');
    const checked = chips.locator('[aria-pressed=true]'),
      unchosen = chips.locator('[aria-pressed=false]');
    await checked.first().waitFor();
    assert.equal(await checked.count(), 4);
    assert.ok(await unchosen.first().isDisabled());
    const initial = await checked.first().getAttribute('title');
    await checked.first().click();
    assert.equal(await checked.count(), 3);
    await unchosen.last().click();
    assert.equal(await checked.count(), 4);
    assert.ok(initial !== (await checked.first().getAttribute('title')));
    assert.ok(await page.locator('.chat-input').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await click('Close chat');
    await page.reload();
    await page.locator('.ca-thumbs img').nth(2).waitFor();
    assert.equal(card().attachments.length, 12);
    assert.equal(calls.length, 2, 'Choosing pictures never starts a model request');
    console.log(
      'Verified reuse from asset library, paste, drop, 12-item limit, no partial saves, four-image cap and replacement, reload.',
    );
  },
  { agent },
);
