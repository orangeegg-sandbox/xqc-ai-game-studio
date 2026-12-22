import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Link2, Plus, Search, Trash2, ClipboardList, Unlink2 } from 'lucide-react';
import { areas } from '../../projects/project-context.mjs';
import { useText } from '../language';
import { Dialog, Field } from './ui';
import { editMeta, goTo, type Source, type IntelligenceProps } from './intelligence';
import { openInsights } from './Planning';

const rounded = (n: number) => Math.round(n * 100) / 100;
function Hours({
  title,
  value,
  update,
  max = 100000,
}: {
  title: string;
  value?: number;
  update: (n: number) => void;
  max?: number;
}) {
  const [draft, write] = useState<string>();
  return (
    <input
      type="number"
      placeholder="—"
      min="0"
      max={max}
      step="0.25"
      aria-label={title}
      value={draft ?? (value || '')}
      onChange={(e) => write(e.target.value)}
      onBlur={(e) => {
        const v = e.target.value === '' ? 0 : e.target.valueAsNumber;
        if (isFinite(v) && v >= 0 && v <= max && rounded(v) !== (value ?? 0)) update(rounded(v));
        write(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          e.preventDefault();
          write(undefined);
        }
      }}
    />
  );
}
function Estimate({ item, w, report }: IntelligenceProps & { item: Source }) {
  const value = report.costs.get(item.id),
    ui = useText();
  return (
    <Hours
      title={ui('Estimated hours') + ' · ' + item.title}
      value={value}
      update={(n) =>
        editMeta(w, (d) => {
          const estimates = d.estimates.filter((e) => e.subject !== item.id);
          if (n) estimates.push({ subject: item.id, hours: n });
          return { estimates };
        })
      }
    />
  );
}
function SourceList({
  rows,
  selected,
  choose,
}: {
  rows: Source[];
  selected?: string;
  choose: (id: string) => void;
}) {
  const [query, search] = useState(''),
    [kind, filter] = useState('');
  const ui = useText();
  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (!kind || r.kind === kind) &&
          (r.title + ' ' + r.body + ' ' + ui(areas[r.kind]))
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [rows, query, kind, ui],
  );
  const [count, more] = useState(100);
  return (
    <div className="pi-sources pl-stack">
      <label className="sf-search">
        <Search />
        <input
          type="search"
          aria-label={ui('Find an item')}
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={ui('Find an item')}
        />
      </label>
      <select aria-label={ui('Item type')} value={kind} onChange={(e) => filter(e.target.value)}>
        <option value="">
          {ui('All types')} · {rows.length}
        </option>
        {[...new Set(rows.map((r) => r.kind))].map((k) => (
          <option key={k} value={k}>
            {ui(areas[k])}
          </option>
        ))}
      </select>
      <div className="sf-scroll">
        {filtered.slice(0, count).map((r) => (
          <button
            className="pl-item"
            key={r.id}
            title={r.title}
            aria-pressed={r.id === selected}
            onClick={() => choose(r.id)}
          >
            <span>
              <small>{ui(areas[r.kind])}</small>
              <b>{r.title || ui('Untitled')}</b>
            </span>
            {r.id === selected && <ArrowRight className="push" />}
          </button>
        ))}
        {!filtered.length && <p>{ui('No matching sources')}</p>}
        {filtered.length > count && (
          <button className="pl-link" onClick={() => more((n) => n + 100)}>
            {ui('Show more')}
          </button>
        )}
      </div>
    </div>
  );
}

