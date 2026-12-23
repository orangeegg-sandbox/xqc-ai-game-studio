import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  Check,
  ChevronDown,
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
export function generationName(settings: Selection, rows: Model[], ui: ReturnType<typeof useText>) {
  const row = rows.find((r) => r.id === settings.model);
  const name = settings.model === 'default' ? ui('Default') : (row?.name ?? settings.model);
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
  onSwitch,
}: {
  id: Remote;
  disabled: boolean;
  plan: Plan;
  onSwitch: () => void;
}) {
  const ui = useText(),
    p = useProviders();
  const anchor = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    search = useRef<HTMLInputElement>(null);
  const menu = useId();
  const [query, type] = useState(''),
    [tab, filter] = useState<Remote | 'all'>(id);
  const [shown, toggle] = useState(false);
  const picked = p.model(id);
  const label = picked?.id === 'default' ? ui('Default') : (picked?.name ?? p.selection(id).model);
  function place() {
    if (!panel.current || !anchor.current) return;
    const box = anchor.current.getBoundingClientRect();
    const width = Math.min(327, window.innerWidth - 20);
    const pane = panel.current;
    pane.style.width = width + 'px';
    const right = anchor.current.closest('.chat-input')?.getBoundingClientRect().right ?? box.right;
    pane.style.left = Math.max(10, Math.min(right - width, window.innerWidth - width - 10)) + 'px';
    pane.style.bottom = Math.max(10, window.innerHeight - box.top + 8) + 'px';
    pane.style.maxHeight = Math.max(160, Math.min(435, box.top - 20)) + 'px';
  }
  useEffect(() => {
    if (!shown) return;
    const anchorButton = anchor.current;
    const watcher = new ResizeObserver(place);
    if (anchorButton) watcher.observe(anchorButton);
    window.addEventListener('resize', place);
    return () => {
      watcher.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [shown]);
  const close = () => {
    panel.current?.hidePopover();
    anchor.current?.focus();
  };
  const choose = (agent: Remote, row: Model) => {
    if (disabled || !enabled(plan, agent)) return;
    if (id !== agent) onSwitch();
    p.select(agent, row);
    close();
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const options = Array.from(
      panel.current?.querySelectorAll<HTMLButtonElement>('.pc-option:not(:disabled)') ?? [],
    );
    if (!options.length) return;
    const active = options.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Enter' && document.activeElement === search.current) {
      e.preventDefault();
      options[0].click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' && active === 0) search.current?.focus();
    else
      options[
        e.key === 'ArrowDown' ? (active + 1) % options.length : active < 0 ? options.length - 1 : active - 1
      ].focus();
  };
  const groups = remoteAgents
    .filter((k) => tab === 'all' || tab === k)
    .map((k) => ({
      agent: k,
      models: p
        .rows(k)
        .filter((row) =>
          [row.id, row.name, agentNames[k], k].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
        ),
    }))
    .filter((g) => g.models.length);
  return (
    <div className="pc-model-controls">
      <button
        type="button"
        ref={anchor}
        className="pc-model"
        aria-label={ui('Chat model')}
        title={agentNames[id] + ' · ' + label}
        disabled={disabled}
        popoverTarget={menu}
        aria-expanded={shown}
        onClick={() => {
          type('');
          filter(id);
          place();
        }}
      >
        <ProviderIcon id={id} />
        <span>{label}</span>
        <ChevronDown />
      </button>
      <EffortSelect id={id} compact disabled={disabled} />
      <div
        ref={panel}
        id={menu}
        popover="auto"
        className="pc-picker"
        role="dialog"
        aria-label={ui('Choose chat model')}
        onKeyDown={key}
        onToggle={(e) => {
          const visible = e.currentTarget.matches(':popover-open');
          toggle(visible);
          if (visible) {
            place();
            search.current?.focus();
            panel.current
              ?.querySelector('.pc-option[aria-pressed=true]')
              ?.scrollIntoView({ block: 'nearest' });
          }
        }}
      >
        <div className="pc-search sf-line">
          <Search />
          <input
            ref={search}
            type="search"
            aria-label={ui('Search models')}
            placeholder={ui('Search models')}
            value={query}
            onChange={(e) => {
              type(e.target.value);
              if (e.target.value) filter('all');
            }}
          />
          <button
            type="button"
            className="ic"
            aria-label={ui('Providers')}
            title={ui('Providers')}
            onClick={() => {
              close();
              p.show(true);
            }}
          >
            <Settings2 />
          </button>
        </div>
        <div className="pc-filters sf-line" role="group" aria-label={ui('Filter by provider')}>
          <button aria-pressed={tab === 'all'} onClick={() => filter('all')}>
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
                ) : p.catalog && !p.catalog.agents[agent].available ? (
                  <small className="push">{ui('Setup required')}</small>
                ) : null}
              </div>
              {models.map((row) => {
                const checked = agent === id && p.selection(id).model === row.id;
                return (
                  <button
                    type="button"
                    key={row.id}
                    className="pc-option"
                    disabled={disabled || !enabled(plan, agent)}
                    title={row.id}
                    aria-pressed={checked}
                    onClick={() => choose(agent, row)}
                  >
                    <span>{row.id === 'default' ? ui('Default (recommended)') : row.name}</span>
                    {row.images ? (
                      <Picture aria-label={ui('Accepts images')} />
                    ) : (
                      <small>{ui('Text only')}</small>
                    )}
                    {checked && <Check />}
                  </button>
                );
              })}
              {agent === 'agy' && p.rows('agy').length === 1 && (
                <small className="pc-caption">{ui('Connect AGY to load your models.')}</small>
              )}
            </section>
          ))}
          {!groups.length && <small className="pc-caption">{ui('No matching models')}</small>}
        </div>
      </div>
    </div>
  );
}
