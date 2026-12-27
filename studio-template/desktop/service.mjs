import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { studioHandler } from '../projects/server.mjs';
import { desktop } from '../projects/desktop.mjs';
import { libraryHandler } from '../library/server.mjs';
import { demoPreviewHandler } from '../demo/previews.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.wav': 'audio/wav',
};

// Map only the packaged build. Never join a client path to a folder on disk.
function site(web, version) {
  const files = new Map();
  function scan(folder, prefix) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name),
        key = prefix + '/' + entry.name;
      if (entry.isDirectory()) scan(path, key);
      if (entry.isFile() && types[extname(key)] && !key.endsWith('.html')) files.set(key, path);
    }
  }
  scan(web, '');
  const base = readFileSync(join(web, 'index.html'), 'utf8');
  if (!base.includes('<html ') || !/^\d+\.\d+\.\d+$/.test(version)) throw Error('Invalid Studio build');
  const main = Buffer.from(base.replace('<html ', '<html data-studio-desktop="' + version + '" '));
  const guest = Buffer.from(base.replace('<html ', '<html data-studio-guest '));
  function file(key) {
    const path = files.get(key);
    return path ? readFileSync(path) : undefined;
  }
  return {
    serve(req, res) {
      const key = req.url.split('?')[0];
      const bytes = key === '/' || key === '/index.html' ? main : file(key);
      if (!bytes || (req.method !== 'GET' && req.method !== 'HEAD')) return deny(res, 404);
      res.writeHead(200, {
        'Content-Type': bytes === main ? types['.html'] : types[extname(key)],
        'Content-Length': bytes.length,
        'Cache-Control': key.startsWith('/assets/') ? 'private, max-age=300' : 'no-store',
      });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    },
    async guestSite() {
      return (key) => {
        if (key === '/') return guest;
        if (
          /^\/assets\/[\w.-]+\.(js|css|woff2?)$/.test(key) ||
          ['/third-party-licenses.txt', '/editor-licenses.txt'].includes(key)
        )
          return file(key);
      };
    },
  };
}

function deny(res, status = 403) {
  res.writeHead(status, { 'Cache-Control': 'no-store' });
  res.end();
}

export async function createDesktop({
  storage,
  version,
  choose,
  port = 0,
  web = join(root, 'dist'),
  offline = false,
}) {
  const key = randomBytes(32).toString('hex');
  const expected = Buffer.from(key);
  const built = site(web, version);
  const external = join(storage, 'HotaruCrossing');
  const absent = { available: () => false };
  const studio = studioHandler(storage, {
    desktop: { ...desktop, choose },
    ...(existsSync(external) && { externalRoot: external }),
    collaboration: { buildSite: built.guestSite, announce: () => {} },
    ...(offline && { agent: absent, agents: { claude: absent, agy: absent }, deepSeekKey: '' }),
  });
  const library = libraryHandler({ source: root, storage });
  const demo = demoPreviewHandler(web);
  const server = createServer({ requestTimeout: 60000, headersTimeout: 15000 }, async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort;
    const supplied = Buffer.from(req.headers['x-studio-window'] ?? '');
    if (
      req.headers.host !== host ||
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected) ||
      (req.headers.origin && req.headers.origin !== 'http://' + host) ||
      (req.headers['sec-fetch-site'] && !['none', 'same-origin'].includes(req.headers['sec-fetch-site']))
    )
      return deny(res);
    delete req.headers['x-studio-window'];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), clipboard-read=()');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    try {
      if (req.url.startsWith('/api/studio/')) return await studio(req, res, () => deny(res, 404));
      if (req.url.startsWith('/api/library/')) return await library(req, res, () => deny(res, 404));
      demo(req, res, () => built.serve(req, res));
    } catch {
      if (!res.headersSent) deny(res, 500);
      else res.destroy();
    }
  });
  const listen = (target) =>
    new Promise((resolve, reject) => {
      const failed = (e) => {
        server.off('listening', ready);
        reject(e);
      };
      const ready = () => {
        server.off('error', failed);
        resolve();
      };
      server.once('error', failed);
      server.once('listening', ready);
      server.listen({ host: '127.0.0.1', port: target, exclusive: true });
    });
  try {
    try {
      await listen(port);
    } catch (e) {
      if (!port || !['EADDRINUSE', 'EACCES'].includes(e.code)) throw e;
      await listen(0);
    }
  } catch (e) {
    studio.dispose();
    throw e;
  }
  return {
    port: server.address().port,
    key,
    close() {
      studio.dispose();
      server.close();
      server.closeAllConnections();
    },
  };
}
