import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
// This second loopback origin has no Studio session, API, proxy or file browser.
// It serves an immutable allowlist of files. A game may stage a single
// image here for collection by the originating Studio tab.
export async function serveBundle(assets, receiveFrame, editorPort, webPolicy) {
  // Only the frozen UI workbench is embeddable, by this Studio instance.
  // Play, captures and the ferry keep their original no-framing policy.
  const editor =
    Number.isInteger(editorPort) &&
    editorPort > 0 &&
    editorPort <= 65535 &&
    !receiveFrame &&
    assets.has('hud.mjs');
  const parent = editor ? 'http://127.0.0.1:' + editorPort : "'none'";
  const prefix = (editor ? '/studio-game-ui/' : '/') + randomBytes(18).toString('hex') + '/';
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || !path.startsWith(prefix)) {
      res.writeHead(404);
      return res.end();
    }
    let name;
    try {
      name = decodeURIComponent(path.slice(prefix.length)) || 'index.html';
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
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
    sendPreviewFile(res, assets, req.method === 'GET' ? name : null, parent, false, webPolicy);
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

// A guest preview runs in an opaque origin, even on the same HTTPS hostname.
// Only these short-lived, immutable files can be loaded by its module graph.
export function sendPreviewFile(res, assets, name, parent, sandbox = false, webPolicy) {
  const body = assets.get(name);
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
          : name.endsWith('.glb')
            ? 'model/gltf-binary'
            : name.endsWith('.wav')
              ? 'audio/wav'
              : name.endsWith('.json')
                ? 'application/json'
                : 'text/javascript';
  res.writeHead(200, {
    ...(sandbox ? { 'Access-Control-Allow-Origin': 'null' } : {}),
    'Content-Type': (webPolicy?.types.get(name) ?? type) + '; charset=utf-8',
    'Cache-Control': 'no-store',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), clipboard-read=()',
    'Content-Security-Policy': webPolicy?.csp ??
      (sandbox ? 'sandbox allow-scripts allow-downloads; ' : '') +
      `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'${assets.has('studio-game.json') ? " blob:; media-src 'self'; connect-src 'self' blob:" : "; connect-src 'self'"}; base-uri 'none'; frame-ancestors ${parent}; form-action 'none'`,
  });
  res.end(body);
}
