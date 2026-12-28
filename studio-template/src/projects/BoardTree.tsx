import { useEffect, useRef, useState, type KeyboardEvent, type DragEvent, type CSSProperties } from 'react';
import { ChevronDown, ChevronRight, Plus, CornerLeftUp, FolderOpen, Settings2, MessageSquare } from 'lucide-react';
import { useItemMenu } from './ItemMenu';
import {
  boardChain,
  boardPath,
  canParent,
  moveBoard,
  treeRows,
  openComments,
} from '../../projects/board-data.mjs';
import { boardKinds } from '../../projects/objects.mjs';
import { useText } from '../language';
import type { Board } from './api';
import type { Workspace } from './workspace';
import { displayedCard } from './Objects';
import { tagQuery } from '../../projects/tags.mjs';
import { EyeOff } from 'lucide-react';
import { StatusIcon } from './CardActivity';
import type { templateIcons } from './CanvasHub';

type Row = { board: Board; depth: number; children: number };
type Props = {
  w: Workspace;
  cards: boolean;
  icons: typeof templateIcons;
  full: boolean;
  query: string;
  go: (id: string) => void;
  child: (id: string) => void;
};
export function ParentChoice({
  boards,
  value,
  change,
  exclude,
}: {
  boards: Board[];
  value: string;
  change: (id: string) => void;
  exclude?: string;
}) {
  const ui = useText();
  return (
    <label className="sf-field">
      {ui('Parent board')}
      <select aria-label={ui('Parent board')} value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{ui('Top level')}</option>
        {(treeRows(boards) as Row[])
          .filter((r) => !exclude || canParent(boards, exclude, r.board.id))
          .map(({ board }) => (
            <option key={board.id} value={board.id}>
              {boardPath(boards, board.id) || ui('Untitled board')}
            </option>
          ))}
      </select>
    </label>
  );
}
const keyFor = (id: string) => 'studio:folded-boards:' + id;
function stored(w: Workspace) {
  try {
    const data = JSON.parse(localStorage.getItem(keyFor(w.id)) ?? '[]');
    if (Array.isArray(data))
      return new Set<string>(data.filter((id) => w.plan.boards.some((b) => b.id === id)));
  } catch {}
  return new Set<string>();
}
export function BoardTree({ w, cards, full, icons, query, go, child }: Props) {
  const ui = useText(),
    boards = w.plan.boards;
  const [folded, change] = useState(() => stored(w));
  const [dragging, drag] = useState(''),
    [over, hover] = useState('');
  const tree = useRef<HTMLDivElement>(null);
  const menu=useItemMenu(ui('Board actions'),boards,b=>[
    {label:ui('Open board'), icon:FolderOpen, run:()=>go(b.id)},
    {label:ui('New child board'), icon:Plus, disabled:boards.length>=60,run:()=>child(b.id)},
    {label:ui('Board settings'), icon:Settings2,run:()=>{go(b.id);w.configureBoard(b.id)}},
    {label:ui('Status and comments'),icon:MessageSquare,run:()=>w.boardPanel({board:b.id})}
  ]);
  const rows = treeRows(boards) as Row[];
  const ancestors = boardChain(boards, w.board)
    .slice(0, -1)
    .map((b) => b.id);
  const path = ancestors.join('/');
  useEffect(() => {
    change((last) => ancestors.some((id) => last.has(id))
      ? new Set([...last].filter((id) => !ancestors.includes(id)))
      : last);
    const frame = requestAnimationFrame(() =>
      tree.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [w.board, path]);
  useEffect(() => {
    try {
      localStorage.setItem(keyFor(w.id), JSON.stringify([...folded]));
    } catch {}
  }, [folded, w.id]);
  const q = full ? query.trim().toLowerCase() : '';
  const filter = tagQuery(w.plan, q);
  const visible = new Set<string>();
  const matched = rows
    .map(({ board: b, ...rest }) => {
      const hits = q
        ? b.cards.filter((c) => {
            const d = displayedCard(w.plan, c);
            return (
              filter.matches(c.id) &&
              [d.title, d.body, c.text, ...(c.attachments?.map((a) => a.title) ?? [])]
                .join(' ')
                .toLowerCase()
                .includes(filter.text)
            );
          })
        : [];
      const chain = boardChain(boards, b.id);
      if (
        q &&
        (hits.length ||
          (filter.matches(b.id) &&
            (b.title.toLowerCase().includes(filter.text) ||
              ui(boardKinds[b.kind ?? 'freeform'])
                .toLowerCase()
                .includes(filter.text))))
      ) {
        chain.forEach((r) => visible.add(r.id));
      }
      const hidden = full && chain.slice(0, -1).some((r) => folded.has(r.id));
      return { ...rest, board: b, hits, hidden };
    })
    .filter((r) => (q ? visible.has(r.board.id) : !r.hidden));
  function toggle(key: string, collapse: boolean) {
    change((prev) => {
      const copy = new Set(prev);
      if (collapse) copy.add(key);
      else copy.delete(key);
      return copy;
    });
  }
  function keyboard(e: KeyboardEvent, b: Board, i: number, children: number) {
    if (!full || q) return;
    const buttons = tree.current?.querySelectorAll<HTMLButtonElement>('[data-board]');
    const jump = (index: number) => buttons?.[index]?.focus();
    if (e.key === 'ArrowDown') jump(i + 1);
    else if (e.key === 'ArrowUp') jump(i - 1);
    else if (e.key === 'Home') jump(0);
    else if (e.key === 'End') jump(matched.length - 1);
    else if (e.key === 'ArrowRight' && children) {
      if (folded.has(b.id)) toggle(b.id, false);
      else jump(i + 1);
    } else if (e.key === 'ArrowLeft') {
      if (children && !folded.has(b.id)) toggle(b.id, true);
      else jump(matched.findIndex((r) => r.board.id === b.parent));
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  function dropArea(id: string) {
    const valid = !!dragging && canParent(boards, dragging, id || null);
    return {
      onDragOver: (e: DragEvent) => {
        if (valid) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          hover(id || 'root');
        }
      },
      onDragLeave: () => hover(''),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        if (valid) {
          w.edit((p) => ({ ...p, boards: moveBoard(p.boards, dragging, id || null) }));
          if (id) toggle(id, false);
        }
        drag('');
        hover('');
      },
    };
  }
  return (
    <div ref={tree} className="bt-tree" role="list" aria-label={ui('Boards')}>
      {dragging && (
        <div className="bt-root" data-over={over === 'root'} {...dropArea('')}>
          <CornerLeftUp />
          {ui('Top level')}
        </div>
      )}
      {matched.map(({ board: b, depth, children, hits }, i) => {
        const kind = b.kind ?? 'freeform',
          Icon = icons[kind];
        const label = b.title || ui('Untitled board');
        const closed = !q && folded.has(b.id);
        const count = openComments(b).length;
        return (
          <div key={b.id} role="listitem" aria-level={depth + 1}>
            <div
              className="bt-entry"
              data-over={over === b.id}
              data-current={cards && b.id === w.board}
              data-branch={ancestors.includes(b.id)}
              style={{ '--depth': full ? Math.min(depth, 6) : 0 } as CSSProperties}
              {...dropArea(b.id)}
            >
              {full &&
                (children ? (
                  <button
                    className="bt-toggle"
                    disabled={!!q}
                    aria-expanded={!closed}
                    aria-label={ui(closed ? 'Expand' : 'Collapse') + ' · ' + label}
                    onClick={() => toggle(b.id, !closed)}
                  >
                    {closed ? <ChevronRight /> : <ChevronDown />}
                  </button>
                ) : (
                  <span className="bt-indent" />
                ))}
              <button
                data-board={b.id}
                className="bt-pick"
                draggable={full}
                aria-label={label}
                aria-description={boardPath(boards, b.id)}
                aria-pressed={cards && b.id === w.board}
                title={boardPath(boards, b.id) + ' · ' + ui(boardKinds[kind])}
                onDragStart={(e) => {
                  drag(b.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('application/x-studio-board', b.id);
                }}
                onDragEnd={() => {
                  drag('');
                  hover('');
                }}
                {...menu.trigger(b.id,e=>keyboard(e,b,i,children))}
                onClick={() => go(b.id)}
              >
                {w.policy.hidden.has(b.id) ? <EyeOff aria-label={ui('Human only')} /> : <Icon />}
                {full && <span className="cx-cut">{label}</span>}
              </button>
              {full && (
                <>
                  {(b.status || count > 0) && (
                    <button
                      className="bt-state"
                      aria-label={ui('Board discussion') + ' · ' + label}
                      onClick={() => w.boardPanel({ board: b.id })}
                      title={ui('Status and comments')}
                    >
                      <StatusIcon value={b.status} />
                      {count || ''}
                    </button>
                  )}
                  <small className="bt-count">{b.cards.length}</small>
                  <button
                    className="bt-child"
                    title={ui('New child board')}
                    aria-label={ui('New child board') + ' · ' + label}
                    onClick={() => child(b.id)}
                    disabled={boards.length >= 60}
                  >
                    <Plus />
                  </button>
                </>
              )}
            </div>
            {full &&
              hits.slice(0, filter.tags.length ? undefined : 12).map((c) => (
                <button key={c.id} className="cx-hit cx-cut" onClick={() => go(c.id)}>
                  {displayedCard(w.plan, c).title || c.text || ui('Untitled')}
                </button>
              ))}
          </div>
        );
      })}
      {!matched.length && <small>{ui('No matching boards or cards.')}</small>}
      {menu.panel}
    </div>
  );
}
