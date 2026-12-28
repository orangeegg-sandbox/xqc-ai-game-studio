import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CodeXml, FilePlus, FolderOpen } from 'lucide-react';
import { engineNames } from '../../projects/design.mjs';
import { agentNames } from '../../projects/chat-models.mjs';
import { useText } from '../language';
import { api, message, projectPath, request } from './api';
import { Dialog } from './ui';
import { useFolderPicker } from './ProjectLocation';
import { Change, SourcePicker, type Edit, type List } from './GameCode';
import type { Game } from './EngineBridge';
import type { Remote } from './ProviderState';
import type { Workspace } from './workspace';
import type { Mode } from './ChatControls';
import type { Job } from './Chat';

export type GameGrant = {
  thread: string;
  provider: Remote;
  token: string;
  scope: string;
  root: string;
  files: string[];
  auto: boolean;
};
type ScopeReview = { id: string; files: { path: string; text: string; newFile: boolean }[] };
type Common = {
  editor: Workspace['editor'];
  engine: Workspace['engine'];
  close: () => void;
};
type Choose = Common & {
  thread: string;
  mode: Mode;
  provider: Remote;
  prior?: GameGrant;
  allow: (scope: GameGrant) => void;
  designOnly?: () => void;
};
type Review = Common & {
  job: Job;
  restore: boolean;
  finished: () => void;
};

