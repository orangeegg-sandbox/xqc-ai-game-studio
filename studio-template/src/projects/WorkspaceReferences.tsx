import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, EyeOff, Image, Link2, Pin, Search, Unlink, X } from 'lucide-react';
import { useText } from '../language';
import { linkReference, referenceIndex } from '../../projects/workspace-references.mjs';
import { boardPath } from '../../projects/board-data.mjs';
import { objectInfo } from '../../projects/objects.mjs';
import type { Card, ChatTarget, Plan } from './api';
import type { Workspace } from './workspace';
import { Dialog } from './ui';
import './workspace-references.css';

type Kind = 'document' | 'section' | 'asset' | 'card' | 'board';
type Key = { kind: Kind; id: string };
type Source = Exclude<Kind, 'board'>;
type Area = 'bible' | 'canvas' | 'gallery';
type Position = { x: number; y: number };
type Request = { source: Key; area?: Area; target?: Key; position?: Position };
type Navigate = (tab: Area, id: string) => void;
type Feedback = { label: string; open?: Key; undo?: Plan };
const mime = 'application/x-studio-reference';
const command = 'studio:link-reference';
const tab = {
  document: 'bible',
  section: 'bible',
  asset: 'gallery',
  card: 'canvas',
  board: 'canvas',
} as const;
const names = { bible: 'Game Bible', canvas: 'Canvas', gallery: 'Assets' } as const;
const choices: Area[] = ['bible', 'canvas', 'gallery'];
const allowed = (key: Key, area: Area) => tab[key.kind] !== area && choices.includes(area);

function openReference(key: Key) {
  window.dispatchEvent(new CustomEvent(command, { detail: key }));
}

export function linkSelection(target?: ChatTarget) {
  if (target?.kind === 'cards' && target.cards.length === 1)
    openReference({ kind: 'card', id: target.cards[0] });
  else if (target?.kind === 'asset' || target?.kind === 'document' || target?.kind === 'section')
    openReference({ kind: target.kind, id: target.id });
}

// Immutable plan snapshots let every mounted section and card share a single
// lightweight index. No title, document body or image is copied into it.
const referenceCache = new WeakMap<Plan, ReturnType<typeof referenceIndex>>();
function connections(plan: Plan, id: string): Map<string, string> | undefined {
  if (!referenceCache.has(plan)) referenceCache.set(plan, referenceIndex(plan));
  return referenceCache.get(plan)?.get(id);
}

export function ReferenceButton({
  kind,
  id,
  title,
  plan,
}: {
  kind: Source;
  id: string;
  title: string;
  plan: Plan;
}) {
  const ui = useText();
  const label = ui('Link reference') + ' · ' + title;
  const count = connections(plan, id)?.size;
  return (
    <button
      type="button"
      draggable
      data-reference-source={kind}
      data-reference-id={id}
      data-linked={!!count}
      aria-description={count ? ui('Linked') + ' ' + count : undefined}
      aria-label={label}
      aria-haspopup="dialog"
      className="wr-link"
      title={ui('Drag to a workspace or click to manage references')}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        openReference({ kind, id });
      }}
    >
      <Link2 />
      {count ? <span>{count}</span> : null}
    </button>
  );
}

// Resolve destinations from the view under the pointer, including the
// alongside Bible pane, without switching tabs or changing the selection.
function destination(el: Element, source: Key) {
  const hit = el.closest<HTMLElement>(
    '[data-reference-tab], section[data-section-id], [data-reference-asset], [data-reference-source="document"], [data-card-box], .bt-pick[data-board], [data-peer-board]',
  );
  if (!hit || hit.closest('[inert]')) return;
  const d = hit.dataset;
  let target: Key | undefined;
  if (d.sectionId) target = { kind: 'section', id: d.sectionId };
  else if (d.referenceAsset) target = { kind: 'asset', id: d.referenceAsset };
  else if (d.referenceId) target = { kind: 'document', id: d.referenceId };
  else if (d.cardBox) target = { kind: 'card', id: d.cardBox };
  else if (d.board || d.peerBoard) {
    if (d.peerBoard && el.closest('button, input, textarea, select, [contenteditable="true"]')) return;
    target = { kind: 'board', id: d.board || d.peerBoard! };
  }
  const area = target ? tab[target.kind] : (d.referenceTab as Area);
  if (allowed(source, area)) return { hit, target, area };
}

