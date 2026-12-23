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
import { api, message, projectPath, type Plan } from './api';
import { enabled } from '../../projects/connectors.mjs';
import type { Workspace } from './workspace';

export type Capability = { agent: Remote; version: string; name: string; images: boolean; transport: string };
export type Agent = z.infer<typeof agents>;
export type Remote = Exclude<Agent, 'local'>;
export type Model = { id: string; name: string; images: boolean; efforts: string[]; recommended: string };
export type Selection = z.infer<typeof choice>;
export const remoteAgents = agents.options.filter((id): id is Remote => id !== 'local');
const preferences = z.strictObject({
  agent: agents,
  models: z.partialRecord(agents, choice),
  image: z.enum(['auto', 'manual', 'codex', 'gemini', 'agy']),
  model3d: z.enum(['manual', 'blender']),
  audio: z.enum(['manual', 'local']),
});
type Preferences = z.infer<typeof preferences>;
export type ImageProvider = Exclude<Preferences['image'], 'auto'>;
export type Catalog = {
  agents: Record<Remote, { available: boolean; models: Model[] }>;
  tools: { codex: boolean; gemini: string | null; agy: boolean; blender: boolean; aseprite: boolean };
  keySource: 'session' | 'host' | null;
};
const storage = 'studio:providers:v1';
const defaults: Preferences = {
  agent: 'codex',
  models: {},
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
  const [prefs, set] = useState<Preferences>(load);
  const [saved, persisted] = useState(true);
  const [catalog, install] = useState<Catalog>();
  const [problem, fail] = useState('');
  const [loading, wait] = useState(false);
  const [open, show] = useState(false);
  const [connection, connected] = useState<(Capability & { project: string }) | null>(null);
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
    void refresh();
    return () => {
      latest.current++;
    };
  }, [refresh]);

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
    return prefs.models[id] ?? (chatDefault(id) as Selection);
  }
  function model(id: Agent) {
    return findModel(rows(id), selection(id)) as Model | undefined;
  }
  function select(id: Remote, row: Model, level?: string) {
    const next = forModel(row, level ?? selection(id).effort);
    edit({ agent: id, models: { ...prefs.models, [id]: next } });
  }
  async function connect(editor: Workspace['editor'], id: Remote, active: boolean) {
    const project = editor.project.id;
    const revision = ++change.current;
    attempt(id);
    connected(null);
    try {
      if (editor.dirty) await editor.flush();
      const result = await api<Capability>(projectPath(project) + '/agent/connect', {
        enabled: active,
        agent: id,
      });
      if (revision === change.current && active) {
        connected({ ...result, project });
        await refresh();
      }
    } finally {
      change.current++;
      attempt(undefined);
    }
  }
  function observe(project: string, value: Capability | null, revision: number) {
    if (revision === change.current) connected(value ? { ...value, project } : null);
  }
  async function configureKey(key: string | null) {
    await api('providers/deepseek', { key });
    change.current++;
    connected((prev) => (prev?.agent === 'deepseek' ? null : prev));
    await refresh();
  }
  return {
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
    connect,
    connection,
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