export function Impact(props: IntelligenceProps) {
  const ui = useText();
  const { w, report } = props;
  const { index } = report;
  const fallback = index.byId.get(w.scene ?? '') ?? index.rows[0];
  const current = index.byId.get(w.subject) ?? fallback;
  const [adding, add] = useState(false),
    [other, pick] = useState(''),
    [why, explain] = useState('');
  const [deep, expand] = useState(false);
  const [selecting, select] = useState(false);
  const [show, showAll] = useState(80);
  const [reverse, changeDirection] = useState(false);
  useEffect(() => {
    if (!index.byId.has(w.subject)) w.selectSubject(current.id);
  }, [current, w.subject, index, w.selectSubject]);
  const downstream = useMemo(() => index.impact(current.id), [current, index]);
  const entries = downstream.filter((e) => deep || e.depth === 1);
  const deps = current.depends.map((id) => index.byId.get(id)).filter((r): r is Source => !!r);
  const custom = w.plan.intelligence?.dependencies ?? [];
  const unlinked = custom.filter((l) => !index.byId.has(l.subject) || !index.byId.has(l.depends));
  function remove(subject: string, depends: string) {
    editMeta(w, (i) => ({
      dependencies: i.dependencies.filter((l) => l.subject !== subject || l.depends !== depends),
    }));
  }
  const fit = index.rows.filter(
    (r) =>
      r.id !== current.id && !(reverse ? r.depends.includes(current.id) : current.depends.includes(r.id)),
  );
  const change = (r: string) => {
    w.selectSubject(r);
    showAll(80);
    select(false);
  };
  function row(r: Source, inbound: boolean, via?: string) {
    const from = inbound ? r.id : current.id,
      to = inbound ? current.id : r.id;
    const edge = custom.find((l) => l.subject === from && l.depends === to);
    const hint = via && via !== current.id ? ui('Via') + ' · ' + index.byId.get(via)?.title : edge?.reason;
    return (
      <div className="pi-impact-row" key={r.id}>
        <button className="pl-item" onClick={() => change(r.id)} title={ui('Inspect impact')}>
          <span>
            <small>{ui(areas[r.kind])}</small>
            <b>{r.title || ui('Untitled')}</b>
            {hint && <small>{hint}</small>}
          </span>
          <ArrowRight className="push" />
        </button>
        {edge && (
          <button
            className="ic"
            title={ui('Remove dependency')}
            aria-label={ui('Remove dependency') + ' · ' + r.title}
            onClick={() => remove(from, to)}
          >
            <Unlink2 />
          </button>
        )}
        <button
          className="ic"
          aria-label={ui('Open linked item') + ' · ' + r.title}
          title={ui('Open linked item')}
          onClick={() => goTo(props, r)}
        >
          <ArrowUpRight />
        </button>
      </div>
    );
  }
  return (
    <div className="pi-split">
      <div className={'pi-picker' + (selecting ? ' visible' : '')}>
        <SourceList rows={index.rows} selected={current.id} choose={change} />
      </div>
      <div className="pi-content sf-scroll">
        <div className="pl-stack">
          <button className="pl-link pi-change" onClick={() => select(!selecting)}>
            <Search />
            {ui('Choose item')}
          </button>
          <div className="sf-line spread">
            <small className="kicker">{ui(areas[current.kind])}</small>
            <button className="pl-link" onClick={() => goTo(props, current)}>
              {ui('Open linked item')}
              <ArrowUpRight />
            </button>
          </div>
          <h2>{current.title || ui('Untitled')}</h2>
          {current.body && <p className="pi-excerpt">{current.body}</p>}
          <div className="pl-actions">
            <button
              className="sf-btn"
              onClick={() => {
                add(true);
                changeDirection(false);
                pick('');
                explain('');
              }}
            >
              <Link2 />
              {ui('Add dependency')}
            </button>
            <button
              className="sf-btn"
              onClick={() =>
                w.openBrief({
                  ids: [current.id, ...deps.map((r) => r.id), ...entries.map((e) => e.id)],
                  purpose: 'review',
                })
              }
            >
              {ui('Export impact')}
            </button>
            <label className="pi-hours sf-line push">
              {ui('Estimate')} <Estimate {...props} item={current} key={current.id} /> h
            </label>
          </div>
          {unlinked.length > 0 && (
            <div className="pi-detached">
              <h3>{ui('Missing links')}</h3>
              {unlinked.map((l) => (
                <div key={l.subject + l.depends} className="sf-line">
                  <span>
                    {index.byId.get(l.subject)?.title ?? ui('Unavailable')} →{' '}
                    {index.byId.get(l.depends)?.title ?? ui('Unavailable')} · {l.reason}
                  </span>
                  <button
                    className="ic danger push"
                    title={ui('Remove dependency')}
                    onClick={() => remove(l.subject, l.depends)}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="pi-columns">
            <div>
              <h3>
                {ui('Depends on')} · {deps.length}
              </h3>
              {deps.length ? (
                deps.slice(0, show).map((r) => row(r, false))
              ) : (
                <p>{ui('No dependencies yet.')}</p>
              )}
            </div>
            <div>
              <h3>
                {ui('Affected items')} · {entries.length}
              </h3>
              <label className="sf-line">
                <input type="checkbox" checked={deep} onChange={(e) => expand(e.target.checked)} />
                {ui('Include indirect links')}
              </label>
              {entries.length ? (
                entries.slice(0, show).map((e) => row(index.byId.get(e.id)!, true, e.via))
              ) : (
                <p>{ui('No linked work found.')}</p>
              )}
            </div>
          </div>
          {Math.max(entries.length, deps.length) > show && (
            <button className="pl-link" onClick={() => showAll((n) => n + 80)}>
              {ui('Show more')}
            </button>
          )}
          <small>{ui('Trace links before a change. Linked items keep their own text.')}</small>
        </div>
      </div>
      {adding && (
        <Dialog title={ui('Add dependency')} close={() => add(false)}>
          <div className="sf-stack">
            <div className="sf-line">
              <b>{current.title}</b>
              <select
                style={{ maxWidth: '50%' }}
                aria-label={ui('Link direction')}
                value={reverse ? 'reverse' : 'forward'}
                onChange={(e) => {
                  changeDirection(e.target.value === 'reverse');
                  pick('');
                }}
              >
                <option value="forward">{ui('Depends on')}</option>
                <option value="reverse">{ui('Is used by')}</option>
              </select>
            </div>
            <SourceList rows={fit} selected={other} choose={pick} />
            <Field label={ui('Reason')} value={why} update={explain} max={300} />
            <div className="sf-line">
              <b>{index.byId.get(other)?.title}</b>
              <button
                className="sf-btn primary push"
                disabled={!fit.some((r) => r.id === other) || custom.length >= 2000}
                onClick={() => {
                  const subject = reverse ? other : current.id,
                    depends = reverse ? current.id : other;
                  editMeta(w, (d) => ({
                    dependencies: [...d.dependencies, { subject, depends, reason: why.trim() }],
                  }));
                  add(false);
                }}
              >
                <Plus />
                {ui('Save link')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export function Scope(props: IntelligenceProps) {
  const { w, report: r } = props,
    ui = useText();
  const [query, search] = useState(''),
    [filter, choose] = useState('all'),
    [count, more] = useState(100);
  const rows = r.index.rows.filter(
    (s) => r.costs.has(s.id) || ['scene', 'rule', 'asset', 'task', 'character'].includes(s.kind),
  );
  const missing = rows.filter((row) => !r.costs.has(row.id));
  const filtered = rows
    .filter((row) => filter === 'all' || (filter === 'empty' && !r.costs.has(row.id)) || filter === row.kind)
    .filter((row) => row.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (r.costs.get(b.id) ?? 0) - (r.costs.get(a.id) ?? 0));
  const left = rounded(r.budget - r.total);
  return (
    <div className="pi-content sf-scroll">
      <div className="pl-stack">
        <div className="sf-line spread">
          <h2>{ui('Scope and effort')}</h2>
          <button className="pl-link" onClick={() => w.showOverview(true)}>
            <ClipboardList />
            {ui('Project overview')}
          </button>
        </div>
        <div className="pi-budget">
          <div className="sf-line spread">
            <b>
              {rounded(r.total)} h · {ui('Estimated')}
            </b>
            <label className="sf-line pi-hours">
              {ui('Capacity')}
              <Hours
                title={ui('Capacity in hours')}
                value={r.budget}
                max={1000000}
                update={(capacity) => editMeta(w, () => ({ capacity }))}
              />{' '}
              h
            </label>
          </div>
          {r.budget > 0 && (
            <>
              <progress
                aria-label={ui('Estimated hours')}
                value={Math.min(r.total, r.budget)}
                max={r.budget}
                className={left < 0 ? 'over' : ''}
              />
              <div className="sf-line spread">
                <b className={left < 0 ? 'danger' : 'good'}>
                  {Math.abs(left)} h · {ui(left < 0 ? 'Over capacity' : 'Remaining')}
                </b>
                <small>
                  {missing.length} · {ui('Unestimated')}
                </small>
              </div>
            </>
          )}
          <p>
            {ui(
              'Estimates are added once per item. Count work under a scene or its tasks to avoid double counting.',
            )}
          </p>
          {w.plan.scope && (
            <p>
              <b>{ui('Out of scope')}</b> · {w.plan.scope}
            </p>
          )}
        </div>
        {w.plan.intelligence?.estimates
          .filter((e) => !r.index.byId.has(e.subject))
          .map((e) => (
            <div key={e.subject} className="sf-line">
              <span>
                {ui('Unavailable')} · {e.hours} h
              </span>
              <button
                className="pl-link"
                onClick={() =>
                  editMeta(w, (d) => ({ estimates: d.estimates.filter((x) => x.subject !== e.subject) }))
                }
              >
                {ui('Remove estimate')}
              </button>
            </div>
          ))}
        <div className="sf-line pi-filters">
          <label className="sf-search">
            <Search />
            <input
              type="search"
              aria-label={ui('Search estimates')}
              placeholder={ui('Search estimates')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select value={filter} aria-label={ui('Filter estimates')} onChange={(e) => choose(e.target.value)}>
            <option value="all">
              {ui('All types')} · {rows.length}
            </option>
            <option value="empty">
              {ui('Unestimated')} · {missing.length}
            </option>
            {[...new Set(rows.map((r) => r.kind))].map((k) => (
              <option key={k} value={k}>
                {ui(areas[k])}
              </option>
            ))}
          </select>
        </div>
        {filtered.slice(0, count).map((r) => (
          <div key={r.id} className="pi-cost sf-line">
            <button className="pl-item" onClick={() => goTo(props, r)}>
              <span>
                <small>{ui(areas[r.kind])}</small>
                <b>{r.title || ui('Untitled')}</b>
              </span>
            </button>
            <button className="pl-link push" onClick={() => openInsights(w, 'impact', r.id)}>
              {ui('Impact')}
              <ArrowRight />
            </button>
            <div className="sf-line pi-hours">
              <Estimate item={r} {...props} /> h
            </div>
          </div>
        ))}
        {filtered.length > count && (
          <button className="pl-link" onClick={() => more((n) => n + 100)}>
            {ui('Show more')}
          </button>
        )}
        {!filtered.length && <p>{ui('No matching sources')}</p>}
      </div>
    </div>
  );
}