// The folder belongs to the host connection. The permission to use its
// selected files belongs to just one conversation and provider.
export function GameFileScope({
  editor,
  engine,
  close,
  thread,
  mode,
  provider,
  prior,
  allow,
  designOnly,
}: Choose) {
  const ui = useText();
  const base = projectPath(editor.project.id);
  const [listing, list] = useState<List>();
  const [root, folder] = useState('');
  const [kind, selectKind] = useState<Game['kind']>(editor.project.plan.delivery?.kind ?? 'three');
  const [selected, choose] = useState<string[]>([]);
  const [extra, create] = useState('');
  const [review, show] = useState<ScopeReview>();
  const [error, fail] = useState('');
  const [pending, wait] = useState('');
  const task = useRef<AbortController | null>(null);
  const picker = useFolderPicker(folder, 'engine');
  const busy = !!pending || picker.picker;
  const newFiles = extra
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const count = selected.length + newFiles.length;
  const auto = mode === 'Auto';
  const label = agentNames[provider];
  async function work(name: string, fn: (signal: AbortSignal) => Promise<void>) {
    if (task.current) return;
    const ctrl = new AbortController();
    task.current = ctrl;
    wait(name);
    fail('');
    try {
      await fn(ctrl.signal);
    } catch (e) {
      if (!ctrl.signal.aborted) fail(message(e));
    } finally {
      if (task.current === ctrl) {
        task.current = null;
        wait('');
      }
    }
  }
  async function load(signal: AbortSignal) {
    const data: List = await (await request(base + '/code', { action: 'list' }, signal)).json();
    if (signal.aborted) return;
    list(data);
    if (!data.connected) return;
    const remembered = prior?.token === data.token ? prior.files : [];
    choose(remembered.filter((path) => data.files.includes(path)));
    const paths = remembered.filter((path) => !data.files.includes(path));
    create((data.emptyWeb && !remembered.length ? ['index.html', 'game.js', 'style.css'] : paths).join('\n'));
  }
  useEffect(() => {
    void work('list', load);
    return () => {
      task.current?.abort();
      task.current = null;
    };
  }, [base]);
  function connect() {
    void work('connect', async (signal) => {
      const { revision } = await editor.flush();
      const game: Game = await (
        await request(
          base + '/engine/connect',
          {
            revision,
            kind,
            root: root.trim(),
            allowEmptyWeb: kind === 'three',
          },
          signal,
        )
      ).json();
      if (signal.aborted) return;
      engine.linkExisting(game);
      await load(signal);
    });
  }
  function disconnect(token: string) {
    void work('disconnect', async (signal) => {
      await request(base + '/engine/disconnect', { token }, signal);
      if (signal.aborted) return;
      engine.linkExisting(undefined);
      list({ connected: false });
      show(undefined);
      folder('');
      choose([]);
      create('');
    });
  }
  function read(token: string) {
    void work('review', async (signal) => {
      const { revision } = await editor.flush();
      const result: ScopeReview = await (
        await request(
          base + '/code',
          {
            action: 'read-chat',
            revision,
            thread,
            provider,
            token,
            files: selected,
            create: newFiles,
          },
          signal,
        )
      ).json();
      if (!signal.aborted) show(result);
    });
  }
  function approve(game: Extract<List, { connected: true }>, snapshot: ScopeReview) {
    void work('approve', async (signal) => {
      const { scope } = await api<{ scope: string }>(base + '/code', {
        action: 'allow-chat',
        thread,
        token: game.token,
        review: snapshot.id,
        auto,
        confirmed: true,
      });
      if (!signal.aborted)
        allow({
          thread,
          provider,
          token: game.token,
          scope,
          root: game.root,
          files: snapshot.files.map((f) => f.path),
          auto,
        });
    });
  }
  const dismiss = () => {
    if (pending !== 'approve') close();
  };
  return (
    <Dialog title={ui('Edit game files')} close={dismiss} wide={!!review}>
      <div className="gc-work ct-game-scope">
        <div className="sf-line gc-context">
          <CodeXml />
          <b>{label}</b>
          <small>{mode}</small>
          <small className="push">{ui('This chat only')}</small>
        </div>
        {designOnly && !review && (
          <p>
            {ui(
              'Writing a playable game requires an external folder. You can also keep this request in the design workspace.',
            )}
          </p>
        )}
        {listing && !listing.connected && (
          <>
            <label className="sf-field">
              {ui('Engine')}
              <select
                value={kind}
                disabled={busy}
                onChange={(e) => selectKind(e.target.value as Game['kind'])}
              >
                {Object.entries(engineNames).map(([key, name]) => (
                  <option value={key} key={key}>
                    {key === 'three' ? ui('Web / Three.js') : name}
                  </option>
                ))}
              </select>
            </label>
            <div className="sf-field">
              <label htmlFor="chat-game-folder">{ui('Game folder')}</label>
              <div className="sf-line">
                <input
                  id="chat-game-folder"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={4096}
                  value={root}
                  onChange={(e) => folder(e.target.value)}
                  disabled={busy}
                  placeholder={ui('Full folder path')}
                />
                {picker.defaults?.browse && (
                  <button
                    className="sf-btn"
                    disabled={!!pending}
                    onClick={picker.picker ? picker.stop : picker.browse}
                  >
                    <FolderOpen />
                    {ui(picker.picker ? 'Cancel picker' : 'Browse')}
                  </button>
                )}
              </div>
              <small>
                {ui(
                  kind === 'three'
                    ? 'Select an empty external folder for a new web game, or a folder with index.html or package.json.'
                    : 'Choose the root of your existing game project.',
                )}
              </small>
            </div>
          </>
        )}
        {listing?.connected && (
          <>
            <div className="sf-line ct-game-folder">
              <FolderOpen />
              <span dir="auto">{listing.root}</span>
              {!review && (
                <button
                  className="sf-btn push"
                  disabled={busy}
                  title={ui('Disconnecting ends game access for all chats in this window.')}
                  onClick={() => disconnect(listing.token)}
                >
                  {ui('Disconnect')}
                </button>
              )}
            </div>
            {!review ? (
              <>
                {!listing.emptyWeb && (
                  <SourcePicker list={listing} files={selected} choose={choose} total={count} busy={busy} />
                )}
                <label className="sf-field">
                  <span className="sf-line">
                    <FilePlus />
                    {ui('New files')} <small className="push">{count} / 6</small>
                  </span>
                  <textarea
                    rows={3}
                    dir="ltr"
                    spellCheck={false}
                    maxLength={1600}
                    value={extra}
                    placeholder={ui('One relative path per line, in an existing folder.')}
                    disabled={busy}
                    onChange={(e) => create(e.target.value)}
                  />
                  <small>
                    {ui(
                      listing.emptyWeb
                        ? 'Starter file names only. The folder stays empty until you apply a change.'
                        : 'Choose up to six files. Review their contents before sending.',
                    )}
                  </small>
                </label>
              </>
            ) : (
              <>
                <p>
                  {ui(
                    auto
                      ? 'Auto can write these files after each message without asking again.'
                      : 'Ask and Plan show a diff before changing any game files.',
                  )}
                </p>
                <div className="gc-patches">
                  {review.files.map((f) => (
                    <details className="gc-file" key={f.path} open={!f.newFile}>
                      <summary>
                        <b dir="ltr">{f.path}</b>
                        <small>{f.newFile ? ui('New file') : ui('Source')}</small>
                      </summary>
                      {!f.newFile && <pre dir="ltr">{f.text}</pre>}
                    </details>
                  ))}
                </div>
                <small>
                  {ui(
                    'Only these files and your message context go to the selected provider when you send. No terminal access or automatic asset generation.',
                  )}
                </small>
              </>
            )}
          </>
        )}
        {(error || picker.error) && (
          <p role="alert" className="problem">
            {error || picker.error}
          </p>
        )}
        {pending && <small role="status">{ui('Working…')}</small>}
        <div className="sf-line gc-bar">
          {review ? (
            <button
              className="sf-btn"
              disabled={busy}
              onClick={() => {
                show(undefined);
                fail('');
              }}
            >
              <ArrowLeft />
              {ui('Back')}
            </button>
          ) : (
            <button className="sf-btn" disabled={!!pending} onClick={dismiss}>
              {ui('Cancel')}
            </button>
          )}
          {designOnly && !review && (
            <button type="button" className="chat-link" disabled={busy} onClick={designOnly}>
              {ui('Send as design request')}
            </button>
          )}
          {listing?.connected ? (
            review ? (
              <button
                className="sf-btn primary push"
                disabled={busy}
                onClick={() => approve(listing, review)}
              >
                {ui(auto ? 'Allow Auto for these files' : 'Enable reviewed edits')}
              </button>
            ) : (
              <button
                className="sf-btn primary push"
                disabled={busy || !count || count > 6}
                onClick={() => read(listing.token)}
              >
                {ui('Review files')}
              </button>
            )
          ) : listing ? (
            <button className="sf-btn primary push" disabled={busy || !root.trim()} onClick={connect}>
              {ui('Connect game')}
            </button>
          ) : (
            error && (
              <button className="sf-btn push" onClick={() => work('list', load)}>
                {ui('Retry')}
              </button>
            )
          )}
        </div>
      </div>
    </Dialog>
  );
}

