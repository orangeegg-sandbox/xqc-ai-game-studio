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
import { roleName, useSharing, type Room, type Role } from './Sharing';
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
  grantMember: 'Allowed session AI settings for',
  blockMember: 'Limited to Local planner',
  editor: 'Granted editor access to',
  reviewer: 'Granted reviewer access to',
  viewer: 'Granted viewer access to',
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

const roles: Role[] = ['viewer', 'reviewer', 'editor'];
const roleHelp = {
  viewer: 'Read shared Game Bible sections, Canvas cards and current comparison images.',
  reviewer: 'Read the shared design, leave comments and pin feedback to current comparison images.',
  editor:
    'Edit and export the full design, including Human only pages. Editors can upload files and use Shared chat.',
} as const;

function RoleField({
  role,
  change,
  label,
  disabled,
}: {
  role: Role;
  change: (next: Role) => void;
  label: string;
  disabled: boolean;
}) {
  const ui = useText();
  return (
    <select
      className="co-role-select"
      disabled={disabled}
      aria-label={label}
      value={role}
      onChange={(e) => change(e.target.value as Role)}
    >
      {roles.map((key) => (
        <option value={key} key={key}>
          {ui(roleName[key])}
        </option>
      ))}
    </select>
  );
}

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
      <div className="sf-line spread co-inviting">
        <b>{ui('Invitation role')}</b>
        <RoleField
          role={room.inviteRole!}
          label={ui('Invitation role')}
          disabled={busy}
          change={(inviteRole) =>
            void update('collaboration', { room: room.id, action: 'invitation', inviteRole })
          }
        />
      </div>
      <small>
        {ui(roleHelp[room.inviteRole!])} {ui('Changing the invitation role replaces the access code.')}
      </small>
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
              ? 'Eligible editors can spend your allowance. Turning this off cancels pending requests. Usage already incurred still counts.'
              : 'Editors can use Local planner. Turn on to share your allowance for chat and images with eligible editors.',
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
  const { room, busy, update, error, fail, show, starting, shareCursor, setShareCursor } = useSharing();
  const [internet, setInternet] = useState(false);
  const [guestAI, allowGuests] = useState(false);
  const [inviteRole, invite] = useState<Role>('editor');
  const [changeRole, change] = useState<{ member: string; role: Role }>();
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
        inviteRole,
      });
      if (started) allowGuests(false);
    } catch (e) {
      fail(message(e));
    } finally {
      setPending(false);
    }
  }
  const who = room?.members.find((user) => user.id === remove);
  const changing = room?.members.find((user) => user.id === changeRole?.member);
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
            {room.role && room.role !== 'editor' ? (
              <p className="co-access">{ui(roleHelp[room.role])}</p>
            ) : (
              <GuestAccess
                value={room.guestAI}
                disabled={!!locked}
                change={(allowed) =>
                  void update('collaboration', { room: room.id, action: 'providers', guestAI: allowed })
                }
              />
            )}
            {(!room.role || room.role === 'editor') && (
              <label className="co-access">
                <span>
                  <b>{ui('Share my cursor')}</b>
                  <small>
                    {ui(
                      'Editors can see my pointer and editing position on the Canvas and in the Game Bible.',
                    )}
                  </small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={ui('Share my cursor')}
                  checked={shareCursor}
                  onChange={(e) => setShareCursor(e.currentTarget.checked)}
                />
              </label>
            )}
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
                  {isGuest && user.id !== 'host' && <small>{ui(roleName[user.role])}</small>}
                  <small className="sf-line push">
                    <i className={'co-dot ' + (user.online ? 'good' : '')} />
                    {ui(!user.online ? 'Away' : area[user.view ?? ''] || 'Connected')}
                  </small>
                  {!isGuest && user.id !== 'host' && (
                    <div className="sf-line co-permissions">
                      <RoleField
                        role={user.role as Role}
                        disabled={busy}
                        label={ui('Role') + ' · ' + user.name}
                        change={(role) => change({ member: user.id, role })}
                      />
                      {user.role === 'editor' && (
                        <select
                          className="co-role-select"
                          aria-label={ui('AI permission') + ' · ' + user.name}
                          disabled={busy}
                          value={user.allowAI ? 'room' : 'local'}
                          onChange={(e) =>
                            void update('collaboration', {
                              action: 'participant',
                              room: room.id,
                              member: user.id,
                              allowAI: e.target.value === 'room',
                            })
                          }
                        >
                          <option value="room">{ui('Follow session')}</option>
                          <option value="local">{ui('Local only')}</option>
                        </select>
                      )}
                      <button
                        className="ic"
                        title={ui('Disconnect')}
                        aria-label={ui('Disconnect') + ' · ' + user.name}
                        disabled={busy}
                        onClick={() => disconnect(user.id)}
                      >
                        <X />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </section>
            {!isGuest && room.members.some((user) => user.role === 'editor') && (
              <small>
                {ui(
                  'Follow session uses the Guest AI access switch. Local only blocks provider requests and renews the invitation code.',
                )}
              </small>
            )}
            {changeRole && changing && (
              <Dialog title={ui('Change role') + ' · ' + changing.name} close={() => change(undefined)}>
                <div className="sf-stack">
                  <b>
                    {ui(roleName[changing.role])} → {ui(roleName[changeRole.role])}
                  </b>
                  <p>{ui(roleHelp[changeRole.role])}</p>
                  <small>
                    {ui(
                      'Ask them to save first. This refreshes their workspace, cancels active requests and replaces the code. New editors start with Local planner only.',
                    )}
                  </small>
                  <div className="sf-line">
                    <button className="sf-btn push" disabled={busy} onClick={() => change(undefined)}>
                      {ui('Cancel')}
                    </button>
                    <button
                      className="sf-btn primary"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await update('collaboration', {
                            action: 'participant',
                            room: room.id,
                            ...changeRole,
                          })
                        )
                          change(undefined);
                      }}
                    >
                      {ui('Change role')}
                    </button>
                  </div>
                  {error && (
                    <p className="problem" role="alert">
                      {error}
                    </p>
                  )}
                </div>
              </Dialog>
            )}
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
            <p>{ui('Invite teammates to this project. Keep Studio running while you share.')}</p>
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
            <div className="sf-line spread">
              <b>{ui('Invitation role')}</b>
              <RoleField
                role={inviteRole}
                label={ui('Invitation role')}
                change={invite}
                disabled={!!locked}
              />
            </div>
            <GuestAccess value={guestAI} disabled={!!locked} change={allowGuests} />
            <div className="sf-info">
              <b>{ui('Only invite people you trust.')}</b>
              <p>{ui(roleHelp[inviteRole])}</p>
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
