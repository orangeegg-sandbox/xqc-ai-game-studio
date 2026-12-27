import { useMemo, useState } from 'react';
import { AudioLines, ChevronRight, Copy, Download, Film, ListPlus, Plus, Search, Trash2 } from 'lucide-react';
import { clipDuration, creativeMedia, maxClips, maxEvents } from '../../projects/creative.mjs';
import { useText } from '../language';
import type { StudioTab } from '../components/TopBar';
import { uid } from './api';
import { AudienceToggle } from './DesignAccess';
import { Dialog } from './ui';
import type { Workspace } from './workspace';
import {
  NewCreative,
  ExportCreative,
  type Clip,
  type Cue,
  type View,
  type Versions,
} from './CreativeDialogs';
import { CreativeClip } from './CreativeClip';
import { CreativeEvent } from './CreativeEvent';
import './assets.css';
import './creative.css';

type Props = { w: Workspace; mode: View; go: (tab: StudioTab, target?: string | null) => void };
type Modal =
  | { name: 'new'; mode: View; anchor?: { clip: Clip; frame: number } }
  | { name: 'export' | 'remove'; id: string };
export default function Creative({ w, mode, go }: Props) {
  const ui = useText();
  const isClip = mode === 'clip';
  const [dialog, open] = useState<Modal>();
  const [query, search] = useState('');
  const library = w.plan.creative;
  const active = isClip ? w.clip : w.cue;
  const rows = isClip ? library?.clips : library?.events;
  const full = (rows?.length ?? 0) >= (isClip ? maxClips : maxEvents);
  const Icon = isClip ? Film : AudioLines;
  const filter = query.trim().toLowerCase();
  const entries = rows?.filter((row) => row.name.toLowerCase().includes(filter));
  const { media, sheets, sounds } = useMemo(() => {
    const assets = (w.plan.assets ?? []).filter((a) => a.versions.length);
    return {
      media: creativeMedia(w.plan) as Versions,
      sheets: assets.filter((a) => a.kind === 'sprite' || a.kind === 'image'),
      sounds: assets.filter((a) => a.kind === 'audio'),
    };
  }, [w.plan.assets]);
  function libraryTab() {
    if (isClip) {
      w.showAssetLibrary(true);
      go('gallery');
    } else w.showMixer(false);
  }
  function characters() {
    if (w.plan.sprites?.characters.length) w.showClips(false);
    else {
      w.showAssetLibrary(false);
      go('gallery');
    }
  }
  function focus(mode: View, id: string) {
    search('');
    open(undefined);
    if (mode === 'clip') {
      w.showClips(true);
      w.selectClip(id);
      if (!isClip) go('anim-mocap');
    } else {
      w.showMixer(true);
      w.selectCue(id);
      if (isClip) go('sounds');
    }
  }
  function update(patch: Partial<Clip> | Partial<Cue>, group?: string) {
    if (!active || !library) return;
    w.edit(
      (p) => {
        if (p.creative !== library) return p;
        const creative = isClip
          ? {
              ...library,
              clips: library.clips.map((c) =>
                c.id === active.id ? { ...c, ...(patch as Partial<Clip>) } : c,
              ),
            }
          : {
              ...library,
              events: library.events.map((e) =>
                e.id === active.id ? { ...e, ...(patch as Partial<Cue>) } : e,
              ),
            };
        return { ...p, creative };
      },
      group && 'creative:' + active.id + ':' + group,
    );
  }
  function duplicate() {
    if (!active || !library || full) return;
    const id = uid(),
      name = (active.name + ' 2').slice(0, 100);
    const copy =
      'times' in active
        ? { ...library, clips: [...library.clips, { ...active, id, name, times: active.times.slice() }] }
        : {
            ...library,
            events: [
              ...library.events,
              { ...active, id, name, tracks: active.tracks.map((t) => ({ ...t, id: uid() })) },
            ],
          };
    w.change({
      ...w.plan,
      creative: copy,
      ...(w.policy.hidden.has(active.id) ? { humanOnly: [...(w.plan.humanOnly ?? []), id] } : {}),
    });
    focus(mode, id);
  }
  function remove(id: string) {
    if (!library) return;
    const creative = isClip
      ? { ...library, clips: library.clips.filter((c) => c.id !== id) }
      : { ...library, events: library.events.filter((e) => e.id !== id) };
    w.change({ ...w.plan, creative });
    open(undefined);
  }
  const add = (
    <button className="sf-btn primary" disabled={full} onClick={() => open({ name: 'new', mode })}>
      <Plus />
      {ui(isClip ? 'New clip' : 'New event')}
    </button>
  );
  const action = (
    <button className="sf-btn" onClick={libraryTab}>
      {ui(isClip ? 'Open Assets' : 'Sound library')}
    </button>
  );
  const title = ui(isClip ? 'Sprite clips' : 'Event mixer');
  return (
    <div className="workbench as-root mc-root">
      <header className="sf-line">
        <Icon />
        <h2>{title}</h2>
        {isClip && (
          <button className="chat-link" onClick={characters}>
            {ui('Character sprites')}
          </button>
        )}
        <span className="push" />
        {!!active && action}
        {add}
      </header>
      {active && library ? (
        <div className="mc-content">
          <aside className="as-browser">
            <label className="sf-line">
              <Search />
              <input
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder={ui('Search')}
                type="search"
                aria-label={ui('Search')}
              />
            </label>
            <h4>
              {ui(isClip ? 'Clips' : 'Events')} · {rows?.length}
            </h4>
            {entries?.map((row) => (
              <button key={row.id} aria-pressed={active.id === row.id} onClick={() => focus(mode, row.id)}>
                <Icon />
                <span>
                  <b>{row.name || ui('Untitled')}</b>
                  <small>
                    {'times' in row
                      ? row.times.length + ' ' + ui('Frames') + ' · ' + clipDuration(row) + ' ms'
                      : ui('Tracks') + ' · ' + row.tracks.length}
                  </small>
                </span>
                {active.id === row.id && <ChevronRight />}
              </button>
            ))}
            {!entries?.length && <small>{ui('No matches')}</small>}
          </aside>
          <div className="mc-editor">
            <div className="mc-name sf-line">
              <select
                className="mc-mobile-list"
                value={active.id}
                aria-label={ui(isClip ? 'Clips' : 'Events')}
                onChange={(e) => focus(mode, e.target.value)}
              >
                {rows?.map((row) => (
                  <option value={row.id} key={row.id}>
                    {row.name || ui('Untitled')}
                  </option>
                ))}
              </select>
              <input
                key={active.id}
                aria-label={ui(isClip ? 'Clip name' : 'Event name')}
                value={active.name}
                placeholder={ui('Untitled')}
                maxLength={100}
                onChange={(e) => update({ name: e.target.value }, 'name')}
              />
              <AudienceToggle id={active.id} w={w} compact />
              <button
                className="ic"
                aria-label={ui(isClip ? 'Duplicate clip' : 'Duplicate event')}
                title={ui(isClip ? 'Duplicate clip' : 'Duplicate event')}
                onClick={duplicate}
                disabled={full}
              >
                <Copy />
              </button>
              <button
                className="ic"
                aria-label={ui(isClip ? 'Delete clip' : 'Delete event')}
                title={ui(isClip ? 'Delete clip' : 'Delete event')}
                onClick={() => open({ name: 'remove', id: active.id })}
              >
                <Trash2 />
              </button>
              <button
                className="ic"
                aria-label={ui('Create task')}
                title={ui('Create task')}
                onClick={() =>
                  w.startTask({ title: active.name, note: '', target: { kind: mode, id: active.id } })
                }
              >
                <ListPlus />
              </button>
              <button
                className="sf-btn push"
                aria-label={ui('Export engine pack')}
                title={ui('Export engine pack')}
                onClick={() => open({ name: 'export', id: active.id })}
              >
                <Download />
                <span>{ui('Export')}</span>
              </button>
            </div>
            {'times' in active ? (
              <CreativeClip
                key={active.id}
                project={w.id}
                media={media}
                sheets={sheets}
                clip={active}
                update={update}
                openEvent={(id) => focus('cue', id)}
                events={library.events.filter((e) => e.clip === active.id)}
                createEvent={
                  w.usesSoundMix || library.events.length >= maxEvents
                    ? undefined
                    : (frame) => open({ name: 'new', mode: 'cue', anchor: { clip: active, frame } })
                }
              />
            ) : (
              <CreativeEvent
                key={active.id}
                w={w}
                event={active}
                media={media}
                sounds={sounds}
                update={update}
                openLibrary={libraryTab}
                openClip={(id) => focus('clip', id)}
                openScreen={(id, layer) => {
                  w.selectScreenLayer(layer ?? '');
                  go('ui-hud', id);
                }}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="mc-empty as-blank">
          <Icon />
          <h2>{ui(isClip ? 'Make a sprite clip' : 'Build an event')}</h2>
          <p>
            {ui(
              isClip
                ? 'Start with a sprite sheet from Assets or import a new image. Choose its grid, frame range and timing.'
                : 'Play sounds together, time them to an animation frame or highlight a Game UI control.',
            )}
          </p>
          <div className="sf-line">
            {action}
            <button className="sf-btn primary" onClick={() => open({ name: 'new', mode })}>
              {ui(isClip ? 'Choose sheet' : 'Create event')}
            </button>
          </div>
        </div>
      )}
      {dialog?.name === 'new' && (
        <NewCreative
          w={w}
          mode={dialog.mode}
          sheets={sheets}
          sounds={sounds}
          anchor={dialog.anchor}
          close={() => open(undefined)}
          opened={focus}
        />
      )}
      {dialog?.name === 'export' && active?.id === dialog.id && (
        <ExportCreative w={w} mode={mode} id={active.id} close={() => open(undefined)} />
      )}
      {dialog?.name === 'remove' && active?.id === dialog.id && (
        <Dialog title={ui(isClip ? 'Delete clip' : 'Delete event')} close={() => open(undefined)}>
          <div className="sf-stack">
            <b>{active.name || ui('Untitled')}</b>
            <p>
              {ui(
                isClip
                  ? 'Linked events keep their sounds and UI cues. The sheet stays in Assets.'
                  : 'The original sounds, clips and layouts stay in the project.',
              )}
            </p>
            <div className="sf-line">
              <button className="sf-btn" onClick={() => open(undefined)}>
                {ui('Cancel')}
              </button>
              <button className="sf-btn push danger" onClick={() => remove(active.id)}>
                {ui('Delete')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
