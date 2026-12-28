import { randomUUID as uid } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import { basename, join } from 'node:path';
import { z } from 'zod';
import { engineKind } from './design.mjs';
import { visibility } from './audience.mjs';
import { linkedImage } from './board-data.mjs';
import { digest, readFile, requireThat, writeAtomic } from './files.mjs';
import { gameDirectory, gameIndex, checkGameRoot, gameFile, inspectOther } from './engine-files.mjs';
import { describeGodot, proposeGodot } from './godot-scene.mjs';
import { godotBinary, runGodot } from './godot-run.mjs';
import { webBuild, captureWeb } from './engine-web.mjs';
import { captureKit, kitRoutes } from './capture-kit.mjs';

const id = z.uuid(),
  path = z.string().min(1).max(4096);
const number = z.number().min(-1_000_000).max(1_000_000);
const value = z.union([z.string().max(512), number, z.tuple([number, number])]);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const bound = z.strictObject({ token: id });
const scene = bound.extend({ path });
const snapshot = scene.extend({ revision: id, hash });
const sizes = z.enum(['1280x720', '1024x640', '1920x1080', '720x1280']);
const run = snapshot.extend({
  run: z.literal(true),
  camera: z.string().max(500).default(''),
  frames: z.int().min(1).max(240).default(30),
});
const apply = bound.extend({ revision: id, approve: z.literal(true), ticket: id });
const entry = z.strictObject({
  id,
  path,
  original: hash,
  written: hash,
  section: id,
  literal: z.string().max(4096),
  change: z.strictObject({
    node: z.string().max(500),
    name: z.string().max(180),
    type: z.string().max(64),
    key: z.string().max(32),
    line: z.int().positive(),
    before: value,
    after: value,
  }),
});
const routes = {
  ...kitRoutes,
  connect: z.strictObject({ kind: engineKind, root: path, revision: id, allowEmptyWeb: z.boolean().optional() }),
  disconnect: bound,
  refresh: bound,
  inspect: scene,
  stop: bound,
  play: run.extend({ size: sizes }),
  capture: run.extend({
    sizes: z
      .array(sizes)
      .min(1)
      .max(2)
      .refine((list) => new Set(list).size === list.length),
    section: id.optional(),
    review: id.optional(),
  }),
  propose: snapshot.extend({ section: id, node: z.string().max(500), key: z.string().max(32), value }),
  apply,
  restore: apply,
};

const changed = 'The scene changed. Refresh the scene list.';
const stale = 'The project changed. Reopen the latest version.';
const denied = 'Connect the game folder again.';
const busy = 'Wait for the current game operation to finish.';
const noUndo = 'The last scene change is unavailable. Refresh and check the project.';
const unsupported = 'Choose a Godot text scene or a local web build to play.';
const badReview = 'Choose a Game Bible section or a linked review.';

function requireSection(plan, section) {
  const item = plan.sections.find((s) => s.id === section);
  requireThat(item && !visibility(plan).hidden.has(section), badReview, 409);
  return item;
}
function targetReview(plan, data) {
  let review;
  if (data.review) {
    review = plan.reviews.find((r) => r.id === data.review);
    const policy = visibility(plan);
    requireThat(
      review &&
        !review.hudScreen &&
        !policy.hidden.has(review.id) &&
        (!data.section || review.sections.includes(data.section)),
      badReview,
      409,
    );
  } else {
    const section = requireSection(plan, data.section);
    requireThat(plan.reviews.length < 500, 'This project already has 500 reviews.', 409);
    const image = linkedImage(plan, section.id);
    const reference =
      image && !visibility(plan).media.has(image)
        ? {
            id: uid(),
            side: 'A',
            blob: image,
            label: section.title,
            source: 'reference',
            created: Date.now(),
            captureId: null,
          }
        : undefined;
    review = {
      id: uid(),
      name: section.title || 'Game capture',
      route: 'arrival',
      sections: [section.id],
      scenes: [],
      versions: reference ? [reference] : [],
      target: reference?.id ?? null,
      approved: null,
      active: null,
      notes: [],
    };
    plan.reviews.push(review);
  }
  requireThat(
    review.versions.length + (data.sizes?.length ?? 1) <= 300,
    'Create a new review before taking another capture.',
    409,
  );
  return review;
}

function inspect(game, path) {
  requireThat(game.index.scenes.includes(path), 'Choose an indexed scene.', 409);
  return game.kind === 'godot'
    ? describeGodot(path, gameFile(game.root, path).bytes)
    : inspectOther(game, path);
}
function viewSize(size) {
  const [width, height] = size.split('x').map(Number);
  return { width, height };
}

function sceneFile(game, path, expected) {
  requireThat(
    game.kind === 'godot' && game.index.scenes.includes(path) && /\.tscn$/i.test(path),
    'Choose an indexed Godot text scene.',
    409,
  );
  checkGameRoot(game);
  const file = gameFile(game.root, path);
  requireThat(digest(file.bytes) === expected, changed, 409);
  return file;
}

