import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { z } from 'zod';
import {
  agents,
  builtInModels,
  choice,
  chatDefault,
  findModel,
  forModel,
} from '../../projects/chat-models.mjs';
import { api, isGuest, message, projectPath, type Plan } from './api';
import { useSharing } from './Sharing';
import { enabled } from '../../projects/connectors.mjs';
import type { Workspace } from './workspace';

export type Capability = { agent: Remote; version: string; name: string; images: boolean; transport: string };
export type Agent = z.infer<typeof agents>;
export type Remote = Exclude<Agent, 'local'>;
export type Model = {
  id: string;
  name: string;
  images: boolean;
  efforts: string[];
  recommended: string;
  alias?: string;
  resolved?: string;
  rolling?: boolean;
};
export type Selection = z.infer<typeof choice>;
export const remoteAgents = agents.options.filter((id): id is Remote => id !== 'local');
const preferences = z.strictObject({
  agent: agents,
  models: z.partialRecord(agents, choice),
  recent: z
    .array(choice.extend({ agent: agents }))
    .max(5)
    .default([]),
  image: z.enum(['auto', 'manual', 'codex', 'gemini', 'agy']),
  model3d: z.enum(['manual', 'blender']),
  audio: z.enum(['manual', 'local']),
});
type Preferences = z.infer<typeof preferences>;
export type ImageProvider = Exclude<Preferences['image'], 'auto'>;
export type Catalog = {
  agents: Record<Remote, { available: boolean; models: Model[] }>;
  tools: { codex: boolean; gemini: string | null; agy: boolean; blender: boolean; aseprite: boolean; meshy?: boolean };
  keySource: 'session' | 'host' | null;
};
const storage = 'studio:providers:v1';
const defaults: Preferences = {
  agent: 'codex',
  models: {},
  recent: [],
  image: 'auto',
  model3d: 'blender',
  audio: 'local',
};
function load() {
  try {
    return preferences.parse(JSON.parse(localStorage.getItem(storage) ?? 'null'));
  } catch {
    return defaults;
  }
}

