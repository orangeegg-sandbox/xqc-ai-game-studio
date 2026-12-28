import { textNow, useLanguage } from '../language';
import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Play, Plug, AlertTriangle, LogOut, ArrowUpRight, FolderOpen } from 'lucide-react';
import { engineNames } from '../../projects/design.mjs';
import { useExistingGame } from './EngineBridge';
import {
  api,
  isGuest,
  download,
  projectPath,
  message,
  request,
  type Connection,
  type Project,
  type Review,
  type Version,
} from './api';
import { serviceText } from './serviceText';
import { Dialog, Info } from './ui';
import type { usePlan } from './usePlan';
import './engine.css';

type Editor = ReturnType<typeof usePlan>;
export async function capture(project: Project, r: Review, signal?: AbortSignal): Promise<Project> {
  const res = await request(
    projectPath(project.id) + '/capture',
    { revision: project.revision, reviewId: r.id },
    signal,
  );
  return res.json();
}

type Launch = { url: string; build: string; ticket?: string; reviewId?: string };
type ReturnTicket = { ticket: string; reviewId: string; until: number };
const ticketKey = (id: string) => 'studio:play:' + id;
function remember(id: string, info: ReturnTicket | null) {
  try {
    if (info) sessionStorage.setItem(ticketKey(id), JSON.stringify(info));
    else sessionStorage.removeItem(ticketKey(id));
  } catch {}
}
function previousTicket(id: string): ReturnTicket | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(ticketKey(id)) ?? 'null');
    if (saved?.until > Date.now() && typeof saved.ticket === 'string' && typeof saved.reviewId === 'string')
      return saved;
  } catch {}
  return null;
}
export const openHotaru = () => api<Project>('projects', { example: 'hotaru' });

// Reserve a window in the click handler, before waiting for the local service.
// The game uses a separate loopback origin and never receives the Studio session.
export function playerWindow() {
  const tab = window.open('about:blank', '_blank');
  if (tab) {
    tab.opener = null;
    tab.document.title = 'Opening game…';
    tab.document.body.style.cssText =
      'background:#0c1925;color:#eadab6;display:grid;place-items:center;height:100dvh;margin:0;font:16px system-ui';
    tab.document.body.textContent = textNow('Preparing game…');
  }
  return tab;
}
export function verifiedPlayer(address: string) {
  const url = new URL(address);
  if (
    isGuest &&
    url.origin === location.origin &&
    !url.username &&
    !url.password &&
    /^\/preview\/[0-9a-f]{36}\/$/.test(url.pathname) &&
    !url.search &&
    !url.hash
  )
    return url;
  if (
    isGuest ||
    url.protocol !== 'http:' ||
    url.hostname !== '127.0.0.1' ||
    !url.port ||
    url.origin === location.origin ||
    url.username ||
    url.password ||
    !/^\/[0-9a-f]{36}\/$/.test(url.pathname)
  )
    throw Error('Unexpected preview origin.');
  return url;
}
async function launch(item: Project, r?: Review) {
  const result = await api<Launch>(projectPath(item.id) + '/play', {
    route: r?.route ?? 'arrival',
    reviewId: r?.id,
  });
  verifiedPlayer(result.url);
  const info =
    result.ticket && result.reviewId
      ? { ticket: result.ticket, reviewId: result.reviewId, until: Date.now() + 30 * 60 * 1000 }
      : null;
  remember(item.id, info);
  return { ...result, info };
}
export async function launchHotaru() {
  const tab = playerWindow();
  try {
    const item = await openHotaru();
    const r = item.plan.reviews[0];
    const target = '/?project=' + item.id + '&view=reviews&review=' + r.id;
    if (tab && !tab.closed) {
      const result = await launch(item, r);
      tab.location.replace(result.url);
      location.assign(target);
    } else location.assign(target + '&blocked=1');
  } catch (e) {
    tab?.close();
    throw e;
  }
}

