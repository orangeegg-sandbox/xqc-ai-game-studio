import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { requireThat, StudioError } from './files.mjs';
import { enabled } from './connectors.mjs';
import { guestSite, quickTunnel } from './guest-site.mjs';
import { sendPreviewFile } from './preview-host.mjs';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code = () => [...randomBytes(10)].map((b) => alphabet[b % 32]).join('');
const formatted = (s) => s.slice(0, 5) + '-' + s.slice(5);
const identity = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[\p{L}\p{N}\p{M} ._-]+$/u);
const join = z.strictObject({ name: identity, code: z.string().max(32) });
const start = z.strictObject({
  action: z.literal('start'),
  project: z.uuid(),
  revision: z.uuid(),
  internet: z.boolean(),
  guestAI: z.boolean().default(false),
});
const providerControl = z.strictObject({
  action: z.literal('providers'),
  room: z.uuid(),
  guestAI: z.boolean(),
});
const control = z.strictObject({
  room: z.uuid(),
  action: z.enum(['end', 'rotate', 'reveal', 'kick']),
  member: z.uuid().optional(),
});
const presence = z.strictObject({
  room: z.uuid(),
  version: z.number().int().nonnegative().optional(),
  view: z.enum([
    'canvas',
    'bible',
    'gallery',
    'ui-hud',
    'anim-mocap',
    'kanban',
    'sounds',
    'systems',
    'review',
    'chat',
  ]),
});
const types = {
  js: 'text/javascript',
  css: 'text/css',
  woff2: 'font/woff2',
  woff: 'font/woff',
  txt: 'text/plain; charset=utf-8',
};
const inactive = 'This collaboration session has ended.';
const requireMember = (ok) => requireThat(ok, inactive, 401);
const maxAge = 12 * 3600 * 1000;

// This is the entire guest API surface. Adding a local Studio endpoint never
// makes it remotely available. All project IDs come from the current room.
function allowed(room, path, method) {
  if (method === 'GET' && ['providers', 'collaboration'].includes(path)) return true;
  if (method === 'POST' && ['leave', 'presence'].includes(path)) return true;
  const root = 'projects/' + room.project;
  if (path === root) return method === 'POST' || method === 'GET';
  if (!path.startsWith(root + '/')) return false;
  const action = path.slice(root.length + 1);
  const earlier = 'agent/history/' + room.thread + '/before/';
  if (method === 'GET' && action.startsWith(earlier)) return room.turns.has(action.slice(earlier.length));
  const turn = /^agent\/([a-f0-9-]{36})\/(.+)$/.exec(action);
  if (turn) {
    if (!room.turns.has(turn[1])) return false;
    if (method === 'GET') return /^attachments\/[0-7]$/.test(turn[2]);
    return method === 'POST' && ['approve', 'cancel', 'decline', 'restore', 'preview'].includes(turn[2]);
  }
  if (method === 'GET')
    return (
      ['assets', 'characters', 'agent', 'agent/models/claude', 'agent/models/agy'].includes(action) ||
      action === 'agent/history/' + room.thread ||
      /^(images|models|samples)\/[a-f0-9]{64}$/.test(action) ||
      /^characters\/[a-f0-9-]{36}\/(png|json|zip|aseprite)$/.test(action)
    );
  return (
    method === 'POST' &&
    [
      'images',
      'models',
      'sounds/clip',
      'sounds/import',
      'sounds/export',
      'creative/export',
      'backup',
      'characters/timing',
      'assets/generate',
      'assets/handoff',
      'agent/connect',
      'agent/tasks',
      'delivery',
      'delivery/play',
      'plugins/play',
      'plugins/starter',
    ].includes(action)
  );
}

function deny(res, status = 404) {
  res.writeHead(status, { 'Cache-Control': 'no-store' });
  res.end();
}

