import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { answerSchema, codex } from './codex.mjs';
import { id } from './model.mjs';
import { layoutLimit } from './hud.mjs';
import { hudAnswer, proposalFor } from './hud-proposal.mjs';
import { parseRequest } from './requests.mjs';
import { digest, directory, locked, readFile, requireThat, StudioError, writeAtomic } from './files.mjs';
import { engineRevision } from './ferry-render.mjs';
import { prepareProject, updateProject, replayProposal } from './project-change.mjs';
import { projectAnswer } from './project-tools.mjs';
import { projectPolicy } from './project-context.mjs';
import { localPlan } from './local-planner.mjs';
import { agents, modelId } from './chat-models.mjs';
import { maxChatFiles, fileKind } from './chat-files.mjs';
import { executeChange } from './changes.mjs';
import { chatHistory } from './chat-history.mjs';
import { claudeSession, forgetClaudeSessions } from './claude-sessions.mjs';

const busy = (status) => ['thinking', 'checking', 'applying', 'restoring'].includes(status);
export const planDigest = (r) =>
  digest(
    JSON.stringify([
      r.project,
      r.revision,
      r.planContent,
      r.id,
      ...(r.thread ? [r.thread] : []),
      r.base,
      r.engine,
      r.reference,
      r.context,
      r.prompt,
      r.reply,
      r.x,
      r.checks,
      ...(r.generation ? [r.agent, r.generation] : []),
      r.images,
      ...(r.edits ? [r.target, r.edits] : []),
      ...(r.proposal ? [r.target, r.proposal, r.agent, r.mode] : []),
      ...(r.code ? [r.target, r.code, r.agent, r.mode] : []),
    ]),
  );