export function useEngine(
  editor: Editor,
  reviewFrame: (review: string) => void,
  notify: (text: string) => void,
  openDelivery: () => void,
  onImplement?: (sectionId: string, prompt?: string) => void,
) {
  const { ui, language } = useLanguage();
  const [modal, show] = useState<'connection' | 'capture' | 'play' | null>(null);
  const [error, fail] = useState('');
  const [working, setWorking] = useState(false);
  const [playUrl, play] = useState('');
  const [build, identify] = useState('');
  const abort = useRef<AbortController | null>(null);
  const { project } = editor;
  const game = useExistingGame({
    editor,
    openDelivery,
    onImplement,
    reviewFrame,
    playerWindow,
    verifiedPlayer,
  });
  const connection = project.connection;
  const bound = !!(connection?.external || connection?.connected || connection?.savedScene);
  const enabled = connection?.connected && !connection.error;
  const [ticket, watch] = useState(() => previousTicket(project.id));
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get('blocked') === '1') {
      url.searchParams.delete('blocked');
      history.replaceState({}, '', url);
      notify(ui('The browser blocked the game tab. Press Play again or open the game in a separate tab.'));
    }
  }, []);
  const live = useRef({ editor, reviewFrame, notify });
  live.current = { editor, reviewFrame, notify };
  useEffect(() => {
    if (!ticket || !connection?.external || !enabled) return;
    let stopped = false,
      busy = false;
    function finish() {
      remember(project.id, null);
      watch(null);
    }
    const collect = async () => {
      const active = live.current.editor;
      if (stopped || busy || !ticket || document.hidden || active.dirty) return;
      if (Date.now() > ticket.until) {
        finish();
        return;
      }
      busy = true;
      const revision = active.latest.current.revision;
      try {
        const result = await api<Project | null>(projectPath(project.id) + '/play-frame', {
          ticket: ticket.ticket,
          revision,
        });
        if (!result || stopped) return;
        finish();
        if (live.current.editor.dirty || live.current.editor.latest.current.revision !== revision) {
          live.current.notify(ui('Game frame saved. Export your draft before reopening this project.'));
          return;
        }
        live.current.editor.replace(result);
        live.current.reviewFrame(ticket.reviewId);
      } catch (e) {
        if (!stopped) {
          finish();
          live.current.notify(message(e));
        }
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(collect, 1600);
    window.addEventListener('focus', collect);
    document.addEventListener('visibilitychange', collect);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('focus', collect);
      document.removeEventListener('visibilitychange', collect);
    };
  }, [project.id, enabled, connection?.external, ticket]);
  function close() {
    if (working) return;
    show(null);
    fail('');
    play('');
  }
  async function run(action: 'connection' | 'capture' | 'play', r?: Review, external?: File) {
    if (working) return;
    const tab = action === 'play' ? playerWindow() : null;
    setWorking(true);
    if (!tab) show(action);
    fail('');
    play('');
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const item = await editor.flush();
      const root = projectPath(item.id);
      if (action === 'connection') {
        if (external && external.size > 16000)
          throw Error(ui('Only Ferry Gate dock.scene.json files are supported.'));
        const info = await api<Connection>(root + '/connect', {
          enabled: !connection?.connected,
          revision: item.revision,
          scene: external ? JSON.parse(await external.text()) : undefined,
        });
        remember(item.id, null);
        watch(null);
        editor.replace({ ...item, connection: info });
      } else if (action === 'capture' && r) {
        const updated = await capture(item, r, ctrl.signal);
        editor.replace(updated);
        show(null);
      } else if (action === 'play') {
        const result = await launch(item, r ?? item.plan.reviews[0]);
        watch(result.info);
        if (tab && !tab.closed) {
          tab.location.replace(result.url);
          show(null);
        } else {
          show('play');
          identify(result.build);
          play(result.url);
        }
      }
    } catch (e) {
      tab?.close();
      show(action);
      fail(
        ctrl.signal.aborted
          ? ui('Stop requested. If the capture finished, reopen the project to check.')
          : message(e),
      );
    } finally {
      setWorking(false);
      abort.current = null;
    }
  }
  function controls(r: Review) {
    if (isGuest) return null;
    if (!r.hudScreen && game.linked)
      return (
        <button className="sf-btn primary" onClick={() => game.open({ section: r.sections[0], review: r.id, run: true })}>
          {game.canPlay || game.canKit ? <Camera /> : <FolderOpen />}
          {ui(game.canPlay ? 'Run & compare' : game.canKit ? 'Capture kit' : 'Inspect scenes')}
        </button>
      );
    return enabled ? (
      <>
        <button className="sf-btn" disabled={working} onClick={() => run('play', r)}>
          <Play />
          {ui('Playtest')}
        </button>
        <button className="sf-btn primary" disabled={working} onClick={() => run('capture', r)}>
          <Camera />
          {ui('Capture game')}
        </button>
      </>
    ) : (
      <button className="sf-btn" onClick={() => show('connection')}>
        <Plug />
        {ui('Connect engine')}
      </button>
    );
  }
  const panel = modal && (
    <Dialog
      title={
        modal === 'connection'
          ? ui('Project connections')
          : modal === 'capture'
            ? ui('Three.js · Capture game')
            : ui('Three.js · Playtest')
      }
      close={close}
    >
      <div className="sf-stack">
        {modal === 'connection' && (
          <>
            {game.linked && (
              <div className="sf-line spread">
                <h3>{ui('Game folder')}</h3>
                <b className="good">{ui('Connected')}</b>
              </div>
            )}
            {!isGuest && (
              <button
                className={bound && !game.linked ? 'sf-btn' : 'sf-btn primary'}
                disabled={working}
                onClick={() => {
                  close();
                  game.open();
                }}
              >
                <FolderOpen />
                {game.linked
                  ? engineNames[game.linked] + ' · ' + ui('Inspect scenes')
                  : ui('Open existing game')}
              </button>
            )}
            <button
              className="sf-btn"
              onClick={() => {
                close();
                openDelivery();
              }}
            >
              {ui('Engine files')}
              {project.plan.start && ' · ' + ui('Play story preview')}
            </button>
            {(bound || connection?.error) && (
              <div className="sf-line spread">
                <h3>{connection?.external ? ui('Hotaru Crossing · Three.js') : ui('Three.js · Ferry Gate')}</h3>
                <b className={enabled ? 'good' : ''}>
                  {enabled ? ui('Connected') : connection?.error ? ui('Needs attention') : ui('Not connected')}
                </b>
              </div>
            )}
            {connection?.error && <p className="problem">{serviceText(connection.error, language)}</p>}
            {connection?.external ? (
              <Info>
                {ui('External game · ../HotaruCrossing/')}　{connection.build?.slice(0, 8)}
                <p>
                  {ui(
                    'Press C in the game to return a frame to Compare. Chat can discuss the image. The external game is read-only.',
                  )}
                </p>
              </Info>
            ) : bound ? (
              <>
                <p>
                  {ui('Studio uses a private copy of the ferry scene. Your selected file stays unchanged.')}
                </p>
                {enabled && (
                  <Info>
                    {ui('Build')} {connection?.build?.slice(0, 12)} {ui('· Crate X =')} {connection?.x} m
                    <br />
                    <span className="sf-path">.studio/projects/{project.id}/game/dock.scene.json</span>
                  </Info>
                )}
              </>
            ) : null}
            {enabled && (
              <button className="sf-btn primary" onClick={() => run('play')} disabled={working}>
                <Play />
                {ui('Start playtest')}
              </button>
            )}
            {enabled && !connection?.external && (
              <button
                className="sf-btn"
                disabled={working}
                onClick={async () => {
                  try {
                    const scene = await api(projectPath(project.id) + '/scene');
                    download(
                      'dock.scene.json',
                      new Blob([JSON.stringify(scene, null, 2) + '\n'], { type: 'application/json' }),
                    );
                  } catch (e) {
                    fail(message(e));
                  }
                }}
              >
                {ui('Export scene settings')}
              </button>
            )}
            {bound && (
              <button className="sf-btn" onClick={() => run('connection')} disabled={working}>
                {connection?.connected ? (
                  <>
                    <LogOut />
                    {ui('Disconnect and keep files')}
                  </>
                ) : (
                  <>
                    <Plug />
                    {connection?.external ? ui('Reconnect Hotaru Crossing') : ui('Reconnect saved scene')}
                  </>
                )}
              </button>
            )}
            {!isGuest && !bound && !game.linked && (
              <details className="engine-ferry-import">
                <summary>{ui('Import scene settings')}</summary>
                <label className="sf-field">
                  {ui('Import Ferry Gate scene')} · {ui('Import a compatible Three.js dock.scene.json')}
                  <input
                    type="file"
                    disabled={working}
                    accept=".json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void run('connection', undefined, f);
                    }}
                  />
                </label>
              </details>
            )}
          </>
        )}
        {working && (
          <div className="sf-info" role="status">
            {modal === 'capture'
              ? connection?.external
                ? ui('Capturing the external game…')
                : ui('Verifying the camera, guide light and both routes…')
              : ui('Working…')}
          </div>
        )}
        {working && modal === 'capture' && (
          <button className="sf-btn" onClick={() => abort.current?.abort()}>
            {ui('Cancel capture')}
          </button>
        )}
        {playUrl && (
          <>
            <h3>
              {connection?.external ? ui('Hotaru Crossing') : ui('Ferry Gate')} · {build.slice(0, 8)}
            </h3>
            <p>{ui('The game tab did not open automatically. Use the button below to start.')}</p>
            <a href={playUrl} target="_blank" rel="noopener noreferrer" className="sf-btn primary">
              {ui('Open in a separate tab')} <ArrowUpRight />
            </a>
            <small>
              {ui(
                'This link serves only this build. It expires after 30 minutes or when you start a new playtest.',
              )}
            </small>
          </>
        )}
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
  return {
    panel: (
      <>
        {panel}
        {game.panel}
      </>
    ),
    controls,
    linked: game.linked,
    existing: game.game,
    linkExisting: game.link,
    canPlay: game.canPlay,
    openExisting: game.open,
    name: game.linked ? engineNames[game.linked] : enabled ? 'Three.js' : undefined,
    connect: () => show('connection'),
    play: (r?: Review) =>
      game.linked && !r?.hudScreen
        ? game.open({ section: r?.sections[0], review: r?.id, run: game.canPlay })
        : enabled
          ? void run('play', r)
          : show('connection'),
    enabled,
  };
}

