import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { markdownTokens, renderMarkdown } from './Markdown';
import {
  Camera,
  Check,
  FileText,
  FolderOpen,
  LoaderCircle,
  PlugZap,
  RefreshCw,
  Search,
  Square,
  Undo2,
  Unplug,
  Play,
  Boxes,
  ExternalLink,
  Code2,
  ChevronRight,
} from 'lucide-react';
import { engineNames } from '../../projects/design.mjs';
import { visibility } from '../../projects/audience.mjs';
import { useText } from '../language';
import { api, isGuest, message, projectPath, request, type Project, type Section } from './api';
import { Dialog } from './ui';
import { CaptureKit } from './CaptureKit';
import type { usePlan } from './usePlan';
import './engine-bridge.css';

type Kind = keyof typeof engineNames;
type Property = { key: string; value: string | number | [number, number]; line: number };
type Node = { path: string; name: string; type: string; properties: Property[] };
type Scene = { path: string; hash?: string; size: number; nodes: Node[]; cameras: string[] };
type Change = Omit<Property, 'value'> & {
  node: string;
  name: string;
  type: string;
  before: Property['value'];
  after: Property['value'];
};
type Proposal = { ticket: string; revision: string; change: Change };
export type Game = {
  connected: true;
  token: string;
  root: string;
  kind: Kind;
  scenes: string[];
  limited: boolean;
  executable?: string;
  playing: boolean;
  emptyWeb?: boolean;
  recovery?: { id: string; path: string; change: Change; written: string };
};
type Status = Game | { connected: false };
type Options = {
  editor: ReturnType<typeof usePlan>;
  openDelivery: () => void;
  onImplement?: (id: string, prompt?: string) => void;
  reviewFrame: (id: string) => void;
  playerWindow: () => Window | null;
  verifiedPlayer: (url: string) => URL;
};
type Focus = { section?: string; review?: string; run?: boolean };
type OpenRequest = Focus & { prompt?: string };
type Selection = Focus & {
  plugin?: string;
  kit?: boolean;
  path?: string;
  camera?: string;
  size?: string;
  second?: string;
  frames?: number;
  node?: string;
};
type Task = (key: string, work: (signal: AbortSignal) => Promise<void>) => void;
type Send = <T>(action: string, data: object, signal: AbortSignal) => Promise<T>;

const resolutions = ['1280x720', '1920x1080', '1024x640', '720x1280'];
const runnable = (kind: Kind, path: string) =>
  kind === 'godot' || (['three', 'custom'].includes(kind) && /(^|\/)index\.html$/.test(path));
const kitEngine = (kind: Kind, path: string) =>
  kind === 'custom' ||
  (kind === 'unity' && /^Assets\/.+\.unity$/i.test(path)) ||
  (kind === 'unreal' && /^Content\/.+\.umap$/i.test(path))
    ? kind
    : undefined;
const hint = {
  godot: 'project.godot',
  three: 'index.html · package.json',
  unity: 'Assets · ProjectSettings',
  unreal: '*.uproject',
  custom: 'index.html · *.scene · *.level',
};

