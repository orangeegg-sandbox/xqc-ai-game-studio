import { useState } from 'react';
import { resolvedFeature } from '../../projects/objects.mjs';
import { taskSteps, checklist, toggleStep, taskProgress } from '../../projects/task-steps.mjs';
import {
  ArrowUpRight,
  Check,
  Circle,
  Columns3,
  Link2,
  ListPlus,
  MessageSquare,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { events } from '../../projects/hotaru-audio.mjs';
import { soundInfo } from '../../projects/sounds.mjs';
import { findVersion, tagNames } from '../../projects/sprite-sheet.mjs';
import { screenInfo, screens, layerIds } from '../../projects/hud-screens.mjs';
import { useText } from '../language';
import { Dialog, Field, Picture } from './ui';
import { uid, type Task, type TaskTarget, type TaskIntent, type Plan, type ChatTarget } from './api';
import type { Workspace } from './workspace';
import type { StudioTab } from '../components/TopBar';
import type { DrawerQueueItem } from '../components/ReviewQueueDrawer';
import { dividerWidth, panelRange, ResizeHandle, usePanelWidth } from '../components/ResizeHandle';
import { usePanelPreference } from './workspaceLocation';
import { AudienceToggle } from './DesignAccess';
import { useItemMenu } from './ItemMenu';
import './tasks.css';

const columns = {
  queued: 'Queued',
  progress: 'In progress',
  review: 'Ready for review',
  done: 'Done',
} as const;
const order = Object.keys(columns) as Task['status'][];
function TaskSummary({ note }: { note: string }) {
  const ui = useText();
  const progress = note.includes('[') && taskProgress(note);
  if (!progress) return note ? <span>{note}</span> : null;
  return <>
    <span>{progress.next ? ui('Next step') + ' · ' + progress.next : ui('All steps checked')}</span>
    <small><Check />{ui('Steps')} · {progress.completed}/{progress.total}</small>
  </>;
}
const sourceNames = {
  board: 'Canvas',
  scene: 'Canvas · Flow',
  rule: 'Canvas · Rules',
  section: 'Game Bible',
  character: 'Assets',
  asset: 'Assets',
  feature: 'World Editor',
  decision: 'Design decisions',
  sound: 'Sounds',
  animation: 'Animations',
  clip: 'Sprite clips',
  cue: 'Event mixer',
  hud: 'Game UI',
  review: 'Compare',
} as const;
type Nav = (tab: StudioTab, id?: string) => void;
type Props = {
  w: Workspace;
  darkMode: boolean;
  dock: boolean;
  closeDocks: () => void;
  navigate: Nav;
  discuss: () => void;
};
export function taskLink(target?: ChatTarget): TaskTarget | undefined {
  if (target?.kind === 'document') return;
  if (target?.kind === 'hud') return { kind: 'hud', screen: target.screen, layer: target.layer };
  if (target?.kind === 'cards') return { kind: 'board', id: target.id };
  if (target?.kind !== 'task') return target;
}
export function queueTasks(items: DrawerQueueItem[], plan: Plan): Task[] {
  return items.map((item) => {
    const id = item.targetId;
    const board = plan.boards.find((b) => b.id === id || b.cards.some((c) => c.id === id));
    const target: TaskTarget | undefined = board
      ? { kind: 'board', id: board.id }
      : id && plan.sections.some((s) => s.id === id)
        ? { kind: 'section', id }
        : id && plan.scenes.some((s) => s.id === id)
          ? { kind: 'scene', id }
          : id && plan.rules.some((r) => r.id === id)
            ? { kind: 'rule', id }
            : undefined;
    const name = (item.action === 'note' ? '' : '↩ ') + item.targetName;
    return {
      id: uid(),
      title: name.slice(0, 160),
      note: item.note,
      criteria: '',
      status: 'queued',
      target,
      ...(board && id && board.id !== id ? { sourceCards: [id] } : {}),
    };
  });
}
function taskName(link: TaskTarget, w: Workspace, ui: ReturnType<typeof useText>) {
  const plan = w.plan;
  switch (link.kind) {
    case 'feature': {
      const f = plan.scenes.flatMap((s) => s.room?.features ?? []).find((f) => f.id === link.id);
      return f && resolvedFeature(plan, f).title;
    }
    case 'decision':
      return plan.intelligence?.decisions.find((d) => d.id === link.id)?.revisions.at(-1)?.title;
    case 'rule':
      return plan.rules.find((r) => r.id === link.id)?.when.slice(0, 80);
    case 'hud':
      return ui(screenInfo[link.screen].name);
    case 'sound':
      return ui(soundInfo[link.id].title);
    case 'clip':
      return plan.creative?.clips.find((c) => c.id === link.id)?.name;
    case 'cue':
      return plan.creative?.events.find((e) => e.id === link.id)?.name;
    case 'board':
      return plan.boards.find((b) => b.id === link.id)?.title;
    case 'scene':
      return plan.scenes.find((s) => s.id === link.id)?.title;
    case 'section': {
      const section = plan.sections.find((s) => s.id === link.id);
      if (!link.layer) return section?.title;
      const layer = section?.layout?.layers.find((l) => l.id === link.layer);
      return layer && section && section.title + ' · ' + (layer.name || layer.kind);
    }
    case 'review':
      return plan.reviews.find((r) => r.id === link.id)?.name;
    case 'asset':
      return plan.assets?.find((a) => a.id === link.id)?.name;
    case 'character':
      return plan.sprites?.characters.find((c) => c.id === link.id)?.name;
    case 'animation': {
      const actor = findVersion(plan, link.id)?.character;
      if (actor)
        return (
          actor.name + ' · ' + tagNames(actor.slot)[link.clip] + ' · ' + (link.from + 1) + '–' + (link.to + 1)
        );
    }
  }
}
function LinkField({
  w,
  value,
  change,
}: {
  w: Workspace;
  value?: TaskTarget;
  change: (link?: TaskTarget) => void;
}) {
  const ui = useText();
  const targets: TaskTarget[] = [];
  if (value) targets.push(value);
  for (const r of w.plan.reviews)
    targets.push({ kind: 'review', id: r.id, left: r.target ?? undefined, right: r.active ?? undefined });
  for (const s of w.plan.sections) targets.push({ kind: 'section', id: s.id });
  for (const b of w.plan.boards) targets.push({ kind: 'board', id: b.id });
  for (const s of w.plan.scenes)
    for (const f of s.room?.features ?? []) targets.push({ kind: 'feature', id: f.id });
  for (const d of w.plan.intelligence?.decisions ?? []) targets.push({ kind: 'decision', id: d.id });
  for (const r of w.plan.rules) targets.push({ kind: 'rule', id: r.id });
  for (const s of w.plan.scenes) targets.push({ kind: 'scene', id: s.id });
  if (w.usesHudEditor)
    for (const screen of screens) targets.push({ kind: 'hud', screen, layer: screenInfo[screen].layers[0] });
  for (const c of w.plan.sprites?.characters ?? []) targets.push({ kind: 'character', id: c.id });
  for (const asset of w.plan.assets ?? []) targets.push({ kind: 'asset', id: asset.id });
  for (const c of w.plan.creative?.clips ?? []) targets.push({ kind:'clip', id:c.id });
  for (const e of w.plan.creative?.events ?? []) targets.push({ kind:'cue', id:e.id });
  if (w.usesSoundMix) for (const id of events) targets.push({ kind: 'sound', id });
  return (
    <label className="sf-field">
      {ui('Linked to')}
      <select
        aria-label={ui('Linked to')}
        value={value ? 0 : -1}
        onChange={(e) => change(targets[Number(e.target.value)])}
      >
        <option value={-1}>{ui('No link')}</option>
        {targets.map((link, i) => {
          if (i && value && JSON.stringify(value) === JSON.stringify(link)) return null;
          return (
            <option value={i} key={i}>
              {ui(link.kind === 'section' && link.layer ? 'Game UI' : sourceNames[link.kind])} ·{' '}
              {taskName(link, w, ui) ?? ui('Unavailable')}
            </option>
          );
        })}
      </select>
    </label>
  );
}
export function NewTask({
  w,
  intent,
  show,
}: {
  w: Workspace;
  intent: TaskIntent;
  show: (id: string) => void;
}) {
  const ui = useText();
  const [title, rename] = useState(intent.title.slice(0, 160)),
    [note, write] = useState(intent.note.slice(0, 12000));
  const [target, link] = useState(intent.target);
  const close = () => w.startTask(undefined);
  const full = (w.plan.tasks?.length ?? 0) >= 500;
  const converted = checklist(note);
  const suggestion = converted !== note ? converted : intent.checks?.length ?
    note + '\n\n' + intent.checks.map((s) => '- [ ] ' + s).join('\n') : '';
  function create() {
    if (!title.trim() || full) return;
    const task: Task = {
      id: uid(),
      title: title.trim(),
      note,
      target,
      sourceCards: intent.sourceCards,
      criteria: '',
      status: 'queued',
    };
    w.edit((p) => ({ ...p, tasks: [task, ...(p.tasks ?? [])] }));
    close();
    show(task.id);
  }
  return (
    <Dialog title={ui('New task')} close={close}>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <Field label={ui('Task title')} value={title} update={rename} max={160} focus />
        <Field label={ui('Task notes')} value={note} update={write} rows={4} max={12000} />
        {suggestion && suggestion.length <= 12000 && !taskSteps(note).length &&
          <button className="pl-link sf-line" type="button" onClick={() => write(suggestion)}>
            <ListPlus />{ui('Use steps as a checklist')}
          </button>}
        {taskSteps(note).length > 0 && <small>{ui('Check off steps in Tasks and resume the next step in Chat.')}</small>}
        <LinkField w={w} value={target} change={link} />
        {full && <p role="alert">{ui('This project already has 500 tasks.')}</p>}
        <div className="sf-line">
          <button type="submit" className="sf-btn primary push" disabled={!title.trim() || full}>
            <Plus />
            {ui('Create task')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Linked({ link, w, go }: { link: TaskTarget; w: Workspace; go: Nav }) {
  const ui = useText();
  const r = link.kind === 'review' ? w.plan.reviews.find((r) => r.id === link.id) : undefined;
  const images =
    link.kind === 'review'
      ? [link.left, link.right].flatMap((id) => r?.versions.filter((v) => v.id === id) ?? [])
      : [];
  const note = link.kind === 'review' && r?.notes.find((n) => n.id === link.mark);
  const layout = w.plan.hud?.draft ?? w.project.connection?.hud;
  const valid =
    taskName(link, w, ui) !== undefined &&
    (link.kind !== 'hud' || (layout && layerIds(layout, link.screen).includes(link.layer)));
  function open() {
    switch (link.kind) {
      case 'section':
        if (link.layer && !w.usesHudEditor) {
          w.selectScreenLayer(link.layer);
          return go('ui-hud', link.id);
        }
        return go('bible', link.id);
      case 'board':
        return go('canvas', link.id);
      case 'feature':
      case 'decision':
      case 'rule':
      case 'scene':
        return go('systems', link.id);
      case 'review':
        return w.openReview(link.id);
      case 'sound':
        w.selectSound(link.id);
        return go('sounds');
      case 'hud':
        w.setHudScreen(link.screen);
        w.setHudLayer(link.layer);
        w.showInGame(false);
        return go('ui-hud');
      case 'asset':
        return go('gallery', link.id);
      case 'character':
        w.showAssetLibrary(false);
        w.setActorView({ character: link.id, version: '' });
        return go('gallery');
      case 'animation': {
        const actor = findVersion(w.plan, link.id)?.character;
        if (actor) {
          w.showClips(false);
          w.setActorView({ character: actor.id, version: link.id });
          w.setMotion({ clip: link.clip, from: link.from, to: link.to });
          go('anim-mocap');
        }
        break;
      }
      case 'clip':
        return go('anim-mocap', link.id);
      case 'cue':
        return go('sounds', link.id);
    }
  }
  return (
    <div className="tk-link">
      {!!images.length && (
        <div className="tk-images">
          {images.map((v) => (
            <figure key={v.id}>
              <Picture id={w.id} blob={v.blob} alt={v.label} />
              <figcaption>
                {v.side} · {v.label}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {note && (
        <small>
          #{note.number} · {note.comment || ui('Position marker')}
        </small>
      )}
      <button className="chat-link" disabled={!valid} onClick={open}>
        <ArrowUpRight />
        {!valid ? ui('Unavailable') : r ? ui('Open latest review') : ui('Open linked item')}
      </button>
    </div>
  );
}
export default function Tasks({ w, darkMode, dock, closeDocks, navigate, discuss }: Props) {
  const ui = useText();
  const [box, width] = usePanelWidth();
  const [rail, size, resetRail] = usePanelPreference(w.id, 'taskDetails', 318);
  const details = panelRange(rail, 280, width - 520 - dividerWidth);
  const [drag, drop] = useState(''),
    [remove, confirm] = useState(false);
  const tasks = w.plan.tasks ?? [];
  const current = tasks.find((t) => t.id === w.task);
  const steps = current ? taskSteps(current.note) : [];
  const progress = current ? taskProgress(current.note) : undefined;
  const visible = current && !dock;
  function patch(t: Task, props: Partial<Task>, batch = '') {
    w.edit(
      (p) => ({ ...p, tasks: p.tasks?.map((row) => (row.id === t.id ? { ...row, ...props } : row)) }),
      batch ? 'task:' + t.id + batch : '',
    );
  }
  const select = (task: string) => {
    closeDocks();
    w.selectTask(task);
  };
  const menu=useItemMenu(ui('Task actions'),tasks,t=>[
    {label:ui('Open task'),icon:ArrowUpRight,run:()=>select(t.id)},
    {label:ui('Chat'),icon:MessageSquare,run:()=>{select(t.id);discuss()}},
    ...order.map(status=>({label:ui(columns[status]),disabled:t.status===status,icon:t.status===status?Check:Circle,
      run:()=>patch(t,{status})})),
    {label:ui('Delete task'),danger:true,icon:Trash2,run:()=>{select(t.id);confirm(true)}}
  ]);
  const pending = w.plan.reviews.flatMap((r) =>
    r.notes
      .filter(
        (n) =>
          n.status !== 'resolved' &&
          !tasks.some((t) => t.target?.kind === 'review' && t.target.mark === n.id),
      )
      .map((n) => ({ r, n })),
  );
  return (
    <div className="workbench tk-work" ref={box}>
      {menu.panel}
      <div className="tk-main">
        <header className="sf-line">
          <Columns3 />
          <h2>{ui('Studio task board')}</h2>
          <button
            className="ic push"
            disabled={!w.editor.canUndo}
            aria-label={ui('Undo')}
            onClick={() => w.editor.step(true)}
          >
            <Undo2 />
          </button>
          <button
            className="ic"
            disabled={!w.editor.canRedo}
            aria-label={ui('Redo')}
            onClick={() => w.editor.step(false)}
          >
            <Redo2 />
          </button>
          <button
            className="sf-btn primary"
            onClick={() => {
              closeDocks();
              w.startTask({ title: '', note: '' });
            }}
          >
            <Plus />
            {ui('New task')}
          </button>
        </header>
        <div className="tk-grid" data-task-grid>
          {order.map((status) => {
            const cards = tasks.filter((t) => t.status === status);
            return (
              <div
                key={status}
                data-lane={status}
                data-drag={!!drag}
                onDragOver={(e) => {
                  if (drag) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const t = tasks.find((t) => t.id === drag);
                  drop('');
                  if (t && t.status !== status) patch(t, { status });
                }}
              >
                <div className="tk-heading sf-line">
                  <i />
                  {ui(columns[status])}
                  <span className="push">{cards.length}</span>
                </div>
                {cards.map((t) => (
                  <button
                    draggable
                    key={t.id}
                    aria-pressed={t === current}
                    className="tk-card"
                    {...menu.trigger(t.id)}
                    onClick={() => select(t.id)}
                    onDragStart={(e) => {
                      drop(t.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', t.id);
                    }}
                    onDragEnd={() => drop('')}
                  >
                    <b>{t.title || ui('Untitled task')}</b>
                    <TaskSummary note={t.note} />
                    {t.target && (
                      <small>
                        <Link2 />
                        {ui(
                          t.target.kind === 'section' && t.target.layer
                            ? 'Game UI'
                            : sourceNames[t.target.kind],
                        )}
                      </small>
                    )}
                  </button>
                ))}
                {!cards.length && <span className="tk-no-cards">{ui('No tasks')}</span>}
              </div>
            );
          })}
        </div>
        {!tasks.length && !pending.length && !!w.plan.reviews.length && (
          <section className="tk-seeds">
            <h3>{ui('Start from a comparison')}</h3>
            <div>
              {w.plan.reviews
                .slice(-6)
                .reverse()
                .map((r) => {
                  const image = r.versions.find((v) => v.id === (r.active ?? r.target));
                  return (
                    <button
                      key={r.id}
                      onClick={() => {
                        closeDocks();
                        w.startTask({
                          title: r.name,
                          note: '',
                          target: {
                            kind: 'review',
                            id: r.id,
                            left: r.target ?? undefined,
                            right: r.active ?? undefined,
                          },
                        });
                      }}
                    >
                      {image && <Picture id={w.id} blob={image.blob} alt="" />}
                      <span>
                        <b>{r.name}</b>
                        <small>
                          <ListPlus />
                          {ui('Create task')}
                        </small>
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>
        )}
        {!!pending.length && (
          <section className="tk-inbox">
            <h3>
              {ui('Open review marks')} · {pending.length}
            </h3>
            {pending.map(({ r, n }) => {
              const v = r.versions.find((v) => v.id === n.version);
              return (
                <button
                  key={n.id}
                  className="sf-line"
                  onClick={() => {
                    closeDocks();
                    w.startTask({
                      title: r.name + ' · #' + n.number,
                      note: n.comment,
                      target: {
                        kind: 'review',
                        id: r.id,
                        mark: n.id,
                        left: v?.side === 'A' ? n.version : (r.target ?? undefined),
                        right: v?.side === 'B' ? n.version : (r.active ?? undefined),
                      },
                    });
                  }}
                >
                  <ListPlus />
                  <span>
                    #{n.number} · {n.comment || ui('Position marker')}
                  </span>
                  <small>{r.name}</small>
                </button>
              );
            })}
          </section>
        )}
      </div>
      {visible && (
        <>
          {width > 1000 && (
            <ResizeHandle
              side="left"
              {...details}
              darkMode={darkMode}
              onResize={size}
              onReset={resetRail}
              ariaLabel={ui('Resize task details')}
            />
          )}
          <aside className="tk-detail" style={{ width: width > 1000 ? details.width : 276 }}>
            <header className="sf-line">
              <b>{ui('Task details')}</b>
              <AudienceToggle w={w} id={current.id} compact />
              <button className="ic push" aria-label={ui('Close detail drawer')} onClick={() => select('')}>
                <X />
              </button>
            </header>
            <section className="sf-stack">
              <Field
                label={ui('Task title')}
                value={current.title}
                update={(title) => patch(current, { title }, 'title')}
              />
              <label className="sf-field">
                {ui('Status')}
                <select
                  aria-label={ui('Task status')}
                  value={current.status}
                  onChange={(e) => patch(current, { status: e.target.value as Task['status'] })}
                >
                  {order.map((s) => (
                    <option key={s} value={s}>
                      {ui(columns[s])}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label={ui('Task notes')}
                rows={4}
                value={current.note}
                update={(note) => patch(current, { note }, 'note')}
                max={12000}
              />
              {progress ? (
                <div className="tk-steps">
                  <b>{ui('Implementation plan')} · {progress.completed}/{progress.total}</b>
                  {steps.map((step) => (
                    <label key={step.line} className="sf-line">
                      <input type="checkbox" checked={step.done}
                        onChange={() => patch(current,{ note: toggleStep(current.note,step) })} />
                      <span>{step.text}</span>
                    </label>
                  ))}
                  {progress.next && !w.policy.hidden.has(current.id) &&
                    <button className="sf-btn" onClick={() => { w.requestStep(current.id); discuss(); }}>
                      <MessageSquare />{ui('Resume in Chat')}
                    </button>}
                </div>
              ) : checklist(current.note) !== current.note && checklist(current.note).length <= 12000 ?
                <button className="pl-link" onClick={() => patch(current,{note:checklist(current.note)})}>{ui('Use steps as a checklist')}</button> : null}
              <Field
                label={ui('Acceptance criteria')}
                rows={3}
                value={current.criteria}
                update={(criteria) => patch(current, { criteria }, 'criteria')}
                max={3000}
              />
              <LinkField w={w} value={current.target} change={(target) => patch(current, { target })} />
              {current.target && <Linked link={current.target} w={w} go={navigate} />}
            </section>
            <footer className="sf-line">
              <button
                className="ic"
                aria-label={ui('Delete task')}
                title={ui('Delete task')}
                onClick={() => confirm(true)}
              >
                <Trash2 />
              </button>
              <button className="sf-btn push" onClick={discuss}>
                <MessageSquare />
                {ui('Chat')}
              </button>
              <button
                className="sf-btn primary"
                onClick={() =>
                  patch(current, {
                    status: current.status === 'done' ? 'queued' : order[order.indexOf(current.status) + 1],
                  })
                }
              >
                <Check />
                {current.status === 'done'
                  ? ui('Reopen')
                  : current.status === 'queued'
                    ? ui('Start task')
                    : current.status === 'progress'
                      ? ui('Request review')
                      : ui('Mark done')}
              </button>
            </footer>
          </aside>
          {remove && (
            <Dialog title={ui('Delete task')} close={() => confirm(false)}>
              <div className="sf-line">
                <b>{current.title}</b>
                <button
                  className="sf-btn danger push"
                  onClick={() => {
                    w.edit((p) => ({ ...p, tasks: p.tasks?.filter((t) => t.id !== current.id) }));
                    confirm(false);
                    select('');
                  }}
                >
                  {ui('Delete task')}
                </button>
              </div>
            </Dialog>
          )}
        </>
      )}
    </div>
  );
}
