import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
// This second loopback origin has no Studio session, API, proxy or file browser.
// It serves an immutable allowlist of files. A game may stage a single
// image here for collection by the originating Studio tab.
export async function serveBundle(assets, receiveFrame) {
  const prefix = '/' + randomBytes(18).toString('hex') + '/';
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || !path.startsWith(prefix)) {
      res.writeHead(404);
      return res.end();
    }
    const name = path.slice(prefix.length) || 'index.html';
    if (
      req.method === 'POST' &&
      name === 'frame' &&
      receiveFrame &&
      req.headers.origin === 'http://' + req.headers.host &&
      req.headers['content-type'] === 'image/png' &&
      req.headers['x-hotaru-frame'] &&
      (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
    ) {
      void receiveFrame(req)
        .then(() => {
          res.writeHead(201);
          res.end();
        })
        .catch(() => {
          res.writeHead(409);
          res.end();
        });
      return;
    }
    const body = req.method === 'GET' ? assets.get(name) : null;
    if (!body) {
      res.writeHead(404);
      return res.end();
    }
    const type =
      name === 'index.html'
        ? 'text/html'
        : name.endsWith('.png')
          ? 'image/png'
          : name.endsWith('.css')
            ? 'text/css'
            : name.endsWith('.json')
              ? 'application/json'
              : 'text/javascript';
    res.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), clipboard-read=()',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    });
    res.end(body);
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  const url = 'http://127.0.0.1:' + server.address().port + prefix;
  const close = () => {
    server.close();
    server.closeAllConnections();
  };
  return { url, close };
}
