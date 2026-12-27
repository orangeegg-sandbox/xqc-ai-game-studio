import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Box,
  Check,
  CircleHelp,
  Image as ImageIcon,
  KeyRound,
  Palette,
  RefreshCw,
  Search,
  Settings2,
  Video,
} from 'lucide-react';
import { useText, type Label } from '../language';
import { agentNames, agents } from '../../projects/chat-models.mjs';
import { enabled, permit } from '../../projects/connectors.mjs';
import { isGuest, message } from './api';
import { useProviders, type Agent, type Remote, type ImageProvider, imageChoice } from './ProviderState';
import { ProviderIcon, EffortSelect } from './ModelPicker';
import type { Workspace } from './workspace';
import { Dialog } from './ui';

export type Tool = keyof typeof toolNames;
export const toolNames = {
  codex: 'Codex',
  claude: 'Claude Code',
  agy: 'AGY',
  deepseek: 'DeepSeek',
  gemini: 'Gemini API',
  blender: 'Blender',
  meshy: 'Meshy CLI',
  aseprite: 'Aseprite',
};
type CatalogTool = Tool | 'codexImage' | 'agyImage';
export function ToolSwitch({
  w,
  id,
  channel = 'all',
  name,
}: {
  w: Workspace;
  id: Tool;
  channel?: 'chat' | 'image' | 'all';
  name?: string;
}) {
  const chat = enabled(w.plan, id),
    image = enabled(w.plan, id, 'image');
  const active = channel === 'all' ? chat && image : channel === 'image' ? image : chat;
  const p = useProviders();
  const ui = useText();
  return (
    <input
      className="pc-switch"
      type="checkbox"
      aria-label={name ?? toolNames[id]}
      disabled={isGuest || w.agentBusy || !!p.connecting}
      title={isGuest ? ui('Host') : undefined}
      checked={active}
      ref={(el) => {
        if (el) el.indeterminate = channel === 'all' && chat !== image;
      }}
      onChange={(e) => {
        const next = e.target.checked;
        w.edit((plan) => permit(plan, id, channel, next));
      }}
    />
  );
}

const toolNotes: Record<CatalogTool, Label> = {
  codex: 'Chat and image analysis with Codex',
  codexImage: 'Generate images using Codex',
  agyImage: 'Interactive image handoff with AGY',
  claude: 'Chat and image analysis with Claude Code',
  agy: 'Text chat through Antigravity CLI',
  deepseek: 'API chat · Flash accepts images, Pro uses text',
  gemini: 'Image generation with the configured Gemini model',
  blender: 'Local modelling and FBX export',
  meshy: 'Image and 3D generation in Asset batch',
  aseprite: 'Layered sprites and animation editing',
};
const groups = {
  All: ['codex', 'claude', 'agy', 'deepseek', 'codexImage', 'agyImage', 'gemini', 'blender', 'meshy', 'aseprite'],
  Chat: ['codex', 'claude', 'agy', 'deepseek'],
  Image: ['codexImage', 'agyImage', 'gemini', 'meshy', 'aseprite'],
  '3D': ['blender','meshy'],
  Audio: [],
} as const;
const tabNames = Object.keys(groups) as (keyof typeof groups)[];
const imageNames = { codex: 'Codex Image', gemini: 'Gemini API', agy: 'Antigravity Image' };

