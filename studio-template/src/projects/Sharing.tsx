import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowRight, Compass, Globe2, KeyRound, Users } from 'lucide-react';
import { useLanguage, useText } from '../language';
import { api, isGuest, message, request } from './api';
import { serviceText } from './serviceText';
import './collaboration.css';

const GuestReview = lazy(() => import('./GuestReview'));
export type Role = 'editor' | 'reviewer' | 'viewer';
export const roleName = { editor: 'Editor', reviewer: 'Reviewer', viewer: 'Viewer', host: 'Host' } as const;
type Participant = {
  id: string;
  name: string;
  online: boolean;
  view?: string;
  role: Role | 'host';
  allowAI?: boolean;
};
export type Room = {
  active: true;
  id: string;
  version: number;
  project: string;
  name: string;
  thread: string;
  chatVersion: number;
  revision: string;
  self?: string;
  role?: Role;
  inviteRole?: Role;
  url?: string;
  internet?: boolean;
  guestAI: boolean;
  expires: number;
  generation?: number;
  members: Participant[];
  activity: { author: string; action: string; at: number; subject?: string }[];
};
type Status = Room | { active: false; starting?: boolean; failure?: string };

function useSharingState() {
  const ui = useText();
  const [status, set] = useState<Status>();
  const [error, fail] = useState('');
  const [offline, lost] = useState(false);
  const [open, show] = useState(false);
  const [busy, wait] = useState(false);
  const [view, setView] = useState('canvas');
  const [shareCursor, setShareCursor] = useState(true);
  const sequence = useRef(0);
  const room = status?.active ? status : undefined;
  const starting = !status?.active && status?.starting;
  const change = useCallback((value: Status) => {
    set((old) => {
      if (old?.active && value.active && old.id === value.id && old.version > value.version) return old;
      return JSON.stringify(old) === JSON.stringify(value) ? old : value;
    });
    lost(false);
    if (!value.active && value.failure) fail(serviceText(value.failure));
  }, []);
  const update = useCallback(
    async (path: string, body?: unknown) => {
      const seq = ++sequence.current;
      wait(true);
      fail('');
      try {
        const result = await api<Status>(path, body);
        if (seq === sequence.current) change(path === 'leave' ? { active: false } : result);
        return true;
      } catch (e) {
        if (seq === sequence.current) fail(message(e));
        return false;
      } finally {
        wait(false);
      }
    },
    [change],
  );
  useEffect(() => {
    function revoke() {
      sequence.current++;
      set({ active: false });
      lost(false);
      show(false);
      fail(ui('You have been disconnected. Ask the host for a new code.'));
    }
    window.addEventListener('studio:revoked', revoke);
    return () => window.removeEventListener('studio:revoked', revoke);
  }, [ui]);
  useEffect(() => {
    let disposed = false,
      running = false;
    let timer = 0;
    let version: number | undefined;
    const controller = new AbortController();
    const check = async () => {
      if (busy || running || disposed || (isGuest && status && !room)) return;
      running = true;
      window.clearTimeout(timer);
      const seq = sequence.current;
      try {
        const state: Status = await (room
          ? request('presence', { room: room.id, view, version }, controller.signal).then((res) => res.json())
          : api<Status>(isGuest ? 'session' : 'collaboration'));
        if (state.active) version = state.version;
        if (!disposed && seq === sequence.current) change(state);
      } catch (e) {
        if (!disposed && seq === sequence.current) {
          version = undefined;
          if (room) lost(true);
          else fail(message(e));
          if (!isGuest && room) {
            const state = await api<Status>('collaboration').catch(() => undefined);
            if (!disposed && seq === sequence.current && state) change(state);
          }
        }
      } finally {
        running = false;
        if (!disposed && (room || starting || !status))
          timer = window.setTimeout(check, room && version !== undefined ? 250 : 1500);
      }
    };
    void check();
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [room?.id, busy, !!status, starting, change, open, view]);
  return {
    status,
    room,
    update,
    open,
    show,
    busy,
    error,
    fail,
    setView,
    shareCursor,
    setShareCursor,
    offline,
    starting,
  };
}

const Context = createContext<ReturnType<typeof useSharingState> | null>(null);
export function useSharing() {
  const value = useContext(Context);
  if (!value) throw Error('Collaboration state missing.');
  return value;
}
export function useSharedName(project: string) {
  const { room } = useSharing();
  return room?.project === project
    ? room.members.find((person) => person.id === (room.self ?? 'host'))?.name
    : undefined;
}

export function Sharing({ children }: { children: ReactNode }) {
  const sharing = useSharingState();
  const ui = useText();
  return (
    <Context.Provider value={sharing}>
      {!isGuest ? (
        children
      ) : !sharing.room ? (
        <Entrance />
      ) : sharing.room.role === 'editor' ? (
        children
      ) : (
        <Suspense fallback={<div role="status">{ui('Opening Studio…')}</div>}>
          <GuestReview key={sharing.room.self} room={sharing.room} />
        </Suspense>
      )}
      {sharing.offline && (
        <div role="alert" className="co-offline">
          {ui('Connection lost. Keep this tab open while Studio reconnects.')}
        </div>
      )}
    </Context.Provider>
  );
}

function Entrance() {
  const { ui, language, setLanguage } = useLanguage();
  const { status, error, busy, update } = useSharing();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const ready = name.trim() && code.trim() && !busy;
  return (
    <main className="co-entrance workbench canvas-dot-grid">
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void update('join', { name: name.trim(), code }).then(() => setCode(''));
        }}
      >
        <div className="sf-line co-brand">
          <Compass /> Studio
          <button
            className="sf-btn push"
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'zh-Hant' : 'en')}
          >
            <Globe2 />
            {language === 'en' ? '繁體中文' : 'English'}
          </button>
        </div>
        <h1>
          <Users />
          {ui('Join a workspace')}
        </h1>
        <p>{ui('Enter the code from your host. Your name appears beside your changes.')}</p>
        <label className="sf-field">
          {ui('Display name')}
          <input
            required
            autoFocus
            autoComplete="off"
            maxLength={32}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="sf-field">
          {ui('Access code')}
          <input
            type="password"
            required
            autoComplete="one-time-code"
            maxLength={32}
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <button className="sf-btn primary" disabled={!ready || !status}>
          <KeyRound />
          {ui(busy || !status ? 'Connecting…' : 'Join Studio')}
          <ArrowRight />
        </button>
        <small>{ui('Your host sets the role for this invitation. The team can see your feedback.')}</small>
      </form>
    </main>
  );
}
