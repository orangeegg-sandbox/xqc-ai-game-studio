import { useState, useRef, useEffect, type ReactNode, type RefObject } from 'react';
import {
  Columns2,
  Circle,
  Pin,
  Type,
  Hand,
  EyeOff,
  Eye,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ScanLine,
  Layers,
  Plus,
  Link2,
  Check,
  Trash2,
  MessageSquarePlus,
  X,
  Flag,
  ArrowRight,
} from 'lucide-react';
import type { Editing } from './workspace';
import { uid, type Review, type Version, type Mark, type Plan } from './api';
import { Dialog, Field, ImageInput, Picture } from './ui';
import { Frame, blankPan, type Layout, type Geometry, type Tool } from './Frames';
import './review.css';

export type Origin = { section?: string; scene?: string };
export type AttachmentSelection = { review: string; mark?: string; left?: string; right?: string };
type Props = Editing & {
  character?: (blob: string) => void;
  comparison: RefObject<AttachmentSelection | undefined>;
  external?: boolean;
  syncPair: (value: AttachmentSelection) => void;
  reviewId: string;
  setReviewId: (id: string) => void;
  origin?: Origin;
  create: (v?: Origin) => void;
  attach: (a: AttachmentSelection) => void;
  jump: (type: 'scene' | 'section', key: string) => void;
  captureControls?: (r: Review) => ReactNode;
  details?: (v: Version) => ReactNode;
};
function newReview(origin: Origin, plan: Plan): Review {
  const scene = plan.scenes.find((s) => s.id === origin.scene);
  const title = scene?.title || plan.sections.find((a) => a.id === origin.section)?.title || '新審閱';
  return {
    id: uid(),
    name: (title + ' · 入場').slice(0, 160),
    route: 'arrival',
    sections: origin.section ? [origin.section] : [],
    scenes: origin.scene ? [origin.scene] : [],
    versions: [],
    target: null,
    active: null,
    approved: null,
    notes: [],
  };
}

function ReviewSetup({
  origin,
  plan,
  current,
  save,
  close,
}: {
  origin: Origin;
  plan: Plan;
  current?: Review;
  save: (r: Review) => void;
  close: () => void;
}) {
  const [v, set] = useState(() => current ?? newReview(origin, plan));
  function toggle(k: 'sections' | 'scenes', id: string) {
    const values = v[k];
    set({ ...v, [k]: values.includes(id) ? values.filter((a) => a !== id) : [...values, id] });
  }
  return (
    <Dialog title={current ? '編輯審閱與關聯' : '新增畫面審閱'} close={close}>
      <div className="sf-stack">
        <Field label="審閱名稱" value={v.name} update={(name) => set({ ...v, name })} focus />
        <label className="sf-field">
          實機視角
          <select
            aria-label="實機視角"
            disabled={!!current?.versions.some((a) => a.source === 'capture')}
            value={v.route}
            onChange={(e) => set({ ...v, route: e.target.value as Review['route'] })}
          >
            <option value="arrival">入場 · Arrival</option>
            <option value="return">回望 · Return</option>
          </select>
        </label>
        <p>勾選同一幕的設計要求和故事節點。兩邊都會開啟這份審閱。</p>
        {(['sections', 'scenes'] as const).map((k) => (
          <div key={k} className="sf-link-list">
            <h3>{k === 'sections' ? 'Game Bible' : 'Story & Rules'}</h3>
            {!plan[k].length && <small>尚未新增內容</small>}
            {plan[k].map((i) => (
              <label key={i.id}>
                <input type="checkbox" checked={v[k].includes(i.id)} onChange={() => toggle(k, i.id)} />
                {i.title || '未命名'}
              </label>
            ))}
          </div>
        ))}
        <button
          className="sf-btn primary"
          disabled={!v.name.trim() || (!v.scenes.length && !v.sections.length)}
          onClick={() => save(v)}
        >
          {current ? '儲存關聯' : '建立審閱'}
        </button>
      </div>
    </Dialog>
  );
}

