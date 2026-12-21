import { useRef, useState } from 'react';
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

export function useEngine(editor: Editor) {
  const [modal, show] = useState<'connection' | 'capture' | 'play' | null>(null);
  const [error, fail] = useState('');
  const [working, setWorking] = useState(false);
  const [playUrl, play] = useState('');
  const [build, identify] = useState('');
  const abort = useRef<AbortController | null>(null);
  const { project } = editor;
  const connection = project.connection;
  const enabled = connection?.connected && !connection.error;
  function close() {
    if (working) return;
    show(null);
    fail('');
    play('');
  }
  async function run(action: 'connection' | 'capture' | 'play', r?: Review, external?: File) {
    if (working) return;
    setWorking(true);
    show(action);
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
        editor.replace({ ...item, connection: info });
      } else if (action === 'capture' && r) {
        const updated = await capture(item, r, ctrl.signal);
        editor.replace(updated);
        show(null);
      } else if (action === 'play') {
        const result = await api<{ url: string; build: string }>(root + '/play', {
          route: r?.route ?? 'arrival',
        });
        if (new URL(result.url).hostname !== '127.0.0.1') throw Error('Unexpected preview origin.');
        identify(result.build);
        play(result.url);
      }
    } catch (e) {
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
              <h3>Three.js · Ferry Gate</h3>
              <b className={enabled ? 'good' : ''}>
                {enabled ? '已連接' : connection?.error ? '需要處理' : '未連接'}
              </b>
            </div>
            {connection?.error && <p className="problem">{connection.error}</p>}
            <p>
              只載入相容的渡輪範例資料，遊戲使用獨立的本機網址。選取檔案後只會建立私人副本，不會改動來源檔或執行其他專案的腳本。
            </p>
            {enabled && (
              <Info>
                版本 {connection?.build?.slice(0, 12)} · 木箱 X = {connection?.x} m<br />
                <span className="sf-path">.studio/projects/{project.id}/game/dock.scene.json</span>
              </Info>
            )}
            {enabled && (
              <button className="sf-btn primary" onClick={() => run('play')} disabled={working}>
                <Play />
                開啟試玩
              </button>
            )}
            {enabled && (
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
                  連接本機渡輪範例
                </>
              )}
            </button>
            {!connection?.connected && (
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
            {modal === 'capture' ? '等候指定鏡頭，核對引路燈和兩條通道…' : '處理中…'}
          </div>
        )}
        {working && modal === 'capture' && (
          <button className="sf-btn" onClick={() => abort.current?.abort()}>
            取消擷取
          </button>
        )}
        {playUrl && (
          <>
            <h3>渡輪閘口 · {build.slice(0, 8)}</h3>
            <p>用 WASD 或方向鍵繞過中間護欄，抵達 03 號閘口。C 切換入場與回望，R 重新開始。</p>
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
