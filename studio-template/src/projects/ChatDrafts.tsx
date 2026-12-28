import { useEffect, useRef, useState } from 'react';
import { FilePenLine, Paperclip, Trash2 } from 'lucide-react';
import { useText } from '../language';
import { uid } from './api';
import { Dialog } from './ui';
import {
  discardDrafts,
  draftList,
  onDiscard,
  persistDraft,
  readDraft,
  type Draft,
  type DraftInfo,
} from './deviceDrafts';
import { ChatFiles, type Upload } from './ChatFiles';
import { CopyText } from './Markdown';
import './drafts.css';

const unavailable = 'Draft storage unavailable. Keep a copy before closing.';
const noFiles: Upload[] = [];
export function useChatDraft(
  project: string,
  thread: string,
  context: string,
  privacy: string,
  persist: boolean,
  open: boolean,
) {
  const ui = useText();
  const key = (persist ? 'local:' : 'session:') + JSON.stringify([project, thread, context]);
  const cached = useRef(new Map<string, Draft | undefined>());
  const [problem, warn] = useState<Parameters<typeof ui>[0] | ''>('');
  const [recovered, mark] = useState('');
  const [cleared, reset] = useState(0);
  const [, render] = useState(0);
  const [browsing, browse] = useState(false);
  const current = cached.current.get(key);
  const value = current?.privacy === privacy ? current : undefined;
  const pending = persist && open && !cached.current.has(key);
  const refresh = () => render((n) => n + 1);
  // Don't keep decoded uploads for every visited thread resident in memory.
  // A request that failed to save must remain available in this tab.
  const saved = useRef(new Set<string>());
  const visibleKey = useRef(key);
  visibleKey.current = key;
  useEffect(() => {
    for (const k of saved.current)
      if (k !== key) {
        cached.current.delete(k);
        saved.current.delete(k);
      }
  }, [key]);
  useEffect(() => {
    if (!pending) return;
    let active = true;
    readDraft(key).then(
      (row) => {
        if (!active || cached.current.has(key)) return;
        cached.current.set(
          key,
          row?.project === project && row.thread === thread && row.privacy === privacy ? row : undefined,
        );
        saved.current.add(key);
        if (row?.privacy === privacy) mark(key);
        refresh();
      },
      () => {
        if (!active) return;
        cached.current.set(key, undefined);
        warn(unavailable);
        refresh();
      },
    );
    return () => {
      active = false;
    };
  }, [key, pending, privacy, project, thread]);
  useEffect(
    () =>
      onDiscard((event) => {
        if (event.project !== project) return;
        for (const [k, row] of cached.current) {
          if (event.key && (event.key !== k || row?.version !== event.version)) continue;
          if (!k.startsWith('local:')) continue;
          cached.current.set(k, undefined);
          if (k === key) {
            mark('');
            warn('');
            reset((n) => n + 1);
          }
        }
        refresh();
      }),
    [key, project],
  );

  function change(patch: { text?: string; files?: Upload[] }) {
    const item = cached.current.get(key);
    const previous = item?.privacy === privacy ? item : undefined;
    const files = patch.files ?? previous?.files ?? noFiles;
    const text = patch.text ?? previous?.text ?? '';
    if (text === previous?.text && files === previous.files) return;
    const next = {
      key,
      project,
      thread,
      privacy,
      text,
      files,
      count: files.length,
      version: uid(),
      updated: Date.now(),
    };
    cached.current.set(key, text || files.length ? next : undefined);
    mark('');
    refresh();
    if (!persist) return;
    saved.current.delete(key);
    // An unsent conversation has no server-side history to reopen yet.
    if (!previous)
      try {
        localStorage.setItem('studio:chat:' + project, thread);
      } catch {}
    void persistDraft(next, previous).then(
      (forked) => {
        if (cached.current.get(key)?.version === next.version || !cached.current.get(key)) {
          if (visibleKey.current !== key) cached.current.delete(key);
          else saved.current.add(key);
        }
        if (forked) warn('Another window edited this draft. Both copies are in Local drafts.');
      },
      () => warn(unavailable),
    );
  }
  function restore(draft: Draft) {
    if (!persist || pending || value || draft.privacy !== privacy) return;
    change({ text: draft.text, files: draft.files });
    reset((n) => n + 1);
    browse(false);
  }
  return {
    pending,
    cleared,
    text: value?.text ?? '',
    files: value?.files ?? noFiles,
    change,
    browse,
    browsing,
    note: persist && (problem || (value && recovered === key)) && (
      <div className="sf-line dr-note" role="status">
        <button className="chat-link" type="button" onClick={() => browse(true)}>
          <FilePenLine />
          {ui(problem || 'Draft restored on this device')}
        </button>
        <button
          className="ic push"
          type="button"
          aria-label={ui('Dismiss')}
          onClick={() => {
            mark('');
            warn('');
          }}
        >
          ×
        </button>
      </div>
    ),
    dialog: browsing && persist && (
      <DraftManager
        project={project}
        current={key}
        privacy={privacy}
        useDraft={!pending && !value ? restore : undefined}
        close={() => browse(false)}
      />
    ),
  };
}

