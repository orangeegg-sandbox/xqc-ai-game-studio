import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { PNG } from 'pngjs';
import { digest } from '../projects/files.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { makePixels } from '../projects/pixel-assets.mjs';
import { createStore } from '../projects/store.mjs';
import { fixture } from './studio-browser.mjs';

// Distinct source sizes let the test check the displayed image, not just
// the number of requests or the label on a still-loading placeholder.
function sample(store) {
  const plan = emptyPlan('Harbour references');
  const images = new Map();
  function image(width) {
    const png = new PNG({ width, height: 16 });
    for (let i = 0; i < png.data.length; i += 4) png.data.set([width * 7, 80, 120, 255], i);
    const bytes = PNG.sync.write(png);
    images.set(digest(bytes), bytes);
    return digest(bytes);
  }
  const [blue, amber, late, cover, extra, poster] = [16, 17, 18, 19, 20, 21].map(image);
  const bytes = makePixels(images.get(poster), { action: 'relief', side: 24, colors: [], depth: 10 });
  const model = digest(bytes);
  const asset = (name, kind, blob) => {
    const selected = id();
    const version = {
      id: selected,
      created: 1,
      name,
      blob,
      source: 'manual',
      credit: '',
      prompt: '',
      format: kind === 'model' ? 'glb' : 'png',
    };
    return { id: id(), name, kind, brief: '', selected, sections: [], scenes: [], versions: [version] };
  };
  const [sign, lamp] = (plan.assets = [asset('Poster', 'image', poster), asset('Lamp', 'model', model)]);
  plan.documents = ['Blue', 'Amber', 'Late', 'Unused', 'Model'].map((title) => ({
    id: id(),
    title,
    slug: title.toLowerCase(),
    parentId: null,
  }));
  const markdown = (key) => '![Signal](../../media/' + key + '.png)';
  plan.sections = [
    { id: id(), title: 'Overview', text: 'Follow the beacon.' },
    ...plan.documents.map(({ id: document, title }, i) => ({
      id: id(),
      document,
      title: title + ' details',
      text: i < 4 ? markdown([blue, amber, late, extra][i]) : 'A lantern beside the ferry.',
      ...(i === 3 && { media: [{ id: id(), blob: cover, name: 'Cover', size: '1 KB' }] }),
      ...(i === 4 && { object: { kind: 'item', properties: [], asset: lamp.id } }),
    })),
  ];
  const card = (x, reference) => ({
    id: id(),
    title: 'Tide',
    text: 'Morning',
    x,
    y: 150,
    color: 'mint',
    image: null,
    reference,
  });
  const cards = Array.from({ length: 50 }, (_, i) => card(80 + i * 320));
  cards.at(-1).reference = sign.id;
  plan.boards = [
    { id: id(), title: 'Crossing', cards, edges: [], camera: { scale: 1, pan: { x: 0, y: 0 } } },
    { id: id(), title: 'Lamp designs', cards: [card(110, lamp.id)], edges: [] },
  ];
  const item = store.make(plan, images, new Map(), new Map(), new Map([[model, bytes]]));
  return { item, blue, amber, late, extra, poster, model };
}

await fixture(
  async ({ root, page, url, button, click }) => {
    page.setDefaultTimeout(14000);
    const store = createStore(root);
    const { item, blue, amber, late, extra, poster, model } = sample(store);
    const gets = [];
    page.on('request', (r) => {
      if (r.method() === 'GET' && /\/(?:images|models)\/[a-f0-9]{64}$/.test(r.url()))
        gets.push(r.url().split('/').at(-1));
    });
    const count = (key) => gets.filter((requested) => requested === key).length;
    async function delay(key) {
      const started = page.waitForRequest('**/images/' + key);
      const resume = Promise.withResolvers();
      await page.route(
        '**/images/' + key,
        async (route) => {
          await resume.promise;
          await route.continue();
        },
        { times: 1 },
      );
      return { started, release: resume.resolve };
    }
    const width = async (selector, expected) => {
      await selector.waitFor();
      await selector.evaluate((img) => img.decode());
      assert.equal(await selector.evaluate((img) => img.naturalWidth), expected);
    };
    const tree = page.locator('.bn-tree nav');
    const pane = page.locator('[data-bible-pane]');
    const picture = (index) => pane.nth(index).locator('.bm-image img').first();
    const settle = () =>
      page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 50))),
          ),
      );
    const focus = (name) => click(name, tree);
    await page.setViewportSize({ width: 1760, height: 920 });
    await page.goto(url + '?project=' + item.id + '&tab=bible&view=bible&notour=1');
    await pane.locator('.ProseMirror').first().waitFor();
    await settle();
    assert.deepEqual(gets, [], 'Unopened Game Bible documents must not load media');
    const slow = await delay(blue);
    await focus('Blue');
    await slow.started;
    await button('Amber', tree).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Open to the right', exact: true }).click();
    await width(picture(1), 17);
    assert.equal(count(blue), 1, 'Splitting the editor restarted the first transfer');
    slow.release();
    await width(picture(0), 16);
    const stale = await delay(late);
    await focus('Late');
    await stale.started;
    await focus('Amber');
    await width(picture(1), 17);
    stale.release();
    await settle();
    await width(picture(0), 16);
    await width(picture(1), 17);
    assert.equal(count(extra), 0);
    await click('Map', pane.nth(1));
    const cover = (name) => button(name, pane.nth(1).locator('.bn-frame')).locator('img');
    await width(cover('Unused'), 19);
    await width(cover('Late'), 18);
    assert.equal(count(extra), 0, 'The map must load the cover only');
    assert.equal(count(model), 0, 'A map should not generate model previews');
    await click('Canvas', page.locator('.studio-top nav'));
    const rail = page.locator('.cx-rail');
    await page.locator('[data-card-box]').first().waitFor();
    await settle();
    assert.equal(count(poster), 0, 'Offscreen referenced cards must wait for the viewport');
    assert.equal(count(model), 0, 'A different board must not load any models');
    await rail.getByLabel('Search boards and cards', { exact: true }).fill('Poster');
    await click('Poster', rail);
    await width(page.locator('[data-card-box] .cx-cover'), 21);
    assert.equal(count(poster), 1, 'A linked PNG must be loaded once');
    const read = page.waitForResponse((r) => r.url().endsWith('/models/' + model));
    await click('Lamp designs', rail);
    assert.equal((await read).status(), 200);
    const lamp = page.locator('[data-card-box] img[src^="data:image/png"]');
    await lamp.waitFor();
    await click('Crossing', rail);
    await width(page.locator('[data-card-box] .cx-cover'), 21);
    await click('Lamp designs', rail);
    await lamp.waitFor();
    assert.equal(count(model), 1, 'Returning to the same model should reuse the rendered thumbnail');
    assert.equal(count(extra), 0);
    assert.equal(store.get(item.id).revision, item.revision, 'Inspecting media must not edit the design');
    console.log(
      'Scoped media, split-pane transfers, late replies, map covers, viewport images and model loading passed.',
    );
  },
  {
    agent: {
      available: () => false,
      run() {
        throw Error('No provider calls');
      },
    },
  },
  { development: process.argv.includes('--dev') },
);
