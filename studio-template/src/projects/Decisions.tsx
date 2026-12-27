import { useState, useEffect } from 'react';
import { ArrowUpRight, FileClock, Plus, Pencil, BookOpen, History, Undo2, Search } from 'lucide-react';
import { useLanguage, useText } from '../language';
import { AudienceToggle } from './DesignAccess';
import { memoryState } from '../../projects/recall.mjs';
import { sectionText } from '../../projects/project-context.mjs';
import { decisionRevision } from '../../projects/design.mjs';
import { Dialog, Field } from './ui';
import type { Workspace } from './workspace';
import { isGuest, uid, type Decision, type Revision } from './api';
import { editMeta, goTo, type IntelligenceProps } from './intelligence';
import { openInsights } from './Planning';
import { suggestExclusion } from '../../projects/intelligence.mjs';
import { findings } from '../../projects/findings.mjs';

const policyNames = { note: 'Record only', avoid: 'Exclude', require: 'Require' } as const;

function save(w: Workspace, rev: Revision, id: string = uid()) {
  editMeta(w, (m) => ({
    decisions: m.decisions.some((d) => d.id === id)
      ? m.decisions.map((d) => (d.id === id ? { ...d, revisions: [...d.revisions, rev] } : d))
      : [{ id, revisions: [rev] }, ...m.decisions],
  }));
  return id;
}

