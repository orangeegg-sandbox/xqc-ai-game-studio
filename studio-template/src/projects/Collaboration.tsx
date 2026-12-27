import { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  Link2,
  LogOut,
  Monitor,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { useText, type Label } from '../language';
import { api, isGuest, message } from './api';
import { Dialog } from './ui';
import { CopyText } from './Markdown';
import { useSharing, type Room } from './Sharing';
import type { Workspace } from './workspace';

const area: Record<string, Label> = {
  bible: 'Game Bible',
  canvas: 'Canvas',
  gallery: 'Assets',
  chat: 'Shared chat',
  'ui-hud': 'Game UI',
  'anim-mocap': 'Animations',
  sounds: 'Sounds',
  systems: 'World Editor',
  review: 'Visual Review',
  kanban: 'Tasks',
};
const actions: Record<string, Label> = {
  joined: 'Joined the session',
  left: 'Left the session',
  generated: 'Generated an image',
  layout: 'Edited a screen layout',
  planner: 'Used Local planner',
  allowAI: 'Enabled guest AI access',
  stopAI: 'Disabled guest AI access',
  bible: 'Edited Game Bible',
  canvas: 'Edited Canvas',
  gallery: 'Updated assets',
  kanban: 'Updated tasks',
  chat: 'Sent an AI request',
  review: 'Updated a review',
  sounds: 'Edited sounds',
  project: 'Updated the project',
};
const fields: Record<string, Label> = {
  order: 'Record order',
  text: 'Text',
  name: 'Name',
  title: 'Title',
  note: 'Note',
  pitch: 'One-line pitch',
  core: 'Core loop',
  sections: 'Game Bible',
  documents: 'Game Bible',
  tasks: 'Tasks',
  assets: 'Assets',
  boards: 'Canvas',
  cards: 'Canvas',
};
const time = (value: number) =>
  new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function Invitation({ room }: { room: Room }) {
  const ui = useText();
  const { busy, update, fail } = useSharing();
  const [code, reveal] = useState('');
  const [copied, copy] = useState(false);
  async function access(clipboard: boolean) {
    if (code && !clipboard) return reveal('');
    try {
      const data = await api<{ code: string }>('collaboration', { room: room.id, action: 'reveal' });
      if (!clipboard) return reveal(data.code);
      await navigator.clipboard.writeText(data.code);
      copy(true);
      window.setTimeout(() => copy(false), 2000);
    } catch (e) {
      fail(clipboard ? ui('Copy failed') : message(e));
    }
  }
  return (
    <div className="co-invite">
      <div className="sf-line">
        <Link2 />
        <b>{ui('Invite link')}</b>
        <CopyText text={room.url!} label={ui('Copy invite link')} />
      </div>
      <input
        spellCheck={false}
        readOnly
        aria-label={ui('Invite link')}
        value={room.url}
        onFocus={(e) => e.target.select()}
      />
      <div className="sf-line co-code">
        <KeyRound />
        <b>{ui('Access code')}</b>
        <code>{code || '•••••–•••••'}</code>
        <button
          type="button"
          className="ic"
          title={ui(code ? 'Hide code' : 'Show code')}
          aria-label={ui(code ? 'Hide code' : 'Show code')}
          onClick={() => void access(false)}
        >
          {code ? <EyeOff /> : <Eye />}
        </button>
        <button
          type="button"
          className="ic"
          title={ui('Copy access code')}
          aria-label={ui('Copy access code')}
          onClick={() => void access(true)}
        >
          {copied ? (
            <>
              <Check />
              <span className="sr-only" role="status">
                {ui('Copied')}
              </span>
            </>
          ) : (
            <Copy />
          )}
        </button>
        <button
          className="sf-btn push"
          disabled={busy}
          onClick={() => void update('collaboration', { room: room.id, action: 'rotate' })}
        >
          <RefreshCw />
          {ui('New code')}
        </button>
      </div>
      <small>{ui('Send the code separately. A new code keeps current participants connected.')}</small>
    </div>
  );
}

function GuestAccess({
  value,
  change,
  disabled,
}: {
  value: boolean;
  change: (allowed: boolean) => void;
  disabled: boolean;
}) {
  const ui = useText();
  if (isGuest)
    return (
      <p className="co-access">
        {ui(value ? 'The host allows AI requests in this session.' : 'The host allows Local planner only.')}
      </p>
    );
  return (
    <label className="co-access">
      <span>
        <b>{ui('Guest AI access')}</b>
        <small>
          {ui(
            value
              ? 'Guests can spend your allowance on chat and image generation. Turning this off stops pending guest requests. Usage already incurred still counts.'
              : 'Guests can edit and use Local planner. Turn on to let them spend your allowance on chat and image generation.',
          )}
        </small>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label={ui('Guest AI access')}
        checked={value}
        disabled={disabled}
        onChange={(e) => change(e.currentTarget.checked)}
      />
    </label>
  );
}

export function Collaboration({ w }: { w?: Workspace }) {
  const ui = useText();
  const { room, busy, update, error, fail, show, starting } = useSharing();
  const [internet, setInternet] = useState(false);
  const [guestAI, allowGuests] = useState(false);
  const [remove, disconnect] = useState('');
  const [pending, setPending] = useState(false);
  const close = () => {
    if (!busy && !pending) show(false);
  };
  const locked = busy || pending || starting;
  async function start() {
    if (!w) return;
    setPending(true);
    try {
      const saved = await w.editor.flush();
      const started = await update('collaboration', {
        action: 'start',
        project: saved.id,
        revision: saved.revision,
        internet,
        guestAI,
      });
      if (started) allowGuests(false);
    } catch (e) {
      fail(message(e));
    } finally {
      setPending(false);
    }
  }
  const who = room?.members.find((user) => user.id === remove);
  async function exit() {
    if (!room) return;
    try {
      if (isGuest) {
        if (w) await w.editor.flush();
        if (await update('leave', {})) show(false);
      } else await update('collaboration', { action: who ? 'kick' : 'end', room: room.id, member: who?.id });
    } catch (e) {
      fail(message(e));
    }
    disconnect('');
  }
  return (
    <Dialog title={ui('Collaboration')} close={close}>
      <div className="sf-stack co-panel">
        {room ? (
          <>
            <div className="sf-line">
              <strong className="co-name">{room.name}</strong>
              <span className="push sf-line good">
                <i className="co-dot" />
                {ui(isGuest ? 'Connected' : room.internet ? 'Sharing online' : 'This computer only')}
              </span>
            </div>
            {room.url && <Invitation key={room.id + ':' + room.generation} room={room} />}
            <GuestAccess
              value={room.guestAI}
              disabled={!!locked}
              change={(allowed) =>
                void update('collaboration', { room: room.id, action: 'providers', guestAI: allowed })
              }
            />
            <section aria-label={ui('Participants')}>
              <div className="sf-line">
                <Users />
                <b>
                  {ui('Participants')} · {room.members.length}
                </b>
              </div>
              {room.members.map((user) => (
                <div key={user.id} className="sf-line co-member">
                  <span className="co-initial">{Array.from(user.name)[0].toUpperCase()}</span>
                  <b>{user.id === 'host' ? ui('Host') : user.name}</b>
                  {user.id === room.self && <small>{ui('You')}</small>}
                  <small className="sf-line push">
                    <i className={'co-dot ' + (user.online ? 'good' : '')} />
                    {ui(!user.online ? 'Away' : area[user.view ?? ''] || 'Connected')}
                  </small>
                  {!isGuest && user.id !== 'host' && (
                    <button
                      className="ic"
                      title={ui('Disconnect')}
                      aria-label={ui('Disconnect') + ' · ' + user.name}
                      disabled={busy}
                      onClick={() => disconnect(user.id)}
                    >
                      <X />
                    </button>
                  )}
                </div>
              ))}
            </section>
            {room.activity.length > 0 && (
              <details className="co-log">
                <summary className="sf-line">
                  {ui('Recent activity')}
                  <ChevronDown />
                </summary>
                <ol>
                  {room.activity.map((entry, index) => (
                    <li key={index} className="sf-line">
                      <time>{time(entry.at)}</time>
                      <b>{entry.author === 'Host' ? ui('Host') : entry.author}</b>
                      <span>
                        {ui(actions[entry.action])}
                        {entry.subject && ' · ' + entry.subject}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            <div className="sf-line co-footer">
              <small>
                {ui('Session ends at')} {time(room.expires)}
              </small>
              <button className="sf-btn danger push" onClick={() => disconnect('end')} disabled={busy}>
                <LogOut />
                {ui(isGuest ? 'Leave session' : 'End session')}
              </button>
            </div>
            {remove && (remove === 'end' || who) && (
              <div className="sf-info sf-stack">
                <p>
                  {who
                    ? ui('Disconnect this participant and replace the access code?') + ' ' + who.name
                    : ui(
                        isGuest
                          ? 'Leave the shared workspace?'
                          : 'Disconnect everyone and close the invite link?',
                      )}
                </p>
                <div className="sf-line">
                  <button className="sf-btn push" onClick={() => disconnect('')}>
                    {ui('Cancel')}
                  </button>
                  <button className="sf-btn primary" disabled={busy} onClick={() => void exit()}>
                    {ui(who ? 'Disconnect' : isGuest ? 'Leave now' : 'End now')}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : w ? (
          <>
            <h3>{w.plan.name}</h3>
            <p>
              {ui('Invite teammates to edit this project together. Keep Studio running while they work.')}
            </p>
            <fieldset className="co-modes" disabled={!!locked}>
              <legend className="sr-only">{ui('Connection type')}</legend>
              {([false, true] as const).map((online) => (
                <label className="sf-line" key={String(online)}>
                  <input
                    type="radio"
                    name="transport"
                    checked={online === internet}
                    onChange={() => setInternet(online)}
                  />
                  {online ? <Globe2 /> : <Monitor />}
                  <span>
                    <b>{ui(online ? 'Internet' : 'This computer only')}</b>
                    <small>
                      {ui(
                        online
                          ? 'Create a temporary HTTPS link through Cloudflare. Requires cloudflared on this computer.'
                          : 'Try the guest view in another browser on this computer.',
                      )}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
            <GuestAccess value={guestAI} disabled={!!locked} change={allowGuests} />
            <div className="sf-info">
              <b>{ui('Only invite people you trust.')}</b>
              <p>
                {ui(
                  'Anyone with the link and code can read, edit and export the whole design, including Human only pages, and upload files.',
                )}
              </p>
            </div>
            <div className="sf-line co-footer">
              <small>{ui('The session lasts up to 12 hours.')}</small>
              <button className="sf-btn primary push" disabled={!!locked} onClick={() => void start()}>
                <Users />
                {ui(locked ? 'Preparing workspace…' : 'Host session')}
              </button>
            </div>
          </>
        ) : (
          <p>{ui('Open a saved project to start sharing.')}</p>
        )}
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

export function ConflictReview({ editor }: { editor: Workspace['editor'] }) {
  const ui = useText();
  const [choices, choose] = useState<string[]>([]);
  const [open, show] = useState(true);
  const state = editor.review!;
  const [error, fail] = useState('');
  const ready = state.conflicts.every((_, i) => choices[i]);
  return (
    <div className="workbench">
      <div className="sf-error sf-line" role="alert">
        {ui('Review simultaneous changes before saving.')}
        <button onClick={() => show(true)}>{ui('Review changes')}</button>
      </div>
      {open && (
        <Dialog title={ui('Review simultaneous changes')} close={() => show(false)} wide>
          <div className="sf-stack">
            <p>
              {ui(
                'Both versions changed. Choose what to keep for each conflict. Independent edits are kept automatically.',
              )}
            </p>
            {state.conflicts.map((item, i) => (
              <fieldset key={i}>
                <legend>
                  {item.label} · {ui(fields[item.field] ?? 'Project record')}
                </legend>
                <div className="co-compare">
                  {(['mine', 'shared'] as const).map((side) => (
                    <label key={side}>
                      <span className="sf-line">
                        <input
                          type="radio"
                          name={'choice' + i}
                          checked={choices[i] === side}
                          onChange={() => {
                            const next = [...choices];
                            next[i] = side;
                            choose(next);
                            fail('');
                          }}
                        />
                        {ui(side === 'mine' ? 'My draft' : 'Shared version')}
                      </span>
                      <pre>
                        {item[side] === undefined
                          ? ui('Removed')
                          : typeof item[side] === 'string'
                            ? item[side]
                            : JSON.stringify(item[side], null, 2)}
                      </pre>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            {(!state.valid || error) && (
              <p className="problem" role="alert">
                {error ||
                  ui(
                    'These changes affect linked records. Export your draft before reopening the shared version.',
                  )}
              </p>
            )}
            <div className="sf-line co-footer">
              <button
                className="sf-btn"
                onClick={() => void editor.exportDraft().catch((e) => fail(message(e)))}
              >
                {ui('Export draft')}
              </button>
              <button
                className="sf-btn push"
                onClick={() => {
                  if (confirm(ui('Discard unsaved changes and reopen the saved version?')))
                    editor.resolveReview([], true);
                }}
              >
                {ui('Reopen')}
              </button>
              {state.conflicts.length > 0 && (
                <button
                  className="sf-btn primary"
                  disabled={!ready}
                  onClick={() => {
                    if (editor.resolveReview(choices) === false)
                      fail(
                        ui(
                          'These changes affect linked records. Export your draft before reopening the shared version.',
                        ),
                      );
                  }}
                >
                  {ui('Apply choices')}
                </button>
              )}
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
