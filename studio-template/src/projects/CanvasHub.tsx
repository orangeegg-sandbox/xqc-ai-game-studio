import { useEffect, useState } from 'react';
import {
  ArrowsUpFromLine,
  ArrowUpRight,
  ChevronDown,
  Columns3,
  GitBranch,
  Image,
  LayoutGrid,
  Layers,
  Link2,
  Map,
  MousePointer2,
  Network,
  PanelLeft,
  Plug,
  PanelLeftClose,
  Play,
  Plus,
  Scan,
  Search,
  Settings2,
  SlidersHorizontal,
  Timer,
  Trash2,
} from 'lucide-react';
import { boardBriefIds } from '../../projects/brief.mjs';
import { boardKinds, objectInfo } from '../../projects/objects.mjs';
import { useText } from '../language';
import { Dialog, Field } from './ui';
import { uid, type BoardType, type Board } from './api';
import { dividerWidth, panelRange, ResizeHandle } from '../components/ResizeHandle';
import { usePanelPreference } from './workspaceLocation';
import { minPaneWidth } from './paneLayout';
import type { DesignProps } from './Planning';
import { BoardPlayer, TimeEditor } from './BoardPlayer';
import { BoardTree, ParentChoice } from './BoardTree';
import { TagFilter } from './DesignTags';
import { boardPath, removeBoard, moveBoard } from '../../projects/board-data.mjs';
import { AudienceToggle } from './DesignAccess';
import { BoardCommands } from './CardActivity';
import './board-activity.css';

type Props = Pick<DesignProps, 'w' | 'navigate'>;
export const templateIcons = {
  freeform: MousePointer2,
  moodboard: Image,
  flowchart: GitBranch,
  spatial: Map,
  system: Network,
  timeline: Timer,
  custom: Columns3,
};
const descriptions = {
  freeform: 'Mix notes, drawings and linked objects.',
  moodboard: 'Collect references and arrange an image grid.',
  flowchart: 'Connect cards and follow each branch.',
  spatial: 'Map locations and open their playable rooms.',
  system: 'Connect mechanics, objects and rules.',
  timeline: 'Place events on timed tracks and preview cues.',
  custom: 'Name your own lanes and group mixed cards.',
} as const;
const views = { story: 'Flow', world: 'World Editor', mechanics: 'Rules' } as const;
const viewIcon = { story: GitBranch, world: Map, mechanics: SlidersHorizontal };