function dropPoint(target: HTMLElement, e: DragEvent): Position | undefined {
  if (!target.dataset.peerBoard) return;
  const plane = target.querySelector<HTMLElement>('[data-peer-plane]');
  if (!plane || !plane.offsetWidth) return;
  const bounds = plane.getBoundingClientRect();
  const scale = bounds.width / plane.offsetWidth;
  if (scale > 0)
    return {
      x: Math.round((e.clientX - bounds.left) / scale) - 24,
      y: Math.round((e.clientY - bounds.top) / scale) - 24,
    };
}

// Only an active drag from this very window can change a project. The
// DataTransfer contains a short-lived nonce, never the title, body or file.
function listen(request: (r: Request) => void, hint: (kind?: Kind | 'workspace') => void) {
  let dragging: { key: Key; token: string } | undefined;
  let over: HTMLElement | undefined;
  function mark(node?: HTMLElement) {
    if (over === node) return;
    if (over) delete over.dataset.referenceOver;
    over = node;
    if (over) over.dataset.referenceOver = '';
    else hint();
  }
  function clear() {
    mark();
    dragging = undefined;
    delete document.body.dataset.referenceDrag;
  }
  function start(e: DragEvent) {
    clear();
    const el = e.target instanceof Element && e.target.closest<HTMLElement>('[data-reference-source]');
    if (!el || !el.draggable || !e.dataTransfer || e.defaultPrevented) return;
    const key: Key = { kind: el.dataset.referenceSource as Source, id: el.dataset.referenceId! };
    const token = crypto.randomUUID();
    dragging = { key, token };
    e.dataTransfer.setData(mime, token);
    e.dataTransfer.effectAllowed = key.kind === 'document' ? 'linkMove' : 'link';
    document.body.dataset.referenceDrag = tab[key.kind];
  }
  function track(e: DragEvent) {
    if (!dragging || !e.dataTransfer?.types.includes(mime) || !(e.target instanceof Element)) return;
    const match = destination(e.target, dragging.key);
    mark(match?.hit);
    if (!match) return;
    hint(match.target?.kind ?? 'workspace');
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'link';
    if (e.type === 'drop') {
      const current = dragging;
      clear();
      if (e.dataTransfer.getData(mime) === current.token)
        request({
          source: current.key,
          target: match.target,
          area: match.area,
          position: dropPoint(match.hit, e),
        });
    }
  }
  const manual = (e: Event) => request({ source: (e as CustomEvent<Key>).detail });
  window.addEventListener(command, manual);
  window.addEventListener('dragstart', start, true);
  window.addEventListener('dragover', track, true);
  window.addEventListener('drop', track, true);
  window.addEventListener('dragend', clear, true);
  return () => {
    clear();
    window.removeEventListener(command, manual);
    window.removeEventListener('dragstart', start, true);
    window.removeEventListener('dragover', track, true);
    window.removeEventListener('drop', track, true);
    window.removeEventListener('dragend', clear, true);
  };
}

function cardTitle(plan: Plan, c: Card) {
  return (
    (c.reference && objectInfo(plan, c.reference)?.title) ||
    (c.kind === 'sticky_note' && c.text.trim().slice(0, 62)) ||
    c.title
  );
}
function details(plan: Plan, key: Key, home: string) {
  const page = (id?: string) =>
    !id || id === 'overview' ? home : plan.documents?.find((d) => d.id === id)?.title;
  if (key.kind === 'document') return page(key.id) ? { title: page(key.id), hint: 'Game Bible' } : undefined;
  if (key.kind === 'section') {
    const row = plan.sections.find((s) => s.id === key.id);
    if (row) return { title: row.title, hint: page(row.document) };
  }
  if (key.kind === 'asset') {
    const row = plan.assets?.find((a) => a.id === key.id);
    if (row) return { title: row.name, hint: row.kind };
  }
  if (key.kind === 'board') {
    const b = plan.boards.find((b) => b.id === key.id);
    if (b) return { title: b.title, hint: b.parent ? boardPath(plan.boards, b.parent) : 'Canvas' };
  }
  if (key.kind === 'card') {
    for (const b of plan.boards) {
      const c = b.cards.find((c) => c.id === key.id);
      if (c) return { title: cardTitle(plan, c), hint: boardPath(plan.boards, b.id) };
    }
  }
}

