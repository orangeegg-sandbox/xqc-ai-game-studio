import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, ChevronUp, Gauge, RefreshCw } from 'lucide-react';
import { agentNames } from '../../projects/chat-models.mjs';
import { enabled } from '../../projects/connectors.mjs';
import { useLanguage, useText } from '../language';
import { api, projectPath, type Plan } from './api';
import { remoteAgents, useProviders, type Agent, type Remote } from './ProviderState';
import { ProviderIcon } from './ModelPicker';
import { usePopoverMenu } from './usePopoverMenu';
import './chat-usage.css';

type Limit = {
  minutes: number | null;
  remaining: number | null;
  count?: number;
  resetsAt: number | null;
  group: string;
};
type Report = {
  status: 'ready' | 'unavailable';
  checkedAt: number;
  limited: boolean;
  windows: Limit[];
  balances: { unit: string; amount: string }[];
};
type Props = {
  agent: Agent;
  plan: Plan;
  project: string;
  disabled: boolean;
  isolated: boolean;
  active?: Agent;
  onSwitch: () => void;
};

const expired = (row: Limit, now: number) => !!row.resetsAt && row.resetsAt <= now;
function quantity(row: Limit) {
  if (row.remaining === null) return String(row.count ?? '—');
  if (row.remaining > 0 && row.remaining < 0.1) return '<0.1%';
  return Number(row.remaining.toFixed(1)) + '%';
}
function windowLabel(minutes: number | null, zh: boolean, compact = false) {
  if (minutes === 300) return zh ? '5 小時' : compact ? '5h' : '5 hours';
  if (minutes === 10080) return zh ? '每週' : compact ? 'Week' : 'Weekly';
  if (!minutes) return zh ? '配額' : 'Quota';
  if (minutes % 1440 === 0) return minutes / 1440 + (zh ? ' 天' : 'd');
  if (minutes % 60 === 0) return minutes / 60 + (zh ? ' 小時' : 'h');
  return minutes + (zh ? ' 分鐘' : 'm');
}
function resetLabel(at: number, now: number, zh: boolean) {
  const minutes = Math.max(1, Math.ceil((at - now) / 60000));
  const d = Math.floor(minutes / 1440),
    h = Math.floor(minutes / 60) % 24,
    m = minutes % 60;
  const delay = d
    ? d + (zh ? ' 天 ' : 'd ') + h + (zh ? ' 小時' : 'h')
    : h
      ? h + (zh ? ' 小時 ' : 'h ') + m + (zh ? ' 分' : 'm')
      : m + (zh ? ' 分' : 'm');
  const wall = new Date(at).toLocaleString(zh ? 'zh-Hant' : 'en', {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  return (zh ? delay + '後重設' : 'Resets in ' + delay) + ' · ' + wall;
}
function tone(row: Limit) {
  const value = row.remaining ?? row.count;
  return value === 0 ? 'empty' : row.remaining !== null && row.remaining <= 15 ? 'low' : 'ok';
}

const compact = (rows: Limit[]) =>
  rows.sort((a, b) => (a.minutes ?? Infinity) - (b.minutes ?? Infinity)).slice(0, 2);

// The smaller of a shared and a matching model limit is the one that can
// interrupt this model first. Keep every provider-reported row in the panel.
function relevant(rows: Limit[], model: string) {
  const slug = model.toLowerCase().replace(/[^a-z0-9]/g, '');
  const candidates = rows.filter(
    (r) =>
      !r.group ||
      r.group.split(' / ').some((part) => {
        const name = part.toLowerCase().replace(/[^a-z0-9]/g, '');
        return !!name && slug.includes(name);
      }),
  );
  const result = new Map<number | null, Limit>();
  for (const row of candidates) {
    const other = result.get(row.minutes);
    if (!other || (row.remaining ?? Infinity) < (other.remaining ?? Infinity)) result.set(row.minutes, row);
  }
  return compact([...result.values()]);
}
function Summary({ report, model, now }: { report: Report; model: string; now: number }) {
  const { ui, language } = useLanguage();
  const zh = language === 'zh-Hant';
  if (report.limited) return <b data-level="empty">{ui('Usage restricted')}</b>;
  const rows = relevant(report.windows, model);
  const values = (limits: Limit[]) =>
    limits.map((r, i) => (
      <span className="qu-value" key={i} data-level={expired(r, now) ? 'pending' : tone(r)}>
        {windowLabel(r.minutes, zh, true)} <b>{expired(r, now) ? '—' : quantity(r)}</b>
      </span>
    ));
  if (rows.length) return <>{values(rows)}</>;
  const groups = [...new Set(report.windows.map((r) => r.group))];
  if (groups.length && groups.length <= 2)
    return (
      <span className="qu-families">
        {groups.map((group) => (
          <span key={group}>
            <span>{group}</span>
            {values(compact(report.windows.filter((r) => r.group === group)))}
          </span>
        ))}
      </span>
    );
  const balance = report.balances[0];
  if (balance)
    return (
      <b>
        {balance.amount} {balance.unit === 'credits' ? ui('credits') : balance.unit}
      </b>
    );
  return <span>{report.windows.length ? ui('Model limits') : ui('Unavailable')}</span>;
}

function Details({ report, now }: { report: Report; now: number }) {
  const { ui, language } = useLanguage();
  const zh = language === 'zh-Hant';
  return (
    <>
      {report.limited && <strong className="danger">{ui('Usage restricted')}</strong>}
      {report.windows.map((r, i) => {
        const past = expired(r, now);
        const label = [windowLabel(r.minutes, zh), r.group].filter(Boolean).join(' · ');
        return (
          <div key={i} className="qu-row" data-level={past ? 'pending' : tone(r)}>
            <div>
              <b>{label}</b>
              <strong>{past ? '—' : quantity(r)}</strong>
            </div>
            {!past && r.remaining !== null && (
              <div
                className="qu-track"
                role="meter"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={r.remaining}
                aria-valuetext={quantity(r)}
              >
                <div style={{ width: r.remaining + '%' }} />
              </div>
            )}
            {r.resetsAt && (
              <small>{past ? ui('Waiting for a fresh reading') : resetLabel(r.resetsAt, now, zh)}</small>
            )}
          </div>
        );
      })}
      {report.balances.map((b) => (
        <div key={b.unit} className="qu-row">
          <div>
            <b>{b.unit === 'credits' ? ui('Extra credits') : ui('Available balance')}</b>
            <strong>
              {b.amount} {b.unit === 'credits' ? ui('credits') : b.unit}
            </strong>
          </div>
        </div>
      ))}
    </>
  );
}

export function ChatUsage({ agent, plan, project, active, disabled, isolated, onSwitch }: Props) {
  const ui = useText();
  const providers = useProviders();
  const menu = usePopoverMenu(346, 'left', 620);
  const description = useId();
  const [compare, setCompare] = useState(false);
  const [reports, setReports] = useState<Partial<Record<Remote, Report>>>({});
  const [checking, setChecking] = useState<Remote[]>([]);
  const pending = useRef(new Set<Remote>());
  const [now, tick] = useState(Date.now);
  const [awake, setAwake] = useState(!document.hidden);
  const allowed = remoteAgents.filter((id) => enabled(plan, id) && providers.catalog?.agents[id].available);
  const allowedKey = allowed.join('/');
  const visible = agent !== 'local' && allowed.includes(agent);
  const report = visible ? reports[agent] : undefined;
  const model = (id: Remote) => {
    const row = providers.model(id);
    return [providers.selection(id).model, row?.name, row?.resolved].filter(Boolean).join(' ');
  };
  const fetchReport = useCallback(
    async (id: Remote, refresh = false) => {
      if (pending.current.has(id)) return;
      pending.current.add(id);
      setChecking([...pending.current]);
      let data: Report;
      try {
        data = await api<Report>(projectPath(project) + '/agent/usage/' + id, { refresh });
      } catch {
        data = { status: 'unavailable', checkedAt: Date.now(), windows: [], balances: [], limited: false };
      }
      setReports((previous) => ({ ...previous, [id]: data }));
      pending.current.delete(id);
      setChecking([...pending.current]);
      tick(Date.now());
    },
    [project],
  );
  useEffect(() => {
    if (!menu.open) {
      setCompare(false);
      return;
    }
    const panel = menu.panel.ref.current;
    if (!panel) return;
    if (!compare) panel.scrollTop = 0;
    const target = compare ? panel.querySelector<HTMLButtonElement>('[data-option]:not(:disabled)') : panel;
    target?.focus({ preventScroll: true });
  }, [menu.open, compare]);
  useEffect(() => {
    const update = () => {
      setAwake(!document.hidden);
      if (!document.hidden) tick(Date.now());
    };
    const timer = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  useEffect(() => {
    if (!awake) return;
    for (const id of allowed) {
      if (id !== agent && !(menu.open && compare)) continue;
      const entry = reports[id];
      // Setting or replacing a DeepSeek key must not contact the API.
      if (id === 'deepseek' && !entry && !menu.open) continue;
      if (
        !entry ||
        now - entry.checkedAt >= 300000 ||
        entry.windows.some((r) => r.resetsAt && r.resetsAt > entry.checkedAt && expired(r, now))
      )
        void fetchReport(id);
    }
  }, [agent, allowedKey, now, awake, menu.open, compare, fetchReport]);
  const prior = useRef<Agent | undefined>(undefined);
  useEffect(() => {
    if (active) prior.current = active;
    if (
      active ||
      prior.current !== agent ||
      !visible ||
      !awake ||
      checking.includes(agent) ||
      (agent === 'deepseek' && !report)
    )
      return;
    const timer = setTimeout(() => {
      prior.current = undefined;
      void fetchReport(agent, true);
    }, 2000);
    return () => clearTimeout(timer);
  }, [active, agent, visible, awake, checking, fetchReport]);
  function refresh() {
    for (const id of allowed) if (id === agent || compare) void fetchReport(id, true);
  }
  function switchTo(id: Agent) {
    if (disabled || id === agent) return;
    if (id === 'local') {
      if (isolated) return;
      providers.edit({ agent: id });
    } else {
      if (!allowed.includes(id)) return;
      // Keep the saved version and effort even if discovery is still running.
      const row = providers.model(id);
      if (row) providers.select(id, row);
      else providers.edit({ agent: id });
    }
    onSwitch();
    menu.close();
  }
  const name = (id: Agent) => (id === 'local' ? ui('Local planner') : agentNames[id]);
  function status(id: Agent) {
    if (id === 'local') return ui('No account usage');
    if (!enabled(plan, id)) return ui('Disabled in project');
    if (id === 'deepseek' && allowed.includes(id) && !reports[id] && !checking.includes(id))
      return ui('Check balance');
    if (!providers.catalog && providers.problem) return ui('Unavailable');
    if (!providers.catalog || (allowed.includes(id) && !reports[id])) return ui('Checking usage…');
    if (!allowed.includes(id)) return ui('Setup required');
    if (reports[id]?.status !== 'ready') return ui('Unavailable');
    return <Summary report={reports[id]!} model={model(id)} now={now} />;
  }
  const others: Agent[] = [...allowed, ...(isolated ? [] : ['local' as const])].filter((id) => id !== agent);
  return (
    <div className="qu-wrap">
      <button
        type="button"
        className="qu-summary"
        aria-label={ui('Usage remaining')}
        aria-describedby={description}
        aria-haspopup="dialog"
        {...menu.trigger}
      >
        <Gauge />
        <span>{report?.status === 'ready' ? ui('Remaining') : ui('Usage')}</span>
        <span className="qu-numbers" role="status" id={description}>
          {status(agent)}
        </span>
        <ChevronUp />
      </button>
      <div {...menu.panel} role="dialog" tabIndex={-1} className="qu-panel" aria-label={ui('Provider usage')}>
        <header>
          <ProviderIcon id={agent} />
          <b>{name(agent)}</b>
          <button
            type="button"
            className="ic push"
            aria-label={ui('Refresh usage')}
            title={ui('Refresh usage')}
            disabled={!!checking.length || (!visible && !compare)}
            onClick={refresh}
          >
            <RefreshCw className={checking.length ? 'ct-spin' : ''} />
          </button>
        </header>
        <div className="qu-body">
          {report?.status === 'ready' ? (
            <>
              <div className="qu-sub">{ui('Usage remaining')}</div>
              <Details report={report} now={now} />
            </>
          ) : (
            <p>
              {status(agent)}
              {visible &&
                report?.status === 'unavailable' &&
                ' · ' + ui('Check your provider sign-in or try again later.')}
            </p>
          )}
          {report && (
            <small>
              {ui('Last checked')} ·{' '}
              {new Date(report.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </small>
          )}
        </div>
        {!!others.length &&
          (!compare ? (
            <button className="qu-compare" type="button" onClick={() => setCompare(true)}>
              {ui('Compare providers')}
              <ArrowRight />
            </button>
          ) : (
            <div className="qu-choices">
              <div className="qu-sub">{ui('Switch provider')}</div>
              {others.map((id) => (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  onClick={() => switchTo(id)}
                  aria-label={ui('Switch provider') + ' · ' + name(id)}
                  aria-describedby={description + '-' + id}
                  data-option=""
                >
                  <ProviderIcon id={id} />
                  <span className="qu-choice">
                    <b>
                      {name(id)}
                      {id !== 'local' && providers.selection(id).model !== 'default' && (
                        <small> · {providers.model(id)?.name ?? providers.selection(id).model}</small>
                      )}
                    </b>
                    <span className="qu-numbers" id={description + '-' + id}>
                      {status(id)}
                    </span>
                  </span>
                  <ArrowRight />
                </button>
              ))}
            </div>
          ))}
      </div>
    </div>
  );
}
