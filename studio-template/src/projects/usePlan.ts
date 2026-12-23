import { retainLinks } from '../../projects/design.mjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, backup, message, projectPath, type Plan, type Project, type Change } from './api';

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
            const next = await api<Pick<Project, 'revision' | 'updated'>>(projectPath(id), {
              revision,
              plan,
            });
            saved.current = plan;
            setAck(plan);
            latest.current = { ...latest.current, ...next };
            render(latest.current);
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