export function Evidence({ project, version }: { project: Project; version: Version }) {
  const { ui, language } = useLanguage();
  const proof = project.proofs?.[version.id];
  if (version.source !== 'capture') return null;
  if (!proof) return <div className="sf-info">{ui('The capture record could not be verified.')}</div>;
  if (proof.mode === 'native')
    return (
      <details className="rv-proof">
        <summary>
          <b className="good">
            <Check />
            {ui('Game capture')}
          </b>
          <span>
            {engineNames[proof.platform]} · {proof.size.join(' × ')} · {proof.build.slice(0, 8)}
          </span>
          <span className="push">{ui('Capture details ▾')}</span>
        </summary>
        <div>
          <p className="sf-path">{proof.scene}</p>
          <p>
            {proof.viewpoint || ui('Game camera')} · {proof.frame}
            {ui(' frames')} · {new Date(proof.captured).toLocaleString(language)}
          </p>
          <small>
            {proof.engineRevision} {ui('· evidence')} {proof.id}
          </small>
        </div>
      </details>
    );
  if (proof.mode)
    return (
      <details className="rv-proof">
        <summary>
          <b className="good">
            <Check />
            {proof.hudDraft
              ? ui('Draft capture')
              : proof.hudScreen
                ? ui('UI capture')
                : proof.mode === 'play'
                  ? ui('Playtest capture')
                  : ui('Game capture')}{' '}
            · {[ui('Teahouse'), ui('Carry fire'), ui('Light the lantern'), ui('Make a wish')][proof.stage]}
          </b>
          <span>
            {ui('Hotaru Crossing ·')} {proof.size.join(' × ')} · {proof.build.slice(0, 8)}
          </span>
          {!proof.hudDraft && project.connection?.build !== proof.build && (
            <span>{ui('Previous build')}</span>
          )}
          <span className="push">{ui('Capture details ▾')}</span>
        </summary>
        <div>
          <p>
            Three.js · HotaruCrossing · {new Date(proof.captured).toLocaleString(language)} ·{' '}
            {proof.time.toFixed(2)} s
          </p>
          <p>
            {ui('Player (')}
            {proof.player.x.toFixed(2)}, {proof.player.z.toFixed(2)}
            {ui(') · Pitch')} {proof.camera.pitch}
            {ui('° · Seed')} {proof.seed}
          </p>
          <p>{ui('Press C while playing to return a frame without the HUD to this page.')}</p>
        </div>
      </details>
    );
  const { light, paths } = proof;
  const clear = light.visible === light.total && light.lit === light.total;
  return (
    <details className="rv-proof">
      <summary>
        <b className={clear ? 'good' : 'problem'}>
          {clear ? <Check /> : <AlertTriangle />} {ui('Guide light ·')} {light.visible}/{light.total}{' '}
          {ui('visible')}
        </b>
        <b className="good">
          {Number(paths.west.won) + Number(paths.east.won)} {ui('/ 2 routes')}
        </b>
        <span>
          Three.js · {proof.view} · {proof.build.slice(0, 8)}
        </span>
        {!proof.hudDraft && project.connection?.build !== proof.build && <span>{ui('Previous build')}</span>}
        <span className="push">{ui('Capture details ▾')}</span>
      </summary>
      <div>
        <p>
          {proof.size.join(' × ')} · {proof.time} {ui('s · Seed')} {proof.seed} ·{' '}
          {new Date(proof.captured).toLocaleString(language)}
        </p>
        <p>
          {ui('Crate X =')} {proof.crate} {ui('m | Bright samples')} {light.lit}/{light.total}　
          {ui('| Pitch')} {proof.camera.pitch}
          {ui('° | Yaw')} {proof.camera.yaw}°
        </p>
        {(['west', 'east'] as const).map((dir) => (
          <p key={dir}>
            {dir === 'west' ? ui('West') : ui('East')}
            {ui(' route')} {paths[dir].won ? ui('Reached') : ui('Blocked')}　
            {paths[dir].steps
              .map(([key, t]) => key.replace('Key', '') + ' × ' + t + ui(' frames'))
              .join(' → ')}
          </p>
        ))}
        <p>
          {ui(
            'Routes use keyboard input at 60 Hz. Ray and pixel tests measure visibility, not player comprehension.',
          )}
        </p>
        <small>
          {ui('renderer')} {proof.engineRevision.slice(0, 12)} {ui('· evidence')} {proof.id}
        </small>
      </div>
    </details>
  );
}
