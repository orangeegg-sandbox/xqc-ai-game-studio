import { EyeOff } from 'lucide-react';
import { ReferenceButton } from './WorkspaceReferences';
import { agentNames } from '../../projects/chat-models.mjs';
import { AudienceToggle, DirectionButton } from './DesignAccess';
import { TagButton, TagPills } from './DesignTags';
import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  CircleHelp,
  Download,
  ImagePlus,
  Lightbulb,
  MessageCircle,
  Paperclip,
  PenLine,
  Plus,
  RotateCcw,
  Send,
  StickyNote,
  Trash2,
  X,
  Contrast,
} from 'lucide-react';
import { useLanguage, useText } from '../language';
import { CanvasText } from './CanvasText';
import {
  maxComments,
  attachmentLimit,
  boardPath,
  cardCover,
  openComments,
  progressNames,
} from '../../projects/board-data.mjs';
import { objectInfo } from '../../projects/objects.mjs';
import { candidateFor } from '../../projects/design.mjs';
import {
  uid,
  upload,
  request,
  projectPath,
  download,
  message,
  type Board,
  type Card,
  type CanvasAttachment,
  type CanvasComment,
  type CanvasStatus,
  type Plan,
} from './api';
import { Dialog, Picture } from './ui';
import { useSharedName } from './Sharing';
import type { Workspace } from './workspace';
import type { DesignProps } from './Planning';
import { SketchEditor } from './SketchEditor';

export type PanelState = {
  board: string;
  card?: string;
  screen?: 'choose' | 'activity' | 'sketch' | 'image' | 'example';
  media?: string;
  from?: string;
  position?: { x: number; y: number };
};
export type CanvasRequest = { board: string; cards: string[]; token: string };
type Node = Board | Card;
type Update = (item: Node) => Node;
const icons = {
  todo: CircleDashed,
  discuss: CircleHelp,
  doing: CircleDot,
  partial: Contrast,
  done: CheckCircle2,
};
const states = Object.keys(progressNames) as CanvasStatus[];
export function StatusIcon({ value = 'todo' }: { value?: CanvasStatus }) {
  const ui = useText();
  const Icon = icons[value];
  return (
    <span className="ca-icon" title={ui(progressNames[value])} data-progress={value}>
      <Icon aria-hidden="true" />
    </span>
  );
}
const commentTitle = (p: Plan, c: Card) =>
  c.reference
    ? objectInfo(p, c.reference)?.title || c.title
    : c.kind === 'sticky_note'
      ? c.text.trim().slice(0, 62) || c.title
      : c.title;
export function changeNode(plan: Plan, board: string, card: string | undefined, fn: Update): Plan {
  return {
    ...plan,
    boards: plan.boards.map((b) =>
      b.id !== board
        ? b
        : !card
          ? (fn(b) as Board)
          : { ...b, cards: b.cards.map((c) => (c.id === card ? (fn(c) as Card) : c)) },
    ),
  };
}

