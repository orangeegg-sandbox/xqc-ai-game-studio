import { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Handle,
  MarkerType,
  Position,
  useNodesState,
  useReactFlow,
  type Node,
  type NodeProps,
  type Edge,
} from '@xyflow/react';
import {
  BookOpen,
  Columns2,
  Flag,
  Focus,
  Minus,
  Plus,
  ArrowRight,
  Trash2,
  Play,
  StickyNote,
  ArrowLeft,
  RefreshCw,
  Lock,
  X,
} from 'lucide-react';
import { uid, type Card, type Scene, type Link } from './api';
import type { Editing } from './Studio';
import { Picture, Field, Dialog, ImageInput } from './ui';
import '@xyflow/react/dist/style.css';

export const kinds = {
  story: '劇情',
  choice: '抉擇',
  combat: '戰鬥',
  explore: '探索',
  rest: '休整',
  ending: '結局',
};
type Frame = Node<{ project: string; item: Scene | Card; start: boolean; number: number }, 'frame'>;
type Props = Editing & { kind: 'canvas' | 'story'; selected: string; select: (s: string) => void };
const caption = (s?: Scene | Card) => s?.title || '未命名';
const pad = (n: number) => String(n).padStart(2, '0');
function Piece({ data: { item, start, number, project } }: NodeProps<Frame>) {
  return (
    <article className={'sf-node ' + ('color' in item ? item.color : item.kind)}>
      <Handle type="target" position={Position.Left} />
      {item.image && <Picture id={project} blob={item.image} alt={caption(item)} />}
      <div className="sf-node-content">
        <div className="sf-line">
          <span className="sf-node-tag">
            {pad(number)}　{'kind' in item ? kinds[item.kind] : '想法'}
          </span>
          {start && <span className="push sf-start">起點</span>}
        </div>
        <h3>{caption(item)}</h3>
        <p>{'action' in item ? item.action || '填寫玩家行動' : item.text || '新增內容或圖片'}</p>
      </div>
      <Handle type="source" position={Position.Right} />
    </article>
  );
}
const nodeTypes = { frame: Piece };
const fit = { padding: { x: 42, y: 86 }, minZoom: 0.07, maxZoom: 1.05 };
const ink = { ink: '書頁', rose: '桃紅', mint: '薄荷', lilac: '紫羅蘭', apricot: '杏橙' };