export function createJobs(store, ferry, { agent = codex, onTurn } = {}) {
  const owner = randomUUID();
  // A project folder can carry chat text and attachments, never proof that
  // this service authorized an action. For an attached folder, only records
  // written by this service and still byte-identical can be acted on.
  const sessions = new Map();
  const active = new Map(),
    listeners = new Map();
  // The registry stays project-addressable for detach, restore and shutdown.
  // Only the conversation owns the provider turn and its cancellation signal.
  const artworkSlot = Symbol('artwork');
  const threadOf = (r) => r.thread ?? r.project;
  function available(project, thread) {
    requireThat(!active.get(project)?.has(thread), 'This chat already has a running turn.', 409);
  }
  function reserve(project, thread, id, revision) {
    available(project, thread);
    const entries = active.get(project) ?? new Map();
    const run = { id, controller: new AbortController(), revision };
    entries.set(thread, run);
    active.set(project, entries);
    return {
      run,
      release() {
        if (entries.get(thread) === run) entries.delete(thread);
        if (!entries.size && active.get(project) === entries) active.delete(project);
      },
    };
  }
  const directoryFor = (project) => {
    const path = join(store.folder(project), 'work');
    return existsSync(path) ? directory(path) : path;
  };
  const jobDir = (project, key) => join(directory(directoryFor(project)), id.parse(key));
  const file = (project, key, root = directoryFor(project)) => {
    const dir = join(root, id.parse(key));
    requireThat(existsSync(dir), 'Job not found.', 404);
    return join(directory(dir), 'record.json');
  };
  const read = (project, key, root) => {
    const bytes = readFile(file(project, key, root), 384000);
    const r = JSON.parse(bytes);
    requireThat(
      r?.id === key &&
        r.project === project &&
        agents.safeParse(r.agent).success &&
        (!r.thread || id.safeParse(r.thread).success),
      'Job belongs to a different workspace.',
      409,
    );
    const binding = store.linked(project);
    if (binding && sessions.get(project)?.get(key) !== binding + digest(bytes)) {
      const text = (value) => (typeof value === 'string' ? value : '');
      const time =
        Number.isSafeInteger(r.created) && r.created >= 0 && r.created <= 8640000000000000 ? r.created : 0;
      const files = r.context?.files;
      const valid =
        Array.isArray(files) &&
        files.length <= maxChatFiles &&
        files.every(
          (f) =>
            f &&
            ['text', 'image'].includes(f.kind) &&
            fileKind(f.name) === f.kind &&
            Number.isInteger(f.size) &&
            f.size >= 0 &&
            f.size <= 8 * 1024 * 1024 &&
            typeof f.blob === 'string' &&
            /^[a-f0-9]{64}$/.test(f.blob),
        );
      return {
        id: key,
        project,
        thread: r.thread || undefined,
        agent: r.agent,
        created: time,
        updated: time,
        mode: 'Ask',
        status: 'archived',
        revision: key,
        prompt: text(r.prompt),
        reply: text(r.reply),
        context: valid
          ? { files: files.map(({ kind, name, size, blob }) => ({ kind, name, size, blob })) }
          : {},
        events: [],
        images: [],
      };
    }
    return r;
  };
  function attachment(project, key, index, record = read(project, key)) {
    const meta = record.context?.files?.[index];
    requireThat(
      Number.isInteger(index) && index >= 0 && index < maxChatFiles && meta,
      'Attachment not found.',
      404,
    );
    const bytes = readFile(join(jobDir(project, key), 'attachment-' + index), 8 * 1024 * 1024);
    requireThat(
      bytes.length === meta.size && digest(bytes) === meta.blob,
      'The message attachment changed.',
      409,
    );
    return { bytes, kind: meta.kind };
  }
  function remember(r) {
    r.updated = Date.now();
    if (!busy(r.status) && r.started) {
      r.workMs = (r.workMs ?? 0) + Math.max(0, r.updated - r.started);
      delete r.started;
    }
    const bytes = JSON.stringify(r);
    writeAtomic(file(r.project, r.id), bytes);
    const binding = store.linked(r.project);
    if (binding) {
      const known = sessions.get(r.project) ?? new Map();
      known.set(r.id, binding + digest(bytes));
      sessions.set(r.project, known);
    }
    onTurn?.(r);
    for (const cb of listeners.get(r.project) || []) cb(r);
  }
  function event(r, stage, label) {
    r.events = [...r.events.slice(-31), { stage, label, time: Date.now() }];
    remember(r);
  }
  function readTurn(project, key, root) {
    const job = read(project, key, root);
    if (busy(job.status) && (job.owner !== owner || active.get(project)?.get(threadOf(job))?.id !== key)) {
      job.status = 'interrupted';
      job.error = '另一個服務曾開始此操作。請核對進度，系統不會自動重送。';
    }
    // Older failed revision checks left { ops, ids } in history. Omit
    // that unfinished preview on read, without rewriting the original log.
    if (job.status === 'blocked' && job.proposal && !Array.isArray(job.proposal.changes)) {
      delete job.proposal;
    }
    return job;
  }
  function* records(project) {
    const root = directoryFor(project);
    if (!existsSync(root)) return;
    for (const f of readdirSync(root, { withFileTypes: true })) {
      if (!f.isDirectory() || !id.safeParse(f.name).success) continue;
      try {
        yield readTurn(project, f.name, root);
      } catch {}
    }
  }
  function projectJobs(project) {
    const ordered = [...records(project)].sort((a, b) => a.created - b.created);
    return ordered.filter((r, i) => i >= ordered.length - 80 || busy(r.status));
  }
  const history = chatHistory(directoryFor, records, readTurn);

  function dispatch(r, task, revoked) {
    const slot = reserve(r.project, threadOf(r), r.id, r.revision);
    const { controller } = slot.run;
    r.owner = owner;
    r.started = Date.now();
    const emit = (stage, label) => {
      // Only a contiguous chain of commits made by other Studio chat turns
      // is eligible for conflict-checked replay. A human save breaks it.
      if (stage === 'updated' && r.saveFrom && r.lastRevision) {
        for (const other of active.get(r.project)?.values() ?? [])
          if (other !== slot.run && other.revision === r.saveFrom) other.revision = r.lastRevision;
      }
      event(r, stage, label);
    };
    const signal = revoked ? AbortSignal.any([controller.signal, revoked]) : controller.signal;
    const run = async () => {
      try {
        const reportModel = (id) => {
          if (modelId.safeParse(id).success && !r.reportedModel) r.reportedModel = id;
        };
        await task({ signal, emit, reportModel, currentRevision: () => slot.run.revision, dir: directory(jobDir(r.project, r.id)) });
      } catch (e) {
        r.status =
          r.status === 'restoring' && r.applied
            ? r.proposal
              ? 'updated'
              : r.edits
                ? 'drafted'
                : 'applied'
            : signal.aborted
              ? 'cancelled'
              : 'blocked';
        r.error = signal.aborted
          ? '已停止，未套用新改動。'
          : e instanceof StudioError
            ? e.message
            : '操作未完成。請核對本機檔案及連線，沒有自動重試。';
        remember(r);
      } finally {
        slot.release();
      }
    };
    void run().catch(() => {});
  }
  function checkDraft(r, item) {
    const connection = ferry.status(r.project, item.plan);
    requireThat(
      connection.hud &&
        connection.build === r.target.build &&
        r.target.view === 'draft' &&
        item.revision === r.revision &&
        digest(JSON.stringify(item.plan)) === r.planContent,
      'The screen changed. Review it again before editing the draft.',
      409,
    );
    for (const frame of r.images) {
      if (frame.kind === 'upload') continue;
      const v = item.plan.reviews
        .find((v) => v.id === r.reference?.review)
        ?.versions.find((v) => v.id === frame.version);
      requireThat(v, 'The selected image changed.', 409);
      store.image(r.project, v.blob);
    }
    const draft = item.plan.hud?.draft ?? connection.hud;
    try {
      return proposalFor(draft, r.context.selection, r.edits);
    } catch {
      throw new StudioError('The proposed UI changes do not fit this screen. Your draft was kept.', 422);
    }
  }
  function updateDraft(r, control, undo) {
    const item = store.get(r.project);
    const plan = item.plan;
    let draft;
    const backup = join(control.dir, 'draft-before.json');
    if (undo) {
      requireThat(
        item.revision === r.restoreRevision &&
          plan.hud &&
          digest(JSON.stringify(plan.hud.draft)) === r.applied &&
          ferry.status(r.project, plan).build === r.target.build,
        'The draft or game has changed. Later edits were kept.',
        409,
      );
      draft = JSON.parse(readFile(backup, layoutLimit));
    } else {
      draft = checkDraft(r, item);
      writeAtomic(backup, JSON.stringify(plan.hud?.draft ?? ferry.status(r.project, plan).hud));
    }
    control.signal.throwIfAborted();
    const saved = store.save(r.project, item.revision, { ...plan, hud: { ...plan.hud, draft } });
    if (!undo) r.applied = digest(JSON.stringify(saved.plan.hud.draft));
    Object.assign(r, {
      saveFrom: item.revision,
      lastRevision: saved.revision,
      status: undo ? 'restored' : 'drafted',
      error: undefined,
    });
    control.emit(r.status, undo ? 'UI draft restored' : 'UI draft updated. Play is unchanged.');
  }
  async function execute(r, control, undo = false) {
    if (r.proposal) return updateProject(store, ferry, r, control, undo);
    if (r.edits) return updateDraft(r, control, undo);
    r.status = undo ? 'restoring' : 'checking';
    control.emit('verify', undo ? '檢查復原基準及原畫面' : '驗證工作副本、鏡頭與兩條通道');
    const result = await executeChange({ store, ferry, record: r, undo, ...control });
    Object.assign(r, result, { status: undo ? 'restored' : 'applied', error: undefined });
    control.emit(r.status, undo ? '已還原並重拍' : '已套用並重拍，等待人手驗收');
  }
  function start(project, body, selected = agent, revoked, gameCode) {
    available(project, body?.thread ?? project);
    requireThat(
      body?.agent === 'local' || body?.agent === selected.id,
      'Connect the selected provider first.',
      403,
    );
    const {
      record: r,
      input,
      files,
      initial,
    } = parseRequest(
      store,
      ferry,
      project,
      body,
      (key) => read(project, key),
      body.agent === 'local' ? undefined : selected.models?.(),
    );
    const path = jobDir(project, r.id);
    requireThat(!existsSync(path), 'This request already exists. Check history before retrying.', 409);
    requireThat(!body.gameScope || gameCode, 'Enable game editing in this private chat first.', 403);
    const coding = body.gameScope ? gameCode.begin(r, body.gameScope, input) : undefined;
    directory(path);
    files.forEach((f, index) =>
      writeFileSync(join(path, 'attachment-' + index), f.bytes, { flag: 'wx', mode: 0o600 }),
    );
    dispatch(r, async (control) => {
      control.emit('queued', coding ? 'Preparing approved game files' :
        r.agent === 'local' ? 'Preparing a local proposal' : '已收到選定內容，啟動唯讀會話');
      const proposing = r.target?.kind === 'hud' && r.target.view === 'draft';
      if (files.length) control.emit('attachments', 'Prepared selected files');
      if (r.agent === 'claude' && !coding) control.nativeClaude = claudeSession(store, r, body.persistClaude === true);
      const response = r.agent === 'local' ? localPlan(input) : await selected.run(coding?.input ?? input, control);
      control.signal.throwIfAborted();
      if (coding) {
        control.emit('review', 'Checking the game changes');
        coding.finish(response, control);
        if (r.status === 'waiting') r.planHash = planDigest(r);
        return control.emit(r.status, r.status === 'waiting' ? 'Review the game diff' :
          r.status === 'implemented' ? 'Game files updated' : 'No game files changed');
      }
      control.emit('review', 'Checking the response');
      const reply = (r.context.project ? projectAnswer : proposing ? hudAnswer : answerSchema).parse(
        response,
      );
      control.signal.throwIfAborted();
      r.reply = reply.reply;
      r.checks = reply.checks;
      const policy = projectPolicy(r.mode, r.context.project?.access);
      if (policy === 'read') {
        r.status = 'answered';
        if (!['answer', 'clarify'].includes(reply.decision))
          r.reply +=
            '\n\n' +
            (/[\p{Script=Han}]/u.test(r.prompt)
              ? '只讀模式未有修改企劃。需要更改時，請在企劃權限選擇「編輯企劃」。'
              : 'Read-only access left the project unchanged. Choose Edit project to propose changes.');
        return control.emit('answered', 'Read-only reply');
      }
      if (reply.decision === 'project') {
        requireThat(r.context.project && reply.operations, 'Choose a project action first.', 409);
        requireThat(!r.context.project.assessment, 'A design check is read-only.', 409);
        control.emit('plan', 'Checking linked project changes');
        prepareProject(store, ferry, r, reply.operations, initial, control.currentRevision());
        const destructive = reply.operations.some((op) => op.tool === 'remove');
        if (policy === 'apply' && !destructive && !r.proposal.conflicts) return execute(r, control);
        r.status = 'waiting';
        r.planHash = planDigest(r);
        return control.emit(
          'waiting',
          destructive ? 'Removal needs approval' : 'Review the linked project changes',
        );
      }
      if (reply.decision === 'draft') {
        requireThat(proposing && reply.edits, 'Choose a UI draft first.', 409);
        r.edits = reply.edits;
        const item = store.get(project);
        const draft = checkDraft(r, item);
        if (
          JSON.stringify(item.plan.hud?.draft ?? ferry.status(project, item.plan).hud) ===
          JSON.stringify(draft)
        ) {
          r.edits = undefined;
          r.status = 'answered';
          return control.emit('answered', 'Draft already matches this proposal.');
        }
        if (r.mode === 'Auto') return execute(r, control);
        r.status = 'waiting';
        r.planHash = planDigest(r);
        return control.emit('waiting', 'Review the UI draft before applying.');
      }
      if (reply.decision !== 'move') {
        r.status = 'answered';
        return control.emit('answered', reply.decision === 'clarify' ? '需要釐清' : '回覆完成 · 沒有改檔');
      }
      requireThat(
        r.base && reply.nextX !== null,
        '唯讀會話不能套用修改。請先選中實機批註，並明確允許修改。',
        403,
      );
      r.x = Math.round(reply.nextX * 1000) / 1000;
      requireThat(r.x > r.context.editScope.currentX, '木箱必須向右移動才符合本次操作。');
      requireThat(
        store.get(project).revision === r.revision && ferry.base(project).build === r.base,
        '專案或關卡已變更，請重新核對。',
        409,
      );
      if (r.mode === 'Plan') {
        r.status = 'waiting';
        r.planHash = planDigest(r);
        return control.emit('waiting', '等待你批准此版本，遊戲檔案未變更');
      }
      await execute(r, control);
    }, revoked);
    return r;
  }
  async function artwork(project, requestId, input, signal, provider = agent) {
    signal.throwIfAborted();
    requireThat(!active.get(project)?.has(artworkSlot), '請先等候進行中的操作完成。', 409);
    requireThat(
      provider.artwork && provider.available(),
      provider === agent ? '未有可用的 Codex 圖像會話。' : 'This provider is unavailable.',
      409,
    );
    // A transport retry, including one after the service restarts, cannot
    // spend allowance twice. A failed turn still consumes this request ID.
    const dir = directory(join(store.controls(project), 'character-art'));
    try {
      writeFileSync(join(dir, id.parse(requestId) + '.request'), String(Date.now()), {
        flag: 'wx',
        mode: 0o600,
      });
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      throw new StudioError('這次生成已送出，沒有再次使用額度。', 409);
    }
    const slot = reserve(project, artworkSlot, requestId);
    try {
      const combined = AbortSignal.any([slot.run.controller.signal, signal]);
      const bytes = await provider.artwork(input, combined);
      combined.throwIfAborted();
      return bytes;
    } finally {
      slot.release();
    }
  }
  function control(project, key, action, body, revoked, gameCode) {
    if (action === 'cancel') {
      const current = active.get(project)?.get(threadOf(read(project, key)));
      requireThat(current?.id === key, '工作已結束或由另一個服務執行。', 409);
      current.controller.abort();
      return { ok: true };
    }
    const r = locked(store.folder(project), () => {
      const record = read(project, key);
      available(project, threadOf(record));
      requireThat(
        record.status !== 'archived',
        'Earlier chat messages are read-only. Start a new request.',
        403,
      );
      if (record.code) {
        requireThat(gameCode && (action === 'restore' ? record.status === 'implemented' :
          record.status === 'waiting' && ['Plan','Ask'].includes(record.mode) &&
          record.planHash === body.planHash && planDigest(record) === body.planHash),
          'Review the game diff', 409);
        gameCode.decide(record, action, body);
        event(record, record.status, action === 'restore' ? 'Game files restored' :
          action === 'approve' ? 'Game files updated' : 'No game files changed');
        return record;
      }
      if (action === 'restore') {
        requireThat(
          record.status === (record.proposal ? 'updated' : record.edits ? 'drafted' : 'applied') &&
            !!record.applied &&
            body.applied === record.applied,
          '只能還原已套用且版本一致的修改。',
          409,
        );
        requireThat(store.get(project).revision === body.revision, '企劃已更新。請重新開啟。', 409);
        record.restoreRevision = body.revision;
        record.status = 'restoring';
      } else {
        const policy = projectPolicy(
          record.mode,
          record.proposal ? record.context.project?.access : undefined,
        );
        requireThat(
          (policy === 'review' ||
            (policy === 'apply' && (record.proposal?.conflicts?.length ||
              record.proposal?.ops.some((op) => op.tool === 'remove')))) &&
            record.status === 'waiting' &&
            body.planHash === record.planHash &&
            planDigest(record) === body.planHash,
          '請重新檢查正確版本的計劃。',
          409,
        );
        if (action === 'decline') {
          record.status = 'declined';
          event(record, 'declined', '已取消計劃，遊戲檔案未變更');
          return record;
        }
        requireThat(
          action === 'approve' &&
            record.revision === body.revision &&
            store.get(project).revision === record.revision &&
            digest(JSON.stringify(store.get(project).plan)) === record.planContent &&
            (record.proposal
              ? true
              : record.edits
                ? ferry.status(project).build === record.target.build
                : record.engine === engineRevision && ferry.base(project).build === record.base),
          '計劃對應的圖片、企劃或遊戲版本已變更。請重新制定計劃。',
          409,
        );
        record.context?.files?.forEach((_, index) => attachment(project, key, index, record));
        record.status = 'checking';
      }
      record.owner = owner;
      remember(record);
      return record;
    });
    if (!r.code && action !== 'decline') dispatch(r, (c) => execute(r, c, action === 'restore'), revoked);
    return r;
  }

  function watch(project, res) {
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    const push = (r) => {
      if (!res.destroyed) res.write(JSON.stringify(r) + '\n');
    };
    push.close = () => res.end();
    const list = listeners.get(project) ?? new Set();
    list.add(push);
    listeners.set(project, list);
    res.write('\n');
    for (const r of projectJobs(project)) push(r);
    const pulse = setInterval(() => {
      if (!res.destroyed) res.write('\n');
    }, 15000);
    pulse.unref();
    res.once('close', () => {
      clearInterval(pulse);
      list.delete(push);
      if (!list.size && listeners.get(project) === list) listeners.delete(project);
    });
  }
  return {
    agent,
    readTurn,
    artwork,
    attachment,
    start,
    control,
    watch,
    closeProject(project) {
      sessions.delete(project);
      for (const push of listeners.get(project) ?? []) push.close();
      listeners.delete(project);
      // A locked or unavailable session cache must not make an already
      // completed project deletion appear to have failed.
      try {
        forgetClaudeSessions(store, project);
      } catch {}
    },
    projectJobs,
    history,
    preview(project, key, revision, hash) {
      const job = read(project, key);
      requireThat(
        job.status === 'waiting' &&
          job.proposal?.playable &&
          job.revision === revision &&
          job.planHash === hash &&
          planDigest(job) === hash,
        'This proposal is no longer current.',
        409,
      );
      return replayProposal(store, ferry, job).plan;
    },
    active,
    dispose() {
      for (const entries of active.values()) for (const run of entries.values()) run.controller.abort();
    },
  };
}