export function GameDiff({ editor, engine, close, job, restore, finished }: Review) {
  const ui = useText();
  const base = projectPath(editor.project.id);
  const [diff, set] = useState<{ ticket?: string; files: Edit[] }>();
  const [problem, fail] = useState('');
  const [busy, wait] = useState(false);
  const token = engine.existing?.token;
  const receipt = job.code?.receipt;
  useEffect(() => {
    if (!token) {
      fail(ui('Connect your game folder first.'));
      return;
    }
    const ctrl = new AbortController();
    void request(
      base + '/code',
      restore
        ? { action: 'review-undo', token, receipt }
        : { action: 'chat-diff', token, turn: job.id, thread: job.thread },
      ctrl.signal,
    )
      .then((r) => r.json())
      .then((data) => {
        if (!ctrl.signal.aborted) set(data);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e));
      });
    return () => ctrl.abort();
  }, [base, token, job.id, restore, receipt]);
  async function apply() {
    if (!token || !diff || busy) return;
    wait(true);
    fail('');
    try {
      if (restore) await api(base + '/agent/' + job.id + '/restore', { token, receipt, confirmed: true });
      else {
        const { revision } = await editor.flush();
        await api(base + '/agent/' + job.id + '/approve', {
          revision,
          planHash: job.planHash,
          ticket: diff.ticket,
          confirmed: true,
        });
      }
      finished();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <Dialog
      title={ui(restore ? 'Restore original files' : 'Review game changes')}
      close={() => {
        if (!busy) close();
      }}
      wide
    >
      <div className="gc-work">
        {engine.existing && (
          <div className="sf-line ct-game-folder">
            <FolderOpen />
            <span dir="auto">{engine.existing.root}</span>
          </div>
        )}
        {diff && (
          <>
            {restore && <p>{ui('Restore edited files and remove newly created files?')}</p>}
            <div className="gc-patches">
              {diff.files.map((file) => (
                <Change key={file.path} file={file} />
              ))}
            </div>
          </>
        )}
        {problem ? (
          <p role="alert" className="problem">
            {problem}
          </p>
        ) : (
          !diff && <p>{ui('Working…')}</p>
        )}
        <div className="sf-line gc-bar">
          <button className="sf-btn" disabled={busy} onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary push" disabled={busy || !diff || !!problem} onClick={apply}>
            {ui(restore ? 'Confirm restore' : 'Apply reviewed changes')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
