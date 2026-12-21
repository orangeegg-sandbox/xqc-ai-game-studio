import { latest, loadRevision, sources } from './catalog.mjs';
import { publish, readState } from './store.mjs';

function payload(id, state) {
  const { name, repo, credit, license } = sources[id];
  const { current, previous, warning } = state;
  return {
    ...current,
    name,
    repo,
    credit,
    license,
    warning,
    previous: previous ? { revision: previous.revision, hash: previous.hash } : null,
  };
}

export function libraryHandler(root, { check = latest, fetchPack = loadRevision } = {}) {
  const checked = new Map();
  const proposals = new Map();
  let busy = false;

  return async (req, res, next) => {
    const match = /^\/api\/library\/(texel|web|blueprint)(?:\/(check|preview|apply|rollback))?$/.exec(
      req.url,
    );
    if (!match) return next();
    const [, id, action] = match;
    const host = '127.0.0.1:' + req.socket.localPort;
    const send = (status, data) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(JSON.stringify(data));
    };
    const error = (status, message) => send(status, { error: message });
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
      return error(403, 'Open the library on the local Studio address.');
    if (req.method !== (action ? 'POST' : 'GET')) return error(405, 'Method not allowed.');
    if (!action) {
      try {
        return send(200, payload(id, readState(id, root)));
      } catch {
        return error(500, 'Could not verify the local library.');
      }
    }
    if (req.headers.origin !== 'http://' + host || req.headers['x-library-action'] !== action)
      return error(403, 'Only the local Studio can request an update.');
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) !== 0)
      return error(400, 'Request bodies are not accepted.');
    if (busy) return error(409, 'Another library operation is in progress.');
    busy = true;
    try {
      const base = req.headers['x-library-base'];
      const target = req.headers['x-library-target'];
      if (action === 'check') {
        checked.delete(id);
        proposals.delete(id);
        const revision = await check(id);
        checked.set(id, revision);
        return send(200, { revision });
      }
      if (action === 'preview') {
        const rev = checked.get(id);
        if (!rev || rev !== target) return error(409, 'Check the latest version again.');
        const { current } = readState(id, root);
        if (current.hash !== base) return error(409, 'Local version changed. Reopen the library.');
        if (!proposals.has(id)) proposals.set(id, await fetchPack(id, rev));
        return send(200, proposals.get(id));
      }
      const pack = action === 'apply' ? proposals.get(id) : null;
      if (action === 'apply' && (!pack || pack.hash !== target))
        return error(409, 'Preview the new version first.');
      const result = publish(id, base, target, pack, root);
      checked.delete(id);
      proposals.delete(id);
      return send(200, payload(id, result));
    } catch {
      if (action === 'check' || action === 'preview')
        return error(502, 'Could not fetch or verify this source. The local copy has not changed.');
      return error(409, 'Could not save this version. Reopen the library and check the local cache.');
    } finally {
      busy = false;
    }
  };
}

export function libraryPlugin() {
  function install(server) {
    server.middlewares.use(libraryHandler(server.config.root));
  }
  return { name: 'studio-reference-library', configureServer: install, configurePreviewServer: install };
}
