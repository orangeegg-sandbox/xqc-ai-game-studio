import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { agentPlan } from './audience.mjs';
import { enabled } from './connectors.mjs';
import { choice, builtInModels, findModel } from './chat-models.mjs';
import { codeProposal } from './code-proposal.mjs';
import { guidanceFor, focusName } from './project-skills.mjs';
import { confirmedRules, ruleConflicts } from './standards.mjs';
import { sectionText } from './objects.mjs';
import { screenSummary } from './screen-layout.mjs';
import { checkPart, localDirectory, within } from './locations.mjs';
import { gameFile, gameText, walkGame, checkGameRoot } from './engine-files.mjs';
import { digest, directory, locked, requireThat, StudioError, writeAtomic, readFile } from './files.mjs';
import { selectionContext } from './selection.mjs';
import { verifyMarkdownClean } from './markdown-files.mjs';

const maxBytes = 64000;
const id = z.uuid();
const pathName = z.string().min(1).max(260);
const providerId = z.enum(['codex', 'claude', 'agy', 'deepseek']);
const chat = { token: id, thread: id };
const base = { token: id, revision: id, section: id };
const read = z.strictObject({
  ...base,
  action: z.literal('read'),
  files: z.array(pathName).max(6),
  create: pathName.optional(),
});
const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list') }),
  z.strictObject({
    action: z.literal('read-chat'),
    ...chat,
    revision: id,
    provider: providerId,
    files: z.array(pathName).max(6),
    create: z.array(pathName).max(6),
  }),
  z.strictObject({
    action: z.literal('allow-chat'),
    ...chat,
    review: id,
    auto: z.boolean(),
    confirmed: z.literal(true),
  }),
  z.strictObject({ action: z.literal('revoke-chat'), ...chat, scope: id }),
  z.strictObject({ action: z.literal('chat-status'), ...chat }),
  z.strictObject({ action: z.literal('chat-diff'), ...chat, turn: id }),
  read,
  z.strictObject({
    ...base,
    action: z.literal('propose'),
    scope: id,
    requestId: id,
    consent: z.literal(true),
    prompt: z.string().trim().min(1).max(4000),
    generation: choice,
    provider: providerId.default('codex'),
    exception: z.boolean().default(false),
    reviewedGuidance: z.string().max(120000).optional(),
  }),
  z.strictObject({
    ...base,
    action: z.literal('manual'),
    scope: id,
    file: z.int().min(1).max(6),
    text: z.string().max(maxBytes),
  }),
  z.strictObject({ ...base, action: z.literal('apply'), proposal: id, confirmed: z.literal(true) }),
  z.strictObject({ action: z.literal('review-undo'), token: id, receipt: id }),
  z.strictObject({ action: z.literal('undo'), token: id, receipt: id, confirmed: z.literal(true) }),
]);

const unavailable = 'Select game source files in the connected folder.';
const stale = 'Source or design changed. Review the latest files before continuing.';
const missing = 'Connect your game folder first.';
const expired = 'Game file access changed. Review the files in this chat again.';
const privateScope = 'This requirement is private or no longer available.';
const allowed =
  /\.(?:gd|gdshader|cs|cpp|h|hpp|js|jsx|mjs|cjs|ts|tsx|lua|rs|py|json|css|html|glsl|vert|frag|shader)$/i;
const ignore =
  /^(?:\.|node_modules$|packages$|plugins$|addons$|vendor$|library$|obj$|bin$|build$|dist$|logs$|temp$|intermediate$|target$|binaries$|saved$|usersettings$|third[_ -]?party$)/i;
const reserved =
  /(?:credentials?|password|\.env|private[-_]?key|secrets?|access[-_]?token|service[-_]?account)|^(?:package(?:-lock)?|tsconfig|jsconfig|manifest|appsettings|launchsettings)\.json$|(?:\.min|\.config|\.build|\.target)\.\w+$/i;
