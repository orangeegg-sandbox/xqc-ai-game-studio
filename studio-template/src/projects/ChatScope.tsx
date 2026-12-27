import { useMemo, useState } from 'react';
import { ArrowRight, Eye, Layers } from 'lucide-react';
import { proposalFor } from '../../projects/hud-proposal.mjs';
import { screenInfo, widgetNames } from '../../projects/hud-screens.mjs';
import { type ChatTarget, type Project, type HudScreen } from './api';
import type { z } from 'zod';
import type { hudAnswer } from '../../projects/hud-proposal.mjs';
import { useText } from '../language';
import { Dialog } from './ui';
import { HudStage } from './HudStage';
import './game-ui.css';

type Edit = NonNullable<z.infer<typeof hudAnswer>['edits']>;
export type Scope = {
  kind: ChatTarget['kind'];
  title: string;
  detail?: string;
  screen?: HudScreen;
  layer?: string;
  view?: 'game' | 'draft';
  layers?: { name: string; id: string }[];
};
export type ScreenLink = (screen: HudScreen, layer: string) => void;
export const scopeNames = {
  document: 'Game Bible',
  hud: 'Game UI',
  board: 'Canvas',
  scene: 'Canvas · Flow',
  section: 'Game Bible',
  character: 'Assets',
  animation: 'Animations',
  clip: 'Sprite clips',
  cue: 'Event mixer',
  sound: 'Sounds',
  task: 'Tasks',
  asset: 'Assets',
  feature: 'World Editor',
  decision: 'Design decisions',
  cards: 'Canvas',
  rule: 'Canvas · Rules',
} as const;
export function ScopeName({ scope }: { scope: Scope }) {
  const ui = useText();
  const key = scope.layer;
  const layer =
    key && Object.hasOwn(widgetNames, key) ? ui(widgetNames[key as keyof typeof widgetNames]) : scope.detail;
  const title = scope.screen ? ui(screenInfo[scope.screen].name) : scope.title;
  if ((scope.kind === 'cards' || (scope.kind === 'section' && scope.layer)) && scope.detail) {
    return (
      <span className="chat-location" title={title + ' › ' + scope.detail} data-layer={scope.kind === 'section' || undefined}>
        <small className="cx-cut">
          {ui(scope.kind === 'cards' ? 'Canvas' : 'Game UI')} · {title}
        </small>
        <b>{scope.detail}</b>
      </span>
    );
  }
  return (
    <span className="chat-location" title={layer ? title + ' › ' + layer : title}>
      <small>
        {ui(scopeNames[scope.kind])}
        {scope.view && <> · {scope.view === 'draft' ? ui('Draft') : ui('In game')}</>}
      </small>
      <b>
        {title}
        {layer && (
          <>
            {' '}
            <span>›</span> {layer}
          </>
        )}
      </b>
    </span>
  );
}

export function DraftPreview({
  project,
  job,
  openScreen,
}: {
  project: Project;
  job: {
    edits?: Edit;
    revision: string;
    status: string;
    context: { selection?: Scope };
    target?: ChatTarget;
  };
  openScreen: ScreenLink;
}) {
  const ui = useText();
  const [preview, show] = useState(false);
  const target = job.target,
    edits = job.edits,
    scope = job.context.selection;
  const source = project.plan.hud?.draft ?? project.connection?.hud;
  const valid =
    target?.kind === 'hud' && project.revision === job.revision && project.connection?.build === target.build;
  const layout = useMemo(() => {
    if (!valid || !source || !edits || !scope) return;
    try {
      return proposalFor(source, scope, edits);
    } catch {
      return;
    }
  }, [source, valid, edits, scope]);
  if (target?.kind !== 'hud' || !edits || !scope) return null;
  const { screen, layer, build } = target;
  const name = (id: string) =>
    Object.hasOwn(widgetNames, id)
      ? ui(widgetNames[id as keyof typeof widgetNames])
      : scope.layers?.find((row) => row.id === id)?.name || id;
  return (
    <div className="chat-diff chat-ui-diff">
      {[edits.theme, edits.accent, edits.textScale ? edits.textScale + '%' : null].some(Boolean) && (
        <p>
          {ui('Shared style')} ·{' '}
          {[edits.theme, edits.accent, edits.textScale ? edits.textScale + '%' : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {edits.positions.map((row) => (
        <p key={row.id}>
          {name(row.id)} · {row.x}, {row.y} · {row.scale}%
        </p>
      ))}
      {edits.copy.map((row) => (
        <p key={row.key}>
          {name(row.key)} → {row.text}
        </p>
      ))}
      {edits.add.map((row, i) => (
        <p key={i}>
          + {row.text}
          {row.icon && ' · ' + row.icon} · {row.x}, {row.y}
        </p>
      ))}
      {job.status === 'waiting' ? (
        layout ? (
          <button type="button" onClick={() => show(true)} className="chat-link">
            <Eye />
            {ui('Preview proposal')}
          </button>
        ) : (
          <small>{ui('This plan is out of date.')}</small>
        )
      ) : (
        <button type="button" onClick={() => openScreen(screen, layer)} className="chat-link">
          <Layers />
          {ui('Edit UI')}
          <ArrowRight />
        </button>
      )}
      {preview && layout && (
        <Dialog title={ui('Preview proposal')} close={() => show(false)} wide>
          <div className="chat-stage">
            <HudStage
              project={project.id}
              build={build}
              screen={screen}
              width={1280}
              layout={layout}
              selected={layer}
              editable={false}
              guides={false}
              play={false}
              report={noop}
              select={noop}
              move={noop}
              stop={noop}
              name={name}
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}
const noop = () => {};
