import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
import { makeFixture } from './engine-fixture.mjs';
const agent = {
  id: 'codex',
  available: () => false,
  run() {
    throw Error('No live models');
  },
};
await fixture(
  async ({ page, root, url, button, click, save, shot }) => {
    page.setDefaultTimeout(14000);
    const { item } = await makeFixture(root);
    const read = () => JSON.parse(readFileSync(join(root, 'projects', item.id, 'project.json'), 'utf8'));
    const original = read();
    const header = page.locator('header.studio-top');
    const nav = (name) => click(name, header.locator('nav'));
    const label = (name, node = page) => node.getByLabel(name, { exact: true });
    const dialog = page.getByRole('dialog');
    const path = url + '?project=' + item.id;
    for (const view of ['story', 'world', 'mechanics']) {
      await page.goto(path + '&view=' + view + '&tab=systems');
      await page.locator('.cx-rail').waitFor();
      await page.waitForFunction(() => new URL(location.href).searchParams.get('tab') === 'canvas');
      assert.equal(new URL(page.url()).searchParams.get('view'), view);
      assert.equal(await header.locator('nav [aria-pressed=true]').innerText(), 'Canvas');
    }
    assert.deepEqual(read(), original, 'Opening an old editor must not introduce a project write.');
    await nav('Game Bible');
    await page.getByTitle('Create a new Game Bible document').click();
    await label('Document name').fill('Cast and relics');
    await label('Document name').press('Enter');
    await page.getByRole('heading', { name: 'Cast and relics' }).waitFor();
    await save();
    await click('New object');
    await label('Object name', dialog).fill('Gate guide');
    await label('Description', dialog).fill('Meet the player before the shrine.');
    await label('Primary asset', dialog).selectOption(item.plan.assets[1].id);
    await click('Add property', dialog);
    await label('Property name 1', dialog).fill('Patience');
    await label('Value 1', dialog).fill('12');
    await click('Create object', dialog);
    await page.locator('.cx-facts img[src^="data:image/png"]').waitFor();
    await save();
    const obj = read().plan.sections.at(-1);
    assert.equal(obj.document, read().plan.documents.at(-1).id);
    await click('Add to Canvas', page.locator('.cx-facts'));
    await click('Add to Canvas', dialog);
    await save();
    const node = page.locator('[data-source="' + obj.id + '"]');
    await node.locator('img[src^="data:image/png"]').waitFor();
    await shot('cx-model-card');
    await click('World Editor', page.locator('.cx-rail'));
    await click('Edit room');
    await click('Character', page.locator('.wm-tray'));
    await click('Place at centre');
    await label('Design object').selectOption(obj.id);
    await save();
    const scene = read().plan.scenes[0],
      point = scene.room.features.at(-1);
    assert.equal(point.object, obj.id);
    assert.equal(point.asset, null);
    assert.equal(point.title, '');
    await page.locator('[data-marker="' + point.id + '"] image').waitFor();
    await click('Gate guide', page.locator('.wm-inspector'));
    await click('Edit properties', page.locator('.cx-facts'));
    await label('Object name', dialog).fill('Hikari');
    await label('Value 1', dialog).fill('14');
    await click('Save changes', dialog);
    await save();
    await page.locator('.cx-facts').getByRole('button', { name: scene.title, exact: true }).click();
    await button('Hikari', page.locator('.wm-inspector')).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('point'), point.id);
    await shot('cx-model-room');
    await nav('Canvas');
    await node.getByText('Hikari', { exact: true }).waitFor();
    await node.getByText('14', { exact: true }).waitFor();
    await click('Overview');
    await label('Progression checks').selectOption('none');
    await label('Room checks').selectOption('off');
    await click('Done');
    await save();
    await click('Project Intelligence', header);
    await page.getByText('Design overview').waitFor();
    await page.reload();
    await page.getByText('Design overview').waitFor();
    assert.deepEqual(read().plan.checks, { progression: 'none', rooms: 'off' });
    console.log(
      'Verified compatibility URLs, read-only open, native document binding, GLB across Bible, Canvas and room, live properties, backlinks, project preferences and reload.',
    );
  },
  { agent },
);
