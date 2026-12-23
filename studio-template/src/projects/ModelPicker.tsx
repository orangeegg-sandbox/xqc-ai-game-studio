import { useEffect, useState } from 'react';
import { usePopoverMenu } from './usePopoverMenu';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Search,
  Settings2,
  Gauge,
  Aperture,
  Cpu,
  Hexagon,
  Orbit,
  Sparkles,
  Image as Picture,
} from 'lucide-react';
import { agentNames } from '../../projects/chat-models.mjs';
import { enabled } from '../../projects/connectors.mjs';
import { useText, type Label } from '../language';
import {
  remoteAgents,
  useProviders,
  type Agent,
  type Remote,
  type Model,
  type Selection,
} from './ProviderState';
import type { Plan } from './api';
import './providers.css';

const icons = { codex: Hexagon, claude: Aperture, agy: Orbit, deepseek: Sparkles, local: Cpu };
export function ProviderIcon({ id }: { id: Agent }) {
  const Icon = icons[id];
  return (
    <span className={'pc-icon pc-' + id}>
      <Icon aria-hidden="true" />
    </span>
  );
}
export const effortNames: Record<string, Label> = {
  default: 'Default',
  none: 'Off',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'Extra high',
  max: 'Max',
  ultra: 'Ultra',
};
export function generationName(
  settings: Selection,
  rows: Model[],
  ui: ReturnType<typeof useText>,
  reported?: string,
) {
  const row = rows.find((r) => r.id === settings.model);
  const actual = rows.find((r) => r.id === reported && r.id !== 'default');
  const oldAlias = rows.find((r) => r.alias === settings.model);
  const isAlias = oldAlias || (row?.rolling && ['opus', 'sonnet', 'haiku', 'fable'].includes(settings.model));
  let name = settings.model === 'default' ? ui('Default') : (row?.name ?? settings.model);
  if (isAlias) name = settings.model + ' · ' + ui('Version not recorded');
  if (reported && reported !== settings.model) name = actual?.name ?? reported;
  return name + ' · ' + ui(effortNames[settings.effort]);
}

