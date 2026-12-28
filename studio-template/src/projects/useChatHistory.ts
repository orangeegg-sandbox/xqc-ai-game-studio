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
  const [jump, scroll] = useState<{ id?: string; before?: string }>();
  const first = useRef(true);
  const sequence = useRef(0);
  const draft = useRef('');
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
  function observe(records: Job[]) {
    // Refresh the visible catalogue on turn/status changes, including a
    // different running thread. Typing and switching threads are local.
    const recent = records.at(-1);
    if (recent) markActivity(recent.id + ':' + recent.status);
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
    wait(true);
    fail('');
    try {
      const cursor = before ? '/before/' + before : hit ? '/at/' + hit : '';
      const result = await api<Page>(base + '/' + id + cursor);
      if (seq !== sequence.current || result.id !== id) return false;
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
      if (seq === sequence.current) wait(false);
    }
  }
  function connect(recent: Job[]) {
    observe(recent);
    if (!first.current) return;
    first.current = false;
    // A guest posting first must not switch a host's private draft to a shared thread.
    const latest = team && !isGuest ? recent.filter((job) => job.thread !== team).at(-1) : recent.at(-1);
    if (latest || saved) void load(saved || latest?.thread || project);
  }
  function start() {
    first.current = false;
    sequence.current++;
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
      start,
      edit,
      load,
      connect,
      observe,
    }),
    [page, base, show, error, loading, jump, activity, team, saved],
  );
}