export function ReviewPage(props: Props) {
  const { plan: p, origin, create, change, reviewId, setReviewId, jump } = props;
  const r = p.reviews.find((a) => a.id === reviewId) ?? p.reviews[0];
  const [editing, setEditing] = useState(false);
  const hasSubject = p.scenes.length + p.sections.length > 0;
  function update(next: Review, key = '') {
    const exists = p.reviews.some((q) => q.id === next.id);
    change(
      { ...p, reviews: exists ? p.reviews.map((a) => (a.id === next.id ? next : a)) : [...p.reviews, next] },
      key,
    );
    setReviewId(next.id);
  }
  return (
    <>
      {r ? (
        <ReviewDetail {...props} key={r.id} review={r} update={update} setup={() => setEditing(true)} />
      ) : (
        <div className="sf-empty">
          <Columns2 />
          <h2>概念圖和實機，差在哪裏？</h2>
          <p>選擇設計段落或故事節點，把同一個視角的版本、圈選和修改要求保存在一起。</p>
          {hasSubject ? (
            <button className="sf-btn primary" onClick={() => create({})}>
              <Plus />
              新增審閱
            </button>
          ) : (
            <button className="sf-btn primary" onClick={() => jump('section', '')}>
              先寫設計要求
              <ArrowRight />
            </button>
          )}
        </div>
      )}
      {(origin || editing) && (
        <ReviewSetup
          plan={p}
          current={editing ? r : undefined}
          origin={origin ?? {}}
          save={(next) => {
            update(next);
            create();
            setEditing(false);
          }}
          close={() => {
            create();
            setEditing(false);
          }}
        />
      )}
    </>
  );
}

