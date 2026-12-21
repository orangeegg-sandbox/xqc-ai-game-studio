import { serveBundle } from './preview-host.mjs';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { digest, pngInfo, requireThat, StudioError } from './files.mjs';
import { isDeepStrictEqual } from 'node:util';

const source = new URL('./ferry/', import.meta.url);
const three = new URL('../node_modules/three/build/', import.meta.url);
const assets = new Map();
for (const name of [
  'index.html',
  'paint.mjs',
  'motion.mjs',
  'game.mjs',
  'world.mjs',
  'three.module.min.js',
  'three.core.min.js',
]) {
  assets.set(name, readFileSync(new URL(name, name.startsWith('three.') ? three : source)));
}
export const engineRevision = digest(Buffer.concat([...assets.values()]));
const defaultFile = fileURLToPath(new URL('dock.scene.json', source));
export const original = readFileSync(defaultFile);
const template = JSON.parse(original);

export function parseLevel(bytes) {
  let scene;
  try {
    scene = JSON.parse(bytes);
  } catch {
    throw new StudioError('The ferry scene could not be read.', 422);
  }
  const x = scene?.prop?.crate_02?.x;
  requireThat(
    Number.isFinite(x) && x >= 3.67 && x <= 6.75,
    'The crate must remain on the cargo platform.',
    422,
  );
  const copy = structuredClone(template);
  copy.prop.crate_02.x = x;
  requireThat(
    isDeepStrictEqual(copy, scene),
    'Unknown scene, camera, collision or prop settings. This adapter supports only the reviewed ferry fixture.',
    422,
  );
  return scene;
}

export function moved(bytes, x) {
  parseLevel(bytes);
  // A changed coordinate should never reformat the rest of the author's document.
  const raw = bytes.toString('utf8');
  const result = Buffer.from(
    raw.replace(
      /("crate_02"\s*:\s*\{[^}]*?"x"\s*:\s*)-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/,
      (_, head) => head + String(x),
    ),
  );
  requireThat(
    parseLevel(result).prop.crate_02.x === x,
    'Could not isolate the crate coordinate safely.',
    422,
  );
  return result;
}

export async function serveGame(bytes) {
  parseLevel(bytes);
  return serveBundle(new Map([...assets, ['dock.scene.json', bytes]]));
}

// Ports and inputs are fixed by this plugin. One second of movement is 60 simulated frames.
export const passages = {
  west: [
    ['KeyA', 40],
    ['KeyW', 94],
    ['KeyD', 75],
    ['KeyW', 16],
  ],
  east: [
    ['KeyD', 40],
    ['KeyW', 110],
  ],
};
async function verifyPath(page, steps) {
  await page.keyboard.press('KeyR');
  let state;
  for (const [key, frames] of steps) {
    await page.keyboard.down(key);
    state = await page.evaluate((n) => window.ferry.advance(n), frames);
    await page.keyboard.up(key);
  }
  return { steps, won: !!state.won, end: [state.x, state.z] };
}

export async function renderGame(bytes, route, { signal, timeout = 28000 } = {}) {
  const expected = parseLevel(bytes);
  requireThat(['arrival', 'return'].includes(route), 'Unknown ferry camera.');
  signal?.throwIfAborted();
  const game = await serveGame(bytes);
  let browser;
  const cancel = () => {
    void browser?.close().catch(() => {});
  };
  const timer = setTimeout(cancel, timeout);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    browser = await chromium.launch({ channel: 'chrome', timeout, headless: true });
    signal?.throwIfAborted();
    const page = await browser.newPage({
      viewport: { width: 1600, height: 900 },
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) => (r.request().url().startsWith(game.url) ? r.continue() : r.abort()));
    page.setDefaultTimeout(timeout);
    await page.goto(game.url + '?fixed=1&view=' + route);
    await page.waitForFunction(() => window.ferry?.state || false);
    const state = await page.evaluate(() => window.ferry.state());
    requireThat(
      state.scene === expected.scene &&
        state.seed === expected.seed &&
        state.view === route &&
        state.time === 1.25 &&
        isDeepStrictEqual(state.camera, expected.cameras[route]) &&
        state.crate === expected.prop.crate_02.x &&
        isDeepStrictEqual([state.player.x, state.player.z], expected.spawn) &&
        state.light.total === 15,
      'Game reported a different scene or camera. The old capture is unchanged.',
      422,
    );
    const png = await page.screenshot({ type: 'png' });
    const dimensions = pngInfo(png);
    requireThat(dimensions.width === 1600 && dimensions.height === 900, 'Wrong screenshot size.', 422);
    const paths = {};
    for (const [name, steps] of Object.entries(passages)) paths[name] = await verifyPath(page, steps);
    signal?.throwIfAborted();
    requireThat(!errors.length, 'Game failed while drawing or checking the route.', 422);
    return {
      png,
      proof: {
        ...state,
        engine: 'Three.js',
        engineRevision,
        build: digest(bytes),
        paths,
        captured: Date.now(),
      },
    };
  } catch (err) {
    if (signal?.aborted) throw new StudioError('Capture cancelled.', 409);
    if (err instanceof StudioError) throw err;
    throw new StudioError(
      'Capture failed. Check Chrome, WebGL and the ferry fixture. The last working image was kept.',
      503,
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    await browser?.close().catch(() => {});
    game.close();
  }
}
