import { useEffect, useMemo, useRef, useState } from 'react';
import { api, isGuest, message, projectPath, uid } from './api';
import type { Job } from './Chat';
import { chatLabel } from '../../projects/chat-label.mjs';

type Page = {
  id: string;
  title: string;
  category: string;
  earlier: boolean;
  newer: boolean;
  jobs: Job[];
};

const empty = (id: string): Page => ({ id, title: '', category: '', earlier: false, newer: false, jobs: [] });
const belongs = (job: Job, id: string) => (job.thread ?? job.project) === id;
export const ongoing = (r: Job) => ['thinking', 'checking', 'applying', 'restoring'].includes(r.status);
const merge = (old: Job[], updates: Job[]) => {
  const byId = new Map(old.map((job) => [job.id, job]));
  for (const job of updates) if ((byId.get(job.id)?.updated ?? 0) <= job.updated) byId.set(job.id, job);
  return [...byId.values()].sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
};

export function useChatHistory(project: string, team?: string) {
  const base = projectPath(project) + '/agent/history';
  const key = 'studio:chat:' + project;
  const [saved] = useState(() => {
    if (team && isGuest) return team;
    try {
      const value = localStorage.getItem(key);
      return value && /^[a-f0-9-]{36}$/.test(value) ? value : '';
    } catch {
      return '';
    }
  });
  const [page, set] = useState(() => empty(saved || project));
  const [show, display] = useState(false);
  const [loading, wait] = useState(false);
  const [error, fail] = useState('');
  const [activity, markActivity] = useState('');
  const [running, track] = useState(new Map<string, Job>());
  const [jump, scroll] = useState<{ id?: string; before?: string }>();
  const first = useRef(true);
  const sequence = useRef(0);
  const draft = useRef('');
  const opening = useRef<{ thread: string; updates: Map<string, Job> } | undefined>(undefined);
  const progress = useRef(new Map<string, string>());
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  useEffect(() => {
    if (!page.jobs.length || isGuest || team === page.id) return;
    if (draft.current === page.id) draft.current = '';
    try {
      localStorage.setItem(key, page.id);
    } catch {}
  }, [key, page.id, page.jobs.length, team]);

  // The live stream is project-wide. Only turns in the open chat can
  // enter the displayed log. An older search result stays on its page.
  function observe(records: Job[], snapshot = false) {
    // An event can finish a background turn after the server has prepared a
    // history page but before that page reaches the browser. Merge those
    // events into the page being opened as well as the current conversation.
    const target = opening.current;
    let changed: Job | undefined;
    if (snapshot) progress.current.clear();
    for (const job of records) {
      if (target && belongs(job, target.thread)) target.updates.set(job.id, job);
      if (progress.current.get(job.id) !== job.status) changed = job;
      if (ongoing(job)) progress.current.set(job.id, job.status);
      else progress.current.delete(job.id);
    }
    track((old) => {
      const next = snapshot ? new Map<string, Job>() : new Map(old);
      for (const job of records) {
        const thread = job.thread ?? job.project;
        const prior = next.get(thread);
        if (ongoing(job)) next.set(thread, job);
        else if (prior?.id === job.id) next.delete(thread);
      }
      return next;
    });
    // Refresh the visible catalogue on turn/status changes, including a
    // different running thread. Typing and switching threads are local.
    if (changed) markActivity(changed.id + ':' + changed.status);
    set((old) => {
      const incoming = records.filter(
        (job) => belongs(job, old.id) && (!old.newer || old.jobs.some((item) => item.id === job.id)),
      );
      return incoming.length ? { ...old, jobs: merge(old.jobs, incoming) } : old;
    });
  }
  async function load(id: string, hit?: string, before?: string) {
    first.current = false;
    const seq = ++sequence.current;
    const pending = { thread: id, updates: new Map<string, Job>() };
    opening.current = pending;
    wait(true);
    fail('');
    try {
      const cursor = before ? '/before/' + before : hit ? '/at/' + hit : '';
      const result = await api<Page>(base + '/' + id + cursor);
      if (seq !== sequence.current || result.id !== id) return false;
      const updates = [...pending.updates.values()].filter(
        (job) => (!result.newer && !before) || result.jobs.some((row) => row.id === job.id),
      );
      if (updates.length) result.jobs = merge(result.jobs, updates);
      set((old) => {
        if (before && old.id === id)
          return { ...old, earlier: result.earlier, jobs: merge(result.jobs, old.jobs) };
        if (!hit && id === old.id && !old.newer) return { ...result, jobs: merge(result.jobs, old.jobs) };
        return result;
      });
      scroll({ id: hit, before });
      return true;
    } catch (e) {
      if (seq === sequence.current) fail(message(e));
      return false;
    } finally {
      if (seq === sequence.current) {
        opening.current = undefined;
        wait(false);
      }
    }
  }
  function connect(recent: Job[]) {
    observe(recent, true);
    if (!first.current) return;
    first.current = false;
    // A guest posting first must not switch a host's private draft to a shared thread.
    const latest = team && !isGuest ? recent.filter((job) => job.thread !== team).at(-1) : recent.at(-1);
    if (latest || saved) void load(saved || latest?.thread || project);
  }
  // The POST and the event stream race. Make the sent message visible
  // immediately, but never restart a turn already completed by the stream.
  function sent(job: Job) {
    draft.current = '';
    set((old) =>
      belongs(job, old.id) && !old.jobs.some((j) => j.id === job.id)
        ? { ...old, jobs: merge(old.jobs, [job]) }
        : old,
    );
  }
  function start() {
    first.current = false;
    sequence.current++;
    opening.current = undefined;
    wait(false);
    fail('');
    // Reuse an unsent chat in this tab, so reopening it recovers its local draft.
    if (!page.jobs.length) draft.current = page.id;
    draft.current ||= uid();
    set(empty(draft.current));
    scroll({});
  }
  function edit(id: string, title: string, category: string) {
    set((prev) => (prev.id === id ? { ...prev, title, category } : prev));
  }
  // The open sidebar can contain many rows. Its contents are independent
  // of the current draft, cursor, attachments and project editor.
  return useMemo(
    () => ({
      ...page,
      base,
      title: page.title || (page.jobs.length ? chatLabel(page.jobs[0].prompt) : ''),
      show,
      display,
      error,
      fail,
      loading,
      jump,
      activity,
      running,
      sent,
      start,
      edit,
      load,
      connect,
      observe,
    }),
    [page, base, show, error, loading, jump, activity, running, team, saved],
  );
}
