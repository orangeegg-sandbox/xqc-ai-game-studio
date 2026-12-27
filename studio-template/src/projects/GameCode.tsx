import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CodeXml,
  FilePlus,
  FileText,
  ListChecks,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { enabled } from '../../projects/connectors.mjs';
import { forModel } from '../../projects/chat-models.mjs';
import { useText } from '../language';
import { Dialog, Field } from './ui';
import { message, projectPath, request, uid } from './api';
import { useProviders, type Selection } from './ProviderState';
import { effortNames } from './ModelPicker';
import type { Workspace } from './workspace';
import './game-code.css';

type Receipt = { id: string; files: string[]; section: string; created: number };
type List =
  | { connected: false }
  | { connected: true; files: string[]; kind: string; token: string; limited: boolean; receipt?: Receipt };
type Scope = {
  id: string;
  revision: string;
  design: { title: string; text: string };
  files: { path: string; text: string; newFile: boolean }[];
};
type Edit = {
  path: string;
  before: string;
  after: string;
  checked: string | null;
  newFile: boolean;
  remove?: boolean;
};
type Preview = { id: string | null; files: Edit[]; summary: string; checks: string[] };
type Props = { w: Workspace; initial: { section: string; prompt?: string }; close: () => void };

// A line of context on either side keeps large files readable. An unchanged
// middle stays in both blocks when several edits are far apart.
function Change({ file }: { file: Edit }) {
  const ui = useText();
  const lines = (s: string) =>
    s
      ? s
          .replace(/^\uFEFF/, '')
          .replace(/\r\n?/g, '\n')
          .split('\n')
      : [];
  const a = lines(file.before),
    b = lines(file.after);
  let begin = 0,
    end = 0;
  while (begin < Math.min(a.length, b.length) && a[begin] === b[begin]) begin++;
  while (end < Math.min(a.length, b.length) - begin && a[a.length - end - 1] === b[b.length - end - 1]) end++;
  const block = (rows: string[], prefix: string) => rows.map((row) => prefix + ' ' + row + '\n').join('');
  return (
    <details open className="gc-file">
      <summary>
        <FileText />
        <b>{file.path}</b>
        <small>
          {file.newFile && ui('New file') + ' · '}
          {file.remove
            ? ui('Remove file')
            : file.checked
              ? file.checked + ' · ' + ui('Syntax checked')
              : ui('Verify in engine')}
        </small>
      </summary>
      <pre dir="ltr" tabIndex={0} aria-label={file.path}>
        {begin > 1 && (
          <small>
            @@ {begin} @@{'\n'}
          </small>
        )}
        {block(a.slice(Math.max(0, begin - 1), begin), ' ')}
        <span className="gc-old">{block(a.slice(begin, a.length - end), '−')}</span>
        <span className="gc-new">{block(b.slice(begin, b.length - end), '+')}</span>
        {end > 0 && block(b.slice(b.length - end, b.length - end + 1), ' ')}
        {end > 1 && <small>…</small>}
      </pre>
      <details>
        <summary>{ui('Full proposed file')}</summary>
        <pre dir="ltr" tabIndex={0}>
          {file.after}
        </pre>
      </details>
    </details>
  );
}