// One private recovery record per connected game. The original spelling of
// the field is enough to put the file back byte-for-byte. Never keep a game
// path, a whole project copy, or a command in a portable design.
function journal(store, project, game) {
  const key = digest(JSON.stringify([project, game.kind, game.root, game.identity]));
  const file = join(store.controls(project), 'scene-recovery-' + key + '.json');
  function read() {
    if (!existsSync(file)) return;
    return entry.parse(JSON.parse(readFile(file, 32000).toString('utf8')));
  }
  return {
    read,
    replace(data) {
      if (data) writeAtomic(file, JSON.stringify(entry.parse(data)));
      else if (existsSync(file)) unlinkSync(file);
    },
  };
}

function performSceneEdit(store, project, game, data, restore) {
  const history = journal(store, project, game);
  const previous = history.read();
  const receipt = restore ? previous : game.proposal?.record;
  requireThat(
    receipt && data.ticket === receipt.id,
    restore ? noUndo : 'Review the scene change again.',
    409,
  );
  if (!restore)
    requireThat(
      game.proposal.revision === data.revision && game.proposal.until > Date.now(),
      'Review the scene change again.',
      409,
    );
  const { path, change, original, written } = receipt;
  const from = restore ? written : original,
    to = restore ? original : written;
  const current = sceneFile(game, path, from);
  requireThat(current.mode & 0o200, 'The scene file is read-only.', 409);
  const next = proposeGodot(
    current.bytes,
    { node: change.node, key: change.key, value: restore ? change.before : change.after },
    restore ? receipt.literal : undefined,
  );
  requireThat(digest(next.bytes) === to, 'The original property could not be verified.', 409);
  if (!restore) history.replace(receipt);
  try {
    writeAtomic(current.full, next.bytes, {
      mode: current.mode & 0o777,
      beforeReplace: () => {
        requireThat(store.get(project).revision === data.revision, stale, 409);
        sceneFile(game, path, from);
      },
    });
  } catch (error) {
    if (!restore) history.replace(previous);
    throw error;
  }
  const verified = sceneFile(game, path, to);
  if (restore) history.replace();
  game.proposal = undefined;
  return describeGodot(path, verified.bytes);
}

