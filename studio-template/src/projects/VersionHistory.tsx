import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, History, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { versionChanges, restoredPlan } from '../../projects/version-diff.mjs';
import { useLanguage, type Label } from '../language';
import type { Workspace } from './workspace';
import { api, message, projectPath, type Plan, type Project } from './api';
import { Dialog } from './ui';
import './versions.css';

type Version = {
  id: string;
  label: string;
  digest: string;
  created: number;
  revision: string;
  automatic: boolean;
};
type Result = { versions: Version[]; item?: Project };
type Row = { key: string; group: string; id?: string; kind: string; before?: unknown; after?: unknown };
type Review = { action: 'restore' | 'delete'; row: Version; keys: string[] | null; revision: string };
const fields: Record<string, Label> = {
  name: 'Game name',
  pitch: 'One-line pitch',
  audience: 'Target audience',
  question: 'What should the first playtest verify?',
  platform: 'Platform',
  budget: 'Schedule and budget',
  scope: 'Out of scope',
  core: 'Core loop',
  boards: 'Canvas',
  sections: 'Game Bible',
  documents: 'Documents',
  tasks: 'Tasks',
  reviews: 'Visual Review',
  assets: 'Assets',
  scenes: 'Scenes',
  sounds: 'Sounds',
  hud: 'Game UI',
  sprites: 'Character sprites',
  timings: 'Animations',
  tags: 'Tags',
  tagged: 'Tags',
  intelligence: 'Project Intelligence',
  artDirection: 'Art direction',
  delivery: 'Engine files',
  rules: 'Rules',
  connectors: 'Plugins',
  creative: 'Animations',
};
const kinds: Record<string, Label> = { add: 'Add', remove: 'Remove', edit: 'Edit', order: 'Record order' };
function describe(row: Row) {
  const value = row.before ?? row.after;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const { title, name, when, label } = value as Record<string, string>;
    return title || name || when || label || '';
  }
  return '';
}
function Detail({ row, side }: { row: Row; side: 'before' | 'after' }) {
  const value = row[side];
  if (value === undefined) return <pre>—</pre>;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value).filter(([k, v]) => {
      if (k === 'id') return false;
      const other = row[side === 'before' ? 'after' : 'before'] as Record<string, unknown> | undefined;
      return JSON.stringify(other?.[k]) !== JSON.stringify(v);
    });
    return (
      <pre>
        {entries
          .map(([k, v]) => k + '\n' + (typeof v === 'string' ? v : JSON.stringify(v, null, 2)))
          .join('\n\n') || '—'}
      </pre>
    );
  }
  return <pre>{typeof value === 'string' ? value : JSON.stringify(value, null, 2)}</pre>;
}