export function RecordDecision({ w, show }: { w: Workspace; show: (id: string) => void }) {
  const ui = useText();
  const p = w.plan;
  const data = w.deciding!;
  const current = p.intelligence?.decisions.find((d) => d.id === data.id);
  const old = current?.revisions.at(-1);
  const start = p.sections.find((s) => s.id === data.section);
  const suggestion = start && !old ? suggestExclusion(p, start) : undefined;
  const [title, name] = useState(old?.title ?? data.remember?.title ?? start?.title ?? '');
  const [remember, keep] = useState(old?.remember ?? !!data.remember);
  const [reason, explain] = useState(old?.reason ?? data.remember?.note ?? '');
  const [terms, match] = useState(old?.terms ?? suggestion?.terms ?? '');
  const [policy, choose] = useState<Revision['policy']>(old?.policy ?? (suggestion ? 'avoid' : 'note'));
  const [scene, place] = useState(old?.scene ?? data.scene ?? suggestion?.scene ?? '');
  const [section, cite] = useState(old?.section ?? data.section ?? '');
  const [rule, connect] = useState(old?.rule ?? '');
  const [active, enable] = useState(old?.active ?? true);
  const source = p.sections.find((s) => s.id === section);
  const basis = source ? sectionText(source).trim().slice(0, 1200) : undefined;
  const broken =
    (section && !source) ||
    (scene && !p.scenes.some((s) => s.id === scene)) ||
    (rule && !p.rules.some((r) => r.id === rule));
  const revision = decisionRevision.safeParse({
    title,
    reason,
    terms: policy === 'note' ? '' : terms,
    scene: scene || null,
    section: section || null,
    rule: policy === 'note' ? null : rule || null,
    policy,
    basis,
    date: Date.now(),
    active,
    remember,
    sources: old?.sources ?? data.remember?.sources,
  });
  const close = () => w.decide(undefined);
  const full = current ? current.revisions.length >= 100 : (p.intelligence?.decisions.length ?? 0) >= 300;
  return (
    <Dialog title={ui(old ? 'Revise decision' : 'Record decision')} close={close} wide>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!revision.success || broken || full) return;
          const id = save(w, { ...revision.data, date: Date.now() }, current?.id);
          close();
          show(id);
        }}
      >
        <Field focus label={ui('Decision')} value={title} update={name} />
        <div className="pl-pair">
          <label className="sf-field">
            {ui('Bible source')}
            <select aria-label={ui('Bible source')} value={section} onChange={(e) => cite(e.target.value)}>
              <option value="">{ui('No link')}</option>
              {section && !source && <option value={section}>{ui('Unavailable')}</option>}
              {p.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title || ui('Untitled')}
                </option>
              ))}
            </select>
          </label>
          <label className="sf-field">
            {ui('Applies to')}
            <select aria-label={ui('Applies to')} value={scene} onChange={(e) => place(e.target.value)}>
              <option value="">{ui('Whole project')}</option>
              {scene && !p.scenes.some((s) => s.id === scene) && (
                <option value={scene}>{ui('Unavailable')}</option>
              )}
              {p.scenes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title || ui('Untitled')}
                </option>
              ))}
            </select>
          </label>
        </div>
        {basis && (
          <p
            style={{
              whiteSpace: 'pre-wrap',
              maxHeight: 92,
              overflow: 'auto',
              borderLeft: '2px solid var(--accent)',
              paddingLeft: 10,
            }}
          >
            {basis}
          </p>
        )}
        <Field label={ui('Reason')} value={reason} update={explain} rows={2} max={1600} />
        <div className="sf-line">
          <div className="pl-segment" role="group" aria-label={ui('Check type')}>
            {(Object.keys(policyNames) as (keyof typeof policyNames)[]).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={policy === k}
                onClick={() => {
                  choose(k);
                  if (k === 'note') connect('');
                }}
              >
                {ui(policyNames[k])}
              </button>
            ))}
          </div>
          {old && (
            <label className="sf-line push">
              <input type="checkbox" checked={active} onChange={(e) => enable(e.target.checked)} />
              {ui('Active')}
            </label>
          )}
        </div>
        <label className="sf-line">
          <input type="checkbox" checked={remember} onChange={(e) => keep(e.target.checked)} />
          {ui('Use in project memory')}
        </label>
        {remember && (
          <small>
            {ui('Only this saved decision is recalled. Linked decisions pause if the source changes.')}
          </small>
        )}
        {policy !== 'note' && (
          <>
            <div className="pl-pair">
              <label className="sf-field">
                {ui('Gameplay rule')}
                <select
                  aria-label={ui('Gameplay rule')}
                  value={rule}
                  onChange={(e) => connect(e.target.value)}
                >
                  <option value="">{ui('No link')}</option>
                  {rule && !p.rules.some((r) => r.id === rule) && (
                    <option value={rule}>{ui('Unavailable')}</option>
                  )}
                  {p.rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.when || ui('Untitled')}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label={ui('Keywords')}
                value={terms}
                update={match}
                hint={ui('technology, hacking, 入侵')}
                max={400}
              />
            </div>
            <small>
              {ui('Link a rule or enter comma-separated terms. A keyword match needs human review.')}
            </small>
          </>
        )}
        {broken && (
          <p className="problem">{ui('Choose an available reference or remove the missing link.')}</p>
        )}
        {full && <p className="problem">{ui('Decision history is full.')}</p>}
        <div className="sf-line">
          <button type="button" className="sf-btn" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary push" disabled={!!broken || !revision.success || full}>
            {ui(old ? 'Save revision' : 'Save decision')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DecisionView(props: IntelligenceProps & { entry: Decision }) {
  const { ui, language } = useLanguage();
  const { w, entry, report } = props;
  const versions = entry.revisions;
  const current = versions.at(-1)!;
  const [restore, confirm] = useState<Revision>();
  const full = versions.length >= 100;
  const linked = [current.scene, current.section, current.rule].filter((id): id is string => !!id);
  const issues = report.issues.filter((i) => [i.subject, i.other].includes(entry.id));
  const when = (v: Revision) =>
    new Date(v.date).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div className="pl-stack">
      <div className="sf-line">
        <span className={'pl-chip' + (current.active ? ' active' : '')}>
          {current.active ? ui(policyNames[current.policy]) : ui('Retired')}
        </span>
        <small>
          v{versions.length} · {when(current)}
        </small>
        <AudienceToggle w={w} id={entry.id} compact />
        <button className="sf-btn push" disabled={full || (!!current.standard && isGuest)}
          onClick={() => current.standard ? w.showGuidance({ view: 'rule', id: entry.id }) : w.decide({ id: entry.id })}>
          <Pencil />
          {ui('Revise')}
        </button>
      </div>
      <h2>{current.title}</h2>
      {current.remember && (
        <small className="vl-memory" data-memory={memoryState(w.plan, current)}>
          {ui('Project memory')} ·{' '}
          {ui(
            !current.active
              ? 'Retired'
              : w.policy.hidden.has(entry.id)
                ? 'Human only'
                : memoryState(w.plan, current) === 'current'
                  ? 'Active'
                  : 'Review source',
          )}
        </small>
      )}
      {current.reason && <p className="pi-excerpt">{current.reason}</p>}
      <div className="pl-actions">
        {!current.scene && <span className="pl-chip">{ui('Whole project')}</span>}
        {linked.map((k) => (
          <button
            className="sf-btn"
            key={k}
            disabled={!report.index.byId.has(k)}
            onClick={() => goTo(props, report.index.byId.get(k))}
          >
            {report.index.byId.get(k)?.title || ui('Unavailable')}
            <ArrowUpRight />
          </button>
        ))}
        {current.terms && <span className="pl-chip">{current.terms}</span>}
      </div>
      {current.basis && (
        <details>
          <summary className="sf-line">
            <BookOpen />
            {ui('Recorded Bible text')}
          </summary>
          <p className="pi-excerpt">{current.basis}</p>
        </details>
      )}
      {issues.map((i, n) => (
        <button key={n} className="pl-item" onClick={() => openInsights(w, 'checks', entry.id)}>
          <span>
            <small>{report.index.byId.get(i.subject)?.title}</small>
            <b>{ui(findings[i.code][0])}</b>
          </span>
          <ArrowUpRight className="push" />
        </button>
      ))}
      <div className="pl-actions">
        <button className="sf-btn" onClick={() => openInsights(w, 'impact', entry.id)}>
          {ui('Impact')}
        </button>
        <button className="sf-btn" onClick={() => w.openBrief({ ids: [entry.id] })}>
          {ui('Export brief')}
        </button>
        <button
          className="pl-link push"
          disabled={full || (!!current.standard && isGuest)}
          onClick={() => save(w, { ...current, date: Date.now(), active: !current.active }, entry.id)}
        >
            {ui(current.active ? 'Retire decision' : 'Reactivate')}
        </button>
      </div>
      <div className="pl-rule">
        <h3 className="sf-line">
          <History />
          {ui('Decision history')} · {versions.length}
        </h3>
        {versions
          .slice()
          .reverse()
          .map((v, i) => (
            <details key={versions.length - i} className="pi-revision">
              <summary>
                v{versions.length - i} · {when(v)} · {v.title}
              </summary>
              <div className="pl-stack">
                <p>
                  {ui(v.active ? policyNames[v.policy] : 'Retired')} · {v.terms}
                </p>
                <p>
                  {[v.scene, v.rule, v.section]
                    .filter((s): s is string => !!s)
                    .map((id) => report.index.byId.get(id)?.title ?? ui('Unavailable'))
                    .join(' · ')}
                </p>
                <p>{v.reason}</p>
                {v.basis && <p className="pi-excerpt">{v.basis}</p>}
                {i > 0 && (
                  <button className="pl-link" disabled={full || (!!current.standard && isGuest)} onClick={() => confirm(v)}>
                    <Undo2 />
                    {ui('Restore as new revision')}
                  </button>
                )}
              </div>
            </details>
          ))}
      </div>
      {restore && (
        <Dialog close={() => confirm(undefined)} title={ui('Restore as new revision')}>
          <div className="sf-stack">
            <b>{restore.title}</b>
            <p>{restore.reason}</p>
            <button
              className="sf-btn primary push"
              onClick={() => {
                save(w, { ...restore, date: Date.now() }, entry.id);
                confirm(undefined);
              }}
            >
              {ui('Confirm restore')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
export function Decisions(props: IntelligenceProps) {
  const { w } = props,
    ui = useText();
  const [query, search] = useState('');
  const entries = w.plan.intelligence?.decisions ?? [];
  const current = entries.find((d) => d.id === w.subject) ?? entries[0];
  useEffect(() => {
    if (current && current.id !== w.subject) w.selectSubject(current.id);
  }, [current, w.subject, w.selectSubject]);
  return (
    <div className="pi-split">
      <div className="pi-picker pl-stack pi-decisions">
        <button className="sf-btn primary" disabled={entries.length >= 300} onClick={() => w.decide({})}>
          <Plus />
          {ui('Record decision')}
        </button>
        <label className="sf-search">
          <Search />
          <input
            type="search"
            value={query}
            placeholder={ui('Search decisions')}
            aria-label={ui('Search decisions')}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="sf-scroll">
          {entries.map((d) => {
            const v = d.revisions.at(-1)!;
            if (!(v.title + ' ' + v.terms + ' ' + v.reason).toLowerCase().includes(query.toLowerCase()))
              return null;
            return (
              <button
                key={d.id}
                className="pl-item"
                aria-pressed={current?.id === d.id}
                onClick={() => w.selectSubject(d.id)}
              >
                <span>
                  <small>
                    {ui(v.active ? policyNames[v.policy] : 'Retired')} · v{d.revisions.length}
                  </small>
                  <b>{v.title}</b>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="pi-content sf-scroll">
        {current ? (
          <DecisionView {...props} key={current.id} entry={current} />
        ) : (
          <div className="pi-blank">
            <FileClock />
            <h2>{ui('Record the reasons behind your design')}</h2>
            <p>
              {ui(
                'Link a decision to a Bible section and a room. Exclude a mechanic or require it to appear.',
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
