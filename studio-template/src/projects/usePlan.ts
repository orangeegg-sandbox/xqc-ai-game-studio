import { retainLinks } from '../../projects/design.mjs';
import { mergePlans } from '../../projects/shared-plan.mjs';
import { textNow } from '../language';
import { useSharing } from './Sharing';
import { saveOnClose } from './desktopBridge';
import { finishDrafts } from './deviceDrafts';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  backup,
  isGuest,
  message,
  projectPath,
  SharedConflict,
  type Plan,
  type Project,
  type Change,
} from './api';

type StateChange = { before: Plan; after: Plan };
type Review = ReturnType<typeof mergePlans> & { incoming: Project; draft: Plan };
type FileChoice = { ticket: string; choice: 'studio' | 'file' };
type MarkdownStatus = {
  pending?: boolean;
  directory: string;
  modified?: Record<string, number>;
  pages: number;
  imported: string[];
  conflicts: {
    path: string;
    ticket: string;
    reason: string;
    canUse: boolean;
    canRestore: boolean;
    file?: string;
    studio?: string;
  }[];
};

export function usePlan(initial: Project) {
  const { room, offline } = useSharing();
  const remote = room?.project === initial.id ? room.revision : undefined;
  const [project, render] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ack, setAck] = useState(initial.plan);
  const latest = useRef(initial),
    saved = useRef(initial.plan);
  const past = useRef<StateChange[]>([]),
    future = useRef<StateChange[]>([]);
  const [review, setReview] = useState<Review>();
  const conflict = useRef<Review | undefined>(undefined);
  const [undoWarning, warn] = useState(false);
  const group = useRef({ key: '', time: 0 });
  const pending = useRef<Promise<void> | null>(null);
  function show(value: Project) {
    latest.current = value;
    render(value);
  }
  function replace(value: Project) {
    past.current = [];
    future.current = [];
    group.current.key = '';
    conflict.current = undefined;
    setReview(undefined);
    saved.current = value.plan;
    setAck(value.plan);
    setError('');
    show(value);
  }
  const change: Change = useCallback((plan, key = '') => {
    const current = latest.current;
    if (plan === current.plan) return;
    let next: Plan;
    try {
      next = retainLinks(plan, current.plan);
    } catch (e) {
      setError(message(e));
      return;
    }
    setError('');
    if (conflict.current) {
      conflict.current = undefined;
      setReview(undefined);
    }
    const prior = past.current.at(-1);
    if (!prior || !key || key !== group.current.key || Date.now() - group.current.time > 1000)
      past.current = [...past.current.slice(-59), { before: current.plan, after: next }];
    else prior.after = next;
    warn(false);
    group.current = { key, time: Date.now() };
    future.current = [];
    show({ ...current, plan: next });
  }, []);
  function step(back: boolean) {
    if (conflict.current) return;
    const from = back ? past : future,
      to = back ? future : past;
    const record = from.current.pop();
    if (!record) return;
    const base = back ? record.after : record.before;
    const target = back ? record.before : record.after;
    const current = latest.current.plan;
    // In a shared project only undo the fields that belonged to this edit.
    // Refuse an undo if a teammate has replaced one of those fields.
    let plan = target;
    if (current !== base) {
      const result = mergePlans(base, target, current);
      if (!result.valid || result.conflicts.length) {
        warn(true);
        group.current.key = '';
        return;
      }
      plan = result.plan;
    }
    warn(false);
    setError('');
    to.current.push(back ? { before: plan, after: current } : { before: current, after: plan });
    group.current.key = '';
    show({ ...latest.current, plan });
  }
  function receive(incoming: Project, plan: Plan) {
    group.current.key = '';
    saved.current = incoming.plan;
    setAck(incoming.plan);
    setError('');
    show({ ...incoming, plan });
  }
  // Host-side actions commit against the displayed revision. Keep them in
  // normal Undo history without pushing an already-saved plan a second time.
  const acceptSaved = useCallback((before: Project, item: Project & {markdownWarning?: string}) => {
    if (before !== latest.current || item.id !== before.id || conflict.current) return false;
    past.current = [...past.current.slice(-59), { before: before.plan, after: item.plan }];
    future.current = [];
    receive(item, item.plan);
    setFileError(item.markdownWarning ?? '');
    return true;
  }, []);
  function resolveReview(choices: string[], discard = false) {
    const state = conflict.current;
    if (!state) return;
    const { draft, incoming } = state;
    if (latest.current.plan !== draft) {
      conflict.current = undefined;
      setReview(undefined);
      setError('');
      return;
    }
    const result = mergePlans(saved.current, draft, incoming.plan, choices);
    if (!result.valid && !discard) return false;
    conflict.current = undefined;
    setReview(undefined);
    // Undo a resolution back to the reviewed shared version. Old snapshots
    // of the rejected draft must not undo someone else's intervening save.
    const uncommitted = past.current.findIndex((step) => step.before === saved.current);
    past.current = uncommitted >= 0 ? past.current.slice(0, uncommitted) : [];
    future.current = [];
    const next = discard ? incoming.plan : result.plan;
    if (next !== incoming.plan) past.current.push({ before: incoming.plan, after: next });
    receive(incoming, next);
  }
  const flush = useCallback(async () => {
    if (conflict.current) throw Error(textNow('Review simultaneous changes before saving.'));
    if (!pending.current && saved.current !== latest.current.plan) {
      setBusy(true);
      pending.current = (async () => {
        try {
          let retries = 0;
          while (saved.current !== latest.current.plan) {
            const { id, revision, plan } = latest.current;
            type Reply = Pick<Project, 'revision' | 'updated'> & { markdownWarning?: string };
            let reply: Reply;
            try {
              reply = await api<Reply>(projectPath(id), { revision, plan });
            } catch (error) {
              if (!(error instanceof SharedConflict) || ++retries > 4) throw error;
              const incoming = await api<Project>(projectPath(id));
              const draft = latest.current.plan;
              const result = mergePlans(saved.current, draft, incoming.plan);
              if (result.conflicts.length || !result.valid) {
                conflict.current = { ...result, incoming, draft };
                setReview(conflict.current);
                throw Error(textNow('Review simultaneous changes before saving.'));
              }
              receive(incoming, result.plan);
              continue;
            }
            const { markdownWarning, ...next } = reply;
            saved.current = plan;
            setAck(plan);
            latest.current = { ...latest.current, ...next };
            render(latest.current);
            if (markdownWarning) setFileError(markdownWarning);
            setError('');
          }
        } catch (e) {
          setError(message(e));
          throw e;
        } finally {
          pending.current = null;
          setBusy(false);
        }
      })();
    }
    await pending.current;
    return latest.current;
  }, []);
  const dirty = busy || ack !== project.plan;
  useEffect(() => {
    if (!remote || latest.current.revision === remote || pending.current || dirty || offline) return;
    const before = latest.current;
    let stopped = false;
    let timer = 0;
    const refresh = async () => {
      try {
        const incoming = await api<Project>(projectPath(before.id));
        if (
          !stopped &&
          latest.current === before &&
          !pending.current &&
          incoming.revision !== before.revision
        )
          receive(incoming, incoming.plan);
      } catch (e) {
        if (!stopped && latest.current === before) {
          setError(message(e));
          timer = window.setTimeout(refresh, 2500);
        }
      }
    };
    void refresh();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [remote, dirty, offline]);
  const syncing = useRef(false);
  const [files, setFiles] = useState<MarkdownStatus>();
  const [fileError, setFileError] = useState('');
  const [checking, setChecking] = useState(false);
  const syncFiles = useCallback(async (resolve?: FileChoice, automatic = false) => {
    if (syncing.current || pending.current || saved.current !== latest.current.plan) return;
    syncing.current = true;
    const before = latest.current;
    if (!automatic) setChecking(true);
    try {
      const {
        item,
        busy: deferred,
        ...status
      } = await api<MarkdownStatus & { item?: Project & { markdownWarning?: string }; busy?: boolean }>(
        projectPath(before.id) + '/markdown',
        { revision: before.revision, resolve, automatic },
      );
      if (deferred || before !== latest.current) return;
      if (item) acceptSaved(before, item);
      setFiles((prior) => {
        if (automatic && !status.imported.length && prior?.imported.length) status.imported = prior.imported;
        return JSON.stringify(prior) === JSON.stringify(status) ? prior : status;
      });
      setFileError(item?.markdownWarning ?? '');
    } catch (e) {
      if (before === latest.current) setFileError(message(e));
    } finally {
      syncing.current = false;
      if (!automatic) setChecking(false);
    }
  }, []);
  useEffect(() => {
    if (isGuest) return;
    const check = () => {
      if (!document.hidden) void syncFiles(undefined, true);
    };
    const first = window.setTimeout(check, 180);
    const poll = window.setInterval(check, 5000);
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(poll);
      window.removeEventListener('focus', check);
    };
  }, [syncFiles]);
  useEffect(() => {
    if (!dirty) return;
    const submit = () => {
      if (!error) void flush().catch(() => {});
    };
    const timer = setTimeout(submit, 300);
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const hide = () => {
      if (document.hidden) submit();
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [dirty, project.plan, error, flush]);
  useEffect(() => saveOnClose(async () => {
    if (conflict.current || error) return false;
    await Promise.all([flush(), finishDrafts()]);
    return saved.current === latest.current.plan && !conflict.current;
  }), [flush, error]);
  const exportDraft = () => backup(latest.current);
  return {
    project,
    latest,
    dirty,
    review,
    resolveReview,
    undoWarning,
    clearWarning: () => warn(false),
    files,
    fileError,
    checking,
    syncFiles,
    error,
    flush,
    change,
    acceptSaved,
    replace,
    step,
    exportDraft,
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
  };
}
