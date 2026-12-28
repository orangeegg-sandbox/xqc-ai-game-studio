import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Image,
  Layers,
  ListChecks,
  Compass,
  X,
} from 'lucide-react';
import { useText } from '../language';
import type { Workspace } from './workspace';
import type { StudioTab } from '../components/TopBar';
import { Dialog } from './ui';
import './getting-started.css';

export function FirstSteps({ start, close }: { start: () => void; close: () => void }) {
  const ui = useText();
  return (
    <aside className="workbench gs-intro" aria-label={ui('Get started')}>
      <Compass />
      <span>{ui('New project')}</span>
      <small>{ui('Start with a player goal, sketch an idea or plan a playtest.')}</small>
      <button type="button" className="chat-link" onClick={start}>
        {ui('Get started')}
        <ArrowRight />
      </button>
      <button className="ic" title={ui('Dismiss')} aria-label={ui('Dismiss')} onClick={close}>
        <X />
      </button>
    </aside>
  );
}

export default function GettingStarted({
  w,
  go,
  close,
  keys,
}: {
  w: Workspace;
  go: (tab: StudioTab) => void;
  close: () => void;
  keys: () => void;
}) {
  const ui = useText();
  const p = w.plan;
  const steps = [
    {
      icon: Compass,
      label: ui('Define the player goal'),
      caption: ui(
        'What should a player be able to do in the first minute? Write it in the project overview.',
      ),
      done: !!(p.pitch.trim() || p.core.trim() || p.question.trim()),
      open: () => w.showOverview(true),
    },
    {
      icon: BookOpen,
      label: ui('Write a design decision'),
      caption: ui('Add a Game Bible section. You can write in Markdown or paste a screenshot.'),
      done: p.sections.some((s) => s.text.trim() || s.media?.length),
      open: () => go('bible'),
    },
    {
      icon: Layers,
      label: ui('Sketch an idea'),
      caption: ui('Add a card or sketch on Canvas. Link the card to a document so they stay connected.'),
      done: p.boards.some((b) => b.cards.length),
      open: () => go('canvas'),
    },
    {
      icon: Image,
      label: ui('Plan an asset'),
      caption: ui('Name a sprite, image or sound. You can start with a brief and add the file later.'),
      done: !!p.assets?.length,
      open: () => {
        w.showAssetLibrary(true);
        go('gallery');
      },
    },
    {
      icon: ListChecks,
      label: ui('Plan the first playtest'),
      caption: ui('Create a task with one observable result. What would make you keep or change the idea?'),
      done: !!p.tasks?.length,
      open: () => go('kanban'),
    },
  ];
  return (
    <Dialog title={ui('Get started')} close={close}>
      <div className="sf-stack gs-guide">
        <div className="sf-line">
          <b>{p.name}</b>
          <small className="push">
            {steps.filter((s) => s.done).length} / {steps.length}
          </small>
        </div>
        <div className="gs-list">
          {steps.map(({ icon: Icon, label, caption, done, open }) => (
            <button
              type="button"
              key={label}
              onClick={() => {
                close();
                open();
              }}
            >
              <Icon aria-hidden="true" />
              <span>
                <strong>{label}</strong>
                <small>{caption}</small>
              </span>
              {done ? (
                <CheckCircle2 className="good" aria-label={ui('Done')} />
              ) : (
                <Circle aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
        <small>{ui('Choose any step. Reopen this guide from the command palette.')}</small>
        <div className="sf-line wrap">
          <button
            className="chat-link"
            onClick={() => {
              close();
              keys();
            }}
          >
            {ui('Keyboard shortcuts')}
          </button>
          <button type="button" className="sf-btn primary push" onClick={close}>
            {ui('Done')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