function useProviderState() {
  const { room } = useSharing();
  const localOnly = isGuest && !room?.guestAI;
  const [prefs, set] = useState<Preferences>(load);
  const [saved, persisted] = useState(true);
  const [catalog, install] = useState<Catalog>();
  const [keyRevision, changedKey] = useState(0);
  const [problem, fail] = useState('');
  const [loading, wait] = useState(false);
  const [open, show] = useState(false);
  const [sessions, connected] = useState<Partial<Record<Remote, Capability & { project: string }>>>({});
  const pending = useRef(new Set<Remote>());
  const [fetching, setFetching] = useState<Remote[]>([]);
  const [catalogErrors, issue] = useState<Partial<Record<Remote, string>>>({});
  const [connecting, attempt] = useState<Remote>();
  const change = useRef(0);
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++latest.current;
    wait(true);
    try {
      const next = await api<Catalog>('providers');
      if (request === latest.current) {
        install(next);
        fail('');
      }
    } catch (e) {
      if (request === latest.current) fail(message(e));
    } finally {
      if (request === latest.current) wait(false);
    }
  }, []);
  useEffect(() => {
    if (isGuest) {
      change.current++;
      connected({});
      install(undefined);
      if (localOnly) {
        show(false);
        // Keep the draft on Local planner until the guest explicitly chooses
        // a provider, even if the host later grants access again.
        set((old) => ({ ...old, agent: 'local' }));
      }
    }
    void refresh();
    return () => {
      latest.current++;
    };
  }, [refresh, localOnly]);

  function edit(changes: Partial<Preferences>) {
    const next = preferences.parse({ ...prefs, ...changes });
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      persisted(true);
    } catch {
      persisted(false);
    }
  }
  function rows(id: Agent): Model[] {
    if (id === 'local') return [];
    return catalog?.agents[id].models ?? builtInModels[id];
  }
  function selection(id: Agent): Selection {
    const saved = prefs.models[id] ?? (chatDefault(id) as Selection);
    const moved = rows(id).find((r) => r.alias === saved.model);
    return moved ? (forModel(moved, saved.effort) as Selection) : saved;
  }
  async function discover(project: string | undefined, id: Remote, force = false) {
    if (!['claude', 'agy'].includes(id) || !catalog?.agents[id].available || pending.current.has(id)) return;
    if (!force && (id === 'agy' ? rows(id).length > 1 : rows(id).some((r) => r.alias))) return;
    pending.current.add(id);
    setFetching([...pending.current]);
    issue((prev) => ({ ...prev, [id]: undefined }));
    try {
      const result = await api<{ models: Model[] }>(
        (project ? projectPath(project) + '/agent' : 'providers') + '/models/' + id,
      );
      install(
        (prev) =>
          prev && {
            ...prev,
            agents: { ...prev.agents, [id]: { ...prev.agents[id], models: result.models } },
          },
      );
    } catch (e) {
      issue((prev) => ({ ...prev, [id]: message(e) }));
    } finally {
      pending.current.delete(id);
      setFetching([...pending.current]);
    }
  }
  function model(id: Agent) {
    return findModel(rows(id), selection(id)) as Model | undefined;
  }
  function select(id: Remote, row: Model, level?: string) {
    const next = forModel(row, level ?? selection(id).effort);
    const recent = [
      { agent: id, ...next },
      ...prefs.recent.filter((v) => v.agent !== id || v.model !== row.id),
    ].slice(0, 5);
    edit({ agent: id, models: { ...prefs.models, [id]: next }, recent });
  }
  function connection(project: string, id: Agent) {
    if (id === 'local') return;
    const found = sessions[id];
    return found?.project === project ? found : undefined;
  }
  function forget(id: Remote) {
    connected((prev) => ({ ...prev, [id]: undefined }));
  }
  async function connect(editor: Workspace['editor'], id: Remote, active: boolean) {
    const project = editor.project.id;
    const revision = ++change.current;
    attempt(id);
    forget(id);
    try {
      if (editor.dirty) await editor.flush();
      const result = await api<Capability>(projectPath(project) + '/agent/connect', {
        enabled: active,
        agent: id,
      });
      if (revision !== change.current) throw Error('The provider changed. Reconnect to continue.');
      if (active) {
        connected((prev) => ({ ...prev, [id]: { ...result, project } }));
        return result;
      }
    } finally {
      change.current++;
      attempt(undefined);
    }
  }
  function observe(project: string, values: Capability[], revision: number) {
    if (revision === change.current)
      connected(Object.fromEntries(values.map((v) => [v.agent, { ...v, project }])));
  }
  async function configureKey(key: string | null) {
    await api('providers/deepseek', { key });
    changedKey((v) => v + 1);
    change.current++;
    forget('deepseek');
    await refresh();
  }
  return {
    localOnly,
    prefs,
    edit,
    saved,
    catalog,
    refresh,
    rows,
    model,
    selection,
    select,
    loading,
    problem,
    open,
    show,
    configureKey,
    keyRevision,
    connect,
    connection,
    forget,
    discover,
    fetching,
    catalogErrors,
    connecting,
    observe,
    change,
  };
}

type State = ReturnType<typeof useProviderState>;
const Context = createContext<State | null>(null);
export function ProviderState({ children }: { children: ReactNode }) {
  const state = useProviderState();
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export function useProviders() {
  const value = useContext(Context);
  if (!value) throw Error('Provider settings missing.');
  return value;
}

// "Automatic" chooses a visible starting option. The user must still invoke
// the named provider. Never reroute an explicit choice to another service.
export function imageChoice(
  pref: Preferences['image'],
  tools: Partial<Catalog['tools']> | undefined,
  plan?: Plan,
): ImageProvider {
  if (pref !== 'auto') return pref;
  return (
    (['codex', 'agy', 'gemini'] as const).find((id) => tools?.[id] && enabled(plan, id, 'image')) ?? 'manual'
  );
}
