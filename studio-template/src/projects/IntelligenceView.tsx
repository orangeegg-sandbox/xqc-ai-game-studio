import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CircleAlert,
  TriangleAlert,
  Info,
  ArrowUpRight,
  ClipboardPlus,
  ArrowRight,
  Map,
  Plus,
  FileText,
  CheckCircle2,
  ListFilter,
  Link2,
  Library,
} from 'lucide-react';
import { isGuest } from './api';
import { checksFor } from '../../projects/objects.mjs';
import { checkDesign } from '../../projects/intelligence.mjs';

import type { DesignProps } from './Planning';
import { PlanningHeader, openWorld, openInsights } from './Planning';
import { type Report, type Problem, type IntelligenceProps, goTo, describe, targetOf } from './intelligence';
import { Scope, Impact } from './Impact';
import { Decisions } from './Decisions';
import { useText } from '../language';
import './intelligence.css';

const names = { checks: 'Checks', impact: 'Impact', decisions: 'Design decisions', scope: 'Scope' } as const;
const levels = { error: 'Blockers', warning: 'Review', note: 'Suggestions' } as const;
function Checks(props: IntelligenceProps) {
  const profile = checksFor(props.w.plan);
  const { w, report, chat } = props;
  const { routes, issues, index } = report,
    ui = useText();
  const [filter, change] = useState<'all' | keyof typeof levels>('all');
  const [count, more] = useState(40);
  const focus = index.byId.get(w.subject);
  const filtered = issues.filter(
    (i) =>
      (filter === 'all' || filter === i.level) &&
      (!focus || [i.subject, i.other, i.detail].includes(focus.id)),
  );
  const details = (i: Problem) => describe(i, report, w.plan, ui);
  function open(i: Problem) {
    switch (i.code) {
      case 'fileValue':
        return w.showPlugins(true);
      case 'memoryChanged':
      case 'changed':
      case 'detached':
        return openInsights(w, 'decisions', i.subject);
      case 'estimate':
      case 'budget':
        return openInsights(w, 'scope');
      case 'missingLink':
      case 'unused':
        return openInsights(w, 'impact', i.subject);
      case 'start':
      case 'ending':
      case 'overlap':
        w.setRoomMode('map');
        if (i.subject !== 'overview') w.selectScene(i.subject);
        w.setStoryMode('world');
        return;
      case 'blocked':
      case 'missingKey':
      case 'locked': {
        const exit = typeof i.detail === 'string' ? i.detail : '';
        return openWorld(w, i.subject, exit);
      }
      case 'spawn':
        return openWorld(w, i.subject, 'spawn');
      case 'mention':
      case 'forbidden': {
        const point =
          typeof i.detail === 'string' && index.byId.get(i.detail)?.kind === 'feature' ? i.detail : '';
        return openWorld(w, i.subject, point);
      }
      default:
        goTo(props, index.byId.get(i.subject));
    }
  }
  function text(i: Problem) {
    const d = details(i);
    return [d.title, d.where, d.hint, d.path].filter(Boolean).join('\n');
  }
  function handoff() {
    const visible = filtered.filter(
      (issue) => ![issue.subject, issue.other, issue.detail].some((id) => id && w.policy.hidden.has(id)),
    );
    w.openBrief({ ids: [], purpose: 'review', passage: visible.map(text).join('\n\n') });
  }
  const order = ['error', 'warning', 'note'] as const;
  return (
    <div className="pi-checks">
      <section className="pi-list sf-scroll">
        <div className="sf-line pi-filters">
          <button className="pl-link" aria-pressed={filter === 'all'} onClick={() => change('all')}>
            {ui('All')} · {issues.length}
          </button>
          {order.map((k) => (
            <button
              key={k}
              className={'pl-link pi-' + k}
              aria-pressed={filter === k}
              onClick={() => change(k)}
            >
              {ui(levels[k])} · {issues.filter((i) => i.level === k).length}
            </button>
          ))}
          <button
            className="ic push"
            title={ui('Export findings')}
            aria-label={ui('Export findings')}
            disabled={!filtered.length}
            onClick={handoff}
          >
            <FileText />
          </button>
        </div>
        {focus && (
          <button className="pl-link" onClick={() => w.selectSubject('')}>
            <ListFilter />
            {focus.title} ×
          </button>
        )}
        {filtered.slice(0, count).map((i, k) => {
          const d = details(i),
            Icon = i.level === 'error' ? CircleAlert : i.level === 'warning' ? TriangleAlert : Info;
          const pick = targetOf(d.row);
          const decision = i.other && index.byId.get(i.other)?.kind === 'decision';
          return (
            <article data-check={i.code} key={i.subject + i.code + k}>
              <Icon className={'pi-' + i.level} />
              <div className="pl-stack">
                <h3>{d.title}</h3>
                <b>{d.where}</b>
                <p>{d.hint}</p>
                {d.path && <small>{d.path}</small>}
                <div className="pl-actions">
                  <button className="pl-link" onClick={() => open(i)}>
                    {ui('Open linked item')}
                    <ArrowUpRight />
                  </button>
                  {i.other && index.byId.get(i.other)?.kind === 'section' && i.code === 'mention' && (
                    <>
                      <button className="pl-link" onClick={() => goTo(props, index.byId.get(i.other!))}>
                        {ui('Game Bible')}
                      </button>
                      <button
                        className="pl-link"
                        onClick={() => w.decide({ scene: i.subject, section: i.other })}
                      >
                        {ui('Record decision')}
                      </button>
                    </>
                  )}
                  {i.code === 'oldValue' && (
                    <button
                      className="pl-link"
                      onClick={() =>
                        w.edit((p) => ({
                          ...p,
                          valueReviews: p.valueReviews?.filter(
                            (r) => r.target !== i.subject || r.property !== i.detail,
                          ),
                        }))
                      }
                    >
                      {ui('Keep wording')}
                    </button>
                  )}
                  {decision && (
                    <button className="pl-link" onClick={() => openInsights(w, 'decisions', i.other)}>
                      {ui('Decision')}
                    </button>
                  )}
                  {d.row && (
                    <button className="pl-link" onClick={() => openInsights(w, 'impact', i.subject)}>
                      <Link2 />
                      {ui('Impact')}
                    </button>
                  )}
                  <button
                    className="pl-link"
                    onClick={() =>
                      w.startTask({
                        title: (d.title + ' · ' + d.where).slice(0, 160),
                        note: text(i),
                        target: pick,
                      })
                    }
                  >
                    <ClipboardPlus />
                    {ui('Create task')}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
        {!filtered.length && (
          <div className="pi-blank">
            <CheckCircle2 />
            <h2>{ui(issues.length ? 'Nothing in this filter' : 'No issues found in these checks')}</h2>
            <p>{ui('Check pacing, controls and player understanding in a playtest.')}</p>
            {issues.length > 0 && (
              <button
                className="pl-link"
                onClick={() => {
                  change('all');
                  w.selectSubject('');
                }}
              >
                {ui('Show all checks')}
              </button>
            )}
          </div>
        )}
        {filtered.length > count && (
          <button className="pl-link" onClick={() => more((v) => v + 40)}>
            {ui('Show more')}
          </button>
        )}
      </section>
      <aside className="pi-route pl-stack sf-scroll">
        {profile.progression === 'none' ? (
          <>
            <h3>{ui('Design overview')}</h3>
            <div className="pi-big">
              {w.plan.boards.length} <small>{ui('Boards')}</small>
            </div>
            <p>
              {w.plan.sections.filter((s) => s.object).length} · {ui('Design objects')}
            </p>
            <button className="sf-btn" onClick={() => props.navigate('canvas')}>
              {ui('Canvas')}
            </button>
            <button className="pl-link" onClick={() => w.showOverview(true)}>
              {ui('Configure checks')}
            </button>
          </>
        ) : (
          <>
            <h3 className="sf-line">
              <Activity />
              {ui('Route analysis')}
            </h3>
            <div className="pi-big">
              {routes.reached.size}{' '}
              <small>
                / {w.plan.scenes.length} {ui('rooms reached')}
              </small>
            </div>
            <progress
              max={Math.max(1, w.plan.scenes.length)}
              value={routes.reached.size}
              aria-label={ui('Rooms reached')}
            />
            {profile.progression === 'open' ? (
              <small>{ui('Open-ended routes')}</small>
            ) : routes.solvable ? (
              <>
                <b className="good">{ui('Shortest route to an ending')}</b>
                <div className="pi-path">
                  {routes.finish.map((key, n) => {
                    const scene = w.plan.scenes.find((s) => s.id === key)!;
                    return (
                      <button key={n} className="pl-item" onClick={() => openWorld(w, key)}>
                        <i>{n + 1}</i>
                        <span>
                          <b>{scene.title || ui('Untitled')}</b>
                          {scene.grants && <small>+ {scene.grants}</small>}
                        </span>
                        <ArrowRight className="push" />
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p>{ui(routes.partial ? 'Route check stopped early' : 'No playable route to an ending')}</p>
            )}
            <button className="sf-btn" onClick={() => w.setStoryMode('world')}>
              <Map />
              {ui('World Editor')}
            </button>
            <small>
              {routes.states} {ui('states checked')} ·{' '}
              {ui(
                profile.rooms
                  ? 'Checks items, exits, walls and required interactions.'
                  : 'Only items and routes are checked.',
              )}
            </small>
          </>
        )}
        <div className="pl-rule pl-stack">
          <h3>{ui('Scope')}</h3>
          <button className="pl-link" onClick={() => openInsights(w, 'scope')}>
            {Math.round(report.total * 100) / 100} {report.budget ? '/ ' + report.budget : ''} h ·{' '}
            {ui('Estimated')}
            <ArrowUpRight />
          </button>
          <button className="pl-link" onClick={chat}>
            {ui('Chat')}
            <ArrowUpRight />
          </button>
        </div>
      </aside>
    </div>
  );
}
export default function IntelligenceView(props: DesignProps & { back: () => void }) {
  const { w } = props,
    ui = useText();
  const hud = w.project.connection?.hud;
  const report = useMemo(() => checkDesign(w.plan, hud) as Report, [w.plan, hud]);
  const selected = w.insight;
  const all = { ...props, report };
  return (
    <div className="workbench pl-root pi-root">
      <PlanningHeader w={w}>
        <button type="button" className="sf-btn" onClick={props.back}>
          <ArrowLeft />
          {ui('Back to workspace')}
        </button>
        {!isGuest && <button className="sf-btn" onClick={() => w.showGuidance({})}>
          <Library />{ui('Skills & rules')}
        </button>}
        {selected !== 'decisions' && (
          <button className="sf-btn" onClick={() => w.decide({})}>
            <Plus />
            {ui('Record decision')}
          </button>
        )}
      </PlanningHeader>
      <div className="pl-bar">
        {(Object.keys(names) as (keyof typeof names)[]).map((k) => (
          <button
            key={k}
            className="pi-tab"
            aria-pressed={selected === k}
            onClick={() => openInsights(w, k, k === 'impact' ? w.subject || w.scene || '' : '')}
          >
            {ui(names[k])}
            {k === 'checks' && report.issues.length > 0 && (
              <span className="pl-chip">{report.issues.length}</span>
            )}
          </button>
        ))}
        <small className="push">{ui('Local analysis')}</small>
      </div>
      {selected === 'checks' ? (
        <Checks {...all} />
      ) : selected === 'impact' ? (
        <Impact {...all} />
      ) : selected === 'decisions' ? (
        <Decisions {...all} />
      ) : (
        <Scope {...all} />
      )}
    </div>
  );
}
