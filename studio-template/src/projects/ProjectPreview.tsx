import { ArrowUpRight, ChevronRight, GitBranch, Layers } from 'lucide-react';
import type { StudioTab } from '../components/TopBar';
import { useText } from '../language';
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
  playable?: boolean;
  world?: string;
  alertCount?: number;
  alerts?: { code: keyof typeof findings; level: string; title: string }[];
};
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
  const groups = Array.from(new Set(proposal.changes.map((c) => c.tab)));
  const actions = {
    edit: 'Edit',
    add: 'Add',
    remove: 'Remove',
    connect: 'Connect',
    reroute: 'Reroute',
  } as const;
  const labels = {
    systems: 'Story & Rules',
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
      {proposal.alerts?.length ? (
        <details open>
          <summary>
            <b>
              {ui('New findings')} · {proposal.alertCount}
            </b>
          </summary>
          {proposal.alerts.map((a, i) => (
            <div key={i} className="cp-row">
              <b className={a.level === 'error' ? 'danger' : ''}>{ui(findings[a.code][0])}</b>
              <p>{a.title}</p>
            </div>
          ))}
        </details>
      ) : null}
      {groups.map((tab) => {
        const changes = proposal.changes.filter((c) => c.tab === tab);
        const first = changes.filter((c) => c.action === 'add').at(-1) ?? changes[0];
        return (
          <details key={tab} open={tab === 'systems'}>
            <summary>
              <ChevronRight />
              {ui(labels[tab])}
              <span>{changes.length}</span>
            </summary>
            {changes.map((c, i) => (
              <div key={i} className="cp-row">
                <small>{ui(actions[c.action as keyof typeof actions])}</small>
                <b>{c.title}</b>
                {c.detail && <p>{c.detail}</p>}
                {updated && c.action !== 'remove' && (
                  <button className="chat-link" onClick={() => jump(c)}>
                    {ui('Open linked item')}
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