function Walk({
  plan,
  id,
  first,
  close,
}: {
  plan: Props['plan'];
  id: string;
  first: string;
  close: () => void;
}) {
  const [trail, set] = useState([first]);
  const scene = (key: string) => plan.scenes.find((s) => s.id === key)!;
  const current = scene(trail.at(-1)!);
  const keys = new Set(trail.map((k) => scene(k).grants.trim()).filter(Boolean));
  const options = plan.links
    .filter((l) => l.from === current.id || (l.both && l.to === current.id))
    .map((l) => ({
      ...l,
      destination: scene(l.from === current.id ? l.to : l.from),
      locked: !!l.requires.trim() && !keys.has(l.requires.trim()),
    }));
  return (
    <Dialog title="路線試走" close={close} wide>
      <div className="sf-stack">
        {current.image && (
          <div className="sf-walk-image">
            <Picture id={id} blob={current.image} alt="目前場景" />
          </div>
        )}
        <span className="kicker">
          {kinds[current.kind]} · {trail.length} 幕
        </span>
        <h2>{caption(current)}</h2>
        <p>{current.action}</p>
        <p>{current.outcome}</p>
        {keys.size > 0 && <small>已取得　{[...keys].join(' · ')}</small>}
        {current.kind === 'ending' ? (
          <h3>已到達結局</h3>
        ) : (
          <>
            {options.map((o) => (
              <button
                key={o.id}
                disabled={o.locked}
                className="sf-task"
                onClick={() => set([...trail, o.destination.id])}
              >
                {o.locked ? <Lock /> : <ArrowRight />}
                {o.label || caption(o.destination)}
                {o.label && ' · ' + caption(o.destination)}
                {o.locked && '（需要 ' + o.requires + '）'}
              </button>
            ))}
            {!options.some((o) => !o.locked) && <p className="problem">沒有可用出口。檢查連線及解鎖條件。</p>}
          </>
        )}
        <div className="sf-line">
          <button className="sf-btn" disabled={trail.length === 1} onClick={() => set(trail.slice(0, -1))}>
            <ArrowLeft />
            上一步
          </button>
          <button className="sf-btn" onClick={() => set([first])}>
            <RefreshCw />
            重新開始
          </button>
        </div>
      </div>
    </Dialog>
  );
}
function MapEditor({ plan: p, change, kind, id, selected, select, compare }: Props) {
  const story = kind === 'story';
  const board = p.boards.find((b) => b.id === selected) ?? p.boards[0];
  const items = story ? p.scenes : board.cards;
  const links = story ? p.links : board.edges;
  const [cardId, setCardId] = useState(''),
    [edgeId, setEdgeId] = useState('');
  const [target, setTarget] = useState(''),
    [walk, setWalk] = useState(''),
    [rules, setRules] = useState(false);
  const [notice, setNotice] = useState('');
  const flow = useReactFlow<Frame>();
  const current = story ? selected : cardId;
  const item = items.find((i) => i.id === current);
  const edge = links.find((l) => l.id === edgeId);
  const selection = story ? select : setCardId;
  const layout = useMemo(
    () =>
      items.map((item, i): Frame => ({
        id: item.id,
        type: 'frame',
        position: { x: item.x, y: item.y },
        width: 254,
        height: item.image ? 234 : 137,
        ariaLabel: caption(item),
        selected: current === item.id,
        data: { item, project: id, start: story && p.start === item.id, number: i + 1 },
      })),
    [items, current, p.start, id, story],
  );
  const [nodes, setNodes, onNodesChange] = useNodesState<Frame>(layout);
  useEffect(() => {
    setNodes(layout);
  }, [layout, setNodes]);
  const edges = useMemo(
    () =>
      links.map((link): Edge => {
        const chosen = link.id === edgeId;
        const arrow = {
          type: MarkerType.ArrowClosed,
          color: chosen ? '#6844cd' : '#9189b1',
          width: 17,
          height: 17,
        };
        const l = story ? (link as Link) : null;
        const label = l ? [l.label, l.requires ? '需 ' + l.requires : ''].filter(Boolean).join(' · ') : '';
        return {
          id: link.id,
          source: link.from,
          target: link.to,
          markerEnd: arrow,
          markerStart: l?.both ? arrow : undefined,
          label: label.length > 12 ? label.slice(0, 11) + '…' : label,
          labelStyle: { fontSize: 12, fill: '#514285' },
          labelBgStyle: { fill: '#f5f2ff' },
          labelBgPadding: [6, 4],
          labelBgBorderRadius: 6,
          style: {
            stroke: arrow.color,
            strokeWidth: chosen ? 3 : 2,
            strokeDasharray: l?.requires ? '5 3' : '',
          },
        };
      }),
    [links, edgeId, story],
  );

  function commit(next: typeof items, paths: typeof links = links, batch = '') {
    if (story) {
      const scenes = next as Scene[];
      change(
        {
          ...p,
          scenes,
          links: paths as Link[],
          start: scenes.some((s) => s.id === p.start) ? p.start : (scenes[0]?.id ?? null),
        },
        batch,
      );
    } else
      change(
        {
          ...p,
          boards: p.boards.map((b) => (b === board ? { ...b, cards: next as Card[], edges: paths } : b)),
        },
        batch,
      );
  }
  function pick(key: string) {
    selection(key);
    setEdgeId('');
    setTarget('');
    setNotice('');
  }
  function frameAll() {
    setTimeout(() => flow.fitView({ ...fit, duration: 210 }), 45);
  }
  function center(x: number, y: number) {
    setTimeout(() => flow.setCenter(x + 127, y + 93, { zoom: 1, duration: 210 }), 55);
  }
  function add(point?: { x: number; y: number }, after = false) {
    if (items.length >= 500 || links.length >= 2000) return;
    const rect = document.getElementById('sf-graph')!.getBoundingClientRect();
    const mid =
      point ?? flow.screenToFlowPosition({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    const a = {
      id: uid(),
      title: story ? '新場景' : '新想法',
      image: null,
      x: after && item ? item.x + 356 : Math.round(mid.x - 127),
      y: after && item ? item.y : Math.round(mid.y - 65),
    };
    while (items.some((b) => Math.abs(b.x - a.x) < 275 && Math.abs(b.y - a.y) < 260)) a.y += 280;
    const next = story
      ? [...p.scenes, { ...a, kind: 'story' as const, action: '', intent: '', outcome: '', grants: '' }]
      : [...board.cards, { ...a, color: 'lilac' as const, text: '' }];
    const nextLinks = after && item ? [...links, makeLink(item.id, a.id)] : links;
    commit(next, nextLinks);
    pick(a.id);
    center(a.x, a.y);
  }
  function makeLink(from: string, to: string) {
    return { id: uid(), from, to, ...(story ? { label: '', requires: '', both: false } : {}) };
  }
  function connect(from: string, to: string) {
    if (from === to || links.length >= 2000) return;
    const old = links.find(
      (l) => (l.from === from && l.to === to) || ('both' in l && l.both && l.from === to && l.to === from),
    );
    const next = old ?? makeLink(from, to);
    if (!old) commit(items, [...links, next]);
    pick('');
    setEdgeId(next.id);
    if (old) setNotice('已選取現有連線');
  }
  function updateItem(patch: Partial<Scene> | Partial<Card>, batch = '') {
    commit(items.map((a) => (a === item ? { ...a, ...patch } : a)) as typeof items, links, batch);
  }
  function updateEdge(patch: Partial<Link>, batch = '') {
    commit(
      items,
      links.map((l) => (l === edge ? { ...l, ...patch } : l)),
      batch,
    );
  }
  const linked = item && story ? p.reviews.filter((r) => r.scenes.includes(item.id)) : [];
  const desc = story ? '場景' : '卡片';
  const selectBoard = (key: string) => {
    pick('');
    select(key);
    frameAll();
  };
  return (
    <div className="sf-body">
      <div
        id="sf-graph"
        className="sf-graph"
        onDoubleClick={(e) => {
          if ((e.target as Element).classList.contains('react-flow__pane'))
            add(flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
        }}
      >
        <ReactFlow<Frame>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onNodeClick={(_, n) => pick(n.id)}
          onPaneClick={() => pick('')}
          onEdgeClick={(_, l) => {
            pick('');
            setEdgeId(l.id);
          }}
          onNodeDragStop={(_, n, group) => {
            const moves = new Map((group.length ? group : [n]).map((a) => [a.id, a.position]));
            commit(items.map((a) => (moves.has(a.id) ? { ...a, ...moves.get(a.id)! } : a)) as typeof items);
          }}
          onConnect={(c) => connect(c.source, c.target)}
          deleteKeyCode={null}
          minZoom={0.07}
          maxZoom={2.5}
          zoomOnDoubleClick={false}
          fitView
          fitViewOptions={fit}
          edgesReconnectable={false}
          snapToGrid
          snapGrid={[8, 8]}
        >
          <Background gap={21} size={1.25} color="#babcd2" />
        </ReactFlow>
        <div className="sf-tools sf-line">
          {!story ? (
            <>
              <select aria-label="選擇白板" value={board.id} onChange={(e) => selectBoard(e.target.value)}>
                {p.boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title || '未命名'}
                  </option>
                ))}
              </select>
              <button
                className="ic"
                title="新增白板"
                aria-label="新增白板"
                disabled={p.boards.length >= 60}
                onClick={() => {
                  const b = { id: uid(), title: 'Board ' + (p.boards.length + 1), cards: [], edges: [] };
                  change({ ...p, boards: [...p.boards, b] });
                  selectBoard(b.id);
                }}
              >
                <Plus />
              </button>
              <input
                aria-label="白板名稱"
                maxLength={160}
                value={board.title}
                onChange={(e) =>
                  change(
                    {
                      ...p,
                      boards: p.boards.map((b) => (b === board ? { ...b, title: e.target.value } : b)),
                    },
                    board.id,
                  )
                }
              />
            </>
          ) : (
            <>
              <button className="sf-btn" onClick={() => setRules(true)}>
                <BookOpen />
                戰鬥規則
              </button>
              <button className="sf-btn" disabled={!p.start} onClick={() => setWalk(p.start!)}>
                <Play />
                試走
              </button>
            </>
          )}
          <button className="sf-btn primary" disabled={items.length >= 500} onClick={() => add()}>
            <Plus />
            新增{desc}
          </button>
        </div>
        {!items.length && (
          <div className="sf-empty">
            <StickyNote />
            <h2>{story ? '哪一幕是故事的起點？' : '把想法放上白板'}</h2>
            <p>{story ? '在場景之間拉出路線，為每條路設定代價。' : '用卡片整理構思、圖片和設計方向。'}</p>
            <button className="sf-btn" onClick={() => add()}>
              建立第一{story ? '幕' : '張卡片'}
            </button>
          </div>
        )}
        <div className="sf-tools sf-line below">
          <button className="ic" title="縮小" onClick={() => flow.zoomOut()}>
            <Minus />
          </button>
          <button className="ic" title="放大" onClick={() => flow.zoomIn()}>
            <Plus />
          </button>
          <button className="ic" title="顯示全部" onClick={frameAll}>
            <Focus />
          </button>
          <small>
            {items.length} {desc} · {links.length} 連線
          </small>
        </div>
        <span className="sf-graph-tip">雙擊空白處新增 · 拖曳圓點連接</span>
      </div>
      {(item || edge) && (
        <aside className="sf-rail" key={item?.id || edge?.id}>
          <div className="sf-line spread">
            <h3>{item ? '編輯' + desc : '編輯連線'}</h3>
            <button
              aria-label="關閉編輯"
              className="ic"
              onClick={() => {
                pick('');
                frameAll();
              }}
            >
              <X />
            </button>
          </div>
          {notice && <small>{notice}</small>}
          {item && (
            <>
              <Field
                label={desc + '名稱'}
                value={item.title}
                update={(v) => updateItem({ title: v }, item.id + 'name')}
              />
              {item.image && (
                <div className="sf-thumb">
                  <Picture id={id} blob={item.image} alt="參考圖" />
                </div>
              )}
              <div className="sf-line">
                <ImageInput
                  id={id}
                  label={item.image ? '更換圖片' : '加入圖片'}
                  done={(image) => updateItem({ image })}
                />
                {item.image && (
                  <button className="ic" aria-label="移除圖片" onClick={() => updateItem({ image: null })}>
                    <Trash2 />
                  </button>
                )}
              </div>
              {'kind' in item ? (
                <>
                  <button className="sf-btn primary" onClick={() => compare('scene', item.id)}>
                    <Columns2 />
                    Compare
                  </button>
                  {linked.map((r) => (
                    <button className="sf-task" key={r.id} onClick={() => compare('scene', item.id, r.id)}>
                      {r.name} · {r.notes.length} 項備註
                    </button>
                  ))}
                  <label className="sf-field">
                    類別
                    <select
                      value={item.kind}
                      onChange={(e) => updateItem({ kind: e.target.value as Scene['kind'] })}
                    >
                      {Object.entries(kinds).map(([k, label]) => (
                        <option value={k} key={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="玩家行動"
                    value={item.action}
                    update={(action) => updateItem({ action }, item.id + 'action')}
                    rows={3}
                  />
                  <Field
                    label="預期感受"
                    value={item.intent}
                    update={(intent) => updateItem({ intent }, item.id + 'intent')}
                    rows={2}
                  />
                  <Field
                    label="行動結果"
                    value={item.outcome}
                    update={(outcome) => updateItem({ outcome }, item.id + 'outcome')}
                    rows={2}
                  />
                  <Field
                    label="抵達時取得"
                    value={item.grants}
                    update={(grants) => updateItem({ grants }, item.id + 'grants')}
                  />
                  <button
                    className="sf-btn"
                    disabled={p.start === item.id}
                    onClick={() => change({ ...p, start: item.id })}
                  >
                    <Flag />
                    {p.start === item.id ? '起點' : '設為起點'}
                  </button>
                  <button className="sf-btn" onClick={() => setWalk(item.id)}>
                    <Play />
                    從這裏試走
                  </button>
                </>
              ) : (
                <>
                  <Field
                    label="內容"
                    rows={5}
                    value={item.text}
                    update={(text) => updateItem({ text }, item.id + 'text')}
                  />
                  <div className="sf-line">
                    {Object.entries(ink).map(([k, name]) => (
                      <button
                        key={k}
                        title={name}
                        aria-pressed={item.color === k}
                        aria-label={name}
                        onClick={() => updateItem({ color: k as Card['color'] })}
                        className={'sf-swatch ' + k}
                      />
                    ))}
                  </div>
                </>
              )}
              <div className="sf-line">
                <select aria-label="連到現有項目" value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">連到…</option>
                  {items
                    .filter((s) => s.id !== item.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {caption(s)}
                      </option>
                    ))}
                </select>
                <button className="sf-btn" disabled={!target} onClick={() => connect(item.id, target)}>
                  連接
                </button>
              </div>
              <button className="sf-btn" onClick={() => add(undefined, true)}>
                <Plus />
                新增並連接
              </button>
            </>
          )}
          {edge && (
            <>
              <p>
                {caption(items.find((i) => i.id === edge.from))} →{' '}
                {caption(items.find((i) => i.id === edge.to))}
              </p>
              {story && (
                <>
                  <Field
                    label="選項文字"
                    value={(edge as Link).label}
                    update={(label) => updateEdge({ label }, edge.id + 'label')}
                  />
                  <Field
                    label="通過所需條件"
                    value={(edge as Link).requires}
                    update={(requires) => updateEdge({ requires }, edge.id + 'requires')}
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={(edge as Link).both}
                      onChange={(e) => updateEdge({ both: e.target.checked })}
                    />{' '}
                    雙向通行
                  </label>
                </>
              )}
              <button className="sf-btn" onClick={() => updateEdge({ from: edge.to, to: edge.from })}>
                對調方向
              </button>
            </>
          )}
          {!!linked.length && <small>此場景已連結審閱，刪除前請先解除關聯。</small>}
          <button
            className="sf-btn danger"
            disabled={!!linked.length}
            onClick={() => {
              if (item && !confirm('刪除這個' + desc + '和相連路線？')) return;
              commit(
                items.filter((a) => a !== item) as typeof items,
                links.filter((l) => l !== edge && l.from !== item?.id && l.to !== item?.id),
              );
              pick('');
            }}
          >
            <Trash2 />
            刪除{item ? desc : '連線'}
          </button>
        </aside>
      )}
      {walk && <Walk plan={p} id={id} first={walk} close={() => setWalk('')} />}
      {rules && (
        <Dialog title="戰鬥規則" close={() => setRules(false)}>
          <div className="sf-stack">
            <p>寫下可驗證的條件和反應。這些設計筆記不會在遊戲內自動執行。</p>
            {p.rules.map((r) => (
              <div key={r.id} className="sf-rule sf-stack">
                {(['when', 'then'] as const).map((k) => (
                  <Field
                    key={k}
                    label={k === 'when' ? 'When · 觸發' : 'Then · 反應'}
                    value={r[k]}
                    rows={2}
                    update={(v) =>
                      change({ ...p, rules: p.rules.map((a) => (a === r ? { ...r, [k]: v } : a)) }, r.id + k)
                    }
                  />
                ))}
                <button
                  className="ic danger"
                  aria-label="刪除規則"
                  onClick={() => change({ ...p, rules: p.rules.filter((a) => a !== r) })}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <button
              className="sf-btn"
              disabled={p.rules.length >= 500}
              onClick={() => change({ ...p, rules: [...p.rules, { id: uid(), when: '', then: '' }] })}
            >
              <Plus />
              新增規則
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
export default function Graph(props: Props) {
  return (
    <ReactFlowProvider>
      <MapEditor {...props} />
    </ReactFlowProvider>
  );
}