export function createEngineBridge(store, options = {}) {
  const sessions = new WeakMap();
  const operations = new Map(),
    players = new Map();
  const render = options.runGodot ?? runGodot;
  function connected(session, project) {
    return sessions.get(session)?.get(project);
  }
  function binding(session, project) {
    const game = connected(session, project);
    if (!game) return;
    checkGameRoot(game);
    const { root, kind, token, identity } = game;
    return { root, kind, token, identity };
  }
  function status(session, project) {
    const game = connected(session, project);
    if (!game) return { connected: false };
    checkGameRoot(game);
    let recovery;
    if (game.kind === 'godot') {
      const last = journal(store, project, game).read();
      if (last) recovery = { id: last.id, path: last.path, change: last.change, written: last.written };
    }
    return {
      connected: true,
      kind: game.kind,
      root: game.root,
      token: game.token,
      ...game.index,
      playing: players.has(game.token),
      recovery,
      executable: game.kind === 'godot' ? basename(godotBinary(game) ?? '') : undefined,
    };
  }
  function stop(game) {
    const player = players.get(game.token);
    if (!player) return;
    players.delete(game.token);
    clearTimeout(player.timeout);
    player.close();
  }
  function release(session) {
    for (const game of sessions.get(session)?.values() ?? []) stop(game);
    sessions.delete(session);
  }
  function disconnect(session, project) {
    const game = connected(session, project);
    if (game) stop(game);
    sessions.get(session)?.delete(project);
  }
  function dispose() {
    for (const op of operations.values()) op.abort();
    for (const token of players.keys()) stop({ token });
  }
  function projectAt(project, revision) {
    const current = store.get(project);
    requireThat(!revision || current.revision === revision, stale, 409);
    return current;
  }
  async function dispatch(session, project, action, body, signal) {
    signal.throwIfAborted();
    requireThat(Object.hasOwn(routes, action), 'Unknown engine operation.', 404);
    const data = routes[action].parse(body);
    const item = projectAt(project, data.revision);
    let game = connected(session, project);
    if (action === 'connect') {
      requireThat(!game, 'Disconnect the current game first.', 409);
      const location = gameDirectory(data.root, store, project);
      game = { ...location, kind: data.kind, token: uid(), allowEmptyWeb: data.allowEmptyWeb };
      game.index = await gameIndex(game, signal, data.allowEmptyWeb);
      signal.throwIfAborted();
      projectAt(project, data.revision);
      let links = sessions.get(session);
      if (!links) sessions.set(session, (links = new Map()));
      requireThat(links.size < 8, 'Disconnect another game before connecting this one.', 409);
      links.set(project, game);
      try {
        return status(session, project);
      } catch (error) {
        // A missing executable or damaged recovery file must never leave
        // a binding the host cannot see or disconnect.
        links.delete(project);
        throw error;
      }
    }
    requireThat(game && game.token === data.token, denied, 409);
    if (action === 'disconnect') {
      disconnect(session, project);
      return { connected: false };
    }
    if (action === 'stop') stop(game);
    checkGameRoot(game);
    if (action === 'stop') return status(session, project);
    if (action === 'refresh') {
      game.proposal = undefined;
      game.returned = undefined;
      game.index = await gameIndex(game, signal, game.allowEmptyWeb);
      return status(session, project);
    }
    if (action === 'inspect') return inspect(game, data.path);
    if (Object.hasOwn(kitRoutes, action)) {
      return captureKit({
        item,
        game,
        action,
        data,
        store,
        games: options.games,
        requireSection,
        targetReview,
        signal,
        recheck: () => {
          signal.throwIfAborted();
          requireThat(binding(session, project)?.token === game.token, denied, 409);
          projectAt(project, data.revision);
        },
      });
    }
    if (action === 'propose') {
      requireSection(item.plan, data.section);
      const original = sceneFile(game, data.path, data.hash);
      const patch = proposeGodot(original.bytes, data);
      const record = entry.parse({
        id: uid(),
        path: data.path,
        section: data.section,
        literal: patch.literal,
        original: data.hash,
        written: digest(patch.bytes),
        change: patch.change,
      });
      game.proposal = { record, revision: data.revision, until: Date.now() + 10 * 60 * 1000 };
      return { ticket: record.id, change: record.change, revision: data.revision };
    }
    if (action === 'apply' || action === 'restore') {
      requireThat(!options.hasImplementationChanges?.(project), busy, 409);
      if (action === 'apply') requireSection(item.plan, game.proposal?.record.section);
      const scene = performSceneEdit(store, project, game, data, action === 'restore');
      return { scene, status: status(session, project) };
    }
    const target = inspect(game, data.path);
    const native = game.kind === 'godot';
    requireThat(
      native || (['three', 'custom'].includes(game.kind) && /(^|\/)index\.html$/.test(data.path)),
      unsupported,
    );
    requireThat(data.hash === target.hash, changed, 409);
    requireThat(
      !data.camera || target.cameras.includes(data.camera),
      'Choose a camera from this scene.',
      409,
    );
    const build = native ? undefined : await webBuild(game, target, signal);
    const check = () => {
      signal.throwIfAborted();
      requireThat(binding(session, project)?.token === game.token, denied, 409);
      projectAt(project, data.revision);
      requireThat(inspect(game, data.path).hash === target.hash, changed, 409);
    };
    check();
    if (action === 'play') {
      requireThat(!players.has(game.token) && players.size < 4, 'Stop the current game preview first.', 409);
      const player = native
        ? await render(game, { ...data, ...viewSize(data.size) }, signal, true)
        : await build.serve();
      try {
        check();
        players.set(game.token, player);
        if (native) {
          player.closed.then(() => {
            if (players.get(game.token) === player) players.delete(game.token);
          });
        } else {
          player.timeout = setTimeout(() => stop(game), 30 * 60 * 1000);
          player.timeout.unref();
        }
        return { url: player.url, playing: true };
      } catch (error) {
        player.close();
        throw error;
      }
    }
    const review = targetReview(item.plan, data);
    const results = [];
    for (const size of data.sizes) {
      const settings = { ...data, ...viewSize(size) };
      const { png } = native
        ? await render(game, settings, signal)
        : await captureWeb(build, settings, signal);
      check();
      results.push({
        png,
        proof: {
          mode: 'native',
          platform: game.kind,
          scene: data.path,
          build: build?.hash ?? target.hash,
          engineRevision: native ? 'studio-godot-1' : 'studio-web-1',
          view: review.route,
          size: [settings.width, settings.height],
          frame: data.frames,
          viewpoint: data.camera,
          captured: Date.now(),
        },
      });
    }
    if (build) {
      requireThat((await webBuild(game, target, signal)).hash === build.hash, changed, 409);
      check();
    }
    // No partial review is published if either size fails or the original
    // project changed while a trusted game was rendering.
    for (const result of results) options.games.addCapture(item, review.id, result);
    const saved = store.save(project, data.revision, item.plan);
    return { item: options.games.describe(saved), review: review.id };
  }
  async function request(session, project, action, body, signal) {
    requireThat(!operations.has(project), busy, 409);
    const control = new AbortController();
    operations.set(project, control);
    try {
      return await dispatch(
        session,
        project,
        action,
        body,
        signal ? AbortSignal.any([control.signal, signal]) : control.signal,
      );
    } finally {
      operations.delete(project);
    }
  }
  return {
    binding,
    status,
    request,
    busy: (project) => operations.has(project),
    disconnect,
    release,
    dispose,
  };
}
