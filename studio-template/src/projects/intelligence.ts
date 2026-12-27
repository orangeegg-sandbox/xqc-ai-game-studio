import type { TaskTarget, Intelligence, Plan } from './api';
import type { DesignProps } from './Planning';
import { openInsights, openWorld } from './Planning';
import type { Workspace } from './workspace';
import { emptyIntelligence } from '../../projects/design.mjs';
import { areas } from '../../projects/project-context.mjs';
import { issueValue } from '../../projects/values.mjs';
import { findings } from '../../projects/findings.mjs';
import { useText } from '../language';

export type Source = {
  kind: keyof typeof areas;
  id: string;
  title: string;
  body: string;
  depends: string[];
  related: string[];
  scene?: string;
  screen?: string;
};
export type Problem = {
  code: keyof typeof findings;
  level: 'error' | 'warning' | 'note';
  subject: string;
  other?: string;
  detail?: string | number;
};
export type Report = {
  issues: Problem[];
  costs: Map<string, number>;
  budget: number;
  total: number;
  index: {
    rows: Source[];
    byId: Map<string, Source>;
    impact: (id: string) => { id: string; depth: number; via: string }[];
  };
  routes: {
    solvable: boolean;
    partial: boolean;
    reached: Set<string>;
    finish: string[];
    trapPath: (id: string) => string[];
    states: number;
  };
};
export type IntelligenceProps = DesignProps & { report: Report };
export function editMeta(w: Workspace, change: (d: Intelligence) => Partial<Intelligence>, batch?: string) {
  w.edit((p) => {
    const m = p.intelligence ?? (emptyIntelligence() as Intelligence);
    return { ...p, intelligence: { ...m, ...change(m) } };
  }, batch);
}
export function goTo(props: DesignProps, source?: Source) {
  const { w, navigate } = props;
  if (!source) return;
  const id = source.id;
  switch (source.kind) {
    case 'overview':
      w.showOverview(true);
      break;
    case 'decision':
      openInsights(w, 'decisions', id);
      break;
    case 'feature':
      if (source.scene) openWorld(w, source.scene, id);
      break;
    case 'scene':
      openWorld(w, id);
      break;
    case 'rule':
      navigate('systems', id);
      break;
    case 'section':
      navigate('bible', id);
      break;
    case 'board':
    case 'card':
      navigate('canvas', id);
      break;
    case 'asset':
    case 'character':
      navigate('gallery', id);
      break;
    case 'sound':
    case 'cue':
      navigate('sounds', id);
      break;
    case 'clip':
      navigate('anim-mocap', id);
      break;
    case 'review':
      w.openReview(id);
      break;
    case 'task':
      navigate('kanban', id);
      break;
    case 'hud':
      navigate('ui-hud', source.screen);
      break;
    case 'animation': {
      const actor = w.plan.sprites?.characters.find((c) => c.versions.some((v) => v.id === id));
      if (actor) {
        w.showClips(false);
        w.setActorView({ character: actor.id, version: id });
        w.setMotion({ clip: 0, from: 0, to: 0 });
        navigate('anim-mocap');
      }
      break;
    }
  }
}
export function targetOf(row?: Source): TaskTarget | undefined {
  if (!row) return;
  const { kind, id } = row;
  switch (kind) {
    case 'feature':
    case 'decision':
    case 'scene':
    case 'rule':
    case 'section':
    case 'board':
    case 'asset':
    case 'character':
    case 'review':
    case 'clip':
    case 'cue':
      return { kind, id };
  }
}
export function describe(issue: Problem, report: Report, plan: Plan, ui: ReturnType<typeof useText>) {
  const { code, subject, other, detail } = issue;
  const row = report.index.byId.get(subject),
    source = other ? report.index.byId.get(other) : undefined;
  const title = ui(findings[code][0]);
  let hint = ui(findings[code][1]);
  const where = (r?: Source) => (r ? r.title || ui(areas[r.kind]) : '');
  const names = [where(row), where(source)].filter((s, i, list) => !!s && list.indexOf(s) === i);
  const edge = plan.links.find((e) => e.id === detail);
  if (edge && edge.requires.trim()) names.push(ui('Requires') + ' · ' + edge.requires.trim());
  if ((code === 'fileValue' || code === 'projectRule') && typeof detail === 'string') names.push(detail);
  if ((code === 'oldValue' || code === 'valueLimit') && typeof detail === 'string') {
    const spec = issueValue(plan, detail, subject);
    const prior = names.at(-1);
    names.push(prior && spec.startsWith(prior + ' · ') ? spec.slice(prior.length + 3) : spec);
  }
  if (code === 'budget') names.push(report.total + ' / ' + report.budget + ' h');
  if (code === 'estimate')
    names.push((plan.intelligence?.estimates.find((a) => a.subject === detail)?.hours ?? 0) + ' h');
  if (code === 'missingLink') {
    const link = plan.intelligence?.dependencies[Number(detail)];
    if (link?.reason) hint += ' ' + link.reason;
  }
  if (source?.kind === 'section' && code === 'mention' && typeof detail === 'string') {
    names.push(where(report.index.byId.get(detail)));
    hint += ' · ' + source.body.slice(0, 180);
  }
  if (source?.kind === 'decision') {
    if (typeof detail === 'string' && detail !== subject) names.push(where(report.index.byId.get(detail)));
    const v = plan.intelligence?.decisions.find((d) => d.id === other)?.revisions.at(-1);
    if (v?.terms) hint += ' · ' + v.terms;
  }
  const path =
    code === 'trapped'
      ? report.routes
          .trapPath(subject)
          .map((k) => where(report.index.byId.get(k)))
          .join(' → ')
      : '';
  return { title, hint, where: names.join(' · '), path, row };
}