const safePath = (path) =>
  path.length <= 260 &&
  allowed.test(path) &&
  !reserved.test(basename(path)) &&
  path.split('/').every((part) => !!part && !ignore.test(part) && !/[\x00-\x1f<>:"\\|?*]/.test(part));
const sensitive =
  /(?:-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{22,}|gh[pousr]_[A-Za-z0-9]{24,}|AKIA[A-Z0-9]{16})\b|(?:password|access[_-]?token|api[_-]?key|client[_-]?secret)["']?\s*[:=]\s*["'][^"'\n]{6,}["'])/i;

function destination(game, path) {
  requireThat(safePath(path), unavailable);
  let cursor = game.root;
  const parts = path.split('/');
  for (const part of parts) {
    checkPart(part);
    requireThat(!existsSync(join(cursor, '.gamestudio')), unavailable, 403);
    cursor = join(cursor, part);
  }
  requireThat(
    within(game.root, cursor) && localDirectory(dirname(cursor)) === dirname(cursor),
    unavailable,
    403,
  );
  return cursor;
}
function inspect(game, path, create = false) {
  const full = destination(game, path);
  if (create) {
    requireThat(
      !lstatSync(full, { throwIfNoEntry: false }),
      'Choose a new file name in an existing game folder.',
      409,
    );
    return { path, full, text: '', mode: 0o600, hash: null };
  }
  const { bytes, mode } = gameFile(game.root, path, maxBytes);
  const text = gameText(bytes);
  requireThat(
    !sensitive.test(text),
    'A selected source may contain credentials. Choose a different file.',
    403,
  );
  return { path, full, text, hash: digest(bytes), mode: mode & 0o777 };
}

function syntax(path, text) {
  requireThat(
    text.trim() && !text.includes('\0') && Buffer.byteLength(text) <= maxBytes && !sensitive.test(text),
    'Keep a non-empty UTF-8 source under 64 KB without credentials.',
  );
  if (/\.json$/i.test(path)) {
    try {
      JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      throw new StudioError('The proposed JSON is invalid.', 422);
    }
    return 'JSON';
  }
  if (/\.(?:js|mjs|cjs)$/i.test(path)) {
    // Node parses stdin in check-only mode, never imports or runs the game.
    const check = spawnSync(
      process.execPath,
      ['--check', '--input-type=' + (/\.cjs$/i.test(path) ? 'commonjs' : 'module')],
      {
        windowsHide: true,
        shell: false,
        timeout: 5000,
        input: text,
        stdio: ['pipe', 'ignore', 'ignore'],
        env: { SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, PATH: process.env.PATH },
      },
    );
    requireThat(check.status === 0, 'The proposed JavaScript did not pass a syntax check.', 422);
    return 'JavaScript';
  }
  return null;
}

function editedFile(original, operations) {
  const text = original.text.replace(/^\uFEFF/, '');
  const lf = (value) => value.replace(/\r\n?/g, '\n');
  const source = lf(text);
  const positions = operations
    .map(({ find, replace }) => {
      const match = lf(find);
      const at = source.indexOf(match);
      requireThat(
        source ? match && at >= 0 && source.lastIndexOf(match) === at : !match && operations.length === 1,
        'An edit needs a unique match in the reviewed file.',
        409,
      );
      return { at, end: at + match.length, replacement: lf(replace) };
    })
    .sort((a, b) => b.at - a.at);
  let result = source,
    limit = source.length;
  for (const op of positions) {
    requireThat(op.end <= limit, 'The proposed edits overlap.', 422);
    result = result.slice(0, op.at) + op.replacement + result.slice(op.end);
    limit = op.at;
  }
  return (
    (original.text.startsWith('\uFEFF') ? '\uFEFF' : '') +
    (text.includes('\r\n') ? result.replaceAll('\n', '\r\n') : result)
  );
}

function preview(scope, response, manual) {
  const { edits, summary, checks } = codeProposal.parse(response);
  const groups = new Map();
  for (const edit of edits) {
    const index = edit.file - 1;
    requireThat(scope.files[index], 'The proposal included a file outside your selection.', 403);
    if (!groups.has(index)) groups.set(index, []);
    groups.get(index).push(edit);
  }
  const changes = [];
  for (const [i, ops] of groups) {
    const original = scope.files[i];
    const after =
      manual === undefined
        ? editedFile(original, ops)
        : editedFile(original, [
            { find: original.text.replace(/^\uFEFF/, ''), replace: manual.replace(/^\uFEFF/, '') },
          ]);
    if (after === original.text) continue;
    const checked = syntax(original.path, after);
    changes.push({ ...original, after, checked, afterHash: digest(after) });
  }
  return { summary, checks, changes };
}
function checkFiles(game, files) {
  checkGameRoot(game);
  for (const file of files) {
    const actual = inspect(game, file.path, file.hash === null);
    requireThat(actual.hash === file.hash && actual.full === file.full, stale, 409);
  }
}

function readFiles(game, paths, create) {
  requireThat(
    paths.length + create.length >= 1 && paths.length + create.length <= 6,
    'Choose one to six different source files.',
  );
  const files = [
    ...paths.map((path) => inspect(game, path)),
    ...create.map((path) => inspect(game, path, true)),
  ];
  requireThat(
    new Set(files.map((f) => f.full.toLowerCase())).size === files.length,
    'Choose one to six different source files.',
  );
  checkSourceBudget(files);
  return files;
}
function checkSourceBudget(files) {
  requireThat(
    files.reduce((n, f) => n + Buffer.byteLength(f.text), 0) <= 96000,
    'Choose less source text for this change.',
    413,
  );
}
const sourceList = (files) => files.map(({ path, text, hash }) => ({ path, text, newFile: hash === null }));
const numbered = (files) =>
  sourceList(files).map((f, i) => ({
    ...f,
    file: i + 1,
    text: f.text.replace(/^\uFEFF/, ''),
  }));
const diffList = (changes) =>
  changes.map(({ path, text, after, checked, hash }) => ({
    path,
    before: text,
    after,
    checked,
    newFile: hash === null,
  }));

function write(game, change, reverse) {
  const { path, full, mode } = change;
  const before = reverse ? change.afterHash : change.hash;
  const after = reverse ? change.hash : change.afterHash;
  const text = reverse ? change.text : change.after;
  const beforeReplace = () => {
    checkGameRoot(game);
    const now = inspect(game, path, before === null);
    requireThat(now.full === full && now.hash === before, stale, 409);
  };
  beforeReplace();
  if (after === null) unlinkSync(full);
  else if (before === null) writeFileSync(full, text, { flag: 'wx', mode });
  else writeAtomic(full, text, { mode, beforeReplace });
}

function commitFiles(game, changes, reverse = false) {
  const done = [];
  try {
    for (const change of changes) {
      write(game, change, reverse);
      done.push(change);
      const expected = reverse ? change.hash : change.afterHash;
      requireThat(inspect(game, change.path, expected === null).hash === expected, stale, 409);
    }
  } catch (error) {
    let incomplete = false;
    for (const change of done.reverse()) {
      try {
        write(game, change, !reverse);
      } catch {
        incomplete = true;
      }
    }
    if (incomplete)
      throw new StudioError(
        'Some files changed during recovery. Check the saved originals before continuing.',
        409,
      );
    if (error instanceof StudioError) throw error;
    throw new StudioError('The game files could not be written. Check folder permissions.', 409);
  }
}

const signature = z.string().regex(/^[0-9a-f]{64}$/);
const pointer = z.strictObject({
  id,
  created: z.int().nonnegative(),
  section: id.optional(),
  files: z.array(pathName).min(1).max(6),
  checksum: signature,
});
const recovery = z.strictObject({
  format: z.literal(2),
  game: signature,
  id,
  originals: z
    .array(
      z.strictObject({
        path: pathName,
        text: z.string().max(maxBytes),
        hash: signature.nullable(),
        afterHash: signature,
      }),
    )
    .min(1)
    .max(6),
});
function privateWork(store, project) {
  return directory(join(store.controls(project), 'work'));
}
// Only a matching, explicitly connected game can offer a restore. The review
// reconstructs every destination and reads the live file again. Recovery data
// is never an execution grant and never travels in portable designs.
function journal(store, project, game) {
  const key = digest(JSON.stringify([project, game.kind, game.root, game.identity]));
  const folder = directory(join(privateWork(store, project), 'code-recovery'));
  const path = join(folder, 'current-' + key + '.json');
  const file = (record) => join(folder, id.parse(record.id) + '.json');
  function current() {
    if (!existsSync(path)) return;
    return pointer.parse(JSON.parse(readFile(path, 16000)));
  }
  function read(record) {
    const bytes = readFile(file(record), 700000);
    requireThat(digest(bytes) === record.checksum, stale, 409);
    const value = recovery.parse(JSON.parse(bytes));
    requireThat(
      value.game === key && value.id === record.id && value.originals.length === record.files.length,
      stale,
      409,
    );
    const unique = new Set();
    return value.originals.map((item, i) => {
      const { path, text, hash, afterHash } = item;
      requireThat(record.files[i] === path && !unique.has(path.toLowerCase()), stale, 409);
      unique.add(path.toLowerCase());
      requireThat(
        hash === null
          ? text === ''
          : digest(text) === hash &&
              !sensitive.test(text) &&
              !text.includes('\0') &&
              Buffer.byteLength(text) <= maxBytes,
        stale,
        409,
      );
      const live = inspect(game, path);
      requireThat(live.hash === afterHash, stale, 409);
      return { ...live, text, hash, afterHash, after: live.text };
    });
  }
  function write(receipt, changes) {
    const text = JSON.stringify(
      recovery.parse({
        format: 2,
        game: key,
        id: receipt.id,
        originals: changes.map(({ path, text, hash, afterHash }) => ({ path, text, hash, afterHash })),
      }),
    );
    writeFileSync(file(receipt), text, { flag: 'wx', mode: 0o600 });
    const previous = current();
    const index = pointer.parse({ ...receipt, checksum: digest(text) });
    writeAtomic(path, JSON.stringify(index));
    try {
      commitFiles(game, changes);
    } catch (error) {
      if (previous) writeAtomic(path, JSON.stringify(previous));
      else unlinkSync(path);
      throw error;
    }
  }
  function restore(preview) {
    const last = current();
    requireThat(last && preview.id === last.id && preview.checksum === last.checksum, stale, 409);
    const changes = read(last);
    commitFiles(game, changes, true);
    unlinkSync(path);
  }
  return { current, read, write, restore };
}

export function createGameCode(
  store,
  engine,
  agent,
  resolveProvider = (id) => (id === 'codex' ? agent : undefined),
) {
  const running = new Set();
  function state(session, project, game) {
    session.code ??= new Map();
    let data = session.code.get(project);
    if (!data || data.token !== game.token) {
      data = { token: game.token, chats: new Map(), reviews: new Map() };
      session.code.set(project, data);
    }
    return data;
  }
  const busy = (project) => running.has(project);
  async function run(session, project, body, signal) {
    const req = request.parse(body);
    const currentGame = () => engine.binding(session, project);
    const game = currentGame();
    if (req.action === 'list' && !game) return { connected: false };
    requireThat(game, missing, 409);
    checkGameRoot(game);
    const data = state(session, project, game);
    const binding = () => {
      requireThat(
        game.token === currentGame()?.token && (req.action === 'list' || req.token === game.token),
        missing,
        409,
      );
      checkGameRoot(game);
    };
    binding();
    if (req.action === 'list') {
      const files = [];
      const limited = await walkGame(
        game.root,
        (path) => {
          if (safePath(path)) files.push(path);
          if (files.length >= 2000) return false;
        },
        signal,
      );
      binding();
      return {
        connected: true,
        kind: game.kind,
        root: game.root,
        emptyWeb: !!engine.status?.(session, project)?.emptyWeb && !files.length,
        token: game.token,
        files: files.sort(),
        limited,
        receipt: journal(store, project, game).current(),
      };
    }
    if (req.action === 'revoke-chat') {
      if (data.chats.get(req.thread)?.id === req.scope) data.chats.delete(req.thread);
      return { revoked: true };
    }
    if (req.action === 'chat-status') {
      return {
        pending: data.chats.get(req.thread)?.pending?.turn,
        receipt: journal(store, project, game).current()?.id,
      };
    }
    if (req.action === 'read-chat') {
      const item = store.get(project);
      requireThat(item.revision === req.revision && enabled(item.plan, req.provider), stale, 409);
      const files = readFiles(game, req.files, req.create);
      // This review is not a grant. Until confirmation it cannot be used by a turn.
      // Independent dialogs can review different conversations. Do not keep
      // abandoned reviews around indefinitely.
      const review = { id: randomUUID(), thread: req.thread, provider: req.provider, files };
      data.reviews.delete(req.thread);
      if (data.reviews.size >= 10) data.reviews.delete(data.reviews.keys().next().value);
      data.reviews.set(req.thread, review);
      return { id: review.id, files: sourceList(files) };
    }
    if (req.action === 'allow-chat') {
      const review = data.reviews.get(req.thread);
      requireThat(review?.id === req.review && review.thread === req.thread, stale, 409);
      checkFiles(game, review.files);
      const grant = { ...review, id: randomUUID(), auto: req.auto };
      data.reviews.delete(req.thread);
      data.chats.set(req.thread, grant);
      return { scope: grant.id };
    }
    if (req.action === 'chat-diff') {
      const grant = data.chats.get(req.thread);
      const pending = grant?.pending;
      requireThat(pending?.turn === req.turn, expired, 409);
      checkFiles(game, grant.files);
      pending.ticket = randomUUID();
      return { ticket: pending.ticket, files: diffList(pending.changes) };
    }
    requireThat(!running.has(project) && !engine.busy(project), 'A project operation is in progress.', 409);
    if (req.action === 'review-undo') {
      const history = journal(store, project, game);
      const last = history.current();
      requireThat(last && last.id === req.receipt, stale, 409);
      const changes = history.read(last);
      data.recovery = last;
      return {
        files: changes.map((f) => ({
          path: f.path,
          before: f.after,
          after: f.text,
          remove: f.hash === null,
          checked: null,
          newFile: false,
        })),
      };
    }
    if (req.action === 'undo') {
      const record = data.recovery;
      requireThat(record && record.id === req.receipt, stale, 409);
      locked(store.folder(project), () => journal(store, project, game).restore(record));
      data.recovery = undefined;
      data.scope = undefined;
      data.pending = undefined;
      return { restored: true };
    }
    const live = () => {
      binding();
      const item = store.get(project);
      requireThat(item.revision === req.revision, stale, 409);
      verifyMarkdownClean(store.folder(project), item);
      const section = agentPlan(item.plan).sections.find((s) => s.id === req.section);
      requireThat(section, privateScope, 403);
      return { section, plan: item.plan };
    };
    const { section, plan } = live();
    if (req.action === 'read') {
      const files = readFiles(game, req.files, req.create ? [req.create] : []);
      const design = {
        title: section.title,
        text: [sectionText(section), screenSummary(section)].filter(Boolean).join('\n'),
      };
      requireThat(design.text.length <= 16000, 'Choose a shorter requirement or split this section.', 413);
      data.scope = { id: randomUUID(), files, section: req.section, revision: req.revision, design };
      data.pending = undefined;
      return {
        id: data.scope.id,
        revision: data.scope.revision,
        design,
        files: sourceList(files),
      };
    }
    const scope = data.scope;
    requireThat(scope && scope.revision === req.revision && scope.section === req.section, stale, 409);
    checkFiles(game, scope.files);
    if (req.action === 'apply') {
      const pending = data.pending;
      requireThat(pending && pending.id === req.proposal && pending.scope === scope.id, stale, 409);
      if (pending.provider)
        requireThat(enabled(plan, pending.provider), 'This agent is disabled in this project.', 403);
      const receipt = {
        id: pending.id,
        files: pending.changes.map((f) => f.path),
        created: Date.now(),
        section: section.id,
      };
      locked(store.folder(project), () => {
        live();
        journal(store, project, game).write(receipt, pending.changes);
      });
      data.recovery = undefined;
      data.scope = undefined;
      data.pending = undefined;
      return { receipt };
    }
    requireThat(scope.id === req.scope, stale, 409);
    data.pending = undefined;
    let proposal;
    if (req.action === 'manual') {
      proposal = preview(
        scope,
        { summary: 'Manual edit', checks: [], edits: [{ file: req.file, find: '', replace: '' }] },
        req.text,
      );
    } else {
      const accountKey = session.key;
      const provider = resolveProvider(req.provider, session);
      requireThat(
        enabled(plan, req.provider) &&
          provider?.available() &&
          (!provider.id || provider.id === req.provider),
        req.provider === 'codex'
          ? 'Codex is disabled in this project.'
          : 'This agent is disabled in this project.',
        403,
      );
      requireThat(
        findModel(provider.models?.() ?? builtInModels[req.provider], req.generation),
        'Select an available model and reasoning effort.',
        409,
      );
      const target = { kind: 'section', id: section.id };
      const conflicts = ruleConflicts(confirmedRules(plan), req.prompt, focusName(plan, target));
      requireThat(!!conflicts.length === req.exception, 'Review the project rule for this request.', 409);
      const guidance = guidanceFor(plan, req.prompt, target, req.exception);
      requireThat(
        JSON.stringify(guidance) === req.reviewedGuidance,
        'Review the skills and rules for this request.',
        409,
      );
      running.add(project);
      try {
        const dir = directory(join(privateWork(store, project), 'code-requests'));
        try {
          writeFileSync(join(dir, req.requestId + '.request'), String(Date.now()), {
            flag: 'wx',
            mode: 0o600,
          });
        } catch (e) {
          if (e.code === 'EEXIST') throw new StudioError('This request was already sent.', 409);
          throw e;
        }
        if (req.provider !== 'codex') {
          await provider.check?.();
          signal.throwIfAborted();
          requireThat(
            req.provider !== 'deepseek' || session.key === accountKey,
            'This provider is unavailable.',
            409,
          );
          live();
          checkFiles(game, scope.files);
        }
        const response = await provider.run(
          {
            ...req.generation,
            mode: 'Plan',
            prompt: req.prompt,
            history: [],
            images: [],
            context: {
              implementation: {
                engine: game.kind,
                design: scope.design,
                ...(guidance ? { guidance } : {}),
                files: numbered(scope.files),
              },
            },
          },
          { signal, emit: () => {} },
        );
        signal.throwIfAborted();
        requireThat(
          req.provider !== 'deepseek' || session.key === accountKey,
          'This provider is unavailable.',
          409,
        );
        live();
        checkFiles(game, scope.files);
        requireThat(data.scope === scope, stale, 409);
        proposal = preview(scope, response);
      } finally {
        running.delete(project);
      }
    }
    const { changes, summary, checks } = proposal;
    const key = changes.length ? randomUUID() : null;
    if (key) data.pending = { id: key, changes, scope: scope.id, provider: req.provider };
    return {
      id: key,
      summary,
      checks,
      files: diffList(changes),
    };
  }
  // The session is the authority. Neither the transcript, a reply nor the
  // design contains a source path that can be used to grant write access.
  function forChat(session, project) {
    function access(thread) {
      const game = engine.binding(session, project);
      requireThat(game, missing, 409);
      const grant = state(session, project, game).chats.get(thread);
      requireThat(grant, expired, 403);
      checkGameRoot(game);
      checkFiles(game, grant.files);
      return { game, grant };
    }
    function apply(r, grant, pending) {
      const bound = access(r.thread);
      requireThat(
        bound.grant === grant &&
          grant.pending === pending &&
          pending.turn === r.id &&
          pending.provider === r.agent &&
          pending.revision === r.revision,
        expired,
        409,
      );
      requireThat(!engine.busy(project), 'A project operation is in progress.', 409);
      const item = store.get(project);
      requireThat(item.revision === pending.revision && enabled(item.plan, pending.provider), stale, 409);
      verifyMarkdownClean(store.folder(project), item);
      const receipt = {
        id: randomUUID(),
        created: Date.now(),
        files: pending.changes.map((f) => f.path),
        ...(r.target?.kind === 'section' ? { section: r.target.id } : {}),
      };
      journal(store, project, bound.game).write(receipt, pending.changes);
      // Subsequent messages may use our own last write. An edit made outside
      // this grant still invalidates it, even if a different chat made it.
      grant.files = grant.files.map((f) => {
        const changed = pending.changes.find((c) => c.path === f.path);
        return changed ? { ...f, hash: changed.afterHash, text: changed.after } : f;
      });
      grant.pending = undefined;
      r.code.receipt = receipt.id;
      r.status = 'implemented';
    }
    function begin(r, scope, input) {
      const { game, grant } = access(r.thread);
      requireThat(
        grant.id === scope && grant.provider === r.agent && (r.mode !== 'Auto' || grant.auto),
        expired,
        403,
      );
      requireThat(!grant.pending, 'Apply or cancel the pending game changes first.', 409);
      checkSourceBudget(grant.files);
      requireThat(!r.context.project?.assessment, 'A design check is read-only.', 409);
      const accountKey = session.key;
      const before = store.get(project);
      requireThat(before.revision === r.revision, stale, 409);
      verifyMarkdownClean(store.folder(project), before);
      const guard = (plan) => {
        const visible = agentPlan(plan);
        return digest(
          JSON.stringify([
            plan.humanOnly,
            visible.documents,
            visible.sections,
            visible.rules,
            confirmedRules(visible),
            guidanceFor(visible, r.prompt, r.target),
            r.target?.kind === 'hud' ? visible.hud : selectionContext(visible, r.target),
            r.reference && visible.reviews.find((v) => v.id === r.reference.review),
          ]),
        );
      };
      const design = guard(before.plan);
      r.code = { engine: game.kind, files: grant.files.map((f) => f.path) };
      const implementation = {
        engine: game.kind,
        chat: true,
        design: input.context,
        guidance: input.context.guidance,
        documents: input.documents,
        history: input.history,
        files: numbered(grant.files),
      };
      return {
        input: { ...input, context: { implementation } },
        finish(response, control) {
          control.signal.throwIfAborted();
          const live = store.get(project);
          requireThat(
            live.revision === control.currentRevision() &&
              enabled(live.plan, r.agent) &&
              (r.agent !== 'deepseek' || accountKey === session.key) &&
              guard(live.plan) === design,
            stale,
            409,
          );
          requireThat(access(r.thread).grant === grant, expired, 409);
          const { summary, checks, changes } = preview(grant, response);
          if (live.revision !== r.revision) {
            r.startedRevision = r.revision;
            r.revision = live.revision;
            r.planContent = digest(JSON.stringify(live.plan));
          }
          r.reply = summary;
          r.checks = checks;
          r.code.changes = changes.map((c) => ({
            path: c.path,
            created: c.hash === null,
            syntax: c.checked,
          }));
          if (!changes.length) {
            r.status = 'answered';
            return;
          }
          const pending = { turn: r.id, revision: r.revision, provider: r.agent, changes };
          grant.pending = pending;
          control.signal.throwIfAborted();
          if (r.mode === 'Auto') {
            try {
              locked(store.folder(project), () => apply(r, grant, pending));
            } finally {
              // A failed automatic change is never a reviewable plan.
              grant.pending = undefined;
            }
          } else r.status = 'waiting';
        },
      };
    }
    function decide(r, action, body) {
      if (action === 'restore') {
        const game = engine.binding(session, project);
        requireThat(
          game && game.token === body.token && !engine.busy(project) && !busy(project),
          missing,
          409,
        );
        const data = state(session, project, game);
        const record = data.recovery;
        requireThat(
          body.confirmed === true && record && record.id === r.code.receipt && body.receipt === record.id,
          stale,
          409,
        );
        journal(store, project, game).restore(record);
        data.recovery = undefined;
        data.chats.delete(r.thread);
        r.status = 'restored';
        return;
      }
      if (action === 'decline') {
        const grant = session.code?.get(project)?.chats.get(r.thread);
        if (grant?.pending?.turn === r.id) grant.pending = undefined;
        r.status = 'declined';
        return;
      }
      const { grant } = access(r.thread);
      const pending = grant.pending;
      requireThat(
        action === 'approve' &&
          body.confirmed === true &&
          body.revision === r.revision &&
          pending?.ticket &&
          body.ticket === pending.ticket,
        expired,
        409,
      );
      // Called inside the same project lock as other reviewed Chat changes.
      apply(r, grant, pending);
    }
    return { begin, decide };
  }
  return { run, busy, forChat };
}
