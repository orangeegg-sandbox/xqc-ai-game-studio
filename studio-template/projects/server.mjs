import { enabled } from './connectors.mjs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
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
import { assetService } from './asset-service.mjs';
import { loadModel, saveModel, modelLimit } from './models.mjs';
import { starterMix } from './sounds.mjs';
import { loadSample, saveSample, decodeSample, encodeMix, importMix, soundLimit } from './audio-files.mjs';
import { planSchema } from './model.mjs';
import { archiveLimit, createStore } from './store.mjs';
import { createGames } from './games.mjs';
import { characterService } from './characters.mjs';
import { createJobs } from './jobs.mjs';
import { imageLimit, requireThat, StudioError } from './files.mjs';

async function readBody(req, limit, raw = false) {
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
  const store = createStore(storageRoot);
  const games = createGames(store, options);
  const jobs = createJobs(store, games, options);
  const assets = assetService(store, jobs, options);
  const characters = characterService(store, games, jobs, options);
  const authorised = new Map();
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
        if (sessions.size >= 128) {
          const old = sessions.keys().next().value;
          sessions.delete(old);
          authorised.delete(old);
        }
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
      const download = (name, bytes) => {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': 'attachment; filename="' + name + '"',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        });
        res.end(bytes);
      };
      if (path === 'aseprite-extension' && req.method === 'GET')
        return download('Studio-Characters.aseprite-extension', characters.extension());
      if (path === 'projects' && req.method === 'GET') return send(store.list());
      if (path === 'projects' && req.method === 'POST') {
        const data = await readBody(req, 4096);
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
        return send(games.describe(data.example === true ? games.example() : store.create(data.name)), 201);
      }
      if (path === 'import' && req.method === 'POST')
        return send(store.copy(await readBody(req, archiveLimit)), 201);
      const project = /^projects\/([a-f0-9-]{36})(?:\/(.+))?$/.exec(path);
      if (project) {
        const [, id, action] = project;
        if (req.method === 'GET') {
          if (!action) return send(games.describe(store.get(id)));
          if (action === 'assets') return send(assets.status(id));
          if (/^models\/[a-f0-9]{64}$/.test(action))
            return download('asset.glb', loadModel(store.folder(id), action.slice(7)));
          if (action === 'characters') {
            const plan = store.get(id).plan;
            const tools = enabled(plan, 'aseprite')
              ? await characters.status()
              : { available: false, ai: !!jobs.agent.artwork && jobs.agent.available() };
            return send({ ...tools, ai: tools.ai && enabled(plan, 'codex') });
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
            const allowed = enabled(store.get(id).plan, 'codex');
            return send({
              available: allowed && jobs.agent.available(),
              connected: allowed && authorised.get(token)?.project === id ? authorised.get(token).info : null,
              jobs: jobs.projectJobs(id),
            });
          }
          if (action === 'agent/events') {
            store.folder(id);
            return jobs.watch(id, res);
          }
          if (/^images\/[a-f0-9]{64}$/.test(action)) return send(store.image(id, action.slice(7)), 200, true);
        }
        if (req.method === 'POST') {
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
          const assetOperation = /^assets\/(build|edit|generate|collect|handoff)$/.exec(action ?? '');
          if (assetOperation) {
            const data = await readBody(req, 64000);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const result = await assets.run(id, assetOperation[1], data, controller.signal);
            return assetOperation[1] === 'handoff' ? download('studio-handoff.zip', result) : send(result);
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
            return download(
              'sounds.json',
              encodeMix(state.plan.sounds?.draft ?? starterMix, (key) => loadSample(store.folder(id), key)),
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
            requireThat(enabled(store.get(id).plan, 'codex'), 'Codex is disabled in this project.', 403);
            const data = await readBody(req, 16000);
            const controller = new AbortController();
            res.once('close', () => controller.abort());
            return send(await games.designArt(id, data, jobs, controller.signal), 201);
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
            const tool =
              sprite[1] === 'art'
                ? 'codex'
                : ['generate', 'edit', 'sync'].includes(sprite[1])
                  ? 'aseprite'
                  : undefined;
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
            return send(result, 200, sprite[1] === 'preview');
          }
          if (action === 'agent/connect') {
            store.get(id);
            const { enabled } = await readBody(req, 2048);
            authorised.delete(token);
            if (!enabled) return send({ connected: false });
            requireThat(
              !store.get(id).plan.disabledTools?.includes('codex'),
              'Codex is disabled in this project.',
              403,
            );
            const info = await jobs.agent.check();
            authorised.set(token, { project: id, info });
            return send(info);
          }
          if (action === 'agent/tasks') {
            const data = await readBody(req, 36 * 1024 * 1024);
            requireThat(
              data?.agent === 'local' || authorised.get(token)?.project === id,
              '請先在這個專案連接本機 Codex。',
              403,
            );
            if (authorised.get(token)?.info.images === false) {
              requireThat(
                !data?.canvasImages?.length && !data?.images?.length,
                'This connection accepts text only.',
                400,
              );
            }
            return send(jobs.start(id, data), 202);
          }
          const job = /^agent\/([a-f0-9-]{36})\/(approve|cancel|decline|restore)$/.exec(action ?? '');
          if (job) return send(jobs.control(id, job[1], job[2], await readBody(req, 2048)));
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
          if (action === 'backup') return send(store.backup(id, (await readBody(req, 7 * 1024 * 1024)).plan));
          if (!action) {
            const { revision, plan } = await readBody(req, 7 * 1024 * 1024);
            const valid = planSchema.parse(plan);
            const previous = store.get(id).plan;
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
            if (!enabled(saved.plan, 'codex')) {
              for (const [session, access] of authorised)
                if (access.project === id) authorised.delete(session);
            }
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
  handle.dispose = () => {
    jobs.dispose();
    games.dispose();
    for (const id of stories.keys()) closeStory(id);
  };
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