function pageSections(plan: Plan, id: string) {
  return plan.sections.filter((s) => (s.document ?? 'overview') === id);
}

type Apply = (source: Key, target: Key, pos?: Position, remove?: boolean) => void;
function ReferencePicker({
  w,
  request,
  apply,
  open,
  close,
}: {
  w: Workspace;
  request: Request;
  apply: Apply;
  open: (key: Key) => void;
  close: () => void;
}) {
  const ui = useText();
  const { plan } = w;
  const page = request.source.kind === 'document' ? request.source.id : '';
  const sections = page ? pageSections(plan, page) : [];
  const [selected, choose] = useState(sections.length === 1 ? sections[0].id : '');
  const source: Key = page ? { kind: 'section', id: selected } : request.source;
  const existing = useMemo(
    () => connections(plan, source.id) ?? new Map<string, string>(),
    [plan, source.id],
  );
  const [selection, show] = useState<Area | 'linked'>(
    request.area ?? (existing.size ? 'linked' : tab[source.kind] === 'bible' ? 'canvas' : 'bible'),
  );
  const area =
    selection === 'linked' && !existing.size
      ? tab[source.kind] === 'bible'
        ? 'canvas'
        : 'bible'
      : selection;
  const [query, search] = useState('');
  const [remove, confirm] = useState('');
  const [limit, more] = useState(50);
  const home = ui('Overview & Core Loop');
  const heading = details(plan, request.source, home);
  const missing = !heading || (page && selected && !sections.some((s) => s.id === selected));
  const target = request.target;
  const named = target && details(plan, target, home);
  const keys: Key[] = [];
  const cards = useMemo(() => {
    const rows = new Map<string, { title: string; hint: string }>();
    if (area === 'linked')
      for (const board of plan.boards) {
        const path = boardPath(plan.boards, board.id);
        for (const c of board.cards)
          if (existing.has(c.id)) {
            rows.set(c.id, { title: cardTitle(plan, c), hint: path });
          }
      }
    return rows;
  }, [area, plan, existing]);
  if (area === 'linked') {
    for (const id of existing.keys()) {
      const kind = cards.has(id) ? 'card' : plan.sections.some((s) => s.id === id) ? 'section' : 'asset';
      keys.push({ kind, id });
    }
  } else if (target && target.kind !== 'document') keys.push(target);
  else if (area === 'canvas') {
    for (const b of plan.boards) keys.push({ kind: 'board', id: b.id });
  } else if (area === 'bible') {
    for (const s of target ? pageSections(plan, target.id) : plan.sections)
      keys.push({ kind: 'section', id: s.id });
  } else {
    for (const a of plan.assets ?? []) keys.push({ kind: 'asset', id: a.id });
  }
  const rows = keys.flatMap((key) => {
    const meta = cards.get(key.id) ?? details(plan, key, home);
    if (!meta || !(meta.title + ' ' + meta.hint).toLowerCase().includes(query.toLowerCase().trim()))
      return [];
    const pin =
      key.kind === 'board' && !request.position
        ? plan.boards.find((b) => b.id === key.id)?.cards.find((c) => c.reference === source.id)
        : undefined;
    return [{ ...meta, key, pin, linked: existing.get(key.id) }];
  });
  const empty =
    !keys.length && area === 'bible'
      ? ui('Create a section in Game Bible first.')
      : !keys.length && area === 'gallery'
        ? ui('Create an asset in Assets first.')
        : ui('No matches');
  const hidden = (key: Key) =>
    w.policy.hidden.has(key.id) ? <EyeOff aria-label={ui('Human only')} /> : null;
  return (
    <Dialog title={ui('Link reference')} close={close}>
      <div className="sf-stack wr-picker">
        {missing || (target && !named) ? (
          <p role="alert">{ui('The selection changed. Choose it again.')}</p>
        ) : (
          <>
            <div className="sf-line wr-source">
              <Link2 />
              <strong>{heading?.title || ui('Untitled')}</strong>
              {hidden(source)}
              <small>{source.kind === 'asset' ? ui('Assets') : heading?.hint}</small>
            </div>
            {page &&
              (sections.length ? (
                <label className="sf-field">
                  {ui('Section to link')}
                  <select
                    value={selected}
                    onChange={(e) => {
                      choose(e.target.value);
                      search('');
                      more(50);
                      confirm('');
                    }}
                  >
                    <option value="" disabled>
                      {ui('Choose a Game Bible section')}
                    </option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title || ui('Untitled')}
                        {w.policy.hidden.has(s.id) ? ' · ' + ui('Human only') : ''}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>{ui('Create a section in this document first.')}</p>
              ))}
            {!!source.id && (
              <>
                {target ? (
                  <small>
                    {ui('Destination')} · {named?.title}
                  </small>
                ) : (
                  <div className="sf-line wr-tabs" role="group" aria-label={ui('Destination')}>
                    {[
                      ...choices.filter((a) => allowed(source, a)),
                      ...(existing.size ? ['linked' as const] : []),
                    ].map((a) => (
                      <button
                        key={a}
                        type="button"
                        aria-pressed={a === area}
                        onClick={() => {
                          show(a);
                          search('');
                          more(50);
                          confirm('');
                        }}
                      >
                        {a === 'linked' ? ui('Linked') + ' ' + existing.size : ui(names[a])}
                      </button>
                    ))}
                  </div>
                )}
                {area !== 'linked' && (
                  <small>
                    {area === 'canvas' && target?.kind !== 'card'
                      ? ui('Pin a live reference. The original stays in place.')
                      : source.kind === 'card' || target?.kind === 'card'
                        ? ui('The card will depend on this item. Its text stays unchanged.')
                        : ui('Link the asset to a Game Bible section. No files are copied.')}
                  </small>
                )}
                {keys.length > 1 && (
                  <label className="sf-search">
                    <Search />
                    <input
                      type="search"
                      value={query}
                      aria-label={ui('Find a reference')}
                      placeholder={ui('Find a reference')}
                      onChange={(e) => {
                        search(e.target.value);
                        more(50);
                      }}
                    />
                  </label>
                )}
                <div className="wr-items">
                  {rows.slice(0, limit).map(({ key, pin, title, hint, linked }) => {
                    const name = title || ui('Untitled');
                    const already = !!(linked || pin);
                    const action = already
                      ? ui('Open linked item')
                      : key.kind === 'board'
                        ? ui('Pin here')
                        : ui('Link here');
                    return (
                      <div key={key.id} className="sf-line wr-row">
                        <button
                          type="button"
                          aria-label={action + ' · ' + name}
                          aria-description={[hint, w.policy.hidden.has(key.id) && ui('Human only')]
                            .filter(Boolean)
                            .join(' · ')}
                          className="sf-line wr-target"
                          onClick={() =>
                            already
                              ? open(pin ? { kind: 'card', id: pin.id } : key)
                              : apply(source, key, request.position)
                          }
                        >
                          {key.kind === 'section' ? <BookOpen /> : key.kind === 'asset' ? <Image /> : <Pin />}
                          <span>
                            <b>{name}</b>
                            <small>
                              {key.kind === 'asset'
                                ? ui('Assets')
                                : key.kind === 'board' && hint === 'Canvas'
                                  ? ui('Canvas')
                                  : hint}
                            </small>
                          </span>
                          {hidden(key)}
                          <span className="sf-line">
                            {already && <Check />}
                            {action}
                            {already && <ArrowUpRight />}
                          </span>
                        </button>
                        {area === 'linked' && (linked === 'asset' || linked === 'dependency') && (
                          <button
                            type="button"
                            className="ic"
                            aria-label={ui('Unlink') + ' · ' + name}
                            title={ui('Unlink')}
                            onClick={() => (remove === key.id ? confirm('') : confirm(key.id))}
                          >
                            <Unlink />
                          </button>
                        )}
                        {remove === key.id && (
                          <div className="sf-line wr-remove">
                            <button type="button" className="sf-btn" onClick={() => confirm('')}>
                              {ui('Cancel')}
                            </button>
                            <button
                              type="button"
                              className="sf-btn"
                              onClick={() => apply(source, key, undefined, true)}
                            >
                              {ui('Confirm unlink')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!rows.length && <p>{empty}</p>}
                  {rows.length > limit && (
                    <button type="button" className="sf-btn" onClick={() => more(limit + 50)}>
                      {ui('Show more')}
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

export function WorkspaceReferences({ w, navigate }: { w: Workspace; navigate: Navigate }) {
  const ui = useText();
  const [picker, choose] = useState<Request>();
  const [feedback, tell] = useState<Feedback>();
  const [hover, hint] = useState<Kind | 'workspace'>();
  const current = useRef<(r: Request) => void>(() => {});
  function open(key: Key) {
    choose(undefined);
    tell(undefined);
    if (details(w.editor.latest.current.plan, key, ui('Overview & Core Loop')))
      navigate(tab[key.kind], key.id);
  }
  const apply: Apply = (source, target, point, remove = false) => {
    choose(undefined);
    const plan = w.editor.latest.current.plan;
    try {
      const result = linkReference(plan, source.id, target.id, point, remove);
      const created = result.plan !== plan;
      if (created) {
        w.change(result.plan);
        if (w.editor.latest.current.plan === plan) return;
      }
      const label =
        result.state === 'exists'
          ? ui('Already linked')
          : remove
            ? ui('Reference unlinked')
            : result.pin
              ? ui('Pinned to Canvas')
              : ui('Reference linked');
      const to: Key = result.pin ? { kind: 'card', id: result.pin } : target;
      const title = details(plan, target, ui('Overview & Core Loop'))?.title;
      tell({
        label: title ? label + ' · ' + title : label,
        open: remove ? undefined : to,
        undo: created ? w.editor.latest.current.plan : undefined,
      });
    } catch (e) {
      const code = e instanceof Error && e.message;
      tell({
        label:
          code === 'full'
            ? ui('The destination is full.')
            : code === 'bounds'
              ? ui('Drop closer to the board centre.')
              : ui('The selection changed. Choose it again.'),
      });
    }
  };
  useLayoutEffect(() => {
    current.current = (request) => {
      tell(undefined);
      const { source, target, position } = request;
      if (!target || source.kind === 'document' || target.kind === 'document') choose(request);
      else apply(source, target, position);
    };
  });
  useEffect(() => listen((r) => current.current(r), hint), [w.id]);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => tell(undefined), 6500);
    return () => clearTimeout(timer);
  }, [feedback]);
  return (
    <>
      {picker && (
        <ReferencePicker w={w} request={picker} apply={apply} close={() => choose(undefined)} open={open} />
      )}
      {hover && (
        <div className="workbench sf-line wr-toast wr-hint">
          <Link2 />
          {hover === 'board'
            ? ui('Pin to this board')
            : hover === 'card'
              ? ui('Link to this card')
              : hover === 'section'
                ? ui('Link to this section')
                : hover === 'asset'
                  ? ui('Link to this asset')
                  : ui('Drop to choose a destination')}
        </div>
      )}
      {!hover && feedback && (
        <div className="workbench sf-line wr-toast">
          <span role="status" title={feedback.label}>
            {feedback.label}
          </span>
          {feedback.open && (
            <button className="pl-link" type="button" onClick={() => open(feedback.open!)}>
              {ui('Open linked item')}
            </button>
          )}
          {feedback.undo === w.plan && w.editor.canUndo && (
            <button
              className="pl-link"
              type="button"
              onClick={() => {
                if (feedback.undo === w.editor.latest.current.plan) w.editor.step(true);
                tell(undefined);
              }}
            >
              {ui('Undo')}
            </button>
          )}
          <button type="button" className="ic" aria-label={ui('Close')} onClick={() => tell(undefined)}>
            <X />
          </button>
        </div>
      )}
    </>
  );
}
