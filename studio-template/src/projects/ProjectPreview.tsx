import { ArrowUpRight, ChevronRight, GitBranch, Layers } from 'lucide-react';
import type { StudioTab } from '../components/TopBar';
import { useText } from '../language';
import { ChatMarkdown } from './ChatReply';
import { findings } from '../../projects/findings.mjs';
import { areas } from '../../projects/project-context.mjs';
export type ProjectChange = {
  tab: StudioTab;
  kind: keyof typeof areas;
  action: string;
  id: string;
  title: string;
  detail: string;
};
export type Proposal = {
  changes: ProjectChange[];
  shared?: string[];
  conflicts?: { key: string; expected: string; requested: string }[];
  playable?: boolean;
  world?: string;
  alertCount?: number;
  alerts?: { code: keyof typeof findings; level: string; title: string }[];
};

// History and live events can come from an older Studio service. A turn
// can have operations without a completed, reviewable change list.
export function projectPreview(proposal?: Proposal) {
  if (
    !Array.isArray(proposal?.changes) ||
    !proposal.changes.length ||
    !proposal.changes.every(
      (c) =>
        c &&
        typeof c.tab === 'string' &&
        typeof c.kind === 'string' &&
        typeof c.id === 'string' &&
        typeof c.action === 'string' &&
        typeof c.title === 'string' &&
        (c.detail == null || typeof c.detail === 'string'),
    )
  )
    return;
  return proposal;
}
export function ProjectPreview({
  proposal,
  updated,
  jump,
}: {
  proposal: Proposal;
  updated: boolean;
  jump: (change: ProjectChange) => void;
}) {
  const ui = useText();
  const group = (c: ProjectChange) => (c.tab === 'systems' ? 'canvas' : c.tab);
  const groups = Array.from(new Set(proposal.changes.map(group)));
  const actions = {
    edit: 'Edit',
    calculate: 'Recalculate',
    feedback: 'Status and comments',
    comment: 'Post comment',
    status: 'Implementation status',
    nest: 'Parent board',
    add: 'Add',
    remove: 'Remove',
    connect: 'Connect',
    disconnect: 'Unlink',
    version: 'Export version',
    candidate: 'Add candidate',
    reference: 'Reference image',
    prompt: 'Prepare image prompt',
    reroute: 'Reroute',
  } as const;
  const labels = {
    systems: 'Canvas',
    bible: 'Game Bible',
    canvas: 'Canvas',
    gallery: 'Assets',
    kanban: 'Tasks',
    sounds: 'Sounds',
    'ui-hud': 'Game UI',
    'anim-mocap': 'Animations',
    '3d-inspect': 'Assets',
  } as const;
  return (
    <div className="cp-diff">
      <div className="sf-line">
        <GitBranch />
        <b>{ui('Project changes')}</b>
        <small className="push">{proposal.changes.length}</small>
      </div>
      {Array.isArray(proposal.conflicts) && proposal.conflicts.length > 0 && (
        <div className="cp-row" role="alert">
          <b>{ui('Possible project rule conflict')}</b>
          {proposal.conflicts.map((c, i) => c && typeof c.key === 'string' &&
            typeof c.expected === 'string' && typeof c.requested === 'string' && (
              <p key={i}>{c.key} · {c.expected} → {c.requested}</p>
            ))}
          <small>{ui('An exception applies to this change only. The saved rule stays the same.')}</small>
        </div>
      )}
      {Array.isArray(proposal.shared) && proposal.shared.length ? (
        <details open>
          <summary>
            {ui('Shared with')} · {proposal.shared.length}
          </summary>
          <p className="cp-row">{proposal.shared.join(' · ')}</p>
        </details>
      ) : null}
      {Array.isArray(proposal.alerts) && proposal.alerts.length ? (
        <details open>
          <summary>
            <b>
              {ui('New findings')} ·{' '}
              {typeof proposal.alertCount === 'number' ? proposal.alertCount : proposal.alerts.length}
            </b>
          </summary>
          {proposal.alerts.map(
            (a, i) =>
              a &&
              Object.hasOwn(findings, a.code) &&
              typeof a.title === 'string' && (
                <div key={i} className="cp-row">
                  <b className={a.level === 'error' ? 'danger' : ''}>{ui(findings[a.code][0])}</b>
                  <p>{a.title}</p>
                </div>
              ),
          )}
        </details>
      ) : null}
      {groups.map((tab) => {
        const changes = proposal.changes.filter((c) => group(c) === tab);
        const first = changes.filter((c) => c.action === 'add').at(-1) ?? changes[0];
        return (
          <details
            key={tab}
            open={tab === 'canvas' || groups.length === 1 || changes.some((c) => c.action === 'prompt')}
          >
            <summary>
              <ChevronRight />
              {ui(labels[tab])}
              <span>{changes.length}</span>
            </summary>
            {changes.map((c, i) => (
              <div key={i} className="cp-row">
                <small>{ui(actions[c.action as keyof typeof actions])}</small>
                <b>{c.title}</b>
                {c.detail && <ChatMarkdown text={c.detail} />}
                {updated && c.action === 'prompt' && (
                  <small>{ui('This change only saves the prompt.')}</small>
                )}
                {updated && c.action !== 'remove' && (
                  <button className="chat-link" onClick={() => jump(c)}>
                    {ui(c.action === 'prompt' ? 'Review generation' : 'Open linked item')}
                    <ArrowUpRight />
                  </button>
                )}
              </div>
            ))}
            {updated && first && first.action !== 'remove' && changes.length > 1 && (
              <button className="chat-link" onClick={() => jump(first)}>
                <Layers />
                {ui(labels[tab])}
              </button>
            )}
          </details>
        );
      })}
    </div>
  );
}