export function useExistingGame(options: Options) {
  const { id } = options.editor.project;
  const [game, link] = useState<Game>();
  // Keep an unsent Chat draft only for this dialog, never in the remembered scene selection.
  const [focus, open] = useState<OpenRequest>();
  const last = useRef<Selection>({});
  useEffect(() => {
    if (isGuest) return;
    let active = true;
    api<Status>(projectPath(id) + '/engine')
      .then((s) => {
        if (active && s.connected) link((prior) => prior ?? s);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id]);
  return {
    game,
    link,
    linked: game?.kind,
    canPlay: !!game && game.scenes.some((path) => runnable(game.kind, path)),
    canKit: !!game && game.scenes.some((path) => kitEngine(game.kind, path)),
    open: (request: OpenRequest = {}) => {
      if (!isGuest) open(request);
    },
    panel: focus && !isGuest && (
      <EngineBridge
        key={id}
        {...options}
        initial={game}
        link={link}
        focus={focus}
        saved={last.current}
        close={() => open(undefined)}
      />
    ),
  };
}

function EngineBridge({
  editor,
  openDelivery,
  onImplement,
  reviewFrame,
  playerWindow,
  verifiedPlayer,
  initial,
  link,
  focus,
  saved,
  close,
}: Options & {
  initial?: Game;
  link: (value?: Game) => void;
  focus: OpenRequest;
  saved: Selection;
  close: () => void;
}) {
  const ui = useText();
  const { id, plan } = editor.project;
  const base = projectPath(id) + '/engine';
  const [game, setGame] = useState(initial);
  const [kind, chooseKind] = useState<Kind>(initial?.kind ?? plan.delivery?.kind ?? 'godot');
  const [root, chooseRoot] = useState(initial?.root ?? '');
  const [picker, allowPicker] = useState(false);
  const [selection, select] = useState<Selection>(() => ({
    ...saved,
    run: focus.run,
    kit: false,
    ...(focus.section ? { section: focus.section, review: focus.review } : {}),
    ...(focus.review ? { review: focus.review } : {}),
  }));
  const [scene, show] = useState<Scene>();
  const [trusted, trust] = useState(false);
  const [busy, wait] = useState(initial ? 'refresh' : '');
  const [error, fail] = useState('');
  const [notice, notify] = useState('');
  const [linkUrl, launch] = useState('');
  const [restore, confirm] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  function pick(next: Selection) {
    select((previous) => ({ ...previous, ...next }));
    fail('');
    notify('');
    confirm(false);
  }
  useEffect(() => {
    Object.assign(saved, selection);
  }, [selection, saved]);
  function remember(value?: Game) {
    setGame(value);
    link(value);
  }
  const work: Task = async (key, action) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    wait(key);
    fail('');
    notify('');
    try {
      await action(controller.signal);
    } catch (e) {
      if (!mounted.current) return;
      if (!controller.signal.aborted) fail(message(e));
      else if (key === 'capture') fail(ui('Stopped. Check Compare before trying again.'));
      if (game && !controller.signal.aborted) {
        const result = await api<Status>(base).catch(() => undefined);
        if (result && !result.connected) {
          remember();
          trust(false);
          show(undefined);
        }
      }
    } finally {
      pending.current = null;
      if (mounted.current) wait('');
    }
  };
  const send: Send = async (action, data, signal) => {
    const response = await request(base + '/' + action, data, signal);
    return response.json();
  };
  async function inspect(next: Game, path: string | undefined, signal: AbortSignal) {
    show(undefined);
    const chosen = path && next.scenes.includes(path) ? path : next.scenes[0];
    pick({ path: chosen });
    if (!chosen) return;
    const item = await send<Scene>('inspect', { token: next.token, path: chosen }, signal);
    if (!signal.aborted) show(item);
  }
  const refresh = (current: Game, run?: boolean) =>
    work('refresh', async (signal) => {
      const next = await send<Game>('refresh', { token: current.token }, signal);
      remember(next);
      const path =
        run && !runnable(next.kind, selection.path ?? '')
          ? (next.scenes.find((p) => runnable(next.kind, p)) ??
            (kitEngine(next.kind, selection.path ?? '')
              ? selection.path
              : next.scenes.find((p) => kitEngine(next.kind, p))))
          : selection.path;
      await inspect(next, path, signal);
    });
  useEffect(() => {
    mounted.current = true;
    const load = window.setTimeout(() => {
      if (initial) refresh(initial, focus.run);
      else {
        api<{ browse: boolean }>('locations')
          .then((s) => allowPicker(s.browse))
          .catch(() => {});
      }
    }, 0);
    return () => {
      mounted.current = false;
      clearTimeout(load);
      pending.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!game?.playing || game.kind !== 'godot') return;
    const poll = setInterval(async () => {
      if (pending.current || document.hidden) return;
      const status = await api<Status>(base).catch(() => undefined);
      if (
        mounted.current &&
        !pending.current &&
        status?.connected &&
        status.token === game.token &&
        !status.playing
      )
        remember(status);
    }, 2200);
    return () => clearInterval(poll);
  }, [game]);
  const visible = useMemo(() => {
    const { hidden } = visibility(plan);
    return {
      sections: plan.sections.filter((s) => !hidden.has(s.id)),
      reviews: plan.reviews.filter(
        (r) =>
          !r.hudScreen && !hidden.has(r.id) && (!r.sections.length || r.sections.some((s) => !hidden.has(s))),
      ),
    };
  }, [plan]);
  const section =
    visible.sections.find((s) => s.id === selection.section) ??
    (!selection.section && !selection.review ? visible.sections[0] : undefined);
  const requirement = useMemo(
    () => (section?.text ? renderMarkdown(markdownTokens(section.text)) : null),
    [section?.text],
  );
  const reviews = visible.reviews.filter((r) => !section || r.sections.includes(section.id));
  const review = reviews.find((r) => r.id === selection.review);
  const connect = () =>
    work('connect', async (signal) => {
      const { revision } = await editor.flush();
      const next = await send<Game>('connect', { revision, kind, root: root.trim() }, signal);
      remember(next);
      await inspect(next, undefined, signal);
    });
  const browse = () =>
    work('browse', async (signal) => {
      const response = await request('locations/browse', { purpose: 'engine' }, signal);
      const result: { parent: string | null } = await response.json();
      if (result.parent && !signal.aborted) chooseRoot(result.parent);
    });
  const leave = () => {
    if (!pending.current) close();
  };
  const canRun = !!(scene?.hash && game && runnable(game.kind, scene.path));
  const kit = scene && game && kitEngine(game.kind, scene.path);
  const inKit = !!kit && !!(selection.kit || (selection.run && !canRun));
  const inRun = selection.run && canRun && !inKit;
  const ready = game?.kind !== 'godot' || !!game.executable;
  const camera = scene?.cameras.includes(selection.camera ?? '') ? selection.camera : '';
  const size = selection.size ?? resolutions[0];
  const second = selection.second ?? '';
  const frames = selection.frames ?? 30;
  const recovery = game?.recovery;
  const stale = recovery && scene?.path === recovery.path && scene.hash !== recovery.written;
  function stop() {
    if (!game) return;
    work('stop', async (signal) => {
      remember(await send<Game>('stop', { token: game.token }, signal));
      launch('');
    });
  }
  function disconnect() {
    if (!game) return;
    work('disconnect', async (signal) => {
      await send('disconnect', { token: game.token }, signal);
      remember();
      trust(false);
      launch('');
      show(undefined);
      select({ section: section?.id });
      for (const key of Object.keys(saved)) delete saved[key as keyof Selection];
      allowPicker((await api<{ browse: boolean }>('locations').catch(() => ({ browse: false }))).browse);
    });
  }
  function captured(current: Project, result: { item: Project; review: string }, signal: AbortSignal) {
    if (!mounted.current || signal.aborted) return;
    if (editor.latest.current !== current) {
      fail(ui('Game frame saved. Export your draft before reopening this project.'));
      return;
    }
    saved.review = result.review;
    saved.section = section?.id;
    editor.replace(result.item);
    close();
    reviewFrame(result.review);
  }
  function run(action: 'play' | 'capture') {
    if (!game || !scene || !trusted || pending.current) return;
    const tab = action === 'play' && game.kind !== 'godot' ? playerWindow() : null;
    work(action, async (signal) => {
      try {
        const current = await editor.flush();
        const payload = {
          token: game.token,
          revision: current.revision,
          path: scene.path,
          hash: scene.hash,
          camera,
          frames,
          run: true,
        };
        if (action === 'play') {
          const result = await send<{ url?: string }>('play', { ...payload, size }, signal);
          remember({ ...game, playing: true });
          if (result.url) {
            const url = verifiedPlayer(result.url);
            if (tab && !tab.closed) tab.location.replace(url.href);
            else launch(url.href);
          }
        } else {
          const result = await send<{ item: Project; review: string }>(
            'capture',
            { ...payload, sizes: second ? [size, second] : [size], section: section?.id, review: review?.id },
            signal,
          );
          captured(current, result, signal);
        }
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  }
  function write(action: 'apply' | 'restore', ticket: string, revision?: string) {
    if (!game) return;
    work(action, async (signal) => {
      const item = await editor.flush();
      if (revision && item.revision !== revision) throw Error(ui('Review the scene change again.'));
      const next = await send<{ scene: Scene; status: Game }>(
        action,
        { token: game.token, ticket, revision: item.revision, approve: true },
        signal,
      );
      remember(next.status);
      show(next.scene);
      pick({
        path: next.scene.path,
        run: false,
        ...(action === 'restore' ? { node: recovery?.change.node } : {}),
      });
      notify(ui(action === 'apply' ? 'Scene updated and verified.' : 'Original scene restored.'));
    });
  }
  const engineName = engineNames[game?.kind ?? kind];
  return (
    <Dialog
      title={game ? engineName + ' · ' + ui('Existing game') : ui('Open existing game')}
      close={leave}
      wide={!!game}
    >
      <div className="eb-root sf-stack">
        {!game ? (
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (root.trim() && !busy) connect();
            }}
          >
            <label className="sf-field">
              {ui('Engine')}
              <select
                value={kind}
                onChange={(e) => {
                  chooseKind(e.target.value as Kind);
                  fail('');
                }}
                disabled={!!busy}
              >
                {Object.entries(engineNames).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="sf-field">
              <label htmlFor="eb-folder">{ui('Game folder')}</label>
              <div className="sf-line">
                <input
                  id="eb-folder"
                  value={root}
                  placeholder={ui('Full folder path')}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={4096}
                  disabled={!!busy}
                  onChange={(e) => {
                    chooseRoot(e.target.value);
                    fail('');
                  }}
                />
                {picker && (
                  <button type="button" className="sf-btn" disabled={!!busy} onClick={browse}>
                    <FolderOpen />
                    {ui('Browse')}
                  </button>
                )}
              </div>
              <small>
                {ui('Look for')} {hint[kind]}
              </small>
            </div>
            <p>
              {ui('Studio lists scenes without running scripts. Only this session can use the connection.')}
            </p>
            <div className="sf-line">
              <button className="sf-btn" type="button" disabled={!!busy} onClick={leave}>
                {ui('Cancel')}
              </button>
              <button className="sf-btn primary push" type="submit" disabled={!root.trim() || !!busy}>
                <PlugZap />
                {ui('Connect game')}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="eb-connection sf-line">
              <FolderOpen />
              <span title={game.root} dir="auto">
                {game.root.split(/[\\/]/).pop() || engineName}
              </span>
              <small>
                {game.scenes.length} {ui(game.scenes.length === 1 ? 'scene' : 'scenes')}
              </small>
              {game.playing && (
                <button className="sf-btn" disabled={!!busy} onClick={stop}>
                  <Square />
                  {ui('Stop preview')}
                </button>
              )}
              <button className="sf-btn push" onClick={() => refresh(game)} disabled={!!busy}>
                <RefreshCw />
                {ui('Refresh')}
              </button>
              <button className="sf-btn" onClick={disconnect} disabled={!!busy}>
                <Unplug />
                {ui('Disconnect')}
              </button>
            </div>
            {game.limited && <p>{ui('Only the first 1,000 scenes or 25,000 files are indexed.')}</p>}
            <fieldset className="sf-stack eb-main" disabled={!!busy}>
              <div className="eb-pair">
                <label className="sf-field">
                  {ui('Game scene')}
                  <select
                    value={selection.path ?? ''}
                    disabled={!game.scenes.length}
                    onChange={(e) => {
                      const path = e.target.value;
                      pick({ camera: '', node: '', plugin: '' });
                      work('inspect', (s) => inspect(game, path, s));
                    }}
                  >
                    {!game.scenes.length && <option value="">{ui('No matching scenes')}</option>}
                    {game.scenes.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label className="sf-field">
                  {ui('Game Bible requirement')}
                  <select
                    value={section?.id ?? ''}
                    onChange={(e) => pick({ section: e.target.value || 'none', review: '', plugin: '' })}
                  >
                    <option value="">{ui('No linked requirement')}</option>
                    {visible.sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {!!section?.text && (
                <details className="eb-context">
                  <summary>
                    <FileText />
                    {ui('Read requirement')}
                    <ChevronRight />
                  </summary>
                  <div className="ct-markdown" dir="auto">
                    {requirement}
                  </div>
                </details>
              )}
              <div className="sf-line eb-tabs">
                <button
                  className="sf-btn"
                  aria-pressed={!inRun && !inKit}
                  onClick={() => pick({ run: false, kit: false })}
                >
                  <Boxes />
                  {ui('Inspect')}
                </button>
                {canRun && (
                  <button
                    className="sf-btn"
                    aria-pressed={!!inRun}
                    onClick={() => pick({ run: true, kit: false })}
                  >
                    <Play />
                    {ui('Run & compare')}
                  </button>
                )}
                {kit && (
                  <button
                    className="sf-btn"
                    aria-pressed={inKit}
                    onClick={() => pick({ run: false, kit: true })}
                  >
                    <Camera />
                    {ui('Capture kit')}
                  </button>
                )}
                {onImplement && (
                  <button
                    className="sf-btn push"
                    disabled={!section}
                    onClick={() => {
                      if (section) {
                        leave();
                        onImplement(section.id, section.id === focus.section ? focus.prompt : undefined);
                      }
                    }}
                  >
                    <Code2 />
                    {ui('Implement in game')}
                  </button>
                )}
              </div>
              {scene && kit && inKit ? (
                <CaptureKit
                  key={[scene.path, section?.id].join('/')}
                  editor={editor}
                  token={game.token}
                  scene={scene}
                  engine={kit}
                  selected={selection.plugin ?? ''}
                  select={(plugin) => pick({ plugin })}
                  section={section}
                  review={review}
                  reviews={reviews}
                  chooseReview={(review) => pick({ review })}
                  work={work}
                  done={captured}
                />
              ) : scene && inRun ? (
                <div className="sf-stack eb-run">
                  <div className="eb-pair">
                    {game.kind === 'godot' && (
                      <label className="sf-field">
                        {ui('Camera')}
                        <select value={camera} onChange={(e) => pick({ camera: e.target.value })}>
                          <option value="">{ui('Game camera')}</option>
                          {scene.cameras.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="sf-field">
                      {ui('Compare destination')}
                      <select value={review?.id ?? ''} onChange={(e) => pick({ review: e.target.value })}>
                        <option value="">{ui(section ? 'New review' : 'Select review')}</option>
                        {reviews.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="sf-field">
                      {ui('Resolution')}
                      <select
                        value={size}
                        onChange={(e) =>
                          pick({ size: e.target.value, second: e.target.value === second ? '' : second })
                        }
                      >
                        {resolutions.map((s) => (
                          <option key={s} value={s}>
                            {s.replace('x', ' × ')}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="sf-field">
                      {ui('Second capture')}
                      <select value={second} onChange={(e) => pick({ second: e.target.value })}>
                        <option value="">{ui('None')}</option>
                        {resolutions
                          .filter((s) => s !== size)
                          .map((s) => (
                            <option key={s} value={s}>
                              {s.replace('x', ' × ')}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="sf-field">
                      {ui('Capture after')}
                      <select value={frames} onChange={(e) => pick({ frames: Number(e.target.value) })}>
                        {[1, 10, 30, 60, 120, 240].map((n) => (
                          <option key={n} value={n}>
                            {n}
                            {ui(' frames')}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {!section && !review && (
                    <p>{ui('Select a requirement or a review to save screenshots.')}</p>
                  )}
                  {ready ? (
                    <label className="eb-trust">
                      <input type="checkbox" checked={trusted} onChange={(e) => trust(e.target.checked)} />
                      <span>
                        {ui('I trust this game and allow its scripts to run on this computer.')}
                        <small>{game.executable || ui('Built index.html with local assets only')}</small>
                      </span>
                    </label>
                  ) : (
                    <p className="problem">
                      {ui('Set STUDIO_GODOT to a Godot 4 executable and restart Studio.')}
                    </p>
                  )}
                  <div className="sf-line eb-actions">
                    {linkUrl && (
                      <a className="sf-btn" href={linkUrl} target="_blank" rel="noopener noreferrer">
                        {ui('Open in a separate tab')}
                        <ExternalLink />
                      </a>
                    )}
                    <button
                      className="sf-btn push"
                      disabled={!ready || !trusted || game.playing}
                      onClick={() => run('play')}
                    >
                      <Play />
                      {ui('Play scene')}
                    </button>
                    <button
                      className="sf-btn primary"
                      disabled={!ready || !trusted || (!section && !review)}
                      onClick={() => run('capture')}
                    >
                      <Camera />
                      {ui(second ? 'Capture both sizes' : 'Capture & compare')}
                    </button>
                  </div>
                </div>
              ) : scene ? (
                <Inspector
                  key={[scene.hash, scene.path, section?.id].join('/')}
                  scene={scene}
                  selected={selection.node}
                  choose={(node) => pick({ node })}
                  editable={game.kind === 'godot'}
                  section={section}
                  propose={(data, done) =>
                    work('propose', async (signal) => {
                      const { revision } = await editor.flush();
                      done(
                        await send<Proposal>(
                          'propose',
                          {
                            ...data,
                            token: game.token,
                            revision,
                            hash: scene.hash,
                            path: scene.path,
                            section: section?.id,
                          },
                          signal,
                        ),
                      );
                    })
                  }
                  apply={(p) => write('apply', p.ticket, p.revision)}
                />
              ) : null}
              {!canRun && !busy && !inKit && (
                <div className="sf-line eb-actions">
                  <p>
                    {ui(
                      kit
                        ? 'Use Capture kit to bring back a frame from your editor.'
                        : 'Play and capture support Godot text scenes and static web builds.',
                    )}
                  </p>
                  <button
                    className="sf-btn push"
                    onClick={() => {
                      leave();
                      openDelivery();
                    }}
                  >
                    {ui('Engine files')}
                  </button>
                </div>
              )}
              {!inRun && recovery && (
                <div className="eb-recovery">
                  {restore ? (
                    <div className="sf-stack">
                      <div className="sf-line">
                        <b>{ui('Restore previous value?')}</b>
                        <button className="sf-btn push" onClick={() => confirm(false)}>
                          {ui('Cancel')}
                        </button>
                        <button className="sf-btn primary" onClick={() => write('restore', recovery.id)}>
                          <Undo2 />
                          {ui('Restore scene')}
                        </button>
                      </div>
                      <Diff change={recovery.change} reverse />
                    </div>
                  ) : (
                    <div className="sf-line">
                      <span title={recovery.path}>
                        {recovery.path} · {recovery.change.name}.{recovery.change.key}
                      </span>
                      <button
                        className="sf-btn push"
                        disabled={stale}
                        onClick={() => {
                          confirm(true);
                          fail('');
                          notify('');
                        }}
                      >
                        <Undo2 />
                        {ui('Restore previous value')}
                      </button>
                    </div>
                  )}
                  {stale && <p>{ui('This scene changed outside Studio. Restore is unavailable.')}</p>}
                </div>
              )}
            </fieldset>
          </>
        )}
        {busy && (
          <div className="sf-line" role="status">
            <LoaderCircle className="animate-spin" />
            {ui(
              busy === 'capture'
                ? 'Capturing the game…'
                : busy === 'connect' || busy === 'refresh'
                  ? 'Finding scenes…'
                  : 'Working…',
            )}
            {['capture', 'browse'].includes(busy) && (
              <button className="sf-btn push" onClick={() => pending.current?.abort()}>
                {ui('Cancel')}
              </button>
            )}
          </div>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <div className="sf-line good" role="status">
            <Check />
            {notice}
          </div>
        )}
      </div>
    </Dialog>
  );
}

function Inspector({
  scene,
  editable,
  selected,
  section,
  choose,
  propose,
  apply,
}: {
  scene: Scene;
  editable: boolean;
  selected?: string;
  section?: Section;
  choose: (path: string) => void;
  propose: (
    data: { node: string; key: string; value: Property['value'] },
    done: (p: Proposal) => void,
  ) => void;
  apply: (p: Proposal) => void;
}) {
  const ui = useText();
  const [filter, search] = useState('');
  const matches = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q
      ? scene.nodes.filter((n) => (n.path + ' ' + n.name + ' ' + n.type).toLowerCase().includes(q))
      : scene.nodes;
  }, [scene, filter]);
  const node =
    matches.find((n) => n.path === selected) ??
    matches.find((n) => n.properties.some((p) => p.key === 'text')) ??
    matches.find((n) => n.properties.length) ??
    matches[0];
  const start = Math.max(0, Math.floor(matches.indexOf(node) / 150) * 150);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = list.current;
    const current = box?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (!box || !current) return;
    const reveal = () => {
      const top = current.offsetTop,
        bottom = top + current.offsetHeight;
      if (top < box.scrollTop || bottom > box.scrollTop + box.clientHeight)
        box.scrollTop = Math.max(0, top - (box.clientHeight - current.offsetHeight) / 2);
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(box);
    return () => resize.disconnect();
  }, [matches, node]);
  if (!scene.nodes.length)
    return (
      <div className="sf-info">
        <b className="sf-path">{scene.path}</b>
        <p>
          {ui('File information only')} · {scene.size.toLocaleString()} {ui('bytes')}
        </p>
      </div>
    );
  return (
    <div className="eb-inspect">
      <div className="eb-tree">
        <label className="sf-line">
          <Search />
          <input
            type="search"
            aria-label={ui('Search nodes')}
            placeholder={ui('Search nodes')}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div ref={list} className="sf-scroll">
          {start > 0 && (
            <button onClick={() => choose(matches[start - 1].path)}>{ui('Earlier nodes')}</button>
          )}
          {matches.slice(start, start + 150).map((n) => (
            <button
              key={n.path}
              title={n.path + ' · ' + n.type}
              aria-pressed={n === node}
              style={{
                paddingLeft:
                  10 + (editable && n.path !== '.' ? Math.min(n.path.split('/').length, 5) * 11 : 0),
              }}
              onClick={() => choose(n.path)}
            >
              {n.type.startsWith('Camera') ? <Camera /> : <Boxes />}
              <span>{n.name}</span>
              <small>{n.type}</small>
            </button>
          ))}
          {matches.length > start + 150 && (
            <button onClick={() => choose(matches[start + 150].path)}>{ui('Later nodes')}</button>
          )}
          {!matches.length && <p>{ui('No matching nodes')}</p>}
        </div>
      </div>
      {node && (
        <NodeEditor
          key={node.path}
          node={node}
          canEdit={editable && !!section}
          editable={editable}
          propose={propose}
          apply={apply}
        />
      )}
    </div>
  );
}

const print = (value: Property['value']) =>
  typeof value === 'string'
    ? JSON.stringify(value)
    : Array.isArray(value)
      ? '(' + value.join(', ') + ')'
      : String(value);

function Diff({ change, reverse = false }: { change: Change; reverse?: boolean }) {
  const ui = useText();
  const { before, after, name, key, line } = change;
  return (
    <div className="eb-diff">
      <small>
        {name}.{key} · {ui('Scene line')} {line}
      </small>
      <del>− {print(reverse ? after : before)}</del>
      <ins>+ {print(reverse ? before : after)}</ins>
    </div>
  );
}

function NodeEditor({
  node,
  canEdit,
  editable,
  propose,
  apply,
}: {
  node: Node;
  canEdit: boolean;
  editable: boolean;
  propose: (
    data: { node: string; key: string; value: Property['value'] },
    done: (p: Proposal) => void,
  ) => void;
  apply: (p: Proposal) => void;
}) {
  const ui = useText();
  const [key, choose] = useState(
    node.properties.find((p) => p.key === 'text')?.key ?? node.properties[0]?.key,
  );
  const property = node.properties.find((p) => p.key === key);
  const [values, enter] = useState<string[]>();
  const [patch, review] = useState<Proposal>();
  const original = property?.value;
  const value = values ?? (Array.isArray(original) ? original.map(String) : [String(original)]);
  const desired = Array.isArray(original)
    ? (value.map(Number) as [number, number])
    : typeof original === 'number'
      ? Number(value[0])
      : value[0];
  const valid =
    typeof original === 'string' ||
    value.every((v) => v.trim() !== '' && Number.isFinite(Number(v)) && Math.abs(Number(v)) <= 1000000);
  return (
    <div className="sf-stack eb-properties">
      <div>
        <h3 dir="auto">{node.name}</h3>
        <small className="sf-path">
          {node.type} · {node.path}
        </small>
      </div>
      {patch ? (
        <>
          <Diff change={patch.change} />
          <div className="sf-line eb-actions">
            <button className="sf-btn" onClick={() => review(undefined)}>
              {ui('Back')}
            </button>
            <button className="sf-btn primary push" onClick={() => apply(patch)}>
              <Check />
              {ui('Apply to scene')}
            </button>
          </div>
        </>
      ) : property ? (
        <>
          <div className="eb-pair">
            <label className="sf-field">
              {ui('Property')}
              <select
                value={key}
                onChange={(e) => {
                  choose(e.target.value);
                  enter(undefined);
                }}
              >
                {node.properties.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.key}
                  </option>
                ))}
              </select>
            </label>
            <div className="sf-field">
              <span>{ui('Current value')}</span>
              <code title={print(property.value)}>{print(property.value)}</code>
            </div>
          </div>
          {canEdit ? (
            <>
              <div className="eb-pair">
                {value.map((v, i) => (
                  <label className="sf-field" key={i}>
                    {ui('New value')}
                    {value.length === 2 ? (i === 0 ? ' · X' : ' · Y') : ''}
                    <input
                      value={v}
                      type={typeof original === 'string' ? 'text' : 'number'}
                      maxLength={512}
                      step="any"
                      min={-1000000}
                      max={1000000}
                      onChange={(e) => enter(value.map((item, j) => (i === j ? e.target.value : item)))}
                    />
                  </label>
                ))}
              </div>
              <div className="sf-line eb-actions">
                <small>
                  {ui('Apply changes one property at a time. Only the latest change can be restored.')}
                </small>
                <button
                  className="sf-btn primary push"
                  disabled={!valid || JSON.stringify(desired) === JSON.stringify(original)}
                  onClick={() => propose({ node: node.path, key, value: desired }, review)}
                >
                  {ui('Review change')}
                </button>
              </div>
            </>
          ) : (
            <p>{ui('Choose a Game Bible requirement to edit a scene property.')}</p>
          )}
        </>
      ) : (
        <p>
          {ui(
            editable
              ? 'No editable values on this node. Select a label, position or control.'
              : 'This outline is read-only. Use the game editor to edit these objects.',
          )}
        </p>
      )}
    </div>
  );
}
