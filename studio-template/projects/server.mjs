import { enabled } from './connectors.mjs';
import { agents, builtInModels } from './chat-models.mjs';
import { claude, antigravity } from './cli-agents.mjs';
import { deepSeek } from './deepseek.mjs';
import { readUsage } from './usage.mjs';
import { executable as asepritePath } from './aseprite.mjs';
import { randomBytes } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { desktop as localDesktop } from './desktop.mjs';
import { ZodError } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { workshop } from './workshop.mjs';
import { lanternGuard } from './lantern-guard.mjs';
import { harbourSprint } from './harbour.mjs';
import { lanternPaths } from './lantern-paths.mjs';
import { serveBundle } from './preview-host.mjs';
import { guardBundle } from './guard-bundle.mjs';
import { packageProject } from './delivery.mjs';
import { creativePack } from './creative-pack.mjs';
import { assetService } from './asset-service.mjs';
import { loadModel, saveModel, modelLimit } from './models.mjs';
import { soundView } from './sounds.mjs';
import { loadSample, saveSample, decodeSample, encodeMix, importMix, soundLimit } from './audio-files.mjs';
import { planSchema } from './model.mjs';
import { archiveLimit, createStore } from './store.mjs';
import { archiveTransfer } from './archive-transfer.mjs';
import { syncMarkdown } from './markdown-files.mjs';
import { nativeSkills } from './native-skills.mjs';
import { projectVersions } from './versions.mjs';
import { createGameCode } from './game-code.mjs';
import { createGames } from './games.mjs';
import { createEngineBridge } from './engine-bridge.mjs';
import { characterService } from './characters.mjs';
import { createJobs } from './jobs.mjs';
import { imageLimit, requireThat, StudioError } from './files.mjs';
import { createCollaboration } from './collaboration.mjs';
import { appendFeedback, sharedView } from './shared-view.mjs';

