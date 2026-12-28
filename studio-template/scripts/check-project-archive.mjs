import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { lanternGuard } from '../projects/lantern-guard.mjs';
import { digest } from '../projects/files.mjs';
import { projectVersions } from '../projects/versions.mjs';
import { fixture } from './studio-browser.mjs';

await fixture(
  async ({ root, url, page, click, button, shot }) => {
    page.setDefaultTimeout(14000);
    const store = createStore(root);
    const { plan, images } = lanternGuard();
    const project = store.make(plan, images);
    const { id, revision } = project;
    const work = join(store.folder(id), 'work');
    projectVersions(store, id, { action: 'save', revision, label: 'First playtest' });
    const turn = randomUUID(),
      thread = randomUUID();
    mkdirSync(join(work, turn));
    const note = Buffer.from('Raise the lantern.');
    writeFileSync(join(work, turn, 'attachment-0'), note);
    writeFileSync(
      join(work, turn, 'record.json'),
      JSON.stringify({
        id: turn,
        thread,
        project: id,
        agent: 'local',
        workspace: 'bible',
        status: 'waiting',
        created: Date.now(),
        prompt: 'What if sound is muted?',
        reply: 'Show the lantern.',
        context: { files: [{ name: 'signal.md', blob: digest(note), size: note.length, kind: 'text' }] },
      }),
    );
    const header = page.locator('header.studio-top');
    const dialog = page.getByRole('dialog').last();
    const field = (name) => dialog.getByLabel(name, { exact: true });
    const fit = async () => {
      const result = await dialog.evaluate((d) => {
        const body = d.querySelector('.sf-dialog-body');
        const b = d.getBoundingClientRect();
        return (
          body.scrollWidth <= body.clientWidth + 1 &&
          b.left >= 0 &&
          b.right <= innerWidth + 1 &&
          b.top >= 0 &&
          b.bottom <= innerHeight + 1
        );
      });
      assert.ok(result, 'Archive controls must fit in the current window');
    };
    const home = url + '?project=' + id + '&tab=bible&notour=1';
    await page.goto(home);
    // Even when sent chats and files are selected, the private composer
    // must stay in this browser profile and outside the server request.
    const chat = page.locator('.sf-chat');
    const unsent = 'Unsent draft ' + randomUUID();
    const privateFile = Buffer.from('Private notes ' + randomUUID());
    const markers = [unsent, 'unsent-only.md', privateFile.toString(), privateFile.toString('base64')];
    const leaks = [];
    page.on('request', (request) => {
      const body = request.postDataBuffer();
      if (markers.some((s) => body?.includes(s))) leaks.push(new URL(request.url()).pathname);
    });
    await header.locator('#studio-chat-toggle').click();
    // The legacy waiting message has no timeline and no actionable plan.
    await chat.getByText('Show the lantern.', { exact: true }).waitFor();
    await chat.getByText(/This preview is incomplete/).waitFor();
    assert.equal(await button('Approve plan', chat).count(), 0);
    assert.equal(await chat.locator('.ct-progress').count(), 0);
    await click('New chat', chat);
    await chat.getByLabel('Chat message', { exact: true }).fill(unsent);
    await chat.getByLabel('Chat files', { exact: true }).setInputFiles({
      name: 'unsent-only.md',
      mimeType: 'text/markdown',
      buffer: privateFile,
    });
    await button('Remove attachment · unsent-only.md', chat).waitFor();
    await click('Close chat', chat);
    await click('Overview', header);
    await dialog
      .getByRole('textbox', { name: 'One-line pitch', exact: true })
      .fill('Guard the bridge by following a lantern cue.');
    await click('Project archive', dialog);
    assert.ok(await field('Version history').isChecked());
    assert.ok(!(await field('Chats and attachments').isChecked()));
    await field('Chats and attachments').check();
    await fit();
    await shot('project-archive-options');
    await click('Review archive', dialog);
    await button('Download archive', dialog).waitFor();
    await dialog.getByText(/Includes Human only/).waitFor();
    assert.equal(store.get(id).plan.pitch, 'Guard the bridge by following a lantern cue.');
    await fit();
    await shot('project-archive-review');
    const download = page.waitForEvent('download');
    await click('Download archive', dialog);
    const file = await download;
    assert.equal(file.suggestedFilename(), plan.name + '.studio.zip');
    const bundle = {
      name: file.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: readFileSync(await file.path()),
    };
    // Studio writes its ZIP entries uncompressed. Check the positive control too.
    assert.ok(bundle.buffer.includes(note));
    assert.ok(bundle.buffer.includes('What if sound is muted?'));
    assert.ok(!markers.some((s) => bundle.buffer.includes(s)));
    assert.deepEqual(leaks, []);
    await page.reload();
    await header.locator('#studio-chat-toggle').click();
    await chat.getByText('Draft restored on this device').waitFor();
    assert.equal(await chat.getByLabel('Chat message', { exact: true }).innerText(), unsent);
    await button('Remove attachment · unsent-only.md', chat).waitFor();
    await click('Close chat', chat);
    const prev = store.get(id);
    await click('My projects', header);
    const upload = () => field('Import backup file').setInputFiles(bundle);
    await upload();
    await button('Create separate copy', dialog).waitFor();
    assert.equal(store.list().length, 1);
    await fit();
    await shot('project-archive-import');
    await click('Cancel', dialog);
    assert.equal(store.list().length, 1);
    await field('Import backup file').setInputFiles({ ...bundle, buffer: bundle.buffer.subarray(0, 100) });
    await dialog.getByRole('alert').waitFor();
    assert.equal(store.list().length, 1);
    await upload();
    await page.route('**/api/studio/archive/import/*', (route) => route.abort(), { times: 1 });
    await click('Create separate copy', dialog);
    await dialog.getByRole('alert').waitFor();
    assert.equal(store.list().length, 1);
    await upload();
    await click('Create separate copy', dialog);
    await page.waitForURL((u) => u.searchParams.has('project') && u.searchParams.get('project') !== id);
    const restored = new URL(page.url()).searchParams.get('project');
    assert.deepEqual(store.get(id), prev);
    assert.deepEqual(store.get(restored).plan, prev.plan);
    for (const [key, bytes] of images) assert.deepEqual(store.image(restored, key), bytes);
    assert.equal(projectVersions(store, restored, { action: 'list' }).versions[0].label, 'First playtest');
    await header.locator('#studio-chat-toggle').click();
    await chat.getByText('Read-only history', { exact: true }).waitFor();
    await chat.getByText('Show the lantern.', { exact: true }).waitFor();
    assert.equal(await button('Approve plan', chat).count(), 0);
    await click('Close chat', chat);
    await click('Toggle light or dark mode', header);
    await page.evaluate(() => localStorage.setItem('studio:language', 'zh-Hant'));
    await page.goto(home);
    await click('總覽', header);
    await click('專案封存檔', dialog);
    await field('對話與附件').check();
    await click('檢閱封存檔', dialog);
    await button('下載封存檔', dialog).waitFor();
    await page.setViewportSize({ width: 390, height: 720 });
    await fit();
    await shot('project-archive-zh');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(leaks, []);
    console.log(
      'Project archive: local draft isolation, review, private content notice, cancellation, corrupt file, fresh copy, read-only transcript, versions and narrow Traditional Chinese passed.',
    );
  },
  { agent: { available: () => false } },
  { development: process.argv.includes('--dev') },
);