export function ActivityBadge({ w, card, active }: { w: Workspace; card: Card; active: boolean }) {
  const ui = useText();
  const count = openComments(card).length;
  const title = commentTitle(w.plan, card) || ui('Untitled');
  const status = ui(progressNames[card.status ?? 'todo']);
  const hidden = w.policy.hidden.has(card.id);
  return (
    <>
      <span className="dt-card">
        <TagPills plan={w.plan} id={card.id} />
      </span>
      <span className="wr-card-actions" data-human-only={hidden}>
        <ReferenceButton plan={w.plan} kind="card" id={card.id} title={title} />
        <button
          type="button"
          className={'ca-badge' + (active ? ' active' : '')}
          aria-description={status + ' · ' + count + ' ' + ui('Open comments')}
          aria-label={ui('Status and comments') + ' · ' + title}
          title={(hidden ? ui('Human only') + ' · ' : '') + status + ' · ' + count + ' ' + ui('Open comments')}
          data-human-only={hidden}
          data-progress={card.status ?? 'todo'}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            w.setSelectedCards([card.id]);
            w.boardPanel({ board: w.board, card: card.id });
          }}
        >
          {hidden && <EyeOff aria-label={ui('Human only')} />}
          <StatusIcon value={card.status} />
          {count > 0 && (
            <>
              <MessageCircle />
              <span>{count}</span>
            </>
          )}
          {!!card.attachments?.length && (
            <>
              <Paperclip />
              <span>{card.attachments.length}</span>
            </>
          )}
        </button>
      </span>
    </>
  );
}
export function CardPictures({ w, card, board = w.board }: { w: Workspace; card: Card; board?: string }) {
  const ui = useText(),
    items = card.attachments;
  if (!items?.length) return null;
  return (
    <div className="ca-thumbs">
      {items.slice(0, 3).map((a, i) => (
        <button
          key={a.id}
          type="button"
          title={a.title}
          aria-label={ui('Open reference') + ' · ' + a.title}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            w.setSelectedCards([card.id]);
            w.boardPanel({ board, card: card.id });
          }}
        >
          <Picture id={w.id} blob={a.blob} alt={a.title} />
          {a.drawing && <PenLine />}
          {i === 2 && items.length > 3 && <span>+{items.length - 3}</span>}
        </button>
      ))}
    </div>
  );
}
export function BoardCommands({ w, board, selected }: { w: Workspace; board: Board; selected: Card[] }) {
  const ui = useText();
  const card = selected.length === 1 ? selected[0] : undefined;
  const subject = card ?? board;
  const hidden = w.policy.hidden.has(board.id) || selected.some((c) => w.policy.hidden.has(c.id));
  const full = card ? (card.attachments?.length ?? 0) >= attachmentLimit : board.cards.length >= 500;
  const cover = card && cardCover(w.plan, card);
  const item = card?.attachments?.length === 1 ? card.attachments[0] : undefined;
  const single = item && (!cover || item.base === cover) ? item : undefined;
  const media = single?.id ?? (cover && !card?.attachments?.length ? card?.id : undefined);
  const sketchLabel = ui(single?.drawing ? 'Edit sketch' : media ? 'Draw on image' : 'Sketch');
  const count = openComments(subject).length;
  const action = (screen: PanelState['screen']) =>
    w.boardPanel({ board: board.id, card: card?.id, screen, media: screen === 'sketch' ? media : undefined });
  return (
    <>
      <button
        type="button"
        className="ca-add"
        disabled={board.cards.length >= 500}
        aria-label={ui('Add to board')}
        onClick={() => action('choose')}
      >
        <Plus />
        {ui('Add')}
      </button>
      {card && (
        <button type="button" disabled={full} onClick={() => action('image')} title={ui('Attach image')}>
          <Paperclip />
          {ui('Attach image')}
        </button>
      )}
      <button
        type="button"
        aria-label={media ? sketchLabel : ui(card ? 'Sketch on card' : 'New sketch')}
        onClick={() => action('sketch')}
        title={sketchLabel}
        disabled={full && !single}
      >
        <PenLine />
        {sketchLabel}
      </button>
      <button
        type="button"
        className="ca-discuss"
        onClick={() => action('activity')}
        aria-label={ui(card ? 'Card discussion' : 'Board discussion')}
        title={ui('Status and comments') + ' · ' + ui(progressNames[subject.status ?? 'todo'])}
      >
        {hidden && <EyeOff aria-label={ui('Human only')} />}
        <StatusIcon value={subject.status} />
        {ui(progressNames[subject.status ?? 'todo'])}
        <MessageCircle />
        {count || ''}
      </button>
      <button
        type="button"
        className="ca-ask"
        disabled={hidden || selected.length > 12}
        title={
          hidden ? ui('Human only') : selected.length > 12 ? ui('Select up to 12 cards.') : ui('Ask agent')
        }
        onClick={() =>
          w.requestCanvasChat({ token: uid(), board: board.id, cards: selected.map((c) => c.id) })
        }
      >
        <Send />
        {ui('Ask agent')}
      </button>
      <TagButton
        w={w}
        targets={selected.length ? selected.map((c) => c.id) : [board.id]}
        label={selected.length ? ui('Card tags') : ui('Board tags')}
      />
      <DirectionButton w={w} board={board.id} card={card?.id} compact />
    </>
  );
}
export type CreationChoice = 'idea' | 'image' | 'note' | 'sketch';
export function CreationChoices({ choose }: { choose: (item: CreationChoice) => void }) {
  const ui = useText();
  const choices = [
    [
      'idea',
      Lightbulb,
      'Idea Card',
      'Name a place or mechanic. Add references and ask the agent to develop it.',
    ],
    ['note', StickyNote, 'Pink Note', 'Capture a quick question or a reminder.'],
    ['image', ImagePlus, 'Reference image', 'Place a picture on the board as its own card.'],
    ['sketch', PenLine, 'Sketch', 'Draw a layout, wireframe or route on a blank card.'],
  ] as const;
  return (
    <div className="ca-choices">
      {choices.map(([key, Icon, title, detail]) => (
        <button
          type="button"
          key={key}
          data-choice={key}
          title={ui(detail)}
          aria-label={ui(title)}
          onClick={() => choose(key)}
        >
          <Icon />
          <span>
            <b>{ui(title)}</b>
            <small>{ui(detail)}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
export function SectionDiscussion({ w, id }: { w: Workspace; id: string }) {
  const ui = useText();
  const [visible, show] = useState(false);
  const [comment, write] = useState('');
  const section = w.plan.sections.find((item) => item.id === id);
  if (!section) return null;
  const total = openComments(section).length;
  const title = ui('Comments') + ' · ' + section.title;
  return (
    <>
      <button
        type="button"
        className="studio-text-link ca-section"
        aria-label={title}
        title={title + ' · ' + total}
        onClick={() => show(true)}
      >
        <MessageCircle aria-hidden="true" />{total || ''}
      </button>
      {visible && (
        <Dialog title={title} close={() => show(false)}>
          <Thread
            project={w.id}
            node={section}
            update={(fn) => w.edit((plan) => ({
              ...plan,
              sections: plan.sections.map((item) => item.id === id ? fn(item) : item),
            }))}
            text={comment}
            write={write}
          />
        </Dialog>
      )}
    </>
  );
}

function Thread<T extends { comments?: CanvasComment[] }>({
  project,
  node,
  update,
  text,
  write,
}: {
  project: string;
  node: T;
  update: (fn: (item: T) => T) => void;
  text: string;
  write: (s: string) => void;
}) {
  const { ui, language } = useLanguage();
  const sharedName = useSharedName(project);
  const [show, toggle] = useState(false);
  const [deleting, confirm] = useState('');
  const all = node.comments ?? [],
    open = openComments(node) as CanvasComment[];
  const full = all.length >= maxComments;
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [all.length, show]);
  const change = (c: CanvasComment) =>
    update((n) => ({
      ...n,
      comments: n.comments?.map((x) => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)),
    }));
  function add() {
    if (!text.trim() || full) return;
    const next: CanvasComment = {
      id: uid(),
      author: 'user',
      reviewer: sharedName,
      created: Date.now(),
      text: text.trim(),
      resolved: false,
    };
    update((n) => ({ ...n, comments: [...(n.comments ?? []), next] }));
    write('');
  }
  return (
    <div className="pl-stack ca-thread">
      <div className="sf-line spread">
        <h3>
          {ui('Comments')} · {open.length}
        </h3>
        {all.length !== open.length && (
          <button className="pl-link" onClick={() => toggle(!show)}>
            {ui(show ? 'Hide resolved' : 'Show resolved')} · {all.length - open.length}
          </button>
        )}
      </div>
      {!!(show ? all : open).length && (
        <div ref={log} className="ca-log">
          {(show ? all : open).map((c) => (
            <article key={c.id} data-author={c.author} data-resolved={c.resolved}>
              <div className="sf-line">
                <strong>
                  {c.author === 'user'
                    ? c.reviewer ?? ui('You')
                    : c.author === 'local'
                      ? ui('Local planner')
                      : agentNames[c.author]}
                </strong>
                <small>
                  {new Date(c.created).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' })}
                </small>
                {c.status && <StatusIcon value={c.status} />}
                <button
                  className="ic push"
                  aria-label={ui(c.resolved ? 'Reopen comment' : 'Resolve comment')}
                  title={ui(c.resolved ? 'Reopen comment' : 'Resolve comment')}
                  onClick={() => change(c)}
                >
                  {c.resolved ? <RotateCcw /> : <Check />}
                </button>
                <button
                  className="ic"
                  aria-label={ui('Delete comment')}
                  title={ui('Delete comment')}
                  onClick={() => confirm(c.id)}
                >
                  <Trash2 />
                </button>
              </div>
              <CanvasText text={c.text} />
              {deleting === c.id && (
                <div className="sf-line">
                  <button className="pl-link" onClick={() => confirm('')}>
                    {ui('Cancel')}
                  </button>
                  <button
                    className="pl-link danger"
                    onClick={() => {
                      update((n) => ({ ...n, comments: n.comments?.filter((x) => x.id !== c.id) }));
                      confirm('');
                    }}
                  >
                    {ui('Confirm deletion')}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <div className="ca-compose">
        <textarea
          rows={2}
          value={text}
          maxLength={2000}
          aria-label={ui('New comment')}
          placeholder={ui('What needs attention?')}
          onChange={(e) => write(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="sf-btn primary" disabled={!text.trim() || full} onClick={add}>
          {ui('Post comment')}
        </button>
      </div>
      {full && <small>{ui('The discussion is full.')}</small>}
    </div>
  );
}
function StatusPicker({ node, update }: { node: Node; update: (fn: Update) => void }) {
  const ui = useText();
  return (
    <div className="ca-progress" role="group" aria-label={ui('Implementation status')}>
      {states.map((v) => (
        <button
          type="button"
          key={v}
          data-progress={v}
          aria-pressed={(node.status ?? 'todo') === v}
          onClick={() => update((n) => ({ ...n, status: v }))}
        >
          <StatusIcon value={v} />
          {ui(progressNames[v])}
        </button>
      ))}
    </div>
  );
}

type Base = { blob: string; title: string };
export default function CardActivity({ w, navigate }: Pick<DesignProps, 'w' | 'navigate'>) {
  const ui = useText(),
    state = w.boardPanelState!;
  const board = w.plan.boards.find((b) => b.id === state.board);
  const card = board?.cards.find((c) => c.id === state.card);
  const node = card ?? board;
  const [screen, view] = useState(state.screen ?? 'activity');
  const start = card?.attachments?.find((a) => a.id === state.media);
  const [editing, edit] = useState<CanvasAttachment | undefined>(start);
  const [base, background] = useState<Base | undefined>(() => {
    if (start)
      return start.drawing ? (start.base ? { blob: start.base, title: start.title } : undefined) : start;
    if (!card || state.media !== card.id) return;
    const blob = cardCover(w.plan, card);
    return blob ? { blob, title: commentTitle(w.plan, card) || ui('Untitled') } : undefined;
  });
  const [comment, write] = useState('');
  const [discard, confirmDiscard] = useState(false);
  const [problem, fail] = useState('');
  const [busy, wait] = useState(false);
  const [removing, confirm] = useState('');
  const [preview, zoom] = useState<Base & { item?: CanvasAttachment }>();
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const close = () => {
    if (lock.current) return;
    if (comment.trim()) {
      confirmDiscard(true);
      return;
    }
    w.boardPanel(undefined);
  };
  if (!board || !node || (state.card && !card))
    return (
      <Dialog title={ui('Unavailable')} close={close}>
        {ui('This item is no longer available.')}
      </Dialog>
    );
  const cover = card ? cardCover(w.plan, card) : null;
  const title = card ? commentTitle(w.plan, card) || ui('Untitled') : board.title;
  const full = card ? (card.attachments?.length ?? 0) >= attachmentLimit : board.cards.length >= 500;
  function update(fn: Update) {
    w.edit((p) => changeNode(p, state.board, state.card, fn));
  }
  const ask = () => {
    if (comment.trim()) return;
    close();
    w.requestCanvasChat({ board: state.board, cards: card ? [card.id] : [], token: uid() });
  };
  function sketch(source?: Base, a?: CanvasAttachment) {
    edit(a);
    background(a?.drawing ? (a.base ? { blob: a.base, title: a.title } : undefined) : source);
    view('sketch');
  }
  async function perform(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail(message(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function saveAttachments(items: CanvasAttachment[], replace?: string) {
    const p = w.editor.latest.current.plan;
    const current = p.boards.find((b) => b.id === state.board);
    const c = current?.cards.find((c) => c.id === state.card);
    if (!current || (state.card && !c)) throw Error(ui('This item is no longer available.'));
    if (c) {
      if (replace && !c.attachments?.some((a) => a.id === replace && a.blob === editing?.blob))
        throw Error(ui('The reference changed.'));
      if (!replace && (c.attachments?.length ?? 0) + items.length > attachmentLimit)
        throw Error(ui('Choose fewer images.'));
      update((n) => {
        const target = n as Card;
        const previous = target.attachments ?? [];
        // An annotation on the standalone cover is an extra layer. When
        // cleared, the cover itself is still present and needs no duplicate.
        const replacement =
          replace && !items[0].drawing && items[0].blob === cardCover(p, target) ? [] : items;
        const attachments = replace
          ? previous.flatMap((a) => (a.id === replace ? replacement : [a]))
          : [...previous, ...items];
        return { ...target, attachments };
      });
      view('activity');
      edit(undefined);
      background(undefined);
    } else {
      if (current.cards.length >= 500) throw Error(ui('This board is full.'));
      const id = uid(),
        pos = state.position ?? {
          x: Math.max(-372, ...current.cards.map((n) => n.x + (n.width ?? 288) - 288)) + 372,
          y: current.cards.at(-1)?.y ?? 20,
        };
      if (Math.abs(pos.x) > 100000 || Math.abs(pos.y) > 100000)
        throw Error(ui('Move this board closer to its origin.'));
      const next: Card = {
        id,
        ...pos,
        title: items[0].title,
        text: '',
        kind: 'idea_card',
        image: null,
        color: 'lilac',
        attachments: items,
        width: 328,
      };
      if (state.from && !current.cards.some((c) => c.id === state.from))
        throw Error(ui('This item is no longer available.'));
      const edges = state.from
        ? [...current.edges, { id: uid(), from: state.from, to: id, tone: 'human' as const }]
        : current.edges;
      w.edit((p) => ({
        ...p,
        boards: p.boards.map((b) => (b.id === current.id ? { ...b, edges, cards: [...b.cards, next] } : b)),
      }));
      w.boardPanel(undefined);
      navigate('canvas', id);
    }
    await w.editor.flush();
  }
  async function attachFiles(files: File[]) {
    if (!files.length) return;
    await perform(async () => {
      if (files.length + (card?.attachments?.length ?? 0) > attachmentLimit)
        throw Error(ui('Choose fewer images.'));
      const added = [];
      for (const file of files) {
        const result = await upload(w.id, file);
        added.push({
          id: uid(),
          title: file.name.trim().slice(0, 160) || ui('Reference image'),
          blob: result.blob,
        });
      }
      await saveAttachments(added);
    });
  }
  const attached = card?.attachments ?? [];
  const choices = (w.plan.assets ?? []).flatMap((a) => {
    const v = candidateFor(a);
    return v?.format === 'png' ? [{ title: a.name, blob: v.blob }] : [];
  });
  if (screen === 'example') {
    return (
      <Dialog title={ui('Canvas guide')} close={close}>
        <div className="sf-stack ca-example">
          <h2>{ui('Start a board')}</h2>
          <p>{ui('Use + next to a board to create a child board. Drag a board to move it.')}</p>
          <p>
            {ui(
              'Use an Idea Card for a design, a Pink Note for a question and a Reference image for artwork.',
            )}
          </p>
          <p>
            {ui(
              'Select the card and use Ask agent. The local planner can develop the text into linked cards. An image-capable agent can also study the drawing.',
            )}
          </p>
          <p>{ui('Click the status icon on a card to leave a comment or track its progress.')}</p>
          <button
            className="sf-btn primary"
            onClick={() => w.boardPanel({ board: board.id, screen: 'sketch' })}
          >
            <PenLine />
            {ui('Open sketch tools')}
          </button>
        </div>
      </Dialog>
    );
  }
  if (screen === 'choose') {
    return (
      <Dialog title={ui('Add to board')} close={close}>
        <CreationChoices
          choose={(choice) => {
            if (choice === 'sketch') {
              w.boardPanel({ board: board.id, screen: 'sketch' });
              return;
            }
            close();
            w.startCard({ kind: choice, seq: Date.now() });
          }}
        />
      </Dialog>
    );
  }
  const back = () => {
    view('activity');
    edit(undefined);
    background(undefined);
  };
  if (screen === 'sketch')
    return (
      <SketchEditor
        w={w}
        edit={editing}
        base={base?.blob}
        initialName={
          editing?.title ??
          (base
            ? base.title.slice(0, 130) + ' · ' + ui('Sketch')
            : card
              ? title.slice(0, 130) + ' · ' + ui('Sketch')
              : ui('Sketch'))
        }
        close={state.screen === 'sketch' && !comment ? close : back}
        save={async (a) => {
          await saveAttachments([a], editing?.id);
        }}
      />
    );
  const original = cover ? { blob: cover, title } : undefined;
  function thumbnail(img: Base, a?: CanvasAttachment) {
    return (
      <div className="ca-picture" key={a?.id ?? 'cover'}>
        <button
          className="ca-open"
          title={img.title}
          aria-label={ui('Open reference') + ' · ' + img.title}
          onClick={() => zoom({ ...img, item: a })}
        >
          <Picture id={w.id} blob={img.blob} alt={img.title} />
        </button>
        <div className="sf-line">
          <span className="cx-cut" title={img.title}>
            {img.title}
          </span>
          <button
            type="button"
            disabled={busy || (full && !a)}
            className="ic push"
            title={ui(a?.drawing ? 'Edit sketch' : 'Draw on image')}
            aria-label={ui(a?.drawing ? 'Edit sketch' : 'Draw on image') + ' · ' + img.title}
            onClick={() => sketch(img, a)}
          >
            <PenLine />
          </button>
          {a && (
            <button
              type="button"
              disabled={busy}
              className="ic"
              aria-label={ui('Remove image') + ' · ' + img.title}
              onClick={() => confirm(a.id)}
            >
              <X />
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <Dialog title={ui(screen === 'image' ? 'Attach image' : 'Status and comments')} close={close} wide>
      <div
        className="ca-details pl-stack"
        onPaste={(e) => {
          const files = Array.from(e.clipboardData.files);
          if (files.length && card) {
            e.preventDefault();
            void attachFiles(files);
          }
        }}
      >
        <div className="sf-line spread">
          <div className="cx-cut">
            <small className="cx-cut">{boardPath(w.plan.boards, board.id)}</small>
            <h2>{title}</h2>
          </div>
          <AudienceToggle
            w={w}
            scope={card?.reference ? 'source' : card ? 'item' : 'board'}
            id={card?.reference ?? node.id}
            instance={node.id}
          />
        </div>
        {card?.reference && <small>{ui('Human only applies to the source and all its pins.')}</small>}
        {!card && (
          <small>
            {ui('Human only covers this board and its children. Shared sources stay available elsewhere.')}
          </small>
        )}
        {screen === 'image' ? (
          <>
            <input
              type="file"
              ref={input}
              hidden
              multiple
              accept="image/png,image/jpeg,image/webp"
              aria-label={ui('Card image files')}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void attachFiles(files);
              }}
            />
            <button
              type="button"
              className="ca-drop"
              disabled={busy || full}
              autoFocus
              onClick={() => input.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void attachFiles(Array.from(e.dataTransfer.files));
              }}
            >
              <ImagePlus />
              {ui('Choose, drop or paste images')}
              <small>PNG · JPEG · WebP</small>
            </button>
            {!!choices.length && (
              <>
                <h3>{ui('Asset library')}</h3>
                <div className="ca-pictures">
                  {choices.map((item, i) => (
                    <button
                      key={i}
                      disabled={busy || full}
                      className="ca-picture"
                      onClick={() => void perform(() => saveAttachments([{ id: uid(), ...item }]))}
                    >
                      <Picture id={w.id} blob={item.blob} alt={item.title} />
                      <span className="cx-cut">{item.title}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            <button className="pl-link" disabled={busy} onClick={() => view('activity')}>
              {ui('Status and comments')}
            </button>
          </>
        ) : (
          <>
            <StatusPicker node={node} update={update} />
            {card && (
              <>
                <div className="sf-line">
                  <h3>{ui('References')}</h3>
                  <small>
                    {attached.length} / {attachmentLimit}
                  </small>
                  <button className="sf-btn push" disabled={busy || full} onClick={() => view('image')}>
                    <Paperclip />
                    {ui('Attach image')}
                  </button>
                  <button className="sf-btn" disabled={busy || full} onClick={() => sketch()}>
                    <PenLine />
                    {ui('Sketch')}
                  </button>
                </div>
                {(original || attached.length > 0) && (
                  <div className="ca-pictures">
                    {original && thumbnail(original)}
                    {attached.map((a) => thumbnail(a, a))}
                  </div>
                )}
              </>
            )}
            <Thread project={w.id} node={node} update={update} text={comment} write={write} />
            <div className="sf-line">
              <button
                className="sf-btn"
                onClick={ask}
                title={comment.trim() ? ui('Post or clear your comment first.') : undefined}
                disabled={busy || !!comment.trim() || w.policy.hidden.has(node.id)}
              >
                <Send />
                {ui('Ask agent')}
              </button>
              <button className="sf-btn primary push" disabled={busy} onClick={close}>
                {ui('Done')}
              </button>
            </div>
          </>
        )}
        {busy && <p role="status">{ui('Working…')}</p>}
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
      </div>
      {preview && (
        <Dialog title={preview.title} close={() => zoom(undefined)} wide>
          <div className="ca-zoom">
            <Picture id={w.id} blob={preview.blob} alt={preview.title} />
            <div className="sf-line">
              <button
                className="sf-btn"
                disabled={busy || (full && !preview.item)}
                onClick={() => {
                  zoom(undefined);
                  sketch(preview, preview.item);
                }}
              >
                <PenLine />
                {ui(preview.item?.drawing ? 'Edit sketch' : 'Draw on image')}
              </button>
              <button
                className="sf-btn"
                onClick={() =>
                  void perform(async () =>
                    download(
                      preview.title + '.png',
                      await (await request(projectPath(w.id) + '/images/' + preview.blob)).blob(),
                    ),
                  )
                }
              >
                <Download />
                PNG
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {discard && (
        <Dialog title={ui('Discard changes?')} close={() => confirmDiscard(false)}>
          <div className="sf-line">
            <button className="sf-btn" onClick={() => confirmDiscard(false)}>
              {ui('Keep editing')}
            </button>
            <button className="sf-btn danger push" onClick={() => w.boardPanel(undefined)}>
              {ui('Discard changes')}
            </button>
          </div>
        </Dialog>
      )}
      {removing && (
        <Dialog title={ui('Remove image')} close={() => confirm('')}>
          <div className="sf-stack">
            <p>{ui('Remove this reference from the card?')}</p>
            <button
              className="sf-btn primary"
              onClick={() => {
                update((n) => ({
                  ...n,
                  attachments: (n as Card).attachments?.filter((a) => a.id !== removing),
                }));
                confirm('');
              }}
            >
              {ui('Confirm deletion')}
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
