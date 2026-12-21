import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import { archiveLimit, createStore } from './store.mjs';
import { createFerry } from './ferry-plugin.mjs';
import { imageLimit, requireThat, StudioError } from './files.mjs';

async function readBody(req, limit, raw = false) {
  requireThat(
    req.headers['content-type']?.split(';')[0] === (raw ? 'image/png' : 'application/json'),
    'Unexpected request type.',
    415,
  );
  requireThat(Number(req.headers['content-length'] ?? 0) <= limit, 'Data is too large.', 413);
  let total = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > limit) {
      req.resume();
      throw new StudioError('Data is too large.', 413);
    }
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks, total);
  if (raw) return body;
  try {
    return JSON.parse(body.toString('utf8'));
  } catch {
    throw new StudioError('Invalid JSON. The original project is unchanged.');
  }
}

export function studioHandler(storageRoot, options = {}) {
  const store = createStore(storageRoot);
  const ferry = createFerry(store, options);
  const sessions = new Map();
  async function handle(req, res, next) {
    const url = req.url || '';
    if (!url.startsWith('/api/studio/')) return next();
    const send = (data, status = 200, media = false) => {
      if (res.destroyed || res.headersSent) return;
      res.writeHead(status, {
        'Content-Type': media ? 'image/png' : 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      });
      res.end(media ? data : JSON.stringify(data));
    };
    try {
      const host = '127.0.0.1:' + req.socket.localPort;
      const origin = 'http://' + host;
      requireThat(
        req.headers.host === host &&
          req.headers['x-studio-client'] === 'local' &&
          (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin') &&
          (req.headers.origin === origin || (!req.headers.origin && req.method === 'GET')),
        'Open Studio on its local address.',
        403,
      );
      if (url === '/api/studio/session' && req.method === 'GET') {
        const token = randomBytes(32).toString('hex');
        if (sessions.size >= 128) sessions.delete(sessions.keys().next().value);
        sessions.set(token, Date.now());
        return send({ token });
      }
      const token = req.headers['x-studio-session'];
      requireThat(
        sessions.has(token) && Date.now() - sessions.get(token) < 12 * 3600000,
        'Reopen the local Studio session.',
        401,
      );
      sessions.set(token, Date.now());
      const path = url.slice('/api/studio/'.length);
      if (path === 'projects' && req.method === 'GET') return send(store.list());
      if (path === 'projects' && req.method === 'POST') {
        const data = await readBody(req, 4096);
        return send(ferry.describe(data.example === true ? ferry.example() : store.create(data.name)), 201);
      }
      if (path === 'import' && req.method === 'POST')
        return send(store.copy(await readBody(req, archiveLimit)), 201);
      const project = /^projects\/([a-f0-9-]{36})(?:\/(.+))?$/.exec(path);
      if (project) {
        const [, id, action] = project;
        if (req.method === 'GET') {
          if (!action) return send(ferry.describe(store.get(id)));
          if (/^images\/[a-f0-9]{64}$/.test(action)) return send(store.image(id, action.slice(7)), 200, true);
        }
        if (req.method === 'POST') {
          if (action === 'connect') {
            const { enabled, scene, revision } = await readBody(req, 24000);
            requireThat(
              store.get(id).revision === revision,
              'Project changed. Reopen before connecting.',
              409,
            );
            return send(ferry.connect(id, enabled, scene));
          }
          if (action === 'play') return send(await ferry.play(id, (await readBody(req, 2048)).route));
          if (action === 'capture') {
            const data = await readBody(req, 2048);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            return send(await ferry.capture(id, data, controller.signal));
          }
          if (action === 'images')
            return send(store.putImage(id, await readBody(req, imageLimit, true)), 201);
          if (action === 'recover') return send(store.recover(id), 201);
          if (action === 'backup') return send(store.backup(id, (await readBody(req, 7 * 1024 * 1024)).plan));
          if (!action) {
            const { revision, plan } = await readBody(req, 7 * 1024 * 1024);
            ferry.checkClaims(id, plan);
            const saved = store.save(id, revision, plan);
            return send({ revision: saved.revision, updated: saved.updated });
          }
        }
      }
      send({ error: 'Unknown Studio operation.' }, 404);
    } catch (error) {
      if (error instanceof StudioError) send({ error: error.message }, error.status);
      else if (error instanceof ZodError)
        send(
          {
            error:
              'Unsupported or invalid project data. Check ' +
              (error.issues[0]?.path.join('.') || 'the file format') +
              '.',
          },
          422,
        );
      else
        send({ error: 'Studio could not complete this operation. Check local storage and try again.' }, 500);
    }
  }
  handle.dispose = () => ferry.dispose();
  return handle;
}

export function studioPlugin({ storageRoot, ...options } = {}) {
  function install(server) {
    const handle = studioHandler(storageRoot ?? resolve(server.config.root, '../.studio'), options);
    server.httpServer?.once('close', handle.dispose);
    server.middlewares.use(handle);
  }
  return { name: 'local-game-studio', configureServer: install, configurePreviewServer: install };
}