async function readRequest(req, limit, raw = false) {
  requireThat(
    req.headers['content-type']?.split(';')[0] ===
      (typeof raw === 'string' ? raw : raw ? 'image/png' : 'application/json'),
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
  const store = createStore(storageRoot, (next, prior) => collaboration.updated(next, prior));
  const archives = archiveTransfer(store);
  const collaboration = createCollaboration({
    store,
    ...options.collaboration,
    serveApi: (req, res, guest) => handle(req, res, null, guest),
  });
  const desktop = options.desktop ?? localDesktop;
  let picking = false;
  const games = createGames(store, options);
  const engine = createEngineBridge(store, { ...options, games, hasImplementationChanges: (id) => code.busy(id) });
  const jobs = createJobs(store, games, { ...options, onTurn: collaboration.turn });
  const assets = assetService(store, jobs, options);
  const characters = characterService(store, games, jobs, { ...options, assets });
  // A secret belongs to the expiring browser session, never to a project,
  // a job, the provider catalog or an exported backup.
  const installed = { codex: jobs.agent, claude, agy: antigravity(), ...options.agents };
  const providerFor = (id, session) =>
    id === 'deepseek'
      ? deepSeek(
          session.key ?? options.deepSeekKey ?? process.env.STUDIO_DEEPSEEK_API_KEY,
          options.deepSeekRequest,
        )
      : installed[id];
  const code = createGameCode(store, engine, jobs.agent, providerFor);
  const sessions = new Map();
  const stories = new Map(),
    preparing = new Set();
  function closeStory(id) {
    const s = stories.get(id);
    if (s) {
      clearTimeout(s.timer);
      s.host.close();
      stories.delete(id);
    }
  }
  function clearProject(id) {
    games.closeProject(id);
    closeStory(id);
    jobs.closeProject(id);
    for (const client of sessions.values()) {
      client.code?.delete(id);
      engine.disconnect(client,id);
      if (client.deletion?.review.project === id) delete client.deletion;
      if (client.opening?.review.summary.id === id) delete client.opening;
      if (client.archiveExport?.project === id) delete client.archiveExport;
      for (const [agent,grant] of client.grants)
        if(grant.project === id)client.grants.delete(agent);
    }
  }
  async function handle(req, res, next, guest = null) {
    const url = req.url || '';
    if (!guest && !url.startsWith('/api/studio/')) return next();
    const path = guest ? guest.path : url.slice('/api/studio/'.length);
    const room = guest?.room;
    const member = guest?.member;
    // Capture permission before awaiting a request body. Re-enabling access
    // later must never revive an old upload, connection or pending model turn.
    const guestGrant = member?.providerGrant;
    let binding;
    const roleSignal = member?.controller.signal;
    function guestProviderSignal() {
      if (!guest) return;
      requireThat(guestGrant && !guestGrant.signal.aborted, 'The host has disabled guest AI access.', 403);
      return AbortSignal.any([roleSignal, guestGrant.signal]);
    }
    // Check again after uploads finish. Removing a participant also revokes
    // writes that were still awaiting a request body.
    async function readBody(req, limit, raw) {
      const data = await readRequest(req, limit, raw);
      if(binding)requireThat(store.linked(binding.id)===binding.link,
        'This folder link changed. Reopen My projects.',409);
      if (member) {
        collaboration.check(room, member);
        requireThat(!roleSignal.aborted, 'Your access changed. Reopen the workspace.', 403);
        if (
          raw ||
          path.endsWith('/sounds/clip') ||
          path.endsWith('/sounds/import') ||
          path.endsWith('/agent/tasks')
        ) {
          const size = raw ? data.length : Buffer.byteLength(JSON.stringify(data));
          requireThat(size <= member.remaining, 'Session upload limit reached.', 413);
          member.remaining -= size;
        }
      }
      return data;
    }
    const send = (data, status = 200, media = false) => {
      if (res.destroyed || res.headersSent) return;
      res.writeHead(status, {
        'Content-Type':
          media === 'text'
            ? 'text/plain; charset=utf-8'
            : media
              ? 'image/png'
              : 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      });
      res.end(media ? data : JSON.stringify(data));
    };
    try {
      let session, token;
      if (guest) {
        if (path === 'join' && req.method === 'POST')
          return send(collaboration.enter(req, res, guest, await readRequest(req, 1024)));
        if (path === 'session' && req.method === 'GET' && !member) return send({ active: false });
        requireThat(member, 'This collaboration session has ended.', 401);
        collaboration.check(room, member);
        if (path === 'session' && req.method === 'GET') return send(collaboration.status(member));
        requireThat(collaboration.allowed(room, member, path, req.method), 'Only the host can do this.', 403);
        if (path === 'leave') return send(collaboration.leave(room, member));
        if (path !== 'presence') {
          const revoke = () => res.destroy();
          roleSignal.addEventListener('abort', revoke, { once: true });
          res.once('close', () => roleSignal.removeEventListener('abort', revoke));
        }
        // A limited role never reaches an editor route. Serve only fields and
        // media explicitly published for this revision, even for a known URL.
        if (member.role !== 'editor' && path !== 'presence' && path !== 'collaboration') {
          if (path.endsWith('/feedback')) {
            const data = await readBody(req, 12000);
            return send(appendFeedback(store, room.project, member, data), 201);
          }
          if (room.published?.space.revision !== room.revision)
            room.published = sharedView(store.get(room.project));
          if (path.endsWith('/review-space')) return send(room.published.space);
          const blob = path.split('/').at(-1);
          requireThat(room.published.images.has(blob), 'This item is not available for review.', 403);
          return send(store.image(room.project, blob), 200, true);
        }
        session = member;
      } else {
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
          for (const [key, session] of sessions)
            if (Date.now() - session.last >= 12 * 3600000) {
              engine.release(session);
              sessions.delete(key);
            }
          if (sessions.size >= 128) {
            const old = sessions.keys().next().value;
            engine.release(sessions.get(old));
            sessions.delete(old);
          }
          sessions.set(token, { last: Date.now(), grants: new Map() });
          return send({ token });
        }
        token = req.headers['x-studio-session'];
        session = sessions.get(token);
        if (!session || Date.now() - session.last >= 12 * 3600000) {
          if (session) engine.release(session);
          sessions.delete(token);
          throw new StudioError('Reopen the local Studio session.', 401);
        }
      }
      session.last = Date.now();
      if (path === 'collaboration' && req.method === 'GET') return send(collaboration.status(member));
      if (!guest && path === 'collaboration' && req.method === 'POST') {
        const controller = new AbortController();
        res.once('close', () => controller.abort());
        return send(await collaboration.host(await readBody(req, 1024), controller.signal));
      }
      if (path === 'presence' && req.method === 'POST')
        return send(await collaboration.pulse(await readBody(req, 512), member, res));
      if (path === 'presence/pointers' && req.method === 'POST')
        return send(collaboration.positions(await readBody(req, 512), member));
      const toolsFor = (id) => {
        if (guest && !guestGrant) return { codex: false, agy: false, gemini: null, blender: false };
        const tools = assets.status(id);
        return guest ? { ...tools, agy: false, blender: false, meshy: false } : tools;
      };
      const download = (name, bytes, type = 'application/octet-stream') => {
        if (res.destroyed || res.headersSent) return;
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Disposition': 'attachment; filename="' + name + '"',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        });
        res.end(bytes);
      };
      const catalogRequest = /^(?:providers|projects\/([a-f0-9-]{36})\/agent)\/models\/(claude|agy)$/.exec(
        path,
      );
      if (catalogRequest && req.method === 'GET') {
        guestProviderSignal();
        const [, project, key] = catalogRequest;
        const agent = providerFor(key, session);
        requireThat(
          !project || enabled(store.get(project).plan, key),
          'This agent is disabled in this project.',
          403,
        );
        requireThat(agent.available(), 'This provider is unavailable.', 409);
        const models = (await agent.discover?.()) ?? agent.models?.() ?? builtInModels[key];
        return send({ models });
      }
      if (path === 'providers' && req.method === 'GET') {
        const tools = toolsFor(room?.project);
        const sharedPlan = room && store.get(room.project).plan;
        const catalog = {};
        for (const id of agents.options) {
          if (id === 'local') continue;
          if (guest && !guestGrant) {
            catalog[id] = { available: false, models: builtInModels[id] };
            continue;
          }
          const provider = providerFor(id, session);
          const available = enabled(sharedPlan, id) && provider.available();
          const models =
            (available && id === 'codex' ? await provider.discover?.() : null) ??
            provider.models?.() ??
            builtInModels[id];
          catalog[id] = { available, models };
        }
        return send({
          agents: catalog,
          tools: { ...tools, aseprite: !guest && !!asepritePath() },
          keySource: session.key ? 'session' : catalog.deepseek.available ? 'host' : null,
        });
      }
      if (path === 'providers/deepseek' && req.method === 'POST') {
        const { key } = z
          .strictObject({ key: z.string().trim().max(256).nullable() })
          .parse(await readBody(req, 1024));
        requireThat(key === null || deepSeek(key).available(), 'Enter a valid DeepSeek API key.');
        session.grants.delete('deepseek');
        session.usage?.delete('deepseek');
        session.key = key ?? undefined;
        return send({ ok: true });
      }
      if (path === 'aseprite-extension' && req.method === 'GET')
        return download('Studio-Characters.aseprite-extension', characters.extension());
      if (path === 'locations' && req.method === 'GET')
        return send({ base: store.base, separator: sep, browse: !!desktop.choose });
      if (path === 'locations/browse' && req.method === 'POST') {
        const { purpose } = z.strictObject({ purpose: z.enum(['engine','studio']).optional() })
          .parse(await readBody(req, 128));
        requireThat(desktop.choose && !picking, 'Use the open folder picker or paste a folder path.', 409);
        const controller = new AbortController();
        res.once('close', () => controller.abort());
        picking = true;
        try {
          return send({ parent: await desktop.choose(controller.signal, purpose) });
        } finally {
          picking = false;
        }
      }
      if(!guest && path==='locations/review' && req.method==='POST') {
        const {path:chosen}=z.strictObject({path:z.string().trim().min(1).max(4096)})
          .parse(await readBody(req,20000));
        delete session.opening;
        const review=store.reviewLink(chosen);
        const ticket=randomBytes(24).toString('hex');
        session.opening={review,ticket,expires:Date.now()+300000};
        return send({...review.summary,ticket});
      }
      if(!guest && path==='locations/open' && req.method==='POST') {
        const body=z.strictObject({ticket:z.string().length(48),confirm:z.literal(true)})
          .parse(await readBody(req,512));
        const pending=session.opening;
        requireThat(pending && pending.ticket===body.ticket && Date.now()<pending.expires,
          'The selected folder changed. Review it again.',409);
        delete session.opening;
        return send(store.attach(pending.review),201);
      }
      if (path === 'projects/all' && req.method === 'GET') return send(store.list({ includeRemoved: true }));
      if (path === 'projects' && req.method === 'GET') return send(store.list());
      if (path === 'projects' && req.method === 'POST') {
        const data = await readBody(req, 24000);
        if (!data?.example) {
          const { name, location } = z
            .strictObject({
              name: z.string().trim().min(1).max(160),
              location: z.strictObject({ parent: z.string(), folder: z.string() }).optional(),
            })
            .parse(data);
          return send(games.describe(store.create(name, location)), 201);
        }
        if (data.example === 'workshop') {
          const { plan, images } = workshop();
          return send(games.describe(store.make(plan, images)), 201);
        }
        if (data.example === 'sprint' || data.example === 'guard') {
          const { plan, images } = data.example === 'guard' ? lanternGuard() : harbourSprint();
          return send(games.describe(store.make(plan, images)), 201);
        }
        if (data.example === 'world') return send(games.describe(store.make(lanternPaths())), 201);
        if (data.example === 'hotaru') {
          const item = games.rpg(),
            r = item.plan.reviews[0];
          if (r && !r.active) {
            const ctrl = new AbortController();
            res.once('close', () => ctrl.abort());
            return send(
              await games.capture(item.id, { revision: item.revision, reviewId: r.id }, ctrl.signal),
              201,
            );
          }
          return send(games.describe(item));
        }
        requireThat(data.example === true, 'Unknown project example.');
        return send(games.describe(games.example()), 201);
      }
      if (path === 'import' && req.method === 'POST')
        return send(store.copy(await readBody(req, archiveLimit)), 201);
      if (!guest && req.method === 'POST') {
        const input = /^archive\/(?:review|import\/([a-f0-9-]{36}))$/.exec(path);
        if (input) return send(await archives.importing(session, req, input[1]), input[1] ? 201 : 200);
      }
      const project = /^projects\/([a-f0-9-]{36})(?:\/(.+))?$/.exec(path);
      if (project) {
        const [, id, action] = project;
        if (!guest && req.method==='POST')binding={id,link:store.linked(id)};
        // Native folder capabilities belong to this host session only. They
        // cannot be imported via shared design data or guessed by a guest.
        if (!guest && action === 'engine' && req.method === 'GET') return send(engine.status(session, id));
        if (!guest && action?.startsWith('engine/') && req.method === 'POST') {
          const controller = new AbortController();
          res.once('close', () => controller.abort());
          const operation = action.slice(7);
          // Only final approval can carry a base64 PNG. Before that, a
          // report consists of typed readings and a browser-computed hash.
          const limit = operation === 'import-return' ? 11_200_000 : operation === 'check-return' ? 131_072 : 16_384;
          const body = await readBody(req, limit);
          const result = await engine.request(session, id, operation, body, controller.signal);
          if (operation === 'disconnect') session.code?.delete(id);
          return operation === 'kit' ? download('studio-capture-kit.zip', result) : send(result);
        }
        if (req.method === 'GET') {
          if (!action) return send(guest ? store.get(id) : games.describe(store.get(id)));
          if (action === 'location') return send({ path: store.folder(id) });
          if (action === 'assets') return send(toolsFor(id));
          if (/^models\/[a-f0-9]{64}$/.test(action))
            return download('asset.glb', loadModel(store.folder(id), action.slice(7)));
          if (action === 'characters') {
            if (guest) return send({ available: false, ai: false });
            const plan = store.get(id).plan;
            const tools = enabled(plan, 'aseprite')
              ? await characters.status()
              : { available: false, ai: !!jobs.agent.artwork && jobs.agent.available() };
            return send({ ...tools, ai: tools.ai && enabled(plan, 'codex', 'image') });
          }
          const asset = /^characters\/([a-f0-9-]{36})\/(png|json|aseprite|zip|status)$/.exec(action ?? '');
          if (asset) {
            if (asset[2] === 'status') return send(characters.inspect(id, asset[1]));
            return download('character.' + asset[2], characters.download(id, asset[1], asset[2]));
          }
          if (/^samples\/[a-f0-9]{64}$/.test(action))
            return download('clip.wav', loadSample(store.folder(id), action.slice(8)));
          if (action === 'scene') return send(games.base(id).level);
          if (action === 'agent') {
            const plan = store.get(id).plan;
            const connections = [...session.grants.values()]
              .filter((g) => g.info && g.project === id && enabled(plan, g.agent))
              .map((g) => g.info);
            return send({
              available: (!guest || !!guestGrant) && enabled(plan, 'codex') && jobs.agent.available(),
              connections,
              connected: connections.at(-1) ?? null,
              jobs: room
                ? [...room.turns].slice(-80).map((key) => sharedTurn(jobs.readTurn(id, key)))
                : jobs.projectJobs(id),
            });
          }
          if (action === 'agent/history') return send(jobs.history.catalogue(id));
          const thread = /^agent\/history\/([a-f0-9-]{36})(?:\/(before|at)\/([a-f0-9-]{36}))?$/.exec(
            action ?? '',
          );
          if (thread) {
            const page = jobs.history.page(id, thread[1], thread[2], thread[3]);
            if (room) page.jobs = page.jobs.filter((job) => room.turns.has(job.id)).map(sharedTurn);
            return send(page);
          }
          const attached = /^agent\/([a-f0-9-]{36})\/attachments\/([0-7])$/.exec(action ?? '');
          if (attached) {
            const { bytes, kind } = jobs.attachment(id, attached[1], Number(attached[2]));
            return send(bytes, 200, kind);
          }
          if (action === 'agent/events') {
            store.folder(id);
            return jobs.watch(id, res);
          }
          if (/^images\/[a-f0-9]{64}$/.test(action)) return send(store.image(id, action.slice(7)), 200, true);
        }
        if (req.method === 'POST') {
          const usage = /^agent\/usage\/(codex|claude|agy|deepseek)$/.exec(action ?? '');
          if (usage) {
            const { refresh } = z
              .strictObject({ refresh: z.boolean().optional() })
              .parse(await readBody(req, 128));
            const key = usage[1];
            const allowed = () => enabled(store.get(id).plan, key);
            requireThat(allowed(), 'This agent is disabled in this project.', 403);
            const provider = providerFor(key, session);
            requireThat(provider.available(), 'This provider is unavailable.', 409);
            const currentKey = session.key;
            const result = await readUsage(session, provider, refresh);
            requireThat(
              allowed() && (key !== 'deepseek' || currentKey === session.key),
              'This provider is unavailable.',
              409,
            );
            return send(result);
          }
          if (action === 'markdown') {
            const data = await readBody(req, 2048);
            if (jobs.active.has(id) || preparing.has(id)) {
              if (data?.automatic === true && !data.resolve) return send({ busy: true });
              throw new StudioError('A project operation is in progress.', 409);
            }
            const result = syncMarkdown(store, id, data);
            return send({ ...result, item: result.item ? games.describe(result.item) : undefined });
          }
          if (!guest && action === 'skills') {
            const data = await readBody(req, 4096);
            if (data?.action === 'apply')
              requireThat(!jobs.active.has(id) && !preparing.has(id) && !code.busy(id),
                'A project operation is in progress.', 409);
            return send(await nativeSkills(store, session, id, data, options.skillFetch));
          }
          if (!guest && action === 'code') {
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const data = await readBody(req, 420000);
            requireThat(!data?.thread || !collaboration.sharedThread(id, data.thread),
              'Game editing is available in private host chats only.', 403);
            requireThat(
              !preparing.has(id) && !games.busy(id),
              'A project operation is in progress.',
              409,
            );
            return send(await code.run(session, id, data, controller.signal));
          }
          if (!guest && action === 'archive') {
            const data = await readBody(req, 1024);
            const result = await archives.exporting(session, id, data, () =>
              requireThat(!jobs.active.has(id) && !code.busy(id) && !preparing.has(id) && !games.busy(id) &&
                !assets.busy(id) && !characters.busy(id), 'A project operation is in progress.', 409));
            return result.bytes instanceof Uint8Array
              ? download('project.studio.zip', result.bytes, 'application/zip') : send(result);
          }
          if (!guest && action === 'versions') {
            const data = await readBody(req, 512 * 1024);
            if (data.action === 'restore')
              requireThat(!jobs.active.has(id) && !code.busy(id) && !preparing.has(id) && !games.busy(id) && !assets.busy(id) && !characters.busy(id),
                'A project operation is in progress.',409);
            const result=projectVersions(store,id,data,games);
            if(result.item) result.item=games.describe(result.item);
            return send(result);
          }
          if (action === 'visibility') {
            const { removed } = z.strictObject({ removed: z.boolean() }).parse(await readBody(req, 128));
            return send(store.setRemoved(id, removed));
          }
          if (action === 'rename') {
            const { name, revision } = z
              .strictObject({
                name: z.string().trim().min(1).max(160),
                revision: z.uuid(),
              })
              .parse(await readBody(req, 2048));
            const saved = store.rename(id, revision, name);
            return send({ revision: saved.revision, updated: saved.updated, name: saved.plan.name });
          }
          if (action === 'delete-preview' || action === 'delete' || action === 'detach') {
            const body = await readBody(req, 2048);
            const detach=action==='detach';
            if(!detach)requireThat(!store.linked(id),'Linked folders can only be detached.',403);
            requireThat(!collaboration.sharing(id), detach?'End collaboration before detaching this folder.':'End collaboration before deleting the project.', 409);
            requireThat(
              !jobs.active.has(id) &&
                !code.busy(id) &&
                !preparing.has(id) &&
                !games.busy(id) &&
                !engine.busy(id) &&
                !assets.busy(id) &&
                !characters.busy(id),
              detach?'A project operation is in progress.':'A project operation is in progress. Wait for it to finish before deleting.',
              409,
            );
            if(detach){
              const {link}=z.strictObject({link:z.uuid(),confirm:z.literal(true)}).parse(body);
              const result=store.detach(id,link);
              clearProject(id);
              return send(result);
            }
            if (action === 'delete-preview') {
              const { revision } = z.strictObject({ revision: z.uuid() }).parse(body);
              const review = store.reviewDelete(id, revision);
              const ticket = randomBytes(24).toString('hex');
              session.deletion = { review, ticket, expires: Date.now() + 5 * 60000 };
              const { name, path, files, bytes } = review;
              return send({ name, path, files, bytes, ticket });
            }
            const { ticket, name } = z
              .strictObject({
                ticket: z.string().length(48),
                name: z.string().min(1).max(160),
              })
              .parse(body);
            const pending = session.deletion;
            requireThat(
              pending &&
                pending.ticket === ticket &&
                pending.review.project === id &&
                pending.expires > Date.now() &&
                pending.review.name === name,
              'Reopen the delete confirmation and enter the exact project name.',
              409,
            );
            delete session.deletion;
            const result = store.deleteProject(pending.review);
            clearProject(id);
            return send(result);
          }
          if (action === 'agent/history/search')
            return send(jobs.history.catalogue(id, await readBody(req, 2048)));
          const thread = /^agent\/history\/([a-f0-9-]{36})$/.exec(action ?? '');
          if (thread) return send(jobs.history.edit(id, thread[1], await readBody(req, 4096)));
          if (action === 'open-folder') {
            z.strictObject({}).parse(await readBody(req, 128));
            store.get(id);
            await desktop.reveal(store.folder(id));
            return send({ ok: true });
          }
          const rehearsal = /^agent\/([a-f0-9-]{36})\/preview$/.exec(action ?? '');
          const testGame = action === 'plugins/play' || action === 'plugins/starter';
          if (testGame || action === 'delivery' || action === 'delivery/play' || rehearsal) {
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const playing = action === 'plugins/play' || action === 'delivery/play' || !!rehearsal;
            let data = await readBody(req, 32000),
              proposal;
            if (rehearsal) {
              const { revision, planHash, world } = z
                .strictObject({
                  revision: z.uuid(),
                  planHash: z.string().regex(/^[a-f0-9]{64}$/),
                  world: z.boolean().optional(),
                })
                .parse(data);
              proposal = jobs.preview(id, rehearsal[1], revision, planHash);
              if (world) return send({ plan: proposal });
              data = {
                revision,
                target: 'three',
                assets: proposal.assets?.filter((a) => a.selected).map((a) => a.id) ?? [],
                characters: [],
                story: true,
                mix: false,
                hud: false,
              };
            }
            requireThat(!preparing.has(id) && preparing.size < 2, 'Another export is running.', 409);
            preparing.add(id);
            try {
              const result = testGame
                ? guardBundle(store, id, data, playing)
                : await packageProject(store, id, data, controller.signal, playing, proposal);
              if (!playing) return download('studio-game.zip', result);
              if (room) return send(collaboration.preview(room, member, result));
              requireThat(stories.has(id) || stories.size < 6, 'Close other story previews first.', 409);
              const host = await serveBundle(result);
              if (res.destroyed) {
                host.close();
                return;
              }
              closeStory(id);
              const timer = setTimeout(() => closeStory(id), 30 * 60 * 1000);
              timer.unref();
              stories.set(id, { host, timer });
              return send({ url: host.url });
            } finally {
              preparing.delete(id);
            }
          }
          if (action === 'models')
            return send(
              saveModel(store.folder(id), await readBody(req, modelLimit, 'model/gltf-binary')),
              201,
            );
          const assetOperation = /^assets\/(build|edit|generate|collect|handoff|meshy|result|pixels|inspect)$/.exec(action ?? '');
          if (assetOperation) {
            const data = await readBody(req, 64000);
            if (['meshy','result','pixels','inspect'].includes(assetOperation[1]))
              requireThat(!guest,'Only the host can do this.',403);
            if (room && assetOperation[1] === 'generate')
              requireThat(['codex', 'gemini'].includes(data?.provider), 'Only the host can do this.', 403);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const access = assetOperation[1] === 'generate' && guestProviderSignal();
            const result = await assets.run(
              id,
              assetOperation[1],
              data,
              access ? AbortSignal.any([controller.signal, access]) : controller.signal,
            );
            if (room && assetOperation[1] === 'generate') collaboration.note(room, 'generated');
            return assetOperation[1] === 'handoff' ? download('studio-handoff.zip', result) : send(result);
          }
          if (action === 'creative/export') {
            const pack = creativePack(store, id, await readBody(req, 512));
            return download(pack.name, pack.bytes);
          }
          if (action === 'sounds/clip') {
            const data = z.strictObject({ wav: z.string() }).parse(await readBody(req, 1400000));
            return send({ sample: saveSample(store.folder(id), decodeSample(data.wav)) }, 201);
          }
          if (action === 'sounds/import')
            return send(importMix(await readBody(req, soundLimit), store.folder(id)));
          if (action === 'sounds/apply') return send(games.applyMix(id, await readBody(req, 1024)));
          if (action === 'sounds/export') {
            const { revision } = await readBody(req, 1024);
            const state = store.get(id);
            requireThat(revision === state.revision, 'Project changed. Reopen before exporting.', 409);
            const bank = soundView(
              state.plan,
              !state.plan.sounds && games.hotaru(id) ? games.status(id, state.plan) : undefined,
            ).sounds;
            requireThat(bank, 'This project has no sound mix.', 409);
            return download(
              'sounds.json',
              encodeMix(bank.draft, (key) => loadSample(store.folder(id), key)),
            );
          }
          if (action === 'hud/open') {
            const preview = await readBody(req, 512);
            const info = await games.openHud(id, req.socket.localPort, preview);
            if (res.destroyed) games.closeHud(id, info.ticket);
            return send(info);
          }
          if (action === 'hud/close') {
            const { ticket } = await readBody(req, 256);
            games.closeHud(id, ticket);
            return send({ ok: true });
          }
          if (action === 'hud/art') {
            const data = await readBody(req, 16000);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            return send(await games.designArt(id, data, assets, controller.signal), 201);
          }
          if (
            action === 'hud/live' ||
            action === 'hud/apply' ||
            action === 'hud/compare' ||
            action === 'hud/png'
          ) {
            const body = await readBody(req, 2048);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const result = await games.renderHud(id, body, action.slice(4), controller.signal);
            return send(result, 200, action === 'hud/png');
          }
          const sprite = /^characters\/(art|generate|preview|apply|edit|sync|timing|bundle)$/.exec(
            action ?? '',
          );
          if (sprite) {
            const tool = ['generate', 'edit', 'sync'].includes(sprite[1]) ? 'aseprite' : undefined;
            if (tool)
              requireThat(
                enabled(store.get(id).plan, tool),
                'Turn on this tool in project plugins before using it.',
                403,
              );
            const data = await readBody(req, 16000);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const result = await characters.operate(id, sprite[1], data, controller.signal);
            if (guest && sprite[1] === 'timing') result.project = store.get(id);
            return send(result, 200, sprite[1] === 'preview');
          }
          if (action === 'agent/connect') {
            const { enabled: connect, agent } = z
              .strictObject({ enabled: z.boolean(), agent: agents.exclude(['local']).default('codex') })
              .parse(await readBody(req, 2048));
            const { plan } = store.get(id);
            session.grants.delete(agent);
            if (!connect) return send({ connected: false });
            guestProviderSignal();
            requireThat(enabled(plan, agent), 'This agent is disabled in this project.', 403);
            const provider = providerFor(agent, session);
            const grant = { project: id, agent, provider };
            session.grants.set(agent, grant);
            try {
              const info = { ...(await provider.check()), agent };
              requireThat(
                !res.destroyed &&
                  (member ? !member.controller.signal.aborted : sessions.get(token) === session) &&
                  session.grants.get(agent) === grant &&
                  enabled(store.get(id).plan, agent),
                'The provider changed. Reconnect to continue.',
                409,
              );
              grant.info = info;
              return send(info);
            } catch (error) {
              if (session.grants.get(agent) === grant) session.grants.delete(agent);
              throw error;
            }
          }
          if (action === 'agent/tasks') {
            const data = await readBody(req, 36 * 1024 * 1024);
            requireThat(!data?.gameScope || (!guest && !collaboration.sharedThread(id, data.thread)),
              'Game editing is available in private host chats only.', 403);
            if (room)
              requireThat(
                data?.thread === room.thread &&
                  data.edit === false &&
                  !data.persistClaude &&
                  (!data.follow || room.turns.has(data.follow)),
                'Use the shared chat for project changes.',
                403,
              );
            const access = session.grants.get(data?.agent);
            const start = (provider) => {
              const turn = jobs.start(
                id,
                data,
                provider,
                provider ? guestProviderSignal() : roleSignal,
                data?.gameScope ? code.forChat(session, id) : undefined,
              );
              return send(room ? sharedTurn(turn) : turn, 202);
            };
            if (data?.agent === 'local') return start();
            requireThat(
              access?.info && access.project === id && access.agent === data?.agent,
              'Connect the selected provider first.',
              403,
            );
            requireThat(
              access.info.images !== false ||
                (!data?.canvasImages?.length &&
                  !data?.images?.length &&
                  !data?.files?.some?.((f) => f.kind === 'image')),
              'This connection accepts text only.',
              400,
            );
            return start(access.provider);
          }
          const job = /^agent\/([a-f0-9-]{36})\/(approve|cancel|decline|restore)$/.exec(action ?? '');
          if (job) {
            const result = jobs.control(
              id,
              job[1],
              job[2],
              await readBody(req, 2048),
              roleSignal,
              guest ? undefined : code.forChat(session, id),
            );
            return send(room ? sharedTurn(result) : result);
          }
          if (action === 'connect') {
            const { enabled, scene, revision } = await readBody(req, 24000);
            requireThat(
              store.get(id).revision === revision,
              'Project changed. Reopen before connecting.',
              409,
            );
            return send(games.connect(id, enabled, scene));
          }
          if (action === 'play') return send(await games.play(id, await readBody(req, 2048)));
          if (action === 'play-frame') return send(games.collect(id, await readBody(req, 2048)));
          if (action === 'capture') {
            const data = await readBody(req, 2048);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            return send(await games.capture(id, data, controller.signal));
          }
          if (action === 'images')
            return send(store.putImage(id, await readBody(req, imageLimit, true)), 201);
          if (action === 'recover') return send(store.recover(id), 201);
          if (action === 'backup') {
            const { plan } = await readBody(req, 7 * 1024 * 1024);
            const { bytes, inline } = await archives.draft(id, plan);
            if (guest) {
              collaboration.check(room, member);
              requireThat(!roleSignal.aborted, 'Your access changed. Reopen the workspace.', 403);
            } else requireThat(store.linked(id) === binding.link, 'This folder link changed. Reopen My projects.',409);
            return inline ? download('design.studio.json', bytes, 'application/json; charset=utf-8')
              : download('design.studio.zip', bytes, 'application/zip');
          }
          if (!action) {
            const { revision, plan } = await readBody(req, 7 * 1024 * 1024);
            const valid = planSchema.parse(plan);
            const current = store.get(id);
            if (collaboration.sharing(id) && revision !== current.revision)
              return send({ error: 'The shared project changed.', conflict: true }, 409);
            const previous = current.plan;
            if (guest) {
              // Editors may change the linked design, which pauses a rule.
              // Only the host can confirm the new rule or activate a skill.
              const standards = (plan) => (plan.intelligence?.decisions ?? [])
                .filter((d) => d.revisions.some((v) => v.standard))
                .map(({id,revisions}) => ({id,revisions}));
              requireThat(
                isDeepStrictEqual(valid.disabledTools, previous.disabledTools) &&
                  isDeepStrictEqual(standards(valid), standards(previous)) &&
                  isDeepStrictEqual(valid.intelligence?.skills, previous.intelligence?.skills),
                'Only the host can do this.',
                403,
              );
            }
            requireThat(
              isDeepStrictEqual(valid.hud?.applied, previous.hud?.applied) &&
                isDeepStrictEqual(valid.hud?.previous, previous.hud?.previous),
              'Only a verified Game UI capture can change the live layout.',
              409,
            );
            requireThat(
              isDeepStrictEqual(valid.sounds?.applied, previous.sounds?.applied) &&
                isDeepStrictEqual(valid.sounds?.previous, previous.sounds?.previous),
              'Use Apply mix to change the game audio.',
              409,
            );
            requireThat(
              isDeepStrictEqual(valid.sprites, previous.sprites),
              '角色版本已更改，請重新開啟企劃。',
              409,
            );
            games.checkClaims(id, valid);
            const saved = store.save(id, revision, plan);
            for (const session of sessions.values())
              for (const [agent, grant] of session.grants)
                if (grant.project === id && !enabled(saved.plan, agent)) session.grants.delete(agent);
            return send({
              revision: saved.revision,
              updated: saved.updated,
              markdownWarning: saved.markdownWarning,
            });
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
  handle.dispose = () => {
    collaboration.close();
    engine.dispose();
    sessions.clear();
    jobs.dispose();
    games.dispose();
    for (const id of stories.keys()) closeStory(id);
  };
  return handle;
}

function sharedTurn({ owner, claudeSession, ...turn }) {
  return turn;
}

export function studioPlugin({ storageRoot, ...options } = {}) {
  function install(server) {
    const handle = studioHandler(storageRoot ?? resolve(server.config.root, '../.studio'), options);
    server.httpServer?.once('close', handle.dispose);
    server.middlewares.use(handle);
  }
  return { name: 'local-game-studio', configureServer: install, configurePreviewServer: install };
}