export function DraftManager({
  project,
  current,
  privacy,
  useDraft,
  close,
}: {
  project: string;
  current?: string;
  privacy?: string;
  useDraft?: (data: Draft) => void;
  close: () => void;
}) {
  const ui = useText();
  const [rows, show] = useState<DraftInfo[]>();
  const [problem, fail] = useState('');
  const [busy, wait] = useState(false);
  const [confirm, ask] = useState<DraftInfo | 'all'>();
  const [preview, inspect] = useState<Draft>();
  useEffect(() => {
    let active = true;
    const load = () =>
      void draftList(project).then(
        (list) => {
          if (active) show(list);
        },
        () => {
          if (active) fail(ui(unavailable));
        },
      );
    load();
    const stop = onDiscard((e) => {
      if (e.project === project) {
        inspect(undefined);
        load();
      }
    });
    return () => {
      active = false;
      stop();
    };
  }, [project]);
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    fail('');
    wait(true);
    try {
      await fn();
    } catch {
      fail(ui(unavailable));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog title={ui('Local drafts')} close={close}>
      <div className="sf-stack dr-list">
        <small>
          {ui(
            'Private text and attachments for this project stay in this browser profile. Shared conversations and standalone briefs are excluded.',
          )}
        </small>
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        {rows?.length === 0 && <p role="status">{ui('No local drafts')}</p>}
        {confirm ? (
          <div className="sf-stack dr-entry">
            <strong>
              {ui(
                confirm === 'all'
                  ? 'Clear all drafts for this project on this device?'
                  : 'Delete this draft and its attachments?',
              )}
            </strong>
            <small>{ui('Sent messages and project files stay unchanged.')}</small>
            <div className="sf-line">
              <button className="sf-btn" disabled={busy} onClick={() => ask(undefined)}>
                {ui('Cancel')}
              </button>
              <button
                className="sf-btn push"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await discardDrafts(project, confirm === 'all' ? undefined : confirm);
                    ask(undefined);
                  })
                }
              >
                {ui(confirm === 'all' ? 'Confirm clear drafts' : 'Confirm deletion')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {!!rows?.length && (
              <div className="sf-line wrap">
                <small>{ui('Open an empty private message to reuse a draft.')}</small>
                <button className="sf-btn push" disabled={busy} onClick={() => ask('all')}>
                  {ui('Clear drafts')}
                </button>
              </div>
            )}
            {rows?.map((d) => (
              <article key={d.key} className="dr-entry sf-stack">
                <div className="sf-line">
                  <small>{new Date(d.updated).toLocaleString()}</small>
                  {!!d.count && (
                    <small className="sf-line">
                      <Paperclip />
                      {d.count}
                    </small>
                  )}
                  {d.key === current && <small className="good">{ui('Current draft')}</small>}
                  <button
                    className="ic push"
                    disabled={busy}
                    title={ui('Delete draft')}
                    aria-label={ui('Delete draft')}
                    onClick={() => ask(d)}
                  >
                    <Trash2 />
                  </button>
                </div>
                <p>
                  {preview?.version === d.version
                    ? d.text || ui('Attachments only')
                    : (d.text.slice(0, 280) || ui('Attachments only')) + (d.text.length > 280 ? '…' : '')}
                </p>
                {preview?.version === d.version && !!d.count && <ChatFiles items={preview.files} />}
                <div className="sf-line wrap">
                  {!!d.text && <CopyText text={d.text} label={ui('Copy draft text')} />}
                  {(!!d.count || d.text.length > 280) && (
                    <button
                      type="button"
                      className="chat-link"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          if (preview?.version === d.version) return inspect(undefined);
                          const data = await readDraft(d.key);
                          if (!data || data.version !== d.version || data.project !== project)
                            return fail(ui('Draft changed. Reopen Local drafts.'));
                          inspect(data);
                        })
                      }
                    >
                      {ui(preview?.version === d.version ? 'Hide preview' : 'Preview draft')}
                    </button>
                  )}
                  {d.privacy === privacy && useDraft && d.key !== current && (
                    <button
                      className="sf-btn"
                      disabled={busy}
                      onClick={() =>
                        void act(async () => {
                          const data = await readDraft(d.key);
                          if (
                            !data ||
                            data.version !== d.version ||
                            data.project !== project ||
                            data.privacy !== privacy
                          )
                            return fail(ui('Draft changed. Reopen Local drafts.'));
                          useDraft(data);
                        })
                      }
                    >
                      {ui('Copy into this message')}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </>
        )}
      </div>
    </Dialog>
  );
}