export function VersionHistory({ w, close, back }: { w: Workspace; close: () => void; back: () => void }) {
  const { ui, language } = useLanguage();
  const endpoint = projectPath(w.id) + '/versions';
  const [list, setList] = useState<Version[]>([]);
  const [title, rename] = useState('');
  const [from, left] = useState(''),
    [to, right] = useState('');
  const [pair, loaded] = useState<{ from: string; to: string; old?: Plan; next: Plan }>();
  const [active, focus] = useState('');
  const [picked, choose] = useState(new Set<string>());
  const [query, filter] = useState('');
  const [busy, wait] = useState(true);
  const [review, confirm] = useState<Review>();
  const [error, fail] = useState(''),
    [status, report] = useState('');
  const [retry, request] = useState(0);
  const current = list.find((v) => v.id === to);
  const changed = () => {
    choose(new Set());
    focus('');
    filter('');
    confirm(undefined);
  };
  const label = (v: Version) =>
    (v.automatic ? ui('Before restore') + ' · ' : '') +
    v.label +
    ' · ' +
    new Date(v.created).toLocaleString(language === 'en' ? 'en-GB' : 'zh-HK', {
      dateStyle: 'short',
      timeStyle: 'medium',
    });

  useEffect(() => {
    let stop = false;
    wait(true);
    fail('');
    void w.editor
      .flush()
      .then(() => api<Result>(endpoint, { action: 'list' }))
      .then((result) => {
        if (stop) return;
        setList(result.versions);
        left('');
        right(result.versions[0]?.id ?? '');
      })
      .catch((e) => {
        if (!stop) fail(message(e));
      })
      .finally(() => {
        if (!stop) wait(false);
      });
    return () => {
      stop = true;
    };
  }, [endpoint, retry]);

  useEffect(() => {
    let stop = false;
    loaded(undefined);
    changed();
    if (!to) return;
    const read = (id: string) => api<{ plan: Plan }>(endpoint, { action: 'read', id });
    void Promise.all([from ? read(from) : undefined, read(to)])
      .then(([a, b]) => {
        if (!stop) loaded({ from, to, old: a?.plan, next: b.plan });
      })
      .catch((e) => {
        if (!stop) fail(message(e));
      });
    return () => {
      stop = true;
    };
  }, [endpoint, from, to, retry]);
  useEffect(() => {
    changed();
  }, [w.project.revision]);
  const rows = useMemo(
    () =>
      pair?.from === from && pair.to === to ? (versionChanges(pair.old ?? w.plan, pair.next) as Row[]) : [],
    [pair, from, to, w.plan],
  );
  const heading = (r: Row) => (fields[r.group] ? ui(fields[r.group]) : r.group);
  const name = (r: Row) => (r.kind === 'order' ? ui('Record order') : describe(r) || heading(r));
  const visible = rows.filter((r) =>
    [name(r), heading(r)].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selected = visible.find((r) => r.key === active) ?? visible[0];

  async function run(data: Record<string, unknown>) {
    fail('');
    report('');
    wait(true);
    try {
      const base = await w.editor.flush();
      if (data.action === 'restore' && data.revision !== base.revision)
        throw Error(ui('The project changed. Reopen the latest version.'));
      const result = await api<Result>(endpoint, {
        ...data,
        ...(data.action === 'save' ? { revision: base.revision } : {}),
      });
      if (
        result.item &&
        !w.editor.acceptSaved(base, result.item) &&
        w.editor.latest.current.revision !== result.item.revision
      )
        throw Error(ui('The project changed. Reopen the latest version.'));
      setList(result.versions);
      left('');
      right(result.versions[0]?.id ?? '');
      changed();
      rename('');
      report(
        ui(
          data.action === 'save'
            ? 'Version saved'
            : data.action === 'delete'
              ? 'Version deleted'
              : 'Restored. The previous design is saved in history.',
        ),
      );
    } catch (e) {
      fail(message(e));
      confirm(undefined);
    } finally {
      wait(false);
    }
  }
  function startRestore(keys: string[] | null) {
    if (!current || !pair || from || busy || !rows.length) return;
    fail('');
    report('');
    try {
      restoredPlan(w.plan, pair.next, keys);
      confirm({ action: 'restore', row: current, keys, revision: w.project.revision });
    } catch {
      fail(
        ui('These records depend on other changes. Select related records or restore the entire version.'),
      );
    }
  }
  const options = (except: string) =>
    list.map((v) => (
      <option key={v.id} value={v.id} disabled={v.id === except}>
        {label(v)}
      </option>
    ));
  const reset = () => {
    fail('');
    report('');
    changed();
  };
  return (
    <Dialog title={ui('Version history')} wide close={() => !busy && close()}>
      <div className="vh-root sf-stack">
        <form
          className="sf-line"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim() && !busy) void run({ action: 'save', label: title.trim() });
          }}
        >
          <button type="button" disabled={busy} className="ic" title={ui('Project overview')} onClick={back}>
            <ArrowLeft />
          </button>
          <input
            aria-label={ui('Version name')}
            maxLength={100}
            value={title}
            placeholder={ui('Name a milestone…')}
            disabled={busy || !!review}
            onChange={(e) => rename(e.target.value)}
          />
          <button type="submit" className="sf-btn primary" disabled={!title.trim() || busy || !!review}>
            <Save />
            {ui('Save version')}
          </button>
        </form>
        {error && (
          <div role="alert" className="sf-line problem">
            {error}
            <button className="sf-btn push" disabled={busy} onClick={() => request((v) => v + 1)}>
              {ui('Refresh')}
            </button>
          </div>
        )}
        {status && (
          <small role="status" className="good">
            {status}
          </small>
        )}
        {!current ? (
          <div className="sf-empty">
            <History />
            <b>{ui(busy ? 'Loading…' : 'Keep a version before a big change')}</b>
            <small>{ui('Versions stay in this project. Chat, accounts and game files stay separate.')}</small>
          </div>
        ) : (
          <>
            <div className="vh-pair">
              <label>
                {ui('Compare from')}
                <select
                  aria-label={ui('Compare from')}
                  disabled={busy || !!review}
                  value={from}
                  onChange={(e) => {
                    reset();
                    left(e.target.value);
                  }}
                >
                  <option value="">{ui('Current design')}</option>
                  {options(to)}
                </select>
              </label>
              <ArrowRight />
              <label>
                {ui('Saved version')}
                <select
                  aria-label={ui('Saved version')}
                  disabled={busy || !!review}
                  value={to}
                  onChange={(e) => {
                    reset();
                    right(e.target.value);
                  }}
                >
                  {options(from)}
                </select>
              </label>
              <button
                className="ic"
                disabled={busy || !!review}
                title={ui('Delete version')}
                aria-label={ui('Delete version')}
                onClick={() =>
                  confirm({ action: 'delete', row: current, revision: w.project.revision, keys: null })
                }
              >
                <Trash2 />
              </button>
            </div>
            {!pair ? (
              <small>{ui('Loading…')}</small>
            ) : !rows.length ? (
              <div className="sf-empty">
                <Check />
                <b>{ui('Both designs match')}</b>
              </div>
            ) : (
              <div className="vh-body">
                <div className="vh-list">
                  <label className="sf-line">
                    <Search />
                    <input
                      type="search"
                      placeholder={ui('Filter changes')}
                      aria-label={ui('Filter changes')}
                      value={query}
                      onChange={(e) => filter(e.target.value)}
                    />
                  </label>
                  <div>
                    {visible.map((r) => (
                      <div className="vh-choice" data-active={r === selected} key={r.key}>
                        {!from && (
                          <input
                            type="checkbox"
                            checked={picked.has(r.key)}
                            aria-label={ui('Restore') + ' · ' + name(r)}
                            disabled={busy || !!review}
                            onChange={(e) => {
                              const next = new Set(picked);
                              if (e.target.checked) next.add(r.key);
                              else next.delete(r.key);
                              choose(next);
                              focus(r.key);
                            }}
                          />
                        )}
                        <button title={name(r)} aria-pressed={r === selected} onClick={() => focus(r.key)}>
                          <small>
                            {heading(r)} · {ui(kinds[r.kind])}
                          </small>
                          <b>{name(r)}</b>
                        </button>
                      </div>
                    ))}
                  </div>
                  {!visible.length && <small>{ui('No matches')}</small>}
                </div>
                {selected && (
                  <div className="vh-side">
                    <section>
                      <small>{from ? label(list.find((v) => v.id === from)!) : ui('Current design')}</small>
                      <Detail row={selected} side="before" />
                    </section>
                    <section>
                      <small>{label(current)}</small>
                      <Detail row={selected} side="after" />
                    </section>
                  </div>
                )}
              </div>
            )}
            {review ? (
              <div className="vh-confirm sf-stack">
                <b>
                  {review.action === 'delete'
                    ? ui('Delete this version permanently?')
                    : ui('Restore these changes?')}{' '}
                  · {label(review.row)}
                </b>
                <small>
                  {ui(
                    review.action === 'delete'
                      ? 'This removes one saved version. The current project stays unchanged.'
                      : 'Studio saves a recovery version first. Human only restrictions and provider settings are preserved.',
                  )}
                </small>
                <div className="sf-line">
                  <button disabled={busy} className="sf-btn push" onClick={() => confirm(undefined)}>
                    {ui('Cancel')}
                  </button>
                  <button
                    disabled={busy}
                    className="sf-btn primary"
                    onClick={() =>
                      void run({
                        action: review.action,
                        id: review.row.id,
                        digest: review.row.digest,
                        ...(review.action === 'restore'
                          ? { keys: review.keys, revision: review.revision }
                          : {}),
                      })
                    }
                  >
                    {ui(review.action === 'restore' ? 'Confirm restore' : 'Confirm deletion')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="sf-line wrap">
                {from ? (
                  <button
                    className="sf-btn"
                    onClick={() => {
                      reset();
                      left('');
                    }}
                  >
                    {ui('Compare with current design')}
                  </button>
                ) : (
                  <>
                    <small>
                      {rows.length} · {ui('Changes')}
                    </small>
                    <button
                      className="sf-btn push"
                      disabled={!rows.length || busy}
                      onClick={() => startRestore(null)}
                    >
                      {ui('Restore entire version')}
                    </button>
                    <button
                      className="sf-btn primary"
                      disabled={!picked.size || busy}
                      onClick={() => startRestore([...picked])}
                    >
                      <RotateCcw />
                      {ui('Restore selected')} ({picked.size})
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