function DeepSeekKey() {
  const ui = useText(),
    p = useProviders(),
    key = useRef<HTMLInputElement>(null);
  const [pending, wait] = useState(false),
    [error, fail] = useState('');
  useEffect(() => {
    key.current?.scrollIntoView({ block: 'center' });
  }, []);
  async function send(remove: boolean) {
    const value = remove ? null : key.current?.value.trim();
    if (value === undefined || value === '') return;
    wait(true);
    fail('');
    if (key.current) key.current.value = '';
    try {
      await p.configureKey(value);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="pc-key">
      <div className="sf-line">
        <KeyRound />
        <b>DeepSeek API</b>
        {p.catalog?.keySource && (
          <small className="pc-ready">
            <Check />
            {p.catalog.keySource === 'host' ? ui('Configured on host') : ui('Key set for this session')}
          </small>
        )}
      </div>
      <form
        className="sf-line"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void send(false);
        }}
      >
        <input
          type="password"
          ref={key}
          autoComplete="new-password"
          spellCheck={false}
          aria-label={ui('DeepSeek API key')}
          placeholder={ui('DeepSeek API key')}
          required
          maxLength={256}
        />
        <button className="sf-btn" disabled={pending || !!p.connecting}>
          {ui('Use key')}
        </button>
        {p.catalog?.keySource === 'session' && (
          <button
            type="button"
            className="sf-btn"
            disabled={pending || !!p.connecting}
            onClick={() => void send(true)}
          >
            {ui('Forget key')}
          </button>
        )}
      </form>
      <small>
        {ui('This tab only. For a persistent setup, set STUDIO_DEEPSEEK_API_KEY on the Studio host.')}
      </small>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Providers({ w, back }: { w?: Workspace; back: () => void }) {
  const p = useProviders(),
    ui = useText();
  const [tab, filter] = useState<keyof typeof groups>('All'),
    [query, search] = useState('');
  const [keyOpen, configure] = useState(p.prefs.agent === 'deepseek' && !p.catalog?.keySource);
  const id = p.prefs.agent,
    selected = p.model(id);
  const [connectError, warn] = useState('');
  const busy = !!w?.agentBusy || !!p.connecting;
  async function toggle(agent: Remote, shouldConnect: boolean) {
    if (!w || busy) return;
    warn('');
    if (shouldConnect && agent === 'claude') void p.discover(w.id, agent);
    try {
      await p.connect(w.editor, agent, shouldConnect);
      if (shouldConnect && agent === 'agy') await p.refresh();
    } catch (e) {
      warn(message(e));
    }
  }
  useEffect(() => {
    if ((id === 'claude' || id === 'agy') && enabled(w?.plan, id)) void p.discover(w?.id, id);
  }, [
    w?.id,
    id,
    p.catalog?.agents.claude.available,
    p.catalog?.agents.agy.available,
    w?.plan.disabledTools?.join('/'),
  ]);
  const auto = imageChoice('auto', p.catalog?.tools, w?.plan);
  const title = (k: CatalogTool) =>
    k === 'codexImage'
      ? 'Codex Image'
      : k === 'agyImage'
        ? 'Antigravity Image'
        : k === 'agy'
          ? 'Antigravity (AGY)'
          : toolNames[k];
  const choices = (groups[tab] as readonly CatalogTool[]).filter((k) =>
    [k, title(k), k === 'agyImage' ? 'AGY Gemini Nano Banana' : '', ui(toolNotes[k])]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const audio =
    (tab === 'Audio' || tab === 'All') &&
    ('Sounds Lab ' + ui('Local audio')).toLowerCase().includes(query.trim().toLowerCase());
  const close = () => p.show(false);
  const supported = (k: Tool) =>
    k === 'gemini' || k === 'blender' || k === 'aseprite' || k === 'meshy'
      ? p.catalog?.tools[k]
      : p.catalog?.agents[k].available;
  return (
    <Dialog title={ui('Providers')} wide close={close}>
      <div className="pc-body">
        <div className="sf-line spread">
          <h3>{ui('Defaults')}</h3>
          <small>{ui('Saved in this browser')}</small>
        </div>
        <div className="pc-defaults">
          <label className="sf-field">
            <span>{ui('Chat provider')}</span>
            <select
              aria-label={ui('Chat provider')}
              value={id}
              disabled={busy}
              onChange={(e) => {
                const agent = e.target.value as Agent;
                p.edit({ agent });
                if (agent === 'deepseek' && !p.catalog?.keySource) {
                  configure(true);
                  filter('All');
                  search('');
                }
              }}
            >
              {agents.options.map((a) => (
                <option value={a} key={a}>
                  {a === 'local' ? ui('Local planner') : agentNames[a]}
                </option>
              ))}
            </select>
          </label>
          {id !== 'local' ? (
            <>
              <label className="sf-field">
                <span>{ui('Chat model')}</span>
                <select
                  aria-label={ui('Chat model')}
                  disabled={busy || p.fetching.includes(id)}
                  value={p.selection(id).model}
                  onChange={(e) =>
                    p.select(
                      id,
                      p.rows(id).find((row) => row.id === e.target.value)!,
                    )
                  }
                >
                  {!selected && (
                    <option disabled value={p.selection(id).model}>
                      {ui('Unavailable')} · {p.selection(id).model}
                    </option>
                  )}
                  {p.rows(id).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.id === 'default'
                        ? ui('Default') + (row.resolved ? ' · ' + row.name : '')
                        : row.name + (row.rolling ? ' · ' + ui('Latest') : '') + ' · ' + row.id}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sf-field">
                <span>{ui('Reasoning effort')}</span>
                <EffortSelect id={id} disabled={busy} />
              </div>
            </>
          ) : (
            <span className="pc-offline">{ui('Local planner runs offline without a model.')}</span>
          )}
        </div>
        {id !== 'local' && p.catalogErrors[id] && <small className="problem">{p.catalogErrors[id]}</small>}
        {w && id !== 'local' && !enabled(w.plan, id) && (
          <small className="problem">
            {ui('Disabled in project')} · {agentNames[id]}
          </small>
        )}
        <div className="pc-assets">
          <label>
            <ImageIcon />
            {ui('Image')}
            <select
              aria-label={ui('Default image provider')}
              value={p.prefs.image}
              onChange={(e) => p.edit({ image: e.target.value as typeof p.prefs.image })}
            >
              <option value="auto">
                {ui('Automatic')} · {auto === 'manual' ? ui('Manual') : imageNames[auto]}
              </option>
              <option value="manual">{ui('Manual import')}</option>
              {(Object.keys(imageNames) as Exclude<ImageProvider, 'manual'>[]).map((k) => (
                <option value={k} key={k}>
                  {imageNames[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <Box />
            {ui('3D model')}
            <select
              aria-label={ui('Default 3D provider')}
              value={p.prefs.model3d}
              onChange={(e) => p.edit({ model3d: e.target.value as 'manual' | 'blender' })}
            >
              <option value="blender">Blender</option>
              <option value="manual">{ui('Manual import')}</option>
            </select>
          </label>
          <label>
            <AudioLines />
            {ui('Audio')}
            <select
              aria-label={ui('Default audio provider')}
              value={p.prefs.audio}
              onChange={(e) => p.edit({ audio: e.target.value as 'manual' | 'local' })}
            >
              <option value="local">{ui('Sounds Lab')}</option>
              <option value="manual">{ui('Manual import')}</option>
            </select>
          </label>
          <div>
            <Video />
            {ui('Video')}
            <small>{ui('No video adapter')}</small>
          </div>
        </div>
        <div className="sf-line spread pc-sub">
          <h3>{w ? ui('Providers for this project') : ui('Available providers')}</h3>
          <button
            className="chat-link sf-line"
            disabled={p.loading}
            onClick={() => {
              void p.refresh().then(() => {
                if ((id === 'agy' || id === 'claude') && enabled(w?.plan, id))
                  void p.discover(w?.id, id, true);
              });
            }}
          >
            <RefreshCw />
            {ui('Refresh')}
          </button>
        </div>
        <div className="pc-filter-bar">
          <label className="sf-line pc-search">
            <Search />
            <input
              type="search"
              aria-label={ui('Search providers')}
              placeholder={ui('Search providers')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div role="group" aria-label={ui('Provider categories')} className="sf-line pc-filters">
            {tabNames.map((n) => (
              <button type="button" key={n} aria-pressed={tab === n} onClick={() => filter(n)}>
                {n === '3D' ? n : ui(n)}
              </button>
            ))}
          </div>
        </div>
        {(p.problem || connectError) && (
          <p role="alert" className="problem">
            {connectError || p.problem}
          </p>
        )}
        <div className="pc-tools">
          {choices.map((k) => {
            const target: Tool = k === 'codexImage' ? 'codex' : k === 'agyImage' ? 'agy' : k;
            const image = k === 'codexImage' || k === 'agyImage';
            const remote = !image && ['codex', 'claude', 'agy', 'deepseek'].includes(k);
            const ready = image ? !!p.catalog?.tools[target as 'codex' | 'agy'] : !!supported(target);
            const current = !!w && remote && p.connection(w.id, target as Remote) && enabled(w.plan, target);
            const tool =
              image || k === 'gemini' ? (
                <ImageIcon />
              ) : k === 'blender' || k === 'meshy' ? (
                <Box />
              ) : k === 'aseprite' ? (
                <Palette />
              ) : (
                <ProviderIcon id={k as Remote} />
              );
            return (
              <div className="pc-entry" key={k}>
                <div className="pc-tool">
                  {tool}
                  <div>
                    <b>{title(k)}</b>
                    <small>
                      {ui(toolNotes[k])}
                      {k === 'gemini' && p.catalog?.tools.gemini ? ' · ' + p.catalog.tools.gemini : ''}
                    </small>
                  </div>
                  {!isGuest && k === 'deepseek' && (
                    <button
                      className="ic"
                      title={ui('DeepSeek API key')}
                      aria-label={ui('Configure DeepSeek')}
                      aria-expanded={keyOpen}
                      onClick={() => configure(!keyOpen)}
                    >
                      <KeyRound />
                    </button>
                  )}
                  {k === 'gemini' && (
                    <span className="pc-help" tabIndex={0} aria-label={ui('Gemini setup')}>
                      <CircleHelp />
                      <span role="tooltip">
                        {ui(
                          'Set STUDIO_GEMINI_API_KEY and optionally STUDIO_GEMINI_IMAGE_MODEL on the Studio host.',
                        )}
                      </span>
                    </span>
                  )}
                  <small
                    className={ready ? 'pc-ready' : ''}
                    title={current && w ? p.connection(w.id, target as Remote)?.version : undefined}
                  >
                    {!p.catalog
                      ? '…'
                      : current
                        ? ui('Verified')
                        : ready
                          ? k === 'deepseek' || k === 'gemini'
                            ? ui('Configured')
                            : ui('Installed')
                          : k === 'deepseek' || k === 'gemini'
                            ? ui('Needs key')
                            : ui('Not installed')}
                  </small>
                  {w && ready && remote && (
                    <button
                      type="button"
                      className="sf-btn pc-connect"
                      aria-label={ui(current ? 'Disconnect' : 'Check setup') + ' · ' + title(k)}
                      disabled={busy || !enabled(w.plan, target)}
                      onClick={() => void toggle(target as Remote, !current)}
                    >
                      {p.connecting === target ? ui('Working') : ui(current ? 'Disconnect' : 'Check setup')}
                    </button>
                  )}
                  {w && (
                    <ToolSwitch
                      id={target}
                      w={w}
                      channel={image ? 'image' : 'chat'}
                      name={image ? title(k) : toolNames[target]}
                    />
                  )}
                </div>
                {!isGuest && k === 'deepseek' && keyOpen && <DeepSeekKey />}
              </div>
            );
          })}
          {audio && (
            <div className="pc-entry">
              <div className="pc-tool">
                <AudioLines />
                <div>
                  <b>{ui('Sounds Lab')}</b>
                  <small>{ui('Local audio')}</small>
                </div>
                <small className="pc-ready">{ui('Built in')}</small>
              </div>
            </div>
          )}
          {!choices.length && !audio && <small className="pc-caption">{ui('No matching providers')}</small>}
        </div>
        {!p.saved && (
          <p role="alert" className="problem">
            {ui('Provider preferences will reset when you close this page.')}
          </p>
        )}
        <div className="sf-line pc-footer">
          <button className="chat-link sf-line" onClick={back}>
            <Settings2 />
            {ui('Studio settings')}
          </button>
          <button className="sf-btn primary push" onClick={close}>
            {ui('Done')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