export function CanvasNav({
  w,
  cards,
  navigate,
  width,
  dark,
}: Props & { cards: boolean; width: number; dark: boolean }) {
  const ui = useText();
  const [query, search] = useState('');
  const [tag, filterTag] = useState('');
  const chosenTag = w.plan.tags?.find((t) => t.id === tag);
  const [narrow, shrink] = useState(false);
  const [size, resize, reset] = usePanelPreference(w.id, 'boards', 224);
  const [show, setShow] = useState(false);
  const [more, expand] = useState<boolean>();
  const compact = width < 980 || narrow;
  const drawer = compact && show;
  const full = !compact || drawer;
  const rail = panelRange(size, 185, drawer ? width - 32 : width - minPaneWidth - dividerWidth);
  const p = w.plan;
  const present = {
    story: p.scenes.length > 0,
    world: p.scenes.some((s) => s.room),
    mechanics: p.rules.length > 0,
  };
  const available = (Object.keys(views) as (keyof typeof views)[]).filter(
    (k) => (!cards && k === w.storyMode) || (more ?? present[k]),
  );
  const current = p.boards.find((b) => b.id === w.board);

  function go(id: string) {
    setShow(false);
    search('');
    navigate('canvas', id);
  }
  function mode(key: string) {
    setShow(false);
    navigate('systems', key);
  }
  const add = () => {
    setShow(false);
    w.boardDialog(true);
  };
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShow(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  return (
    <>
      {drawer && (
        <button
          className="cx-scrim"
          type="button"
          onClick={() => setShow(false)}
          aria-label={ui('Close boards')}
        />
      )}
      <aside
        className={'workbench cx-rail' + (full ? '' : ' cx-mini') + (drawer ? ' cx-pop' : '')}
        style={{ width: full ? rail.width : 44 }}
        aria-label={ui('Canvas navigation')}
      >
        <header className="sf-line spread">
          {full && (
            <h3 className="sf-line">
              <Layers />
              {ui('Canvas')}
            </h3>
          )}
          <button
            className="ic"
            title={ui(full ? 'Collapse boards sidebar' : 'Expand boards sidebar')}
            aria-label={ui(full ? 'Collapse boards sidebar' : 'Expand boards sidebar')}
            onClick={() => {
              if (drawer) {
                setShow(false);
                return;
              }
              if (width < 980) {
                setShow(true);
                return;
              }
              setShow(false);
              shrink(!narrow);
            }}
          >
            {full ? <PanelLeftClose /> : <PanelLeft />}
          </button>
        </header>
        {full && (
          <label className="sf-search">
            <Search />
            <input
              type="search"
              aria-label={ui('Search boards and cards')}
              placeholder={ui('Search boards & cards...')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        {full && <TagFilter plan={w.plan} value={chosenTag?.id ?? ''} change={filterTag} />}
        <div className="cx-boards sf-scroll">
          {full && (
            <div className="cx-category">
              {ui('Boards (')}
              {p.boards.length})
            </div>
          )}
          <BoardTree
            w={w}
            full={full}
            cards={cards}
            query={chosenTag ? '#' + chosenTag.name + ' ' + query : query}
            icons={templateIcons}
            go={go}
            child={(id) => {
              setShow(false);
              w.boardDialog(id);
            }}
          />
          <button
            className="cx-new"
            aria-label={ui('New Board')}
            title={ui('New Board')}
            disabled={p.boards.length >= 60}
            onClick={add}
          >
            <Plus />
            {full && ui('New Board')}
          </button>
        </div>
        <div className="cx-tools">
          <button
            className="cx-category"
            onClick={() => {
              if (!full) {
                setShow(true);
                expand(true);
              } else expand(!available.length || available.length < 3);
            }}
            aria-label={ui('Project tools')}
            title={ui('Project tools')}
            aria-expanded={available.length === 3}
          >
            {full ? (
              <>
                {ui('Project tools')}
                <ChevronDown className="push" />
              </>
            ) : (
              <Settings2 />
            )}
          </button>
          {available.map((k) => {
            const Icon = viewIcon[k];
            return (
              <button
                className="pl-item"
                aria-label={ui(views[k])}
                title={ui(views[k])}
                key={k}
                aria-pressed={!cards && w.storyMode === k}
                onClick={() => mode(k)}
              >
                <Icon />
                {full && (
                  <>
                    <span className="cx-cut">{ui(views[k])}</span>
                    <small className="push">{k === 'mechanics' ? p.rules.length : p.scenes.length}</small>
                  </>
                )}
              </button>
            );
          })}
          <button
            type="button"
            className="pl-item"
            aria-label={ui('Project plugins')}
            title={ui('Project plugins')}
            onClick={() => {
              setShow(false);
              w.showPlugins(true);
            }}
          >
            <Plug />
            {full && (
              <>
                <span className="cx-cut">{ui('Plugins')}</span>
                {!!p.connectors?.length && <small className="push">{p.connectors.length}</small>}
              </>
            )}
          </button>
          {!cards && (
            <button
              className="pl-item"
              title={ui('Return to board')}
              aria-label={ui('Return to board')}
              onClick={() => go(current!.id)}
            >
              <Layers />
              {full && ui('Return to board')}
            </button>
          )}
        </div>
      </aside>
      {full && !drawer && (
        <ResizeHandle
          side="right"
          {...rail}
          onResize={resize}
          onReset={reset}
          darkMode={dark}
          ariaLabel={ui('Resize boards sidebar')}
        />
      )}
    </>
  );
}
export function BoardDialog({ w, navigate }: Props) {
  const ui = useText();
  const [title, rename] = useState('');
  const [kind, select] = useState<BoardType>('freeform');
  const [parent, setParent] = useState(typeof w.newBoard === 'string' ? w.newBoard : '');
  const [names, group] = useState('');
  const close = () => w.boardDialog(false);
  function commit() {
    if (w.plan.boards.length >= 60) return;
    const id = uid();
    const b: Board = {
      id,
      title: title.trim() || ui(boardKinds[kind]) + ' ' + (w.plan.boards.length + 1),
      ...(parent ? { parent } : {}),
      kind,
      cards: [],
      edges: [],
    };
    if (kind === 'custom' || kind === 'timeline')
      b.lanes = lanes(
        names,
        kind === 'timeline'
          ? [ui('Visual'), ui('Sound'), ui('Action')]
          : [ui('Ideas'), ui('Selected'), ui('Ready')],
      );
    w.edit((p) => ({ ...p, boards: [...p.boards, b] }));
    close();
    navigate('canvas', id);
  }
  return (
    <Dialog title={ui('New Board')} close={close} wide>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        <Field
          label={ui('New board name')}
          value={title}
          focus
          update={rename}
          hint={ui('Board name (e.g. Boss Arena)...')}
        />
        <ParentChoice boards={w.plan.boards} value={parent} change={setParent} />
        <div className="cx-templates">
          {(Object.keys(boardKinds) as BoardType[]).map((k) => {
            const Icon = templateIcons[k];
            return (
              <button
                type="button"
                key={k}
                aria-label={ui(boardKinds[k])}
                aria-pressed={kind === k}
                onClick={() => select(k)}
              >
                <Icon />
                <span>
                  <b>{ui(boardKinds[k])}</b>
                  <small>{ui(descriptions[k])}</small>
                </span>
              </button>
            );
          })}
        </div>
        {(kind === 'custom' || kind === 'timeline') && (
          <Field
            label={ui('Lane names')}
            value={names}
            update={group}
            max={960}
            hint={ui('Separate with commas')}
          />
        )}
        <div className="sf-line">
          <button type="button" className="sf-btn" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary push">
            <Plus />
            {ui('Create board')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
function lanes(input: string, defaults: string[]) {
  const parsed = [
    ...new Set(
      input
        .split(/[,，、]/)
        .map((s) => s.trim().slice(0, 60))
        .filter(Boolean),
    ),
  ].slice(0, 16);
  return parsed.length ? parsed : defaults;
}

export function BoardActions({ w, navigate, inspect }: Props & { inspect: () => void }) {
  const ui = useText(),
    b = w.plan.boards.find((b) => b.id === w.board)!;
  const kind = b.kind ?? 'freeform',
    Icon = templateIcons[kind];
  const selected = b.cards.filter((c) => w.selectedCards.includes(c.id));
  const one = selected.length === 1 ? selected[0] : undefined;
  const [dialog, open] = useState<'layout' | 'walk' | 'timeline' | 'delete'>();
  const [style, choose] = useState(kind);
  const [parent, setParent] = useState('');
  const [groups, group] = useState('');
  const [title, name] = useState('');
  const [arrange, format] = useState(false);
  const [rule, trigger] = useState(false);
  const [when, setWhen] = useState(''),
    [then, setThen] = useState('');
  const close = () => open(undefined);
  useEffect(() => {
    close();
    trigger(false);
  }, [b.id]);
  function update(patch: Partial<Board>) {
    w.edit((p) => ({ ...p, boards: p.boards.map((s) => (s.id === b.id ? { ...s, ...patch } : s)) }));
  }
  function save() {
    const tracks = lanes(groups, b.lanes ?? [ui('Ideas'), ui('Selected'), ui('Ready')]);
    const patch: Partial<Board> = {
      kind: style,
      parent: parent || undefined,
      title: title.trim() || b.title,
      lanes: style === 'timeline' || style === 'custom' ? tracks : b.lanes,
    };
    if (arrange) {
      const cols =
        style === 'custom' ? tracks.length : Math.max(1, Math.min(4, Math.ceil(Math.sqrt(b.cards.length))));
      const dx = Math.max(364, ...b.cards.map((c) => (c.width ?? 288) + 44));
      patch.cards = b.cards.map((c, i) => ({
        ...c,
        x: (i % cols) * dx,
        y: Math.floor(i / cols) * (style === 'moodboard' ? 390 : 360),
      }));
    }
    update(patch);
    close();
    if (arrange) w.frameBoard((v) => v + 1);
  }
  const canPromote = one && !one.reference && !w.plan.storyboard?.some((x) => x.card === one.id);
  const settings = () => {
    choose(kind);
    setParent(b.parent ?? '');
    group(b.lanes?.join(', ') ?? '');
    name(b.title);
    format(false);
    open('layout');
  };
  useEffect(()=>{
    if(w.boardSettings!==b.id)return;
    w.configureBoard('');
    settings();
  },[w.boardSettings,b.id]);
  return (
    <>
      <div className="workbench cx-toolbar" aria-label={boardPath(w.plan.boards, b.id)}>
        <button
          aria-label={ui('Board settings')}
          title={ui('Board settings')}
          onClick={settings}
        >
          <Icon />
          {ui(boardKinds[kind])}
          <ChevronDown />
        </button>
        <span className="cx-divider" />
        <BoardCommands w={w} board={b} selected={selected} />
        <button
          className="cx-secondary"
          title={ui('New object')}
          onClick={() => w.editObject({ mode: 'new', board: b.id })}
        >
          <Plus />
          {ui('New object')}
        </button>
        <button
          className="cx-secondary"
          aria-label={ui('Add reference')}
          title={ui('Pin an existing project item')}
          onClick={() => w.editObject({ mode: 'pin', board: b.id })}
        >
          <Link2 />
          {ui('Pin existing')}
        </button>
        {kind === 'moodboard' && (
          <button onClick={() => w.requestImage((n) => n + 1)}>
            <Image />
            {ui('Add images')}
          </button>
        )}
        {kind === 'spatial' && (
          <button onClick={() => navigate('systems', 'world')}>
            <Map />
            {ui('Room layout')}
          </button>
        )}
        {kind === 'system' && (
          <button
            onClick={() => {
              setWhen('');
              setThen('');
              trigger(true);
            }}
          >
            <SlidersHorizontal />
            {ui('New rule')}
          </button>
        )}
        {kind === 'timeline' && (
          <button onClick={() => open('timeline')}>
            <Timer />
            {ui('Edit timeline')}
          </button>
        )}
        {kind === 'flowchart' && (
          <button disabled={!b.cards.length} onClick={() => open('walk')}>
            <Play />
            {ui('Follow flow')}
          </button>
        )}
        {canPromote && (
          <button
            className="cx-promo"
            title={ui('Promote to Game Bible')}
            onClick={() => w.editObject({ mode: 'promote', board: b.id, card: one.id })}
          >
            <ArrowsUpFromLine />
            {ui('Promote')}
          </button>
        )}
        {one?.reference && (
          <button
            title={ui('Open source')}
            onClick={() => {
              const src = objectInfo(w.plan, one.reference);
              if (!src) return;
              navigate(
                src.kind === 'section' ? 'bible' : src.kind === 'asset' ? 'gallery' : 'systems',
                one.reference,
              );
            }}
          >
            <ArrowUpRight />
            {ui('Open source')}
          </button>
        )}
        {kind === 'custom' && b.lanes?.length && one && (
          <select
            style={{ maxWidth: 150 }}
            aria-label={ui('Move to lane')}
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const index = +e.target.value - 1;
              const dx = Math.max(364, ...b.cards.map((c) => (c.width ?? 288) + 44));
              const y =
                Math.max(
                  -356,
                  ...b.cards.filter((c) => c.id !== one.id && Math.round(c.x / dx) === index).map((c) => c.y),
                ) + 356;
              update({ cards: b.cards.map((c) => (c.id === one.id ? { ...c, x: dx * index, y } : c)) });
              w.frameBoard((n) => n + 1);
            }}
          >
            <option value="">{ui('Move to lane')}</option>
            {b.lanes.map((v, i) => (
              <option key={i} value={i + 1}>
                {v}
              </option>
            ))}
          </select>
        )}
        <button
          className="push cx-secondary"
          title={ui(selected.length ? 'Selection brief' : 'Board brief')}
          disabled={!b.cards.length}
          onClick={() =>
            w.openBrief({
              ids: boardBriefIds(
                w.plan,
                b,
                selected.map((c) => c.id),
              ),
            })
          }
        >
          <ArrowUpRight />
          {ui(selected.length ? 'Selection brief' : 'Board brief')}
        </button>
        <button className="cx-secondary" title={ui('Inspect')} disabled={!selected.length} onClick={inspect}>
          <Scan />
          {ui('Inspect')}
        </button>
      </div>
      {dialog === 'layout' && (
        <Dialog title={ui('Board settings')} close={close}>
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Field label={ui('Board name')} value={title} update={name} />
            <AudienceToggle w={w} scope="board" id={b.id} />
            <ParentChoice boards={w.plan.boards} value={parent} change={setParent} exclude={b.id} />
            {parent === (b.parent ?? '') && (
              <div className="sf-line">
                {([-1, 1] as const).map((direction) => {
                  const siblings = w.plan.boards.filter((s) => (s.parent ?? '') === parent);
                  const pos = siblings.findIndex((s) => s.id === b.id);
                  return (
                    <button
                      type="button"
                      key={direction}
                      className="sf-btn"
                      disabled={!siblings[pos + direction]}
                      onClick={() =>
                        w.edit((p) => ({
                          ...p,
                          boards: moveBoard(p.boards, b.id, parent || null, direction),
                        }))
                      }
                    >
                      {ui(direction === -1 ? 'Move up' : 'Move down')}
                    </button>
                  );
                })}
              </div>
            )}
            <label className="sf-field">
              {ui('Board type')}
              <select
                aria-label={ui('Board type')}
                value={style}
                onChange={(e) => choose(e.target.value as BoardType)}
              >
                {(Object.keys(boardKinds) as BoardType[]).map((t) => (
                  <option key={t} value={t}>
                    {ui(boardKinds[t])}
                  </option>
                ))}
              </select>
            </label>
            {(style === 'timeline' || style === 'custom') && (
              <Field
                label={ui('Lane names')}
                hint={ui('Separate with commas')}
                value={groups}
                update={group}
                max={960}
              />
            )}
            <label className="sf-line">
              <input
                type="checkbox"
                checked={arrange}
                disabled={!!b.strokes?.length}
                onChange={(e) => format(e.target.checked)}
              />
              <LayoutGrid />
              {ui('Arrange existing cards in a grid')}
            </label>
            {!!b.strokes?.length && (
              <small>{ui('Freehand marks stay in place. Move cards individually.')}</small>
            )}
            <div className="sf-line">
              <button
                type="button"
                className="pl-link danger"
                disabled={w.plan.boards.length <= 1}
                onClick={() => open('delete')}
              >
                <Trash2 />
                {ui('Delete board')}
              </button>
              <button className="sf-btn primary push">{ui('Save changes')}</button>
            </div>
          </form>
        </Dialog>
      )}
      {dialog === 'delete' && (
        <Dialog title={ui('Delete board')} close={close}>
          <div className="sf-stack">
            <b>
              {b.title} · {b.cards.length} {ui('cards')}
            </b>
            <p>{ui('This removes the board, its cards and drawings. Shared design sources will remain.')}</p>
            {w.plan.boards.some((s) => s.parent === b.id) && (
              <p>{ui('Child boards will move up one level.')}</p>
            )}
            <button
              className="sf-btn primary"
              onClick={() => {
                const boards = removeBoard(w.plan.boards, b.id);
                if (!boards.length) return;
                w.edit((p) => ({ ...p, boards }));
                close();
                navigate('canvas', b.parent ?? boards[0].id);
              }}
            >
              {ui('Confirm deletion')}
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'walk' && <BoardPlayer w={w} board={b} start={one?.id} close={close} />}
      {dialog === 'timeline' && <TimeEditor w={w} board={b} close={close} />}
      {rule && (
        <Dialog title={ui('New rule')} close={() => trigger(false)}>
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!when.trim() || !then.trim()) return;
              const id = uid();
              const card = uid();
              w.edit((p) => ({
                ...p,
                rules: [...p.rules, { id, when, then }],
                boards: p.boards.map((s) =>
                  s.id !== b.id
                    ? s
                    : {
                        ...s,
                        cards: [
                          ...s.cards,
                          {
                            id: card,
                            reference: id,
                            kind: 'idea_card',
                            title: '',
                            text: '',
                            color: 'mint',
                            image: null,
                            x: Math.max(-350, ...s.cards.map((c) => c.x)) + 350,
                            y: 32,
                          },
                        ],
                      },
                ),
              }));
              trigger(false);
              navigate('canvas', card);
            }}
          >
            <Field label={ui('When · Trigger')} value={when} update={setWhen} focus rows={2} />
            <Field label={ui('Then · Response')} value={then} update={setThen} rows={3} />
            <button
              className="sf-btn primary push"
              disabled={!when.trim() || !then.trim() || w.plan.rules.length >= 500 || b.cards.length >= 500}
            >
              {ui('Create rule')}
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}
