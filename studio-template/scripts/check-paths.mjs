import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixture } from './studio-browser.mjs';
await fixture(
  async ({ page, click, root, shot, save }) => {
    page.setDefaultTimeout(9900);
    await click('My projects');
    await click('Create world example');
    await page.locator('.wm-overview').waitFor();
    const id = new URL(page.url()).searchParams.get('project');
    const read = () => JSON.parse(readFileSync(join(root, 'projects', id, 'project.json'), 'utf8'));
    const baseline = read();
    const [tea, bridge, gate, temple, bamboo, marsh] = baseline.plan.scenes;
    const run = page.locator('.wm-run');
    const room = async (s) => {
      await run.locator('aside h2').filter({ hasText: s.title }).waitFor();
      assert.equal(await run.getAttribute('data-current-room'), s.id);
    };
    const act = async (name) => {
      const target = run.locator('aside button').filter({ hasText: name });
      await target.click();
      const action = run.locator('.wm-foot .primary').filter({ hasText: name });
      await action.waitFor();
      await page.waitForFunction(() => !document.querySelector('.wm-run .wm-foot .primary').disabled);
      await page.keyboard.press('e');
    };
    const complete = async (name) => {
      await act(name);
      await run.locator('aside button').filter({ hasText: name }).getByText('Completed').waitFor();
    };
    await click('Play world');
    await room(tea);
    await act('Cross the bridge');
    await run.getByText('Complete the required objectives first.').waitFor();
    await room(tea);
    await complete('Lantern keeper');
    await act('Cross the bridge');
    await room(bridge);
    await complete('Light the lantern');
    await act('Climb the steps');
    await room(gate);
    await complete('Read both inscriptions');
    await act('Ring the bell');
    await run.getByRole('status').filter({ hasText: 'Requires · Bell' }).waitFor();
    await room(gate);
    await act('Offer the flame');
    await room(temple);
    assert.equal(await run.locator('.wm-win').count(), 0);
    await complete('Read the letter');
    await run.getByText('Ending reached').waitFor();
    await shot('world-sanctuary');
    await click('Back');
    await room(gate);
    await click('Back');
    await room(bridge);
    await click('Back');
    await room(tea);
    assert.deepEqual(await run.locator('.pl-chip').allTextContents(), ['Letter']);
    await act('Follow the bells');
    await room(bamboo);
    await complete('Forest guardian');
    await act('Pass the pines');
    await room(gate);
    await complete('Read both inscriptions');
    assert.deepEqual(await run.locator('.pl-chip').allTextContents(), ['Letter', 'Bell']);
    await act('Ring the bell');
    await room(marsh);
    await complete('Call the fireflies');
    await run.getByText('Ending reached').waitFor();
    await shot('world-marsh');
    await click('Stop test');
    await save();
    assert.deepEqual(read(), baseline);
    console.log(
      'Both routes, wrong item, mandatory interactions, undo inventory and endings verified in Chrome. No plan writes.',
    );
  },
  { agent: { id: 'codex', available: () => false } },
);
