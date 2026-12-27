import { textNow, useLanguage, useText } from '../language';
import { sectionImages } from '../../projects/markdown-images.mjs';
import { useState, useRef, useEffect, type ReactNode, type RefObject } from 'react';
import {
  Columns2,
  ListPlus,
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
import { useSharedName } from './Sharing';
import { Frame, blankPan, type Layout, type Geometry, type Tool } from './Frames';
import './review.css';

export type Origin = { section?: string; scene?: string; reference?: string };
export type AttachmentSelection = { review: string; mark?: string; left?: string; right?: string };
type Props = Editing & {
  project?: import('./api').Project;
  startTask?: (intent: import('./api').TaskIntent) => void;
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
export function newReview(origin: Origin, plan: Plan): Review {
  const scene = plan.scenes.find((s) => s.id === origin.scene);
  const section = plan.sections.find((s) => s.id === origin.section);
  const title = scene?.title || section?.title || textNow('New review');
  const screen = section?.object?.kind === 'interface';
  const reference: Version | undefined =
    screen && origin.reference
      ? {
          id: uid(),
          blob: origin.reference,
          side: 'A',
          source: 'reference',
          created: Date.now(),
          label:
            sectionImages(section)
              .find((m) => m.blob === origin.reference)
              ?.name.slice(0, 160) || title,
          captureId: null,
        }
      : undefined;
  return {
    id: uid(),
    name: (screen ? title : title + textNow(' · Arrival')).slice(0, 160),
    route: 'arrival',
    sections: origin.section ? [origin.section] : [],
    scenes: origin.scene ? [origin.scene] : [],
    versions: reference ? [reference] : [],
    target: reference?.id ?? null,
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
  const ui = useText();
  const [v, set] = useState(() => current ?? newReview(origin, plan));
  function toggle(k: 'sections' | 'scenes', id: string) {
    const values = v[k];
    set({ ...v, [k]: values.includes(id) ? values.filter((a) => a !== id) : [...values, id] });
  }
  return (
    <Dialog title={current ? ui('Edit review and links') : ui('New visual review')} close={close}>
      <div className="sf-stack">
        <Field label={ui('Review name')} value={v.name} update={(name) => set({ ...v, name })} focus />
        {!plan.sections.some((s) => s.object?.kind === 'interface' && v.sections.includes(s.id)) && (
          <label className="sf-field">
            {ui('Game camera')}
            <select
              aria-label={ui('Game camera')}
              disabled={!!current?.hudScreen || !!current?.versions.some((a) => a.source === 'capture')}
              value={v.route}
              onChange={(e) => set({ ...v, route: e.target.value as Review['route'] })}
            >
              <option value="arrival">{ui('Arrival')}</option>
              <option value="return">{ui('Return')}</option>
            </select>
          </label>
        )}
        <p>
          {ui('Choose the design sections and story nodes for this scene. Both will open the same review.')}
        </p>
        {(['sections', 'scenes'] as const).map((k) => (
          <div key={k} className="sf-link-list">
            <h3>{k === 'sections' ? 'Game Bible' : ui('Canvas · Flow')}</h3>
            {!plan[k].length && <small>{ui('No entries yet')}</small>}
            {plan[k].map((i) => (
              <label key={i.id}>
                <input type="checkbox" checked={v[k].includes(i.id)} onChange={() => toggle(k, i.id)} />
                {i.title || ui('Untitled')}
              </label>
            ))}
          </div>
        ))}
        <button
          className="sf-btn primary"
          disabled={!v.name.trim() || (!v.hudScreen && !v.scenes.length && !v.sections.length)}
          onClick={() => save(v)}
        >
          {current ? ui('Save review links') : ui('Create review')}
        </button>
      </div>
    </Dialog>
  );
}

export function ReviewPage(props: Props) {
  const ui = useText();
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
          <h2>{ui('What changed between the concept and the game?')}</h2>
          <p>
            {ui(
              'Choose a design section or story node to keep versions, marks and feedback together for one camera.',
            )}
          </p>
          {hasSubject ? (
            <button className="sf-btn primary" onClick={() => create({})}>
              <Plus />
              {ui('Add review')}
            </button>
          ) : (
            <button className="sf-btn primary" onClick={() => jump('section', '')}>
              {ui('Write a design requirement')}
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
  project,
  id,
  review: r,
  update,
  setup,
  jump,
  create,
  setReviewId,
  attach: queue,
  startTask,
  character,
  comparison,
  external,
  syncPair,
  captureControls,
  details,
}: Props & { review: Review; update: (r: Review, key?: string) => void; setup: () => void }) {
  const { ui, language } = useLanguage();
  const sharedName = useSharedName(id);
  // Generated capture labels are fixed by the service. Do not translate uploaded filenames or project text.
  function frameLabel(version: Version) {
    const match = version.source === 'capture' && /^(試玩|實機) (\d+ · [a-f0-9]{7})$/.exec(version.label);
    if (!match) return version.label;
    if (r.hudScreen)
      return (
        (version.side === 'A'
          ? ui('Before')
          : project?.proofs?.[version.id]?.hudDraft
            ? ui('Draft')
            : r.versions.find((v) => v.id === r.target)?.source === 'reference'
              ? ui('In game')
              : ui('After')) +
        ' · ' +
        match[2]
      );
    return ui(match[1] === '試玩' ? 'Playtest {version}' : 'Capture {version}').replace(
      '{version}',
      match[2],
    );
  }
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
      author: sharedName ?? 'You',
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
                aria-label={side + ui(' image version')}
                value={v.id}
                onChange={(e) => {
                  if (side === 'A' && prior) before(e.target.value);
                  else selectVersion(ver(e.target.value));
                }}
              >
                {list.map((i) => (
                  <option key={i.id} value={i.id}>
                    {frameLabel(i)}
                  </option>
                ))}
              </select>
            ) : (
              <b>{side === 'A' ? ui('Reference') : ui('Game view')}</b>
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
              {!v
                ? ui('Not set')
                : v.source === 'capture'
                  ? ui('In-game capture')
                  : v.layoutInputs
                    ? ui('Layout preview')
                    : side === 'A'
                      ? ui('Reference')
                      : ui('Manual import')}
              {v && r.approved === v.id ? ui(' · Approved') : ''}
              {dim ? ' · ' + dim.width + '×' + dim.height : ''}
            </small>
            {!prior && (
              <ImageInput
                id={id}
                label={side === 'A' ? ui('Upload A') : ui('Upload B')}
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
            <select
              aria-label={ui('Choose review')}
              value={r.id}
              onChange={(e) => setReviewId(e.target.value)}
            >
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
              {ui('Edit links')}
            </button>
            <button className="sf-btn" onClick={() => create({})}>
              <Plus />
              {ui('Add review')}
            </button>
            {character && !r.hudScreen && a && a.side === 'A' && (
              <button
                className="sf-btn"
                title={ui('Design a character from this reference')}
                onClick={() => character(a.blob)}
              >
                {ui('Create character')}
              </button>
            )}
            {captureControls?.(r)}
          </div>
        </div>
        {(!r.hudScreen || r.sections.length + r.scenes.length > 0) && (
          <details className="rv-links">
            <summary>
              {ui('Links ·')} {r.sections.length + r.scenes.length}
            </summary>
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
              {cards.length > 0 && (
                <button onClick={() => pickFrom('A')}>{ui('+ Choose from Canvas')}</button>
              )}
            </div>
          </details>
        )}
        <div className="rv-panel rv-stage">
          <div className="sf-line spread rv-controls">
            <div className="sf-line rv-modes">
              {(
                [
                  ['pair', ui('Side by side'), Columns2],
                  ['wipe', ui('Wipe'), ScanLine],
                  ['overlay', ui('Overlay'), Layers],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  title={
                    value !== 'pair' && !compatible
                      ? ui('Load two images with the same aspect ratio first')
                      : label
                  }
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
                {prior ? ui('Back to reference') : ui('Compare captures')}
              </button>
            )}
            <div className="sf-line">
              <button
                className="ic"
                title={ui('Zoom out')}
                disabled={zoom <= 1}
                onClick={() => scale(Math.max(1, zoom - 0.25))}
              >
                <ZoomOut />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                className="ic"
                title={ui('Zoom in')}
                disabled={zoom >= 4}
                onClick={() => scale(zoom + 0.25)}
              >
                <ZoomIn />
              </button>
              <button className="ic" title={ui('Reset view')} onClick={resetZoom}>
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
                aria-label={ui('Comparison position')}
                onChange={(e) => slide(Number(e.target.value))}
              />
              <b>B</b>
            </div>
          )}
          {ready && !compatible && (
            <p className="rv-warning">
              {ui(
                'These images have different aspect ratios. Both are shown in full, side by side, at their original proportions.',
              )}
            </p>
          )}
          <div className="sf-line spread rv-controls rv-tools">
            <div className="sf-line rv-modes">
              {(
                [
                  ['pan', ui('Pan'), Hand],
                  ['circle', ui('Circle'), Circle],
                  ['pin', ui('Pin'), Pin],
                  ['text', ui('Text'), Type],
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
                {count
                  ? ui('Discuss ') + count + (count === 1 ? ui(' mark') : ui(' marks'))
                  : ui('Compare together')}
              </button>
            )}
            {startTask && (a || b) && (
              <button
                className="ic"
                title={ui('Create task')}
                aria-label={ui('Create task')}
                onClick={() => {
                  const mark = n && [a?.id, b?.id].includes(n.version) ? n : undefined;
                  startTask({
                    title: r.name + (mark ? ' · #' + mark.number : ''),
                    note: mark
                      ? mark.comment
                      : r.notes
                          .filter(
                            (m) => m.status !== 'resolved' && (m.version === a?.id || m.version === b?.id),
                          )
                          .map((m) => '#' + m.number + ' ' + m.comment)
                          .join('\n'),
                    target: { kind: 'review', id: r.id, mark: mark?.id, left: a?.id, right: b?.id },
                  });
                }}
              >
                <ListPlus />
              </button>
            )}
            <small>
              {tool === 'pan'
                ? ui('Zoom in and drag to pan')
                : layout === 'overlay'
                  ? ui('Annotate B')
                  : ui('Mark a spot, then add a comment')}
            </small>
            <button
              className="ic"
              title={hidden ? ui('Show annotations') : ui('Hide annotations')}
              onClick={() => hide(!hidden)}
            >
              {hidden ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        <div className="rv-result">
          {b && details?.(b)}
          {pending.map((m) => (
            <div className="rv-pending sf-line spread" key={m.id}>
              <span>
                <b>
                  #{m.number} {ui('Needs verification')}
                </b>
                　{m.comment || ui('Check the change')}
              </span>
              <button
                className="sf-btn"
                onClick={() => {
                  before(m.version);
                  scroll.current?.scrollTo({ top: 0 });
                }}
              >
                {ui('See the original mark and current frame')}
              </button>
            </div>
          ))}
        </div>
        <div className="rv-notes-grid">
          <section className="rv-panel rv-notes">
            <div className="sf-line spread">
              <h3>
                {ui('Annotations ·')} {noteList.length}
              </h3>
              <label>
                <input type="checkbox" checked={all} onChange={() => showAll(!all)} /> {ui('All versions')}
              </label>
              <button className="sf-btn" onClick={() => attach({ review: r.id, left: a?.id, right: b?.id })}>
                <MessageSquarePlus />
                {ui('Discuss this frame')}
              </button>
            </div>
            {n && (
              <div className="rv-editor" key={n.id}>
                <div className="sf-line spread">
                  <b>
                    #{n.number}　{frameLabel(ver(n.version))}
                    {n.author && n.author !== 'You' && ' · ' + n.author}
                  </b>
                  <button className="ic" aria-label={ui('Collapse comment')} onClick={() => choose('')}>
                    <X />
                  </button>
                </div>
                <textarea
                  ref={noteInput}
                  aria-label={ui('Annotation comment')}
                  rows={3}
                  maxLength={8192}
                  value={n.comment}
                  placeholder={ui('What should change? What should stay?')}
                  onChange={(e) => saveNote({ ...n, comment: e.target.value }, n.id + 'text')}
                />
                <div className="sf-line rv-tags">
                  <select
                    aria-label={ui('Pair marks')}
                    value={n.pair || ''}
                    onChange={(e) => pair(n, e.target.value)}
                  >
                    <option value="">{ui('No pairing')}</option>
                    {r.notes
                      .filter((m) => ver(m.version).side !== ver(n.version).side)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {ui('Pair with #')}
                          {m.number} · {frameLabel(ver(m.version))}
                        </option>
                      ))}
                  </select>
                  <button
                    className="ic danger"
                    aria-label={ui('Delete mark')}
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
                    {n.status === 'resolved' ? ui('Reopen issue') : ui('Resolved')}
                  </button>
                  <button
                    className="sf-btn primary"
                    onClick={() => attach({ review: r.id, mark: n.id, left: a?.id, right: b?.id })}
                  >
                    <MessageSquarePlus />
                    {ui('Add to chat')}
                  </button>
                </div>
              </div>
            )}
            {!noteList.length && <p>{ui('Choose Circle or Pin and mark the area you want to change.')}</p>}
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
                    {ver(m.version).side} · {frameLabel(ver(m.version))}
                    {m.author && m.author !== 'You' && ' · ' + m.author}
                  </b>
                  <p>{m.comment || ui('No comment')}</p>
                </span>
                <small>
                  {m.status === 'resolved'
                    ? ui('Resolved')
                    : m.status === 'verify'
                      ? ui('Needs verification')
                      : ui('Open')}
                </small>
              </button>
            ))}
          </section>
          <section className="rv-panel rv-history">
            <div className="sf-line spread">
              <h3>{ui('Version history')}</h3>
              {a?.side === 'A' && (
                <button
                  className="sf-btn"
                  onClick={() => update({ ...r, approved: r.approved === a.id ? null : a.id })}
                >
                  <Flag />
                  {r.approved === a.id ? ui('Unapprove') : ui('Approve A')}
                </button>
              )}
            </div>
            {!r.versions.length && <p>{ui('Upload an image to create the first version.')}</p>}
            {[...r.versions].reverse().map((v) => (
              <button
                key={v.id}
                className="rv-thumb"
                aria-pressed={v === a || v === b}
                onClick={() => selectVersion(v)}
              >
                <Picture id={id} blob={v.blob} alt={frameLabel(v)} />
                <span>
                  <b>
                    {v.side} · {frameLabel(v)}
                  </b>
                  <small>
                    {r.approved === v.id ? ui('Approved · ') : ''}
                    {new Date(v.created).toLocaleString(language, { hour12: false })}
                  </small>
                </span>
              </button>
            ))}
          </section>
        </div>
      </div>
      {pick && (
        <Dialog title={ui('Choose from board')} close={() => pickFrom(undefined)}>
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