export default function GameCode({ w, initial, close }: Props) {
  const ui = useText(),
    providers = useProviders();
  const section = initial.section;
  const heading = w.plan.sections.find((s) => s.id === section)?.title;
  const [list, setList] = useState<List>(),
    [refresh, reload] = useState(0);
  const [files, choose] = useState<string[]>([]),
    [create, name] = useState(''),
    [query, filter] = useState('');
  const [scope, review] = useState<Scope>(),
    [file, select] = useState(0);
  const [manual, edit] = useState<string>(),
    [preview, show] = useState<Preview>();
  const [prompt, describe] = useState(
    (initial.prompt?.trim() || ui('Implement this requirement in the selected files.')).slice(0, 4000),
  );
  const [choice, selectModel] = useState<Selection>(() => providers.selection('codex'));
  const [receipt, saved] = useState<Receipt>(),
    [confirm, ask] = useState<Edit[]>();
  const [didRestore, restored] = useState(false);
  const [error, report] = useState(''),
    [busy, working] = useState('');
  const active = useRef<AbortController | null>(null);
  const endpoint = projectPath(w.id) + '/code';
  const token = list?.connected ? list.token : undefined;
  const model = providers
    .rows('codex')
    .find((row) => row.id === choice.model && row.efforts.includes(choice.effort));
  const codex = enabled(w.plan, 'codex') && providers.catalog?.agents.codex.available;
  const cancel = () => {
    active.current?.abort();
    active.current = null;
    working('');
  };
  async function run<T>(action: string, data: Record<string, unknown>, finish: (value: T) => void) {
    if (active.current) return;
    const task = new AbortController();
    active.current = task;
    report('');
    if (action === 'read') restored(false);
    working(action);
    try {
      const revision = action === 'read' ? (await w.editor.flush()).revision : scope?.revision;
      if (task.signal.aborted) return;
      const common =
        action === 'list'
          ? {}
          : ['undo', 'review-undo'].includes(action)
            ? { token }
            : { token, revision, section };
      const result = await (await request(endpoint, { action, ...common, ...data }, task.signal)).json();
      if (!task.signal.aborted) finish(result);
    } catch (e) {
      if (!task.signal.aborted) report(message(e));
    } finally {
      if (active.current === task) {
        active.current = null;
        working('');
      }
    }
  }
  useEffect(() => {
    void run('list', {}, setList);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [endpoint, refresh]);
  function dismiss() {
    if (busy === 'apply' || busy === 'undo') return;
    cancel();
    close();
  }
  function reset() {
    review(undefined);
    edit(undefined);
    show(undefined);
    select(0);
    report('');
    ask(undefined);
    saved(undefined);
    setList(undefined);
    reload((v) => v + 1);
  }
  const last = receipt || (list?.connected ? list.receipt : undefined);
  const undo = last && (
    <div className="gc-undo">
      <div className="sf-line">
        <span>
          {ui('Last change')} · {new Date(last.created).toLocaleString(document.documentElement.lang)}
        </span>
        {!confirm && (
          <button
            className="sf-btn push"
            disabled={!!busy}
            onClick={() =>
              run<{ files: Edit[] }>('review-undo', { receipt: last.id }, (result) => ask(result.files))
            }
          >
            <RotateCcw />
            {ui('Restore original files')}
          </button>
        )}
      </div>
      {confirm && (
        <>
          <p>
            {ui(
              confirm.some((file) => file.remove)
                ? 'Restore edited files and remove newly created files?'
                : 'Review the original files before restoring.',
            )}
          </p>
          <div className="gc-patches">
            {confirm.map((file) => (
              <Change key={file.path} file={file} />
            ))}
          </div>
          <div className="sf-line">
            <button
              className="sf-btn"
              onClick={() => {
                ask(undefined);
                report('');
              }}
              disabled={!!busy}
            >
              {ui('Cancel')}
            </button>
            <button
              className="sf-btn primary push"
              disabled={!!busy}
              onClick={() =>
                run('undo', { receipt: last.id, confirmed: true }, () => {
                  restored(true);
                  choose([]);
                  name('');
                  reset();
                })
              }
            >
              {ui('Confirm restore')}
            </button>
          </div>
        </>
      )}
    </div>
  );
  const total = files.length + Number(!!create.trim());
  const matches = list?.connected
    ? list.files.filter((path) => path.toLowerCase().includes(query.toLowerCase().trim()))
    : [];
  const source = scope?.files[file];
  const stale =
    scope && (w.project.revision !== scope.revision || w.editor.dirty || w.policy.hidden.has(section));
  const [limit, more] = useState(100);
  const phase = confirm ? 'undo' : receipt ? 'saved' : preview ? 'review' : scope ? 'request' : 'pick';
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (top.current?.parentElement) top.current.parentElement.scrollTop = 0;
  }, [phase]);
  return (
    <Dialog title={ui('Implement in game')} close={dismiss} wide={!!list?.connected}>
      <div ref={top} className="gc-work">
        {heading && (
          <div className="sf-line gc-context">
            <CodeXml />
            <b>{heading}</b>
            {list?.connected && (
              <small className="push">
                {list.kind === 'three' ? 'Three.js' : list.kind[0].toUpperCase() + list.kind.slice(1)}
              </small>
            )}
          </div>
        )}
        {!list ? (
          error ? (
            <button className="sf-btn" onClick={reset}>
              {ui('Retry')}
            </button>
          ) : (
            <p role="status">{ui('Loading…')}</p>
          )
        ) : !list.connected ? (
          <>
            <p>{ui('Connect the game folder to select source files for this requirement.')}</p>
            <button
              className="sf-btn primary"
              onClick={() => {
                close();
                w.engine.openExisting({ section, prompt: initial.prompt });
              }}
            >
              {ui('Connect game folder')}
            </button>
          </>
        ) : confirm ? (
          undo
        ) : receipt ? (
          <>
            <div className="sf-line gc-done">
              <Check />
              <b>{ui('Changes applied')}</b>
            </div>
            <pre>{receipt.files.join('\n')}</pre>
            <p>
              {ui(
                'Test the change in your game. Reconnect this folder to review and restore your last change.',
              )}
            </p>
            {!!preview?.checks.length && (
              <ul>
                {preview.checks.map((check, i) => (
                  <li key={i}>{check}</li>
                ))}
              </ul>
            )}
            {undo}
            <div className="sf-line gc-bar">
              <button
                className="sf-btn"
                onClick={() => {
                  close();
                  w.startTask({
                    title: (ui('Verify in engine') + ' · ' + (heading ?? '')).slice(0, 160),
                    note: [...receipt.files, ...(preview?.checks ?? [])].join('\n'),
                    target: { kind: 'section', id: section },
                  });
                }}
                disabled={!!busy}
              >
                <ListChecks />
                {ui('Create verification task')}
              </button>
              <button
                className="sf-btn"
                disabled={!!busy}
                onClick={() => {
                  close();
                  w.engine.openExisting({ section });
                }}
              >
                {ui('Inspect scenes')}
              </button>
              <button className="sf-btn primary push" disabled={!!busy} onClick={dismiss}>
                {ui('Done')}
              </button>
            </div>
          </>
        ) : !scope || !source ? (
          <>
            {didRestore && (
              <p role="status" className="sf-line gc-done">
                <Check />
                {ui('Original files restored.')}
              </p>
            )}
            <label className="gc-search">
              <Search />
              <input
                aria-label={ui('Find game files')}
                placeholder={ui('Find game files')}
                value={query}
                onChange={(e) => {
                  filter(e.target.value);
                  more(100);
                }}
              />
              <small>{total} / 6</small>
            </label>
            <div className="gc-list">
              {matches.slice(0, limit).map((path) => (
                <label key={path}>
                  <input
                    type="checkbox"
                    checked={files.includes(path)}
                    disabled={!!busy || (total >= 6 && !files.includes(path))}
                    onChange={(e) =>
                      choose(e.target.checked ? [...files, path] : files.filter((v) => v !== path))
                    }
                  />
                  {path}
                </label>
              ))}
              {matches.length > limit && (
                <button className="sf-btn" onClick={() => more((n) => n + 100)}>
                  {ui('Show more')}
                </button>
              )}
              {!matches.length && <p>{ui('No matching source files. You can add a file below.')}</p>}
            </div>
            {list.limited && (
              <small>
                {ui('Only the first matching files are listed. Narrow the connected project if needed.')}
              </small>
            )}
            {files.length > 0 && (
              <div className="gc-picks">
                {files.map((f) => (
                  <button key={f} disabled={!!busy} onClick={() => choose(files.filter((v) => v !== f))}>
                    {f}
                    <X />
                  </button>
                ))}
              </div>
            )}
            <label className="gc-path">
              <FilePlus />
              {ui('New file')}
              <input
                dir="ltr"
                disabled={!!busy || files.length === 6}
                aria-label={ui('New file')}
                maxLength={260}
                placeholder={ui('Optional path in an existing folder')}
                value={create}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            {undo}
            <div className="sf-line gc-bar">
              <small>{ui('Choose up to six files. Review their contents before sending.')}</small>
              <button
                className="sf-btn primary push"
                disabled={!total || total > 6 || !!busy || !!confirm}
                onClick={() => run<Scope>('read', { files, create: create.trim() || undefined }, review)}
              >
                {ui('Review files')}
              </button>
            </div>
          </>
        ) : preview ? (
          <>
            <p>{preview.summary === 'Manual edit' ? ui('Manual edit') : preview.summary}</p>
            {preview.files.length ? (
              <div className="gc-patches">
                {preview.files.map((f) => (
                  <Change key={f.path} file={f} />
                ))}
              </div>
            ) : (
              <p>{ui('No file changes proposed.')}</p>
            )}
            {!!preview.checks.length && (
              <details className="gc-checks" open>
                <summary>{ui('Suggested checks')}</summary>
                <ul>
                  {preview.checks.map((check, i) => (
                    <li key={i}>{check}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className="sf-line gc-bar">
              <button
                className="sf-btn"
                disabled={!!busy}
                onClick={() => {
                  show(undefined);
                  report('');
                }}
              >
                <ArrowLeft />
                {ui('Back')}
              </button>
              <small>{ui('Studio writes only the changes shown. Test the game separately.')}</small>
              {preview.id && (
                <button
                  disabled={!!busy || stale}
                  className="sf-btn primary push"
                  onClick={() =>
                    run<{ receipt: Receipt }>('apply', { proposal: preview.id, confirmed: true }, (v) =>
                      saved(v.receipt),
                    )
                  }
                >
                  <Check />
                  {ui('Apply reviewed changes')}
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <details className="gc-checks">
              <summary>{ui('Game Bible excerpt')}</summary>
              <pre>{scope.design.text}</pre>
            </details>
            <div className="sf-line gc-edit">
              <select
                aria-label={ui('Selected source')}
                value={file}
                disabled={!!busy || manual !== undefined}
                onChange={(e) => select(Number(e.target.value))}
              >
                {scope.files.map((f, i) => (
                  <option key={f.path} value={i}>
                    {i + 1}. {f.path}
                    {f.newFile ? ' · ' + ui('New file') : ''}
                  </option>
                ))}
              </select>
              {manual === undefined ? (
                <button disabled={!!busy} className="sf-btn" onClick={() => edit(source.text)}>
                  {ui('Edit locally')}
                </button>
              ) : (
                <button disabled={!!busy} className="sf-btn" onClick={() => edit(undefined)}>
                  {ui('Discard edit')}
                </button>
              )}
            </div>
            {manual !== undefined ? (
              <textarea
                className="gc-text"
                aria-label={ui('Source text')}
                dir="ltr"
                spellCheck={false}
                maxLength={64000}
                rows={10}
                disabled={!!busy}
                value={manual}
                onChange={(e) => edit(e.target.value)}
              />
            ) : (
              <pre dir="ltr" tabIndex={0}>
                {source.text || ui('Empty file')}
              </pre>
            )}
            {manual === undefined &&
              (codex ? (
                <>
                  <Field
                    label={ui('Request to Codex')}
                    value={prompt}
                    update={(value) => {
                      if (!busy) describe(value);
                    }}
                    rows={2}
                    max={4000}
                  />
                  <div className="sf-line gc-options">
                    <select
                      aria-label={ui('Chat model')}
                      disabled={!!busy}
                      value={choice.model}
                      onChange={(e) =>
                        selectModel(
                          forModel(
                            providers.rows('codex').find((row) => row.id === e.target.value)!,
                            choice.effort,
                          ),
                        )
                      }
                    >
                      {!model && (
                        <option disabled value={choice.model}>
                          {ui('Unavailable')} · {choice.model}
                        </option>
                      )}
                      {providers.rows('codex').map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.id === 'default'
                            ? ui('Default') + (row.resolved ? ' · ' + row.resolved : '')
                            : row.name === row.id
                              ? row.id
                              : row.name + ' · ' + row.id}
                        </option>
                      ))}
                    </select>
                    {model && (
                      <select
                        aria-label={ui('Reasoning effort')}
                        disabled={!!busy}
                        value={choice.effort}
                        onChange={(e) => selectModel(forModel(model, e.target.value))}
                      >
                        {model.efforts.map((l) => (
                          <option key={l} value={l}>
                            {ui(effortNames[l])}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </>
              ) : (
                <small>{ui('Enable Codex in Providers or edit a file locally.')}</small>
              ))}
            <div className="sf-line gc-bar">
              <button className="sf-btn" disabled={!!busy} onClick={reset}>
                <ArrowLeft />
                {ui('Files')}
              </button>
              {manual !== undefined ? (
                <button
                  className="sf-btn primary push"
                  disabled={!!busy || !manual.trim() || manual === source.text || stale}
                  onClick={() => run('manual', { scope: scope.id, file: file + 1, text: manual }, show)}
                >
                  {ui('Review changes')}
                </button>
              ) : busy === 'propose' ? (
                <>
                  <span role="status">{ui('Codex is drafting changes…')}</span>
                  <button className="sf-btn push" onClick={cancel}>
                    {ui('Cancel')}
                  </button>
                </>
              ) : (
                codex && (
                  <>
                    <small>
                      {ui('Sends the excerpt, request and selected files')} · {scope.files.length}
                    </small>
                    <button
                      className="sf-btn primary push"
                      disabled={!!busy || !model || !prompt.trim() || stale}
                      onClick={() =>
                        run(
                          'propose',
                          {
                            scope: scope.id,
                            requestId: uid(),
                            consent: true,
                            prompt,
                            generation: choice,
                          },
                          show,
                        )
                      }
                    >
                      <Sparkles />
                      {ui('Draft with Codex')}
                    </button>
                  </>
                )
              )}
            </div>
          </>
        )}
        {(error || (stale && !receipt)) && (
          <div className="sf-line gc-bar">
            <span className="problem" role="alert">
              {error || ui('Source or design changed. Review the latest files before continuing.')}
            </span>
            {scope && !receipt && (
              <button disabled={!!busy} className="sf-btn push" onClick={reset}>
                {ui('Reload files')}
              </button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
