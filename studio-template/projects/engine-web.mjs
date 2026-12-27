import { createHash } from 'node:crypto';
import { dirname, extname, join } from 'node:path';
import { chromium } from 'playwright';
import { serveBundle } from './preview-host.mjs';
import { gameFile, gameText, walkGame } from './engine-files.mjs';
import { digest, pngInfo, requireThat, StudioError } from './files.mjs';

// A static build is frozen in memory on a separate short-lived loopback
// origin. No shell, package installation, project server or arbitrary URL.
const types = new Map(
  Object.entries({
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.glb': 'model/gltf-binary',
    '.gltf': 'model/gltf+json',
    '.bin': 'application/octet-stream',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav',
    '.webm': 'video/webm',
  }),
);
const tooLarge = 'Choose a smaller static game build (up to 48 MB and 1,000 files).';
const failed = 'The web game could not render. Use a built index.html with local scripts and assets.';

export async function webBuild(game, target, signal) {
  const dir = dirname(join(game.root, target.path));
  const assets = new Map(),
    mime = new Map();
  const hashes = [];
  let budget = 48 * 1024 * 1024;
  const limited = await walkGame(
    dir,
    (path) => {
      // Exclude configuration, package metadata, source maps, dotfiles and
      // unrelated JSON documents, even when connecting a source repository.
      if (/(^|\/)(?:config|env|settings|secrets?|credentials?|vite\.config|webpack\.config)[./]/i.test(path))
        return;
      let type = types.get(extname(path).toLowerCase());
      if (path === 'index.html') type = 'text/html';
      if (
        path === 'studio-game.json' ||
        path === 'cue.json' ||
        /^(?:assets?|scenes?|levels?|data)\/.+\.json$/i.test(path)
      )
        type = 'application/json';
      if (!type) return;
      if (assets.size >= 1000) return false;
      const { bytes } = gameFile(dir, path, budget);
      if (path === 'cue.json') {
        try {
          if (JSON.parse(gameText(bytes))?.format !== 'studio-cue-1') return;
        } catch {
          return;
        }
      }
      budget -= bytes.length;
      mime.set(path, type);
      assets.set(path, bytes);
      hashes.push([path, digest(bytes)]);
    },
    signal,
  );
  requireThat(!limited, tooLarge, 413);
  const entry = assets.get('index.html');
  requireThat(entry && digest(entry) === target.hash, 'The scene changed. Refresh the scene list.', 409);
  const html = gameText(entry).replace(/\r\n?/g, '\n');
  const scripts = [];
  const tags = /<script(?:\s[^>]{0,2048})?>([\s\S]*?)<\/script\s*>/gi;
  // Inline script hashes cover exactly the inspected HTML. Other origins
  // remain blocked, including the Studio origin and its API.
  for (const [, body] of html.matchAll(tags)) {
    if (!body.trim()) continue;
    requireThat(scripts.length < 64, failed, 422);
    scripts.push("'sha256-" + createHash('sha256').update(body).digest('base64') + "'");
  }
  const csp =
    "default-src 'none'; script-src 'self' " +
    scripts.join(' ') +
    "; worker-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
  return {
    hash: digest(JSON.stringify(hashes.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))),
    serve: () => serveBundle(assets, undefined, undefined, { types: mime, csp }),
  };
}

export async function captureWeb(build, target, signal) {
  signal.throwIfAborted();
  const game = await build.serve();
  let browser;
  const cancel = () => void browser?.close().catch(() => {});
  const timer = setTimeout(cancel, 30000);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 20000 });
    signal.throwIfAborted();
    const { width, height, frames } = target;
    const page = await browser.newPage({
      viewport: { width, height },
      serviceWorkers: 'block',
      acceptDownloads: false,
    });
    let failedResource = false;
    page.setDefaultTimeout(18000);
    page.on('pageerror', () => {
      failedResource = true;
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) failedResource = true;
    });
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) failedResource = true;
    });
    await page.context().route('**/*', (r) => {
      if (r.request().url().startsWith(game.url)) return r.continue();
      if (!r.request().url().endsWith('/favicon.ico')) failedResource = true;
      return r.abort();
    });
    await page.goto(game.url);
    await page.evaluate(async (n) => {
      await document.fonts.ready;
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    }, frames);
    const png = await page.screenshot({ type: 'png', timeout: 5000 });
    const size = pngInfo(png);
    requireThat(
      !failedResource && page.url().startsWith(game.url) && size.width === width && size.height === height,
      failed,
      409,
    );
    return { png };
  } catch (error) {
    if (signal.aborted || error instanceof StudioError) throw error;
    throw new StudioError(failed, 409);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
    await browser?.close().catch(() => {});
    game.close();
  }
}
