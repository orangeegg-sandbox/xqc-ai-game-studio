// Produce the bundled local mockup without a model, uploads or write access
// to the sibling game. The design stylesheet stays out of the Play bundle.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { externalScene } from '../projects/hotaru.mjs';
import { serveBundle } from '../projects/preview-host.mjs';
const { files, defaults } = externalScene();
defaults.theme = 'cedar';
defaults.textScale = 100;
defaults.widgets.objective = { x: 2, y: 2, scale: 115 };
defaults.widgets.hint = { x: 2, y: 98, scale: 105 };
defaults.widgets.action = { x: 50, y: 96, scale: 110 };
defaults.widgets.tools = { x: 98, y: 2, scale: 105 };
files.set('ui.json', Buffer.from(JSON.stringify(defaults)));
const style = readFileSync(new URL('../../examples/hotaru-ui/design/teahouse-study.css', import.meta.url));
files.set('style.css', Buffer.concat([files.get('style.css'), style]));
const host = await serveBundle(files);
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, serviceWorkers: 'block' });
  await page.route('**/*', (route) =>
    route.request().url().startsWith(host.url) ? route.continue() : route.abort(),
  );
  await page.goto(host.url + '?capture=arrival&studio=1&screen=arrival');
  await page.locator('html[data-ready=true] #instruction').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: fileURLToPath(new URL('../public/teahouse-study.png', import.meta.url)),
    animations: 'disabled',
  });
} finally {
  await browser?.close();
  host.close();
}