export function EffortSelect({
  id,
  disabled,
  compact = false,
}: {
  id: Remote;
  disabled?: boolean;
  compact?: boolean;
}) {
  const ui = useText(),
    p = useProviders();
  const row = p.model(id);
  if (!row || (row.efforts.length === 1 && row.efforts[0] === 'default')) {
    return compact ? null : <span className="pc-muted">{ui('Managed by provider')}</span>;
  }
  const level = p.selection(id).effort;
  return (
    <label className={'pc-effort' + (compact ? ' compact' : '')} title={ui('Reasoning effort')}>
      {compact && <Gauge />}
      <select
        aria-label={ui('Reasoning effort')}
        value={level}
        disabled={disabled || row.efforts.length === 1}
        onChange={(e) => p.select(id, row, e.target.value)}
      >
        {row.efforts.map((l) => (
          <option key={l} value={l}>
            {ui(effortNames[l])}
            {!compact && l === 'default' && row.recommended !== 'default'
              ? ' · ' + ui(effortNames[row.recommended])
              : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ChatModel({
  id,
  disabled,
  plan,
  project,
  isolated,
  onSwitch,
}: {
  id: Agent;
  disabled: boolean;
  plan: Plan;
  project: string;
  isolated: boolean;
  onSwitch: () => void;
}) {
  const ui = useText(),
    p = useProviders(),
    menu = usePopoverMenu(338);
  const [all, browse] = useState(false),
    [query, type] = useState(''),
    [tab, filter] = useState<Remote | 'all'>('all');
  const viewAll = all || !!query;
  const picked = p.model(id),
    settings = p.selection(id);
  const local = id === 'local';
  const label = local
    ? ui('Local planner')
    : picked?.id === 'default'
      ? ui('Default') + (picked.resolved ? ' · ' + picked.name : '')
      : (picked?.name ?? settings.model);
  const level = (key: string) => ui(effortNames[key]);
  const identity = (agent: Agent, row: Model, setting?: string) => {
    if (row.id === 'default') return row.resolved ?? ui('Provider decides');
    if (agent === 'agy' && !row.efforts.includes('default'))
      return row.id + '-' + (setting && row.efforts.includes(setting) ? setting : row.recommended);
    return row.id;
  };
  useEffect(() => {
    if (!menu.open) return;
    for (const agent of ['claude', 'agy'] as const)
      if (
        enabled(plan, agent) &&
        (agent === id ||
          p.prefs.recent.some((r) => r.agent === agent) ||
          (viewAll && (tab === 'all' || tab === agent)))
      )
        void p.discover(project, agent);
  }, [
    menu.open,
    tab,
    viewAll,
    id,
    project,
    p.catalog?.agents.claude.available,
    p.catalog?.agents.agy.available,
  ]);
  useEffect(() => {
    if (menu.open) {
      const pane = menu.panel.ref.current?.querySelector('.pc-options');
      if (pane) pane.scrollTop = 0;
    }
  }, [tab, viewAll, query, menu.open]);
  function choose(agent: Agent, row?: Model, effort?: string) {
    if (disabled || (agent !== 'local' && !enabled(plan, agent))) return;
    if (agent !== id) onSwitch();
    if (agent === 'local') {
      p.edit({ agent });
    } else if (row) p.select(agent, row, effort);
    menu.close();
  }
  const matches = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const groups = remoteAgents
    .filter((a) => tab === 'all' || tab === a)
    .map((agent) => ({
      agent,
      models: p
        .rows(agent)
        .filter((row) =>
          matches([agent, agentNames[agent], row.id === 'default' ? 'default' : row.name, row.id].join(' ')),
        ),
    }))
    .filter((g) => g.models.length || p.fetching.includes(g.agent));
  function option(agent: Remote, row: Model, recent = false, effort?: string) {
    const current = agent === id && row.id === settings.model;
    const exact = identity(agent, row, current ? settings.effort : effort);
    const name = row.id === 'default' ? ui('Default (recommended)') : row.name;
    return (
      <button
        key={agent + row.id}
        type="button"
        className="pc-option"
        data-option=""
        data-agent={agent}
        data-model={row.id}
        disabled={disabled || !enabled(plan, agent) || p.fetching.includes(agent)}
        aria-pressed={current}
        title={agentNames[agent] + ' · ' + exact}
        onClick={() => choose(agent, row, effort)}
      >
        {recent && <ProviderIcon id={agent} />}
        <span className="pc-choice-name">
          <b>
            {name}
            {row.rolling ? ' · ' + ui('Latest') : ''}
          </b>
          {(recent || exact.toLowerCase() !== name.toLowerCase()) && (
            <small>
              {recent ? agentNames[agent] + ' · ' : ''}
              {exact}
            </small>
          )}
        </span>
        {row.images ? <Picture aria-label={ui('Accepts images')} /> : <small>{ui('Text only')}</small>}
        {current && <Check />}
      </button>
    );
  }
  const offline = !isolated && tab === 'all' && matches('local planner offline ' + ui('Local planner'));
  const offlineRow = (
    <button
      type="button"
      data-option=""
      className="pc-option"
      aria-pressed={local}
      data-agent="local"
      onClick={() => choose('local')}
    >
      <ProviderIcon id="local" />
      <span>{ui('Local planner')}</span>
      <small>{ui('Offline')}</small>
      {local && <Check />}
    </button>
  );
  const recent = [
    { agent: id, ...settings },
    ...p.prefs.recent.filter((r) => r.agent !== id || r.model !== settings.model),
  ]
    .filter((r) => (r.agent === 'local' ? !isolated : p.rows(r.agent).some((row) => row.id === r.model)))
    .slice(0, 4);
  return (
    <div className="pc-model-controls">
      <button
        type="button"
        {...menu.trigger}
        onClick={() => {
          type('');
          browse(false);
          filter('all');
          menu.trigger.onClick();
        }}
        className="pc-model"
        aria-label={ui('Chat model')}
        title={
          (local ? ui('Local planner') : agentNames[id]) +
          ' · ' +
          (picked ? identity(id, picked, settings.effort) : label)
        }
        disabled={disabled}
      >
        <ProviderIcon id={id} />
        <span>{label}</span>
        {picked && picked.efforts.length > 1 && <small>{level(settings.effort)}</small>}
        <ChevronDown />
      </button>
      <div {...menu.panel} className="pc-picker ct-picker" role="dialog" aria-label={ui('Choose chat model')}>
        <div className="pc-search sf-line">
          {viewAll ? (
            <button
              type="button"
              aria-label={ui('Back')}
              className="ic"
              onClick={() => {
                browse(false);
                type('');
                filter('all');
              }}
            >
              <ChevronLeft />
            </button>
          ) : (
            <Search />
          )}
          <input
            type="search"
            aria-label={ui('Search models')}
            placeholder={ui('Search models')}
            value={query}
            onChange={(e) => {
              type(e.target.value);
              filter('all');
            }}
          />
          <button
            type="button"
            className="ic"
            aria-label={ui('Providers')}
            title={ui('Providers')}
            onClick={() => {
              menu.close();
              p.show(true);
            }}
          >
            <Settings2 />
          </button>
        </div>
        {!viewAll ? (
          <>
            {id !== 'local' && picked && picked.efforts.length > 1 && (
              <div className="ct-thinking" role="group" aria-label={ui('Reasoning effort')}>
                <div>
                  <span>{ui('Thinking')}</span>
                  <Gauge />
                </div>
                <div>
                  {picked.efforts.map((e) => (
                    <button
                      type="button"
                      key={e}
                      aria-label={level(e)}
                      title={level(e)}
                      aria-pressed={e === settings.effort}
                      data-effort={e}
                      onClick={() => {
                        p.select(id, picked, e);
                        menu.close();
                      }}
                    >
                      {e === 'xhigh' && level(e) === 'Extra high' ? 'xHigh' : level(e)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="pc-options">
              {recent.length > 0 && <div className="pc-option-title">{ui('Recent')}</div>}
              {recent.map((r) =>
                r.agent === 'local' ? (
                  <span key="local">{offlineRow}</span>
                ) : (
                  option(
                    r.agent,
                    p.rows(r.agent).find((row) => row.id === r.model)!,
                    true,
                    r.effort,
                  )
                ),
              )}
            </div>
            <button
              type="button"
              className="ct-all-models"
              onClick={() => {
                browse(true);
                filter('all');
                menu.panel.ref.current?.querySelector('input')?.focus();
              }}
            >
              {ui('All models')}
              <ChevronRight />
            </button>
          </>
        ) : (
          <>
            <div className="pc-filters sf-line" role="group" aria-label={ui('Filter by provider')}>
              <button type="button" aria-pressed={tab === 'all'} onClick={() => filter('all')}>
                {ui('All')}
              </button>
              {remoteAgents.map((key) => (
                <button
                  key={key}
                  type="button"
                  title={agentNames[key]}
                  aria-label={agentNames[key]}
                  aria-pressed={tab === key}
                  onClick={() => filter(key)}
                >
                  <ProviderIcon id={key} />
                </button>
              ))}
            </div>
            <div className="pc-options">
              {groups.map(({ agent, models }) => (
                <section key={agent}>
                  <div className="pc-option-title sf-line">
                    <ProviderIcon id={agent} />
                    {agentNames[agent]}
                    {!enabled(plan, agent) ? (
                      <small className="push">{ui('Disabled in project')}</small>
                    ) : p.fetching.includes(agent) ? (
                      <LoaderCircle className="ct-spin push" />
                    ) : p.catalog && !p.catalog.agents[agent].available ? (
                      <small className="push">{ui('Setup required')}</small>
                    ) : null}
                  </div>
                  {models.map((row) => option(agent, row))}
                  {p.catalogErrors[agent] && (
                    <button
                      type="button"
                      className="chat-link pc-caption"
                      onClick={() => void p.discover(project, agent, true)}
                    >
                      {p.catalogErrors[agent]} · {ui('Retry')}
                    </button>
                  )}
                </section>
              ))}
              {offline && offlineRow}
              {!groups.length && !offline && <small className="pc-caption">{ui('No matching models')}</small>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