function ReviewDetail({
  plan: p,
  id,
  review: r,
  update,
  setup,
  jump,
  create,
  setReviewId,
  attach: queue,
  character,
  comparison,
  external,
  syncPair,
  captureControls,
  details,
}: Props & { review: Review; update: (r: Review, key?: string) => void; setup: () => void }) {
  const [tool, setTool] = useState<Tool>(external ? 'pin' : 'circle'),
    [mode, setMode] = useState<Layout>('pair');
  const [zoom, scale] = useState(1),
    [pan, move] = useState(blankPan),
    [hidden, hide] = useState(false);
  const [slider, slide] = useState(50),
    [prior, before] = useState('');
  const [selected, choose] = useState(''),
    [all, showAll] = useState(false);
  const [dims, measure] = useState<Record<string, { width: number; height: number }>>({});
  const [pick, pickFrom] = useState<'A' | 'B'>();
  const noteInput = useRef<HTMLTextAreaElement>(null);
  function focusNote(key: string) {
    choose(key);
    requestAnimationFrame(() => {
      noteInput.current?.focus({ preventScroll: true });
      noteInput.current?.closest('.rv-editor')?.scrollIntoView({ block: 'nearest' });
    });
  }
  const scroll = useRef<HTMLDivElement>(null);
  function attach(pick: AttachmentSelection) {
    const note = r.notes.find((m) => m.id === pick.mark);
    if (note && note.version !== pick.left && note.version !== pick.right) {
      if (ver(note.version).side === 'A') pick.left = note.version;
      else pick.right = note.version;
    }
    queue(pick);
    scroll.current?.scrollTo({ top: 0 });
  }
  const a = r.versions.find((v) => v.id === (prior || r.target));
  const b = r.versions.find((v) => v.id === r.active);
  const n = r.notes.find((v) => v.id === selected);
  const count = r.notes.filter(
    (m) => m.status !== 'resolved' && (m.version === a?.id || m.version === b?.id),
  ).length;
  useEffect(() => {
    const current = { review: r.id, left: a?.id, right: b?.id };
    comparison.current = current;
    syncPair(current);
    return () => {
      comparison.current = undefined;
    };
  }, [r.id, a?.id, b?.id, comparison, syncPair]);
  const actuals = r.versions.filter((v) => v.side === 'B');
  const targets = r.versions.filter((v) => v.side === 'A');
  const aSize = a && dims[a.id],
    bSize = b && dims[b.id];
  const ready = !!(aSize && bSize);
  const compatible = ready && Math.abs(aSize.width / aSize.height - bSize.width / bSize.height) < 0.003;
  const layout = compatible ? mode : 'pair';
  const cards = p.boards.flatMap((board) => board.cards.filter((c) => c.image));
  const noteList = r.notes.filter(
    (m) => all || m.status === 'verify' || m.version === a?.id || m.version === b?.id,
  );
  const pending = r.notes.filter((m) => m.status === 'verify' && m.version !== a?.id && m.version !== b?.id);
  const ver = (key: string) => r.versions.find((v) => v.id === key)!;
  function resetZoom() {
    scale(1);
    move(blankPan);
  }
  useEffect(() => {
    resetZoom();
    slide(50);
    setMode('pair');
    hide(false);
    choose('');
  }, [a?.id, b?.id]);
  function addImage(side: 'A' | 'B', blob: string, label: string) {
    const v: Version = {
      id: uid(),
      blob,
      label: label || 'Untitled',
      created: Date.now(),
      side,
      source: side === 'A' ? 'reference' : 'manual',
      captureId: null,
    };
    before('');
    update({ ...r, versions: [...r.versions, v], ...(side === 'A' ? { target: v.id } : { active: v.id }) });
  }
  function selectVersion(v: Version) {
    before('');
    update({ ...r, ...(v.side === 'A' ? { target: v.id } : { active: v.id }) });
  }
  function saveNote(mark: Mark, batch = '') {
    update({ ...r, notes: r.notes.map((a) => (a.id === mark.id ? mark : a)) }, batch);
  }
  function addMark(version: string, g: Geometry) {
    const number = Math.max(0, ...r.notes.map((a) => a.number)) + 1;
    const mark: Mark = {
      id: uid(),
      version,
      ...g,
      number,
      comment: '',
      author: 'You',
      pair: null,
      status: 'open',
    };
    update({ ...r, notes: [...r.notes, mark] });
    if (tool === 'pin') choose(mark.id);
    else focusNote(mark.id);
    hide(false);
  }
  function pair(mark: Mark, key: string) {
    const other = r.notes.find((m) => m.id === key);
    update({
      ...r,
      notes: r.notes.map((m) => {
        if (m.id === mark.id) return { ...m, pair: other?.id ?? null };
        if (m.id === key) return { ...m, pair: mark.id };
        if (m.id === mark.pair || m.id === other?.pair) return { ...m, pair: null };
        return m;
      }),
    });
  }
  function frame(v: Version | undefined, side: string) {
    const notes = r.notes.filter((n) => n.version === v?.id);
    const list =
      side === 'A' && prior ? actuals.filter((q) => q.id !== b?.id) : side === 'A' ? targets : actuals;
    const dim = v && dims[v.id];
    return (
      <div
        className={'rv-slot side-' + side}
        key={side}
        style={
          layout === 'pair'
            ? undefined
            : side === 'A'
              ? {
                  clipPath: layout === 'wipe' ? 'inset(0 ' + (100 - slider) + '% 0 0)' : undefined,
                  opacity: layout === 'overlay' ? slider / 100 : 1,
                }
              : undefined
        }
      >
        {layout === 'pair' && (
          <div className="sf-line rv-label">
            <span className="rv-letter">{side}</span>
            {v ? (
              <select
                aria-label={side + ' 圖片版本'}
                value={v.id}
                onChange={(e) => {
                  if (side === 'A' && prior) before(e.target.value);
                  else selectVersion(ver(e.target.value));
                }}
              >
                {list.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
            ) : (
              <b>{side === 'A' ? '參考圖' : '遊戲畫面'}</b>
            )}
          </div>
        )}
        <Frame
          key={v?.id ?? side}
          project={id}
          version={v}
          notes={notes}
          active={selected}
          tool={tool}
          zoom={zoom}
          pan={pan}
          setPan={move}
          select={focusNote}
          visible={layout !== 'overlay' || side === 'B'}
          hideMarks={hidden}
          measure={(k, s) => measure((old) => ({ ...old, [k]: s }))}
          add={(g) => v && addMark(v.id, g)}
        />
        {layout === 'pair' && (
          <div className="sf-line rv-legend">
            <small>
              {!v ? '未設定' : v.source === 'capture' ? '實機擷取' : side === 'A' ? '參考圖' : '手動匯入'}
              {v && r.approved === v.id ? ' · 已定稿' : ''}
              {dim ? ' · ' + dim.width + '×' + dim.height : ''}
            </small>
            {!prior && (
              <ImageInput
                id={id}
                label={side === 'A' ? '上載 A' : '上載 B'}
                done={(blob, name) => addImage(side === 'A' ? 'A' : 'B', blob, name)}
              />
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="sf-scroll" ref={scroll}>
      <div className="rv-page">
        <div className="sf-line spread rv-heading">
          <div>
            <select aria-label="選擇審閱" value={r.id} onChange={(e) => setReviewId(e.target.value)}>
              {p.reviews.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sf-line rv-buttons">
            <button className="sf-btn" onClick={setup}>
              <Link2 />
              編輯關聯
            </button>
            <button className="sf-btn" onClick={() => create({})}>
              <Plus />
              新增審閱
            </button>
            {character && a && a.side === 'A' && (
              <button className="sf-btn" title="用這張參考圖設計角色" onClick={() => character(a.blob)}>
                製作角色
              </button>
            )}
            {captureControls?.(r)}
          </div>
        </div>
        <details className="rv-links">
          <summary>關聯 · {r.sections.length + r.scenes.length}</summary>
          <div className="sf-line rv-tags">
            {r.sections.map((i) => (
              <button key={i} onClick={() => jump('section', i)}>
                § {p.sections.find((s) => s.id === i)?.title}
              </button>
            ))}
            {r.scenes.map((i) => (
              <button key={i} onClick={() => jump('scene', i)}>
                ↳ {p.scenes.find((s) => s.id === i)?.title}
              </button>
            ))}
            {cards.length > 0 && <button onClick={() => pickFrom('A')}>＋ 從白板選參考</button>}
          </div>
        </details>
        <div className="rv-panel rv-stage">
          <div className="sf-line spread rv-controls">
            <div className="sf-line rv-modes">
              {(
                [
                  ['pair', '並排', Columns2],
                  ['wipe', '滑動', ScanLine],
                  ['overlay', '疊圖', Layers],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  title={value !== 'pair' && !compatible ? '請先載入相同比例的圖片' : label}
                  onClick={() => setMode(value)}
                  disabled={value !== 'pair' && !compatible}
                  aria-pressed={layout === value}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </div>
            {actuals.length > 1 && (
              <button
                className="sf-btn"
                onClick={() => before(prior ? '' : actuals.filter((q) => q !== b).at(-1)!.id)}
              >
                {prior ? '回到參考對照' : '比較兩次實機'}
              </button>
            )}
            <div className="sf-line">
              <button
                className="ic"
                title="縮小"
                disabled={zoom <= 1}
                onClick={() => scale(Math.max(1, zoom - 0.25))}
              >
                <ZoomOut />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button className="ic" title="放大" disabled={zoom >= 4} onClick={() => scale(zoom + 0.25)}>
                <ZoomIn />
              </button>
              <button className="ic" title="重設視角" onClick={resetZoom}>
                <Maximize2 />
              </button>
            </div>
          </div>
          <div className={'rv-frames ' + layout}>
            {frame(a, 'A')}
            {frame(b, 'B')}
            {layout === 'wipe' && <i style={{ left: slider + '%' }} />}
          </div>
          {layout !== 'pair' && (
            <div className="rv-slider sf-line">
              <b>A</b>
              <input
                type="range"
                min="0"
                max="100"
                value={slider}
                aria-label="比較位置"
                onChange={(e) => slide(Number(e.target.value))}
              />
              <b>B</b>
            </div>
          )}
          {ready && !compatible && (
            <p className="rv-warning">兩圖比例不同，已完整並排顯示，沒有拉伸或自動對齊。</p>
          )}
          <div className="sf-line spread rv-controls rv-tools">
            <div className="sf-line rv-modes">
              {(
                [
                  ['pan', '移動', Hand],
                  ['circle', '圈選', Circle],
                  ['pin', '圖釘', Pin],
                  ['text', '文字', Type],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  aria-pressed={k === tool}
                  onClick={() => {
                    setTool(k);
                    hide(false);
                  }}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </div>
            {(a || b) && (
              <button
                className="sf-btn rv-discuss"
                onClick={() =>
                  attach({
                    review: r.id,
                    left: a?.id,
                    right: b?.id,
                    mark: n && [a?.id, b?.id].includes(n.version) ? n.id : undefined,
                  })
                }
              >
                <MessageSquarePlus />
                {count ? '討論 ' + count + ' 個標記' : '一起比較'}
              </button>
            )}
            <small>
              {tool === 'pan'
                ? '放大後拖曳平移'
                : layout === 'overlay'
                  ? '在 B 上標記'
                  : '在圖片上標記，再填寫留言'}
            </small>
            <button className="ic" title={hidden ? '顯示批註' : '隱藏批註'} onClick={() => hide(!hidden)}>
              {hidden ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        <div className="rv-result">
          {b && details?.(b)}
          {pending.map((m) => (
            <div className="rv-pending sf-line spread" key={m.id}>
              <span>
                <b>#{m.number} 待驗收</b>　{m.comment || '請檢視修改結果'}
              </span>
              <button
                className="sf-btn"
                onClick={() => {
                  before(m.version);
                  scroll.current?.scrollTo({ top: 0 });
                }}
              >
                查看原標記與目前畫面
              </button>
            </div>
          ))}
        </div>
        <div className="rv-notes-grid">
          <section className="rv-panel rv-notes">
            <div className="sf-line spread">
              <h3>批註 · {noteList.length}</h3>
              <label>
                <input type="checkbox" checked={all} onChange={() => showAll(!all)} /> 所有版本
              </label>
              <button className="sf-btn" onClick={() => attach({ review: r.id, left: a?.id, right: b?.id })}>
                <MessageSquarePlus />
                討論此畫面
              </button>
            </div>
            {n && (
              <div className="rv-editor" key={n.id}>
                <div className="sf-line spread">
                  <b>
                    #{n.number}　{ver(n.version).label}
                  </b>
                  <button className="ic" aria-label="收起留言" onClick={() => choose('')}>
                    <X />
                  </button>
                </div>
                <textarea
                  ref={noteInput}
                  aria-label="批註留言"
                  rows={3}
                  maxLength={8192}
                  value={n.comment}
                  placeholder="問題在哪裏？期望有甚麼改變？甚麼必須保留？"
                  onChange={(e) => saveNote({ ...n, comment: e.target.value }, n.id + 'text')}
                />
                <div className="sf-line rv-tags">
                  <select
                    aria-label="配對記號"
                    value={n.pair || ''}
                    onChange={(e) => pair(n, e.target.value)}
                  >
                    <option value="">不配對</option>
                    {r.notes
                      .filter((m) => ver(m.version).side !== ver(n.version).side)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          配對 #{m.number} · {ver(m.version).label}
                        </option>
                      ))}
                  </select>
                  <button
                    className="ic danger"
                    aria-label="刪除記號"
                    onClick={() => {
                      update({
                        ...r,
                        notes: r.notes
                          .filter((m) => m !== n)
                          .map((m) => (m.pair === n.id ? { ...m, pair: null } : m)),
                      });
                      choose('');
                    }}
                  >
                    <Trash2 />
                  </button>
                  <button
                    className="sf-btn"
                    onClick={() => saveNote({ ...n, status: n.status === 'resolved' ? 'open' : 'resolved' })}
                  >
                    <Check />
                    {n.status === 'resolved' ? '重新開啟' : '已解決'}
                  </button>
                  <button
                    className="sf-btn primary"
                    onClick={() => attach({ review: r.id, mark: n.id, left: a?.id, right: b?.id })}
                  >
                    <MessageSquarePlus />
                    加入對話
                  </button>
                </div>
              </div>
            )}
            {!noteList.length && <p>尚未有批註。點選「圈選」或「圖釘」後，在需要修改的位置畫記號。</p>}
            {noteList.map((m) => (
              <button
                key={m.id}
                className="rv-comment"
                aria-pressed={m === n}
                onClick={() => {
                  focusNote(m.id);
                  hide(false);
                }}
              >
                <span className={'rv-num ' + m.status}>{m.number}</span>
                <span>
                  <b>
                    {ver(m.version).side} · {ver(m.version).label}
                  </b>
                  <p>{m.comment || '未填寫留言'}</p>
                </span>
                <small>
                  {m.status === 'resolved' ? '已解決' : m.status === 'verify' ? '待驗收' : '未處理'}
                </small>
              </button>
            ))}
          </section>
          <section className="rv-panel rv-history">
            <div className="sf-line spread">
              <h3>版本紀錄</h3>
              {a?.side === 'A' && (
                <button
                  className="sf-btn"
                  onClick={() => update({ ...r, approved: r.approved === a.id ? null : a.id })}
                >
                  <Flag />
                  {r.approved === a.id ? '取消定稿' : 'A 定稿'}
                </button>
              )}
            </div>
            {!r.versions.length && <p>上載圖片就會建立第一個版本。</p>}
            {[...r.versions].reverse().map((v) => (
              <button
                key={v.id}
                className="rv-thumb"
                aria-pressed={v === a || v === b}
                onClick={() => selectVersion(v)}
              >
                <Picture id={id} blob={v.blob} alt={v.label} />
                <span>
                  <b>
                    {v.side} · {v.label}
                  </b>
                  <small>
                    {r.approved === v.id ? '已定稿 · ' : ''}
                    {new Date(v.created).toLocaleString('zh-HK', { hour12: false })}
                  </small>
                </span>
              </button>
            ))}
          </section>
        </div>
      </div>
      {pick && (
        <Dialog title="從白板選取" close={() => pickFrom(undefined)}>
          {cards.map((c) => (
            <button
              className="rv-thumb"
              key={c.id}
              onClick={() => {
                addImage(pick, c.image!, c.title);
                pickFrom(undefined);
              }}
            >
              <Picture id={id} blob={c.image!} alt={c.title} />
              {c.title}
            </button>
          ))}
        </Dialog>
      )}
    </div>
  );
}
