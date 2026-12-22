import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Box,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  Grid2X2,
  ImagePlus,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import { api, download, message, projectPath, request, uid, type Project } from './api';
import { useImage, Dialog, Picture } from './ui';
import {
  CharacterDraft,
  concept,
  defaults,
  names,
  type Character,
  type Slot,
  type Tools,
  type Version,
} from './CharacterDraft';
import type { Workspace } from './workspace';
import './characters.css';

type Props = { local: Workspace; demo: () => void; reference?: string; clearReference: () => void };
type Operation = 'create' | 'remix' | 'tools' | 'preview' | 'pack' | 'reset';
type Work = { edited: boolean; pending: boolean; version?: string };
type Saved = { project: Project; character: string; version: string };

function Frame({ src, index, slot }: { src?: string; index: number; slot: Slot }) {
  const rows = slot === 'traveler' ? 16 : 1;
  return (
    <span
      className="sc-frame"
      style={{
        backgroundImage: src ? 'url(' + src + ')' : 'none',
        backgroundSize: '800% ' + rows * 100 + '%',
        backgroundPosition:
          ((index % 8) / 7) * 100 +
          '% ' +
          (rows === 1 ? 0 : (Math.floor(index / 8) / (rows - 1)) * 100) +
          '%',
      }}
    />
  );
}
function Portrait({ id, item }: { id: string; item: Character }) {
  const src = useImage(id, item.versions.at(-1)!.atlas);
  return (
    <div className="sc-avatar">
      <Frame src={src} slot={item.slot} index={item.slot === 'traveler' ? 8 : 0} />
    </div>
  );
}
function Concept({
  id,
  slot,
  source,
  art,
  layout,
}: {
  id: string;
  slot: Slot;
  source?: string;
  art: string;
  layout: Version['layout'];
}) {
  const [sheet, toggle] = useState(false);
  const focus = !sheet && source === concept && layout === 'hotaru';
  return (
    <div className="sc-figure">
      <div className="sc-figure-top">
        <span>{sheet || !source ? '角色原稿' : '概念圖'}</span>
        {source && (
          <button className="sc-text" type="button" onClick={() => toggle(!sheet)}>
            <ArrowLeftRight />
            {sheet ? '看概念圖' : '看原稿'}
          </button>
        )}
      </div>
      <div className={'sc-concept ' + (focus ? 'closeup ' + slot : '')} data-view="concept">
        {focus ? (
          <div>
            <Picture id={id} blob={source} alt="概念圖角色" />
          </div>
        ) : (
          <Picture id={id} blob={sheet || !source ? art : source} alt={sheet ? '原稿視角' : '角色參考'} />
        )}
      </div>
    </div>
  );
}
function Animation({ id, item, v, source }: { id: string; item: Character; v: Version; source?: string }) {
  const atlas = useImage(id, v.atlas);
  const [moving, move] = useState(item.slot === 'traveler');
  const [lantern, light] = useState(false);
  const [dir, face] = useState(0);
  const [playing, play] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [cell, setCell] = useState(0);
  const traveler = item.slot === 'traveler';
  const offset = traveler ? 8 * (dir + (moving ? 4 : 0) + (lantern ? 8 : 0)) : 0;
  const index = offset + cell;
  useEffect(() => {
    if (!playing || !atlas) return;
    const t = window.setTimeout(() => setCell((i) => (i + 1) % 8), v.times[index]);
    return () => window.clearTimeout(t);
  }, [playing, atlas, index, v.times]);
  function inspect(index: number) {
    play(false);
    setCell((index + 8) % 8);
  }
  return (
    <>
      <div className="sc-pair">
        <Concept id={id} slot={item.slot} source={source} layout={v.layout} art={v.art} />
        <div className="sc-figure">
          <div className="sc-figure-top">
            <span>動畫預覽</span>
            <span>64 × 64 · {v.layers.length} 層</span>
          </div>
          <div className="sc-stage sc-checks" aria-label="角色動畫" data-current={index}>
            {atlas ? (
              <Frame src={atlas} index={index} slot={item.slot} />
            ) : (
              <small>{atlas === '' ? '圖集無法讀取' : '載入中…'}</small>
            )}
          </div>
        </div>
      </div>
      <div className="sc-anim">
        <div className="sf-line spread sc-toolbar">
          <div className="sf-line">
            <button className="ic" aria-label="上一格" onClick={() => inspect(cell - 1)}>
              <ChevronLeft />
            </button>
            <button
              className="sf-btn primary"
              onClick={() => play(!playing)}
              aria-label={playing ? '暫停動畫' : '播放動畫'}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button className="ic" aria-label="下一格" onClick={() => inspect(cell + 1)}>
              <ChevronRight />
            </button>
            <span className="sc-counter">
              {cell + 1} / 8 · {v.times[index]} ms
            </span>
          </div>
          {traveler && (
            <div className="sf-line sc-poses">
              <div className="sc-tabs">
                <button
                  aria-pressed={!moving}
                  onClick={() => {
                    move(false);
                    setCell(0);
                  }}
                >
                  待機
                </button>
                <button
                  aria-pressed={moving}
                  onClick={() => {
                    move(true);
                    setCell(0);
                  }}
                >
                  行走
                </button>
              </div>
              <button className="sf-btn" aria-pressed={lantern} onClick={() => light(!lantern)}>
                提燈
              </button>
              <select aria-label="方向" value={dir} onChange={(e) => face(Number(e.target.value))}>
                {['向右 →', '正面 ↓', '向左 ←', '背面 ↑'].map((label, i) => (
                  <option value={i} key={i}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="sc-strip" aria-label="動畫時間軸">
          {v.times.slice(offset, offset + 8).map((ms, i) => (
            <button
              key={i}
              type="button"
              title={'Frame ' + (i + 1) + ' · ' + ms + ' ms'}
              aria-label={'第 ' + (i + 1) + ' 格'}
              aria-pressed={i === cell}
              onClick={() => inspect(i)}
            >
              <Frame src={atlas} slot={item.slot} index={offset + i} />
              <span>{i + 1}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export default function Characters({ local: w, demo, reference, clearReference }: Props) {
  const editor = w.editor,
    p = w.plan;
  const chars = p.sprites?.characters ?? [];
  const starters = (['traveler', 'keeper'] as const).filter(
    (slot) => !chars.some((c) => c.slot === slot && c.versions.some((ver) => ver.layout === 'hotaru')),
  );
  const [choice, select] = useState(w.actorView.current.character);
  const [picked, version] = useState(w.actorView.current.version);
  const [initial, template] = useState<Slot>('traveler');
  const [mode, display] = useState<Operation | undefined>(() => (reference ? 'create' : undefined));
  const [tools, toolInfo] = useState<Tools>();
  const [busy, wait] = useState('');
  const [error, fail] = useState('');
  const [notice, hint] = useState('');
  const [work, mark] = useState<Work>();
  const [refresh, update] = useState(0);
  const [frame, preview] = useState('');
  const [route, view] = useState('');
  const abort = useRef<AbortController | null>(null);
  const opened = useRef(true);
  const guard = useRef(false);
  const current = useRef(editor);
  current.current = editor;
  const actor = chars.find((c) => c.id === choice) ?? chars[0];
  const v = actor?.versions.find((s) => s.id === picked) ?? actor?.versions.at(-1);
  const index = actor?.versions.findIndex((s) => s.id === v?.id) ?? 0;
  const syncIndex = actor?.versions.findIndex((s) => s.id === work?.version) ?? -1;
  const review = p.reviews.find((r) => r.id === (route || w.reviewId)) ?? p.reviews[0];
  const ready = !!(
    w.project.connection?.connected &&
    w.project.connection.external &&
    w.project.connection.actors?.traveler &&
    review
  );
  const active = actor && p.sprites?.equipped[actor.slot];
  const bundled =
    !!actor &&
    v?.layout === 'hotaru' &&
    v.origin === 'local' &&
    w.project.connection?.actors?.[actor.slot] === v.atlas &&
    !active;
  const source =
    v?.reference ??
    (v?.layout === 'hotaru' && p.reviews.some((r) => r.versions.some((q) => q.blob === concept))
      ? concept
      : undefined);
  const root = projectPath(w.id) + '/characters';
  useEffect(() => {
    opened.current = true;
    const controller = new AbortController();
    request(root, undefined, controller.signal)
      .then((r) => r.json())
      .then((t) => {
        if (opened.current) toolInfo(t);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(message(e));
      });
    return () => {
      opened.current = false;
      controller.abort();
      abort.current?.abort();
    };
  }, [root]);
  useEffect(() => {
    mark(undefined);
    if (!v) return;
    let stopped = false;
    function check() {
      api<Work>(root + '/' + v!.id + '/status')
        .then((info) => {
          if (!stopped) mark(info);
        })
        .catch((e) => {
          if (!stopped) fail(message(e));
        });
    }
    check();
    window.addEventListener('focus', check);
    return () => {
      stopped = true;
      window.removeEventListener('focus', check);
    };
  }, [root, v?.id, refresh]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => hint(''), 4800);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(
    () => () => {
      if (frame) URL.revokeObjectURL(frame);
    },
    [frame],
  );
  function dialog(next?: Operation) {
    if (guard.current) return;
    display(next);
    fail('');
    hint('');
    preview('');
    if (!next) clearReference();
  }
  function choose(c: string, key = '') {
    w.actorView.current = { character: c, version: key };
    select(c);
    version(key);
    hint('');
    fail('');
  }
  async function perform<T>(label: string, run: (signal: AbortSignal) => Promise<T>) {
    if (guard.current) return;
    guard.current = true;
    wait(label);
    fail('');
    hint('');
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      return await run(ctrl.signal);
    } catch (e) {
      if (opened.current)
        fail(ctrl.signal.aborted ? '已停止。已交給模型的工作可能已使用額度，沒有自動重試。' : message(e));
    } finally {
      guard.current = false;
      abort.current = null;
      if (opened.current) wait('');
    }
  }
  async function op(action: string, data: object, signal: AbortSignal) {
    const saved = await editor.flush();
    const result = await request(root + '/' + action, { ...data, revision: saved.revision }, signal);
    if (signal.aborted) throw Error('已取消');
    if (
      action !== 'art' &&
      (current.current.latest.current.revision !== saved.revision || current.current.dirty)
    )
      throw Error('專案有新修改。請保留草稿並重開，核對伺服器版本。');
    return result;
  }
  function build(data: object, sync = false) {
    void perform(sync ? '讀取 Aseprite 工作副本…' : 'Aseprite 正在製作動畫…', async (signal) => {
      const result: Saved = await (await op(sync ? 'sync' : 'generate', data, signal)).json();
      editor.replace(result.project);
      choose(result.character, result.version);
      display(undefined);
      clearReference();
      hint(sync ? '已匯入新版本。原稿仍可切回。' : '已儲存新版本，可逐格查看動畫。');
    });
  }
  function generate(slot: Slot, prompt: string, reference?: string) {
    return perform('Codex 正在生成原稿，完成後可先檢視。', async (signal) => {
      const result = await (
        await op('art', { slot, prompt, reference, requestId: uid(), consent: true }, signal)
      ).json();
      return result.art as string;
    });
  }
  function openEditor() {
    void perform('正在開啟 Aseprite…', async (signal) => {
      await op('edit', { version: v!.id }, signal);
      update((i) => i + 1);
      hint('在 Aseprite 按 Ctrl+S 儲存，回來按「同步修改」。');
    });
  }
  async function file(kind: string) {
    await perform('準備檔案…', async (signal) => {
      const plugin = kind === 'plugin';
      const response = await request(
        plugin ? 'aseprite-extension' : root + '/' + v!.id + '/' + kind,
        undefined,
        signal,
      );
      download(
        plugin ? 'Studio-Characters.aseprite-extension' : actor!.slot + '.' + kind,
        await response.blob(),
      );
      hint('檔案已準備好。');
    });
  }
  function tryOn(apply = false, reset = false) {
    if (!v || !review) return;
    if (!apply) dialog('preview');
    void perform('正在以這個版本渲染實機…', async (signal) => {
      const result = await op(
        apply ? 'apply' : 'preview',
        { slot: actor.slot, version: reset ? null : v.id, reviewId: review.id },
        signal,
      );
      if (apply) {
        const saved: Project = await result.json();
        editor.replace(saved);
        preview('');
        display(undefined);
        w.openReview(review.id);
      } else preview(URL.createObjectURL(await result.blob()));
    });
  }
  const status = (
    <>
      {busy && (
        <div className="sc-busy" role="status">
          <LoaderCircle className="animate-spin" />
          {busy}
          <button type="button" className="sc-text push" onClick={() => abort.current?.abort()}>
            取消
          </button>
        </div>
      )}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="sc-success">
          {notice}
        </p>
      )}
    </>
  );
  const add = (slot: Slot) => {
    template(slot);
    dialog('create');
  };
  return (
    <div className="sc-workspace workbench">
      <header className="sc-head sf-line spread">
        <div className="sf-line">
          <Box />
          <h2>角色精靈</h2>
          <button className="sc-text sc-demo" onClick={demo}>
            Demo Gallery
          </button>
        </div>
        <div className="sf-line">
          <button className="sc-connector" onClick={() => dialog('tools')} title="Aseprite 插件">
            <i className={tools?.available ? 'ok' : ''} />
            Aseprite {tools?.version ?? (tools ? '未連接' : '檢查中…')}
            <ChevronDown />
          </button>
          <button disabled={!!busy} className="sf-btn primary" onClick={() => add('traveler')}>
            <Plus />
            新增角色
          </button>
        </div>
      </header>
      <div className="sc-inner">
        <aside className="sc-rail">
          <h3>Characters · {chars.length}</h3>
          {chars.map((c) => (
            <button
              key={c.id}
              className="sc-item"
              aria-pressed={c === actor}
              disabled={!!busy}
              onClick={() => choose(c.id)}
            >
              <Portrait id={w.id} item={c} />
              <span>
                <strong>{c.name}</strong>
                <small>
                  {names[c.slot]} · {c.versions.length} 版
                </small>
              </span>
              {p.sprites?.equipped[c.slot] &&
                c.versions.some((r) => r.id === p.sprites?.equipped[c.slot]) && <Check className="good" />}
            </button>
          ))}
          {!chars.length && <p>先從範例、立繪或概念圖建立角色。</p>}
          {chars.length > 0 && starters.length > 0 && (
            <div className="sc-start">
              <h3>螢火橋 · Starter art</h3>
              {starters.map((slot) => (
                <button key={slot} disabled={!!busy} onClick={() => add(slot)}>
                  <Plus />
                  {defaults[slot]}
                </button>
              ))}
            </div>
          )}
        </aside>
        <div className="sc-main">
          {!mode && status}
          {v && actor ? (
            <div className="sc-content">
              <div className="sf-line spread sc-title">
                <div className="sf-line">
                  <h2>{actor.name}</h2>
                  <select
                    aria-label="角色版本"
                    value={v.id}
                    onChange={(e) => choose(actor.id, e.target.value)}
                    disabled={!!busy}
                  >
                    {actor.versions.map((ver, k) => (
                      <option key={ver.id} value={ver.id}>
                        v{k + 1} ·{' '}
                        {ver.origin === 'aseprite'
                          ? 'Aseprite'
                          : ver.origin === 'codex'
                            ? 'AI 原稿'
                            : '本機生成'}
                      </option>
                    ))}
                  </select>
                  {active === v.id ? (
                    <span className="good">試玩中</span>
                  ) : (
                    bundled && <span className="good">遊戲預設</span>
                  )}
                </div>
                <div className="sf-line">
                  <button className="sf-btn" onClick={() => dialog('remix')} disabled={!!busy}>
                    <WandSparkles />
                    生成新版
                  </button>
                  <button className="sf-btn" onClick={() => dialog('pack')} disabled={!!busy}>
                    <Download />
                    匯出
                  </button>
                </div>
              </div>
              <Animation key={v.id} id={w.id} item={actor} v={v} source={source} />
              <div className="sf-line spread sc-actions">
                <div className="sf-line">
                  <button className="sf-btn" disabled={!!busy || !tools?.available} onClick={openEditor}>
                    <ArrowUpRight />在 Aseprite 編輯
                  </button>
                  <button
                    className={'sf-btn' + (work?.edited ? ' changed' : '')}
                    title="把工作副本的修改另存為新版本"
                    disabled={!!busy || !tools?.available}
                    onClick={() => build({ version: syncIndex >= 0 ? work!.version : v.id }, true)}
                  >
                    <RefreshCw />
                    同步修改
                  </button>
                </div>
                {ready && (
                  <div className="sf-line">
                    {active && (
                      <button
                        className="ic"
                        title="還原遊戲預設角色"
                        aria-label="還原遊戲預設角色"
                        onClick={() => dialog('reset')}
                        disabled={!!busy}
                      >
                        <RotateCcw />
                      </button>
                    )}
                    <button className="sf-btn primary" disabled={!!busy} onClick={() => void tryOn()}>
                      <Camera />
                      實機試穿
                    </button>
                  </div>
                )}
              </div>
              {work?.edited && syncIndex >= 0 && (
                <small className="sc-ready" role="status">
                  {work.pending ? '插件已送回' : '偵測到'} v{syncIndex + 1}{' '}
                  工作副本的新修改，按「同步修改」另存新版本。
                </small>
              )}
            </div>
          ) : (
            <div className="sc-blank">
              <div className="sc-blank-art">
                <img src="/hotaru-poses.png" alt="旅人的三個方向和燈婆婆" />
              </div>
              <h2>從原稿做出第一組像素動畫</h2>
              <p>選取範例或自己的角色。動畫可在 Aseprite 逐格修改。</p>
              <div className="sf-line">
                <button className="sf-btn primary" onClick={() => add('traveler')}>
                  <Sparkles />
                  建立旅人
                </button>
                <button className="sf-btn" onClick={() => add('keeper')}>
                  <ImagePlus />
                  建立村民
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {mode && (
        <Dialog
          title={
            {
              create: '新增角色',
              remix: '製作候選版本',
              tools: 'Aseprite 插件',
              preview: '實機試穿',
              reset: '還原預設角色？',
              pack: '匯出角色',
            }[mode]
          }
          wide={mode === 'preview' || mode === 'create' || mode === 'remix'}
          close={() => dialog()}
        >
          <div className="sf-stack">
            {(mode === 'create' || mode === 'remix') && (
              <CharacterDraft
                id={w.id}
                plan={p}
                tools={tools}
                character={mode === 'remix' ? actor : undefined}
                base={mode === 'remix' ? v : undefined}
                initial={mode === 'remix' ? actor.slot : initial}
                reference={reference}
                busy={busy}
                build={build}
                generate={generate}
              />
            )}
            {mode === 'tools' && (
              <>
                <p>
                  {tools?.available
                    ? '已連接本機 Aseprite ' + tools.version
                    : '找不到 Aseprite。可用 STUDIO_ASEPRITE 指定程式的絕對路徑，再重新開啟 Studio。'}
                </p>
                <InfoBlock />
                <button className="sf-btn" disabled={!!busy} onClick={() => void file('plugin')}>
                  <Download />
                  下載 Aseprite 擴充套件
                </button>
              </>
            )}
            {mode === 'preview' && v && (
              <>
                {frame && <img className="sc-shot" src={frame} alt="新角色的實機試穿" />}
                <div className="sf-line spread">
                  <b>
                    {actor.name} · v{index + 1}
                  </b>
                  <small>{review?.name}</small>
                </div>
                <p>套用後，Studio 會重拍並加入 Compare。只影響這份企劃的試玩，不會改寫外部遊戲。</p>
                <div className="sf-line">
                  {p.reviews.length > 1 && (
                    <select
                      aria-label="試穿場景"
                      value={review?.id}
                      disabled={!!busy}
                      onChange={(e) => {
                        view(e.target.value);
                        preview('');
                      }}
                    >
                      {p.reviews.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {!frame ? (
                    <button className="sf-btn push" disabled={!!busy} onClick={() => void tryOn()}>
                      預覽
                    </button>
                  ) : (
                    <button
                      className="sf-btn primary push"
                      disabled={!!busy}
                      onClick={() => void tryOn(true)}
                    >
                      套用並重拍
                    </button>
                  )}
                </div>
              </>
            )}
            {mode === 'reset' && (
              <>
                <p>試玩會恢復遊戲隨附的{names[actor.slot]}。所有版本和之前的截圖仍會保留。</p>
                <button disabled={!!busy} className="sf-btn primary" onClick={() => void tryOn(true, true)}>
                  還原並重拍
                </button>
              </>
            )}
            {mode === 'pack' && v && (
              <>
                <p>
                  {actor.name} · v{index + 1}　{v.times.length} 格，{v.layers.length} 圖層
                </p>
                <small>{v.layers.join('　/　')}</small>
                <button disabled={!!busy} className="sf-btn primary" onClick={() => void file('zip')}>
                  <Download />
                  下載完整角色包
                </button>
                <div className="sf-line sc-export">
                  <button className="sf-btn" disabled={!!busy} onClick={() => void file('aseprite')}>
                    .aseprite 原稿
                  </button>
                  <button className="sf-btn" disabled={!!busy} onClick={() => void file('png')}>
                    <Grid2X2 />
                    PNG 圖集
                  </button>
                  <button className="sf-btn" disabled={!!busy} onClick={() => void file('json')}>
                    <FileImage />
                    JSON 幀資料
                  </button>
                </div>
                <small>角色包含原始立繪、可編輯圖層、PNG 和動畫標籤。只下載目前選取的版本。</small>
              </>
            )}
            {status}
          </div>
        </Dialog>
      )}
    </div>
  );
}

function InfoBlock() {
  return (
    <div className="sf-info">
      Studio 已包括本機轉換工具，無需安裝全域插件。若想在 Aseprite 內使用生成選單，可在偏好設定的 Extensions
      安裝下載檔。從 Studio 開啟工作副本後，在 Aseprite 儲存，回到這裏按「同步修改」。
    </div>
  );
}
