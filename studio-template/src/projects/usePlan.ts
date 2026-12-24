import { retainLinks } from '../../projects/design.mjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, backup, message, projectPath, type Plan, type Project, type Change } from './api';

type FileChoice = { ticket: string; choice: 'studio' | 'file' };
type MarkdownStatus = {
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
  const [project, render] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ack, setAck] = useState(initial.plan);
  const latest = useRef(initial),
    saved = useRef(initial.plan);
  const past = useRef<Plan[]>([]),
    future = useRef<Plan[]>([]);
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
    if (!key || key !== group.current.key || Date.now() - group.current.time > 1000) {
      past.current = [...past.current.slice(-59), current.plan];
    }
    group.current = { key, time: Date.now() };
    future.current = [];
    show({ ...current, plan: next });
  }, []);
  function step(back: boolean) {
    const from = back ? past : future,
      to = back ? future : past;
    const plan = from.current.pop();
    if (!plan) return;
    setError('');
    to.current.push(latest.current.plan);
    group.current.key = '';
    show({ ...latest.current, plan });
  }
  const flush = useCallback(async () => {
    if (!pending.current && saved.current !== latest.current.plan) {
      setBusy(true);
      pending.current = (async () => {
        try {
          while (saved.current !== latest.current.plan) {
            const { id, revision, plan } = latest.current;
            const { markdownWarning, ...next } = await api<
              Pick<Project, 'revision' | 'updated'> & { markdownWarning?: string }
            >(projectPath(id), {
              revision,
              plan,
            });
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
      if (item) {
        // Bring a safe file import into the same Undo history as a manual edit.
        past.current = [...past.current.slice(-59), before.plan];
        future.current = [];
        group.current.key = '';
        saved.current = item.plan;
        setAck(item.plan);
        show(item);
      }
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
  const exportDraft = () => backup(latest.current);
  return {
    project,
    latest,
    dirty,
    files,
    fileError,
    checking,
    syncFiles,
    error,
    flush,
    change,
    replace,
    step,
    exportDraft,
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
  };
}