export function createCollaboration({
  store,
  serveApi,
  buildSite = guestSite,
  tunnel = quickTunnel,
  announce = console.log,
}) {
  const actor = new AsyncLocalStorage();
  let active, building, site, failure;
  function changed(r) {
    r.version++;
    for (const wake of r.listeners) wake();
  }
  function note(room, action, author = actor.getStore()?.name ?? 'Host', subject) {
    const at = Date.now();
    const last = room.activity[0];
    if (
      subject &&
      last?.author === author &&
      last.subject === subject &&
      last.action === action &&
      at - last.at < 15000
    )
      last.at = at;
    else room.activity.unshift({ action, author, at, subject });
    room.activity.length = Math.min(30, room.activity.length);
    changed(room);
  }
  function updated(item, prior) {
    if (active?.project !== item.id) return;
    active.revision = item.revision;
    active.name = item.plan.name;
    for (const guest of active.members.values())
      for (const key of guest.grants.keys()) if (!enabled(item.plan, key)) guest.grants.delete(key);
    for (const [field, kind] of Object.entries({
      sections: 'bible',
      documents: 'bible',
      boards: 'canvas',
      assets: 'gallery',
      sprites: 'gallery',
      tasks: 'kanban',
      sounds: 'sounds',
      reviews: 'review',
    })) {
      const before = prior.plan[field],
        after = item.plan[field];
      if (isDeepStrictEqual(before, after)) continue;
      const old = new Map(Array.isArray(before) ? before.map((item) => [item.id, item]) : []);
      const row = Array.isArray(after) && after.find((item) => !isDeepStrictEqual(old.get(item.id), item));
      const layoutChanged =
        field === 'sections' &&
        row?.object?.kind === 'interface' &&
        !isDeepStrictEqual(row.layout, old.get(row.id)?.layout);
      note(active, layoutChanged ? 'layout' : kind, undefined, row?.title || row?.name);
      return;
    }
    note(active, 'project');
  }
  function turn(record) {
    const r = active;
    if (!r || r.project !== record.project || r.thread !== record.thread || record.engine) return;
    if (!r.turns.has(record.id)) note(r, record.agent === 'local' ? 'planner' : 'chat');
    r.turns.add(record.id);
    r.chatVersion++;
    changed(r);
  }
  function announceCode(r) {
    announce('Studio collaboration · ' + r.url + '\nAccess code · ' + formatted(r.code));
  }
  function revoke(r, guest) {
    r.members.delete(guest.token);
    guest.grants.clear();
    guest.preview = undefined;
    guest.controller.abort();
  }
  function close(r = active) {
    if (!r || active !== r) return;
    active = undefined;
    clearInterval(r.timer);
    changed(r);
    for (const member of r.members.values()) revoke(r, member);
    r.server.close();
    // Stop accepting requests immediately. Let outstanding status requests
    // report the end of the session before tearing down the transport.
    const stop = () => {
      r.controller.abort();
      r.server.closeAllConnections();
    };
    if (r.url) setTimeout(stop, 750).unref();
    else stop();
  }
  function status(guest) {
    const r = active;
    if (!r?.url) return { active: false, starting: !!r, failure };
    return {
      active: true,
      id: r.id,
      version: r.version,
      project: r.project,
      name: r.name,
      revision: r.revision,
      thread: r.thread,
      chatVersion: r.chatVersion,
      guestAI: !!r.providers,
      expires: r.expires,
      ...(guest ? { self: guest.id } : { url: r.url, internet: r.internet, generation: r.generation }),
      members: [r.host, ...r.members.values()].map(({ id, name, view, last }) => ({
        id,
        name,
        view,
        online: Date.now() - last < 60000,
      })),
      activity: r.activity,
    };
  }
  function check(r, guest) {
    requireMember(active === r && !guest.controller.signal.aborted && Date.now() < r.expires);
  }
  async function host(body, signal) {
    if (body?.action === 'providers') {
      const { room, guestAI } = providerControl.parse(body);
      const r = active;
      requireThat(r?.url && r.id === room, inactive, 409);
      if (guestAI !== !!r.providers) {
        // This grant belongs only to guest requests in this room. Keep
        // editing, Local planner jobs and the host's own sessions intact.
        const previous = r.providers;
        r.providers = guestAI ? new AbortController() : undefined;
        for (const guest of r.members.values()) guest.grants.clear();
        previous?.abort();
        note(r, guestAI ? 'allowAI' : 'stopAI');
      }
      return status();
    }
    if (body?.action !== 'start') {
      const request = control.parse(body);
      const r = active;
      requireThat(r?.url && request.room === r.id, inactive, 409);
      if (request.action === 'end') {
        close();
        return status();
      }
      if (request.action === 'reveal') return { code: formatted(r.code) };
      if (request.action === 'kick') {
        const guest = [...r.members.values()].find((g) => g.id === request.member);
        requireThat(guest, 'This participant already left.', 409);
        revoke(r, guest);
        note(r, 'left', guest.name);
      }
      // A disconnected participant must not be able to re-enter with the previous code.
      r.code = code();
      r.generation++;
      r.attempts.clear();
      announceCode(r);
      changed(r);
      return status();
    }
    const { project, revision, internet, guestAI } = start.parse(body);
    requireThat(!active, 'A project is already being shared.', 409);
    const item = store.get(project);
    requireThat(revision === item.revision, 'The project changed. Reopen the latest version.', 409);
    failure = undefined;
    const r = (active = {
      id: randomUUID(),
      project,
      revision,
      name: item.plan.name,
      internet,
      providers: guestAI ? new AbortController() : undefined,
      host: { id: 'host', name: 'Host', last: Date.now() },
      version: 0,
      listeners: new Set(),
      code: code(),
      generation: 1,
      thread: randomUUID(),
      chatVersion: 0,
      turns: new Set(),
      attempts: new Map(),
      members: new Map(),
      activity: [],
      controller: new AbortController(),
      server: createServer({ requestTimeout: 60000, headersTimeout: 15000 }, (req, res) =>
        handle(r, req, res),
      ),
    });
    const abort = () => close(r);
    signal.addEventListener('abort', abort, { once: true });
    try {
      // One immutable application build per Studio process, shared by all rooms.
      building ??= buildSite().catch((error) => {
        building = undefined;
        throw error;
      });
      site = await building;
      r.controller.signal.throwIfAborted();
      await new Promise((resolve, reject) => {
        r.server.once('error', reject);
        r.server.listen({ port: 0, host: '127.0.0.1', signal: r.controller.signal }, resolve);
      });
      const local = 'http://127.0.0.1:' + r.server.address().port;
      const origin = internet
        ? await tunnel(local, r.controller.signal, () => {
            if (active !== r) return;
            failure = 'The HTTPS link closed. Start a new session to reconnect.';
            close(r);
          })
        : local;
      r.controller.signal.throwIfAborted();
      r.origin = new URL(origin);
      r.url = r.origin.origin + '/join/' + r.id;
      r.expires = Date.now() + maxAge;
      r.timer = setInterval(() => {
        if (Date.now() >= r.expires) close(r);
      }, 15000);
      r.timer.unref();
      announceCode(r);
      return status();
    } catch (error) {
      close(r);
      if (error instanceof StudioError) throw error;
      throw new StudioError('Could not prepare the guest workspace. Restart Studio and try again.', 503);
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }
  function handle(r, req, res) {
    if (
      active !== r ||
      !r.origin ||
      req.headers.host !== r.origin.host ||
      (r.internet && req.headers['x-forwarded-proto'] !== 'https')
    )
      return deny(res, 403);
    const root = '/api/guest/' + r.id + '/';
    const path = req.url.split('?')[0];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), clipboard-read=()');
    if (path.startsWith(root)) {
      if (
        req.headers['x-studio-client'] !== 'guest' ||
        req.url !== path ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
        !(req.headers.origin === r.origin.origin || (!req.headers.origin && req.method === 'GET'))
      )
        return deny(res, 403);
      const token = /(?:^|;\s*)studio_guest=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      const member = r.members.get(token);
      return actor.run(member, () =>
        serveApi(req, res, { room: r, member, path: path.slice(root.length), root }),
      );
    }
    if (req.method !== 'GET') return deny(res);
    if (path.startsWith('/preview/')) {
      for (const { preview } of r.members.values()) {
        if (preview && path.startsWith(preview.prefix) && Date.now() < preview.expires) {
          let name;
          try {
            name = decodeURIComponent(path.slice(preview.prefix.length)) || 'index.html';
          } catch {
            return deny(res);
          }
          return sendPreviewFile(res, preview.files, name, "'none'", true);
        }
      }
      return deny(res);
    }
    const index = path === '/join/' + r.id;
    const file = site(index ? '/' : path);
    if (!file || path === '/') return deny(res);
    res.writeHead(200, {
      'Content-Type': index ? 'text/html; charset=utf-8' : types[path.split('.').pop()],
      'Content-Security-Policy':
        "frame-ancestors 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
    res.end(file);
  }
  function enter(req, res, { room: r, root, member }, input) {
    requireMember(active === r && Date.now() < r.expires);
    const now = Date.now();
    const ip = r.internet ? req.headers['cf-connecting-ip'] || 'unknown' : 'loopback';
    for (const [key, entry] of r.attempts) if (entry.until <= now) r.attempts.delete(key);
    for (const [key, max] of [
      ['*', 60],
      [ip, 8],
    ]) {
      const entry = r.attempts.get(key) ?? { count: 0, until: now + 60000 };
      requireThat(entry.count < max, 'Too many attempts. Wait a minute and try again.', 429);
      entry.count++;
      r.attempts.set(key, entry);
    }
    const parsed = join.safeParse(input);
    requireThat(
      parsed.success,
      'Use up to 32 letters, numbers, spaces, dots, hyphens or underscores for your name.',
    );
    const { code: raw, name } = parsed.data;
    const candidate = Buffer.from(raw.replace(/[- ]/g, '').toUpperCase());
    requireThat(
      candidate.length === r.code.length && timingSafeEqual(candidate, Buffer.from(r.code)),
      'Incorrect access code.',
      403,
    );
    r.attempts.delete(ip);
    requireThat(!member, 'Already joined. Refresh this page.', 409);
    requireThat(r.members.size < 12, 'This session is full.', 409);
    requireThat(
      ![r.host, ...r.members.values()].some((g) => g.name.toLowerCase() === name.toLowerCase()),
      'Choose another display name.',
      409,
    );
    const token = randomBytes(32).toString('hex');
    const guest = {
      token,
      id: randomUUID(),
      name,
      last: now,
      grants: new Map(),
      controller: new AbortController(),
      remaining: 128 * 1024 * 1024,
    };
    r.members.set(token, guest);
    res.setHeader(
      'Set-Cookie',
      'studio_guest=' + token + '; HttpOnly; SameSite=Strict; Path=' + root + (r.internet ? '; Secure' : ''),
    );
    note(r, 'joined', guest.name);
    return status(guest);
  }
  function leave(r, member) {
    revoke(r, member);
    note(r, 'left', member.name);
    return { ok: true };
  }
  async function pulse(body, member, res) {
    const { room, view, version } = presence.parse(body);
    const r = active;
    requireThat(r?.id === room, inactive, 409);
    const user = member ?? r.host;
    const entering = user.view !== view || Date.now() - user.last >= 60000;
    user.last = Date.now();
    user.view = view;
    if (entering) changed(r);
    // An ordinary bounded HTTP response also works through Quick Tunnels,
    // which can buffer an open event stream. There is no edit replay.
    if (version === r.version && !res.destroyed) {
      requireThat(r.listeners.size < 64, 'Too many open workspace tabs.', 429);
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          r.listeners.delete(done);
          res.off('close', done);
          resolve();
        };
        const timer = setTimeout(done, 12000);
        r.listeners.add(done);
        res.once('close', done);
      });
    }
    if (member) check(r, member);
    return status(member);
  }
  function preview(r, member, files) {
    check(r, member);
    const prefix = '/preview/' + randomBytes(18).toString('hex') + '/';
    member.preview = { prefix, files, expires: Date.now() + 1800000 };
    return { url: r.origin.origin + prefix };
  }
  return {
    host,
    enter,
    leave,
    pulse,
    preview,
    status,
    updated,
    turn,
    note,
    close,
    check,
    allowed,
    sharing: (project) => active?.project === project,
  };
}
