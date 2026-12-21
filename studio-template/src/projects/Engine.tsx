import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Play, Plug, AlertTriangle, LogOut, ArrowUpRight } from 'lucide-react';
import {
  api,
  download,
  projectPath,
  message,
  request,
  type Connection,
  type Project,
  type Review,
  type Version,
} from './api';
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
function playerWindow() {
  const tab = window.open('about:blank', '_blank');
  if (tab) {
    tab.opener = null;
    tab.document.title = 'Opening game…';
    tab.document.body.style.cssText =
      'background:#0c1925;color:#eadab6;display:grid;place-items:center;height:100dvh;margin:0;font:16px system-ui';
    tab.document.body.textContent = '正在準備遊戲…';
  }
  return tab;
}
async function launch(item: Project, r?: Review) {
  const result = await api<Launch>(projectPath(item.id) + '/play', {
    route: r?.route ?? 'arrival',
    reviewId: r?.id,
  });
  const url = new URL(result.url);
  if (
    url.protocol !== 'http:' ||
    url.hostname !== '127.0.0.1' ||
    url.origin === location.origin ||
    url.username ||
    url.password ||
    !/^\/[0-9a-f]{36}\/$/.test(url.pathname)
  )
    throw Error('Unexpected preview origin.');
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
) {
  const [modal, show] = useState<'connection' | 'capture' | 'play' | null>(null);
  const [error, fail] = useState('');
  const [working, setWorking] = useState(false);
  const [playUrl, play] = useState('');
  const [build, identify] = useState('');
  const abort = useRef<AbortController | null>(null);
  const { project } = editor;
  const connection = project.connection;
  const enabled = connection?.connected && !connection.error;
  const [ticket, watch] = useState(() => previousTicket(project.id));
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get('blocked') === '1') {
      url.searchParams.delete('blocked');
      history.replaceState({}, '', url);
      notify('瀏覽器阻擋了試玩分頁。按 Play 再試，或選擇「在獨立分頁試玩」。');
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
          live.current.notify('試玩畫面已儲存。請匯出目前的草稿，再重新開啟專案核對。');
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
        if (external && external.size > 16000) throw Error('只接受 Ferry Gate 的 dock.scene.json。');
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
      fail(ctrl.signal.aborted ? '已要求停止。若已完成擷取，請重開專案核對。' : message(e));
    } finally {
      setWorking(false);
      abort.current = null;
    }
  }
  function controls(r: Review) {
    return enabled ? (
      <>
        <button className="sf-btn" disabled={working} onClick={() => run('play', r)}>
          <Play />
          試玩
        </button>
        <button className="sf-btn primary" disabled={working} onClick={() => run('capture', r)}>
          <Camera />
          擷取實機
        </button>
      </>
    ) : (
      <button className="sf-btn" onClick={() => show('connection')}>
        <Plug />
        連接引擎
      </button>
    );
  }
  const panel = modal && (
    <Dialog
      title={
        modal === 'connection'
          ? 'Project connections'
          : modal === 'capture'
            ? 'Three.js · 擷取實機'
            : 'Three.js · 試玩'
      }
      close={close}
    >
      <div className="sf-stack">
        {modal === 'connection' && (
          <>
            <div className="sf-line spread">
              <h3>{connection?.external ? '螢火橋 · Three.js' : 'Three.js · Ferry Gate'}</h3>
              <b className={enabled ? 'good' : ''}>
                {enabled ? '已連接' : connection?.error ? '需要處理' : '未連接'}
              </b>
            </div>
            {connection?.error && <p className="problem">{connection.error}</p>}
            {connection?.external ? (
              <Info>
                外部遊戲 · ../HotaruCrossing/　{connection.build?.slice(0, 8)}
                <p>
                  Studio 只讀取這個範例。試玩時按 C 把當刻的畫面送回 Compare。AI 可以討論畫面，無權修改遊戲。
                </p>
              </Info>
            ) : (
              <>
                <p>只使用渡輪範例的私人副本，不會改動選取的原檔。</p>
                {enabled && (
                  <Info>
                    版本 {connection?.build?.slice(0, 12)} · 木箱 X = {connection?.x} m<br />
                    <span className="sf-path">.studio/projects/{project.id}/game/dock.scene.json</span>
                  </Info>
                )}
              </>
            )}
            {enabled && (
              <button className="sf-btn primary" onClick={() => run('play')} disabled={working}>
                <Play />
                開啟試玩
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
                匯出目前場景設定
              </button>
            )}
            <button className="sf-btn" onClick={() => run('connection')} disabled={working}>
              {connection?.connected ? (
                <>
                  <LogOut />
                  中斷連接（保留檔案）
                </>
              ) : (
                <>
                  <Plug />
                  {connection?.external ? '重新連接螢火橋' : '連接本機渡輪範例'}
                </>
              )}
            </button>
            {!connection?.connected && !connection?.external && (
              <label className="sf-field">
                或選取相容的 dock.scene.json（新專案）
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
            )}
            <small>只有手動擷取或已授權的修正會執行測試。Godot、Unity 和 Unreal 尚未接入。</small>
          </>
        )}
        {working && (
          <div className="sf-info" role="status">
            {modal === 'capture'
              ? connection?.external
                ? '正在從外部遊戲擷取畫面…'
                : '等候指定鏡頭，核對引路燈和兩條通道…'
              : '處理中…'}
          </div>
        )}
        {working && modal === 'capture' && (
          <button className="sf-btn" onClick={() => abort.current?.abort()}>
            取消擷取
          </button>
        )}
        {playUrl && (
          <>
            <h3>
              {connection?.external ? '螢火橋' : '渡輪閘口'} · {build.slice(0, 8)}
            </h3>
            <p>瀏覽器未能自動開啟試玩，按下面的按鈕開始。</p>
            <a href={playUrl} target="_blank" rel="noopener noreferrer" className="sf-btn primary">
              在獨立分頁試玩 <ArrowUpRight />
            </a>
            <small>這個網址只提供此版本遊戲，重新試玩或 30 分鐘後失效。</small>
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
    panel,
    controls,
    connect: () => show('connection'),
    play: (r?: Review) => (enabled ? void run('play', r) : show('connection')),
    enabled,
  };
}

export function Evidence({ project, version }: { project: Project; version: Version }) {
  const proof = project.proofs?.[version.id];
  if (version.source !== 'capture') return null;
  if (!proof) return <div className="sf-info">無法核實這張圖的擷取紀錄。</div>;
  if (proof.mode)
    return (
      <details className="rv-proof">
        <summary>
          <b className="good">
            <Check />
            {proof.mode === 'play' ? '試玩截圖' : '實機重拍'} ·{' '}
            {['茶屋', '送火', '點燈', '許願'][proof.stage]}
          </b>
          <span>
            螢火橋 · {proof.size.join(' × ')} · {proof.build.slice(0, 8)}
          </span>
          {project.connection?.build !== proof.build && <span>歷史版本</span>}
          <span className="push">擷取紀錄 ▾</span>
        </summary>
        <div>
          <p>
            Three.js · HotaruCrossing · {new Date(proof.captured).toLocaleString('zh-HK')} ·{' '}
            {proof.time.toFixed(2)} s
          </p>
          <p>
            角色 ({proof.player.x.toFixed(2)}, {proof.player.z.toFixed(2)}) · 俯角 {proof.camera.pitch}° ·
            種子 {proof.seed}
          </p>
          <p>試玩時按 C 便可把當刻的遊戲畫面帶回此頁。擷取不包含操作介面。</p>
        </div>
      </details>
    );
  const { light, paths } = proof;
  const clear = light.visible === light.total && light.lit === light.total;
  return (
    <details className="rv-proof">
      <summary>
        <b className={clear ? 'good' : 'problem'}>
          {clear ? <Check /> : <AlertTriangle />} 引路燈 · {light.visible}/{light.total} 可見
        </b>
        <b className="good">{Number(paths.west.won) + Number(paths.east.won)} / 2 通道</b>
        <span>
          Three.js · {proof.view} · {proof.build.slice(0, 8)}
        </span>
        {project.connection?.build !== proof.build && <span>歷史版本</span>}
        <span className="push">擷取紀錄 ▾</span>
      </summary>
      <div>
        <p>
          {proof.size.join(' × ')} · {proof.time} s · 種子 {proof.seed} ·{' '}
          {new Date(proof.captured).toLocaleString('zh-HK')}
        </p>
        <p>
          木箱 X = {proof.crate} m　|　亮色像素採樣 {light.lit}/{light.total}　|　俯角 {proof.camera.pitch}
          °　|　水平角 {proof.camera.yaw}°
        </p>
        {(['west', 'east'] as const).map((dir) => (
          <p key={dir}>
            {dir === 'west' ? '西' : '東'}側 {paths[dir].won ? '抵達' : '受阻'}　
            {paths[dir].steps.map(([key, t]) => key.replace('Key', '') + ' × ' + t + ' 幀').join(' → ')}
          </p>
        ))}
        <p>以真實鍵盤事件及 60 Hz 固定步進檢查。可見度取自場景射線和像素，並非玩家理解度。</p>
        <small>
          renderer {proof.engineRevision.slice(0, 12)} · evidence {proof.id}
        </small>
      </div>
    </details>
  );
}
