import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, FileUp, Music, Plus, Trash2, Volume2, VolumeX } from 'lucide-react';
import { cueOffset, maxTracks, newTrack } from '../../projects/creative.mjs';
import { paintedLayers } from '../../projects/screen-layout.mjs';
import { useText } from '../language';
import { NumberField } from './ScreenResponsive';
import {
  importedAsset,
  MediaPicker,
  preferred,
  type Cue,
  type Track,
  type Versions,
} from './CreativeDialogs';
import { CuePlayer, useVoices } from './CreativePreview';
import { type DesignAsset, type ScreenLayer, message } from './api';
import { importAudio } from './sound-preview';
import { Waveform } from './Waveform';
import type { Workspace } from './workspace';

function Volume({ label, gain, change }: { label: string; gain: number; change: (n: number) => void }) {
  return (
    <label className="mc-volume">
      {label}
      <input
        type="range"
        min={0}
        max={100}
        aria-label={label}
        value={gain}
        onChange={(e) => change(+e.target.value)}
      />
      <output>{gain}%</output>
    </label>
  );
}

export function CreativeEvent({
  w,
  event,
  media,
  sounds,
  update,
  openClip,
  openScreen,
  openLibrary,
}: {
  w: Workspace;
  event: Cue;
  media: Versions;
  sounds: DesignAsset[];
  update: (changes: Partial<Cue>, group?: string) => void;
  openClip: (id: string) => void;
  openScreen: (screen: string, layer?: string) => void;
  openLibrary: () => void;
}) {
  const ui = useText();
  const audio = useVoices(w.id, event, media);
  const clip = w.plan.creative?.clips.find((c) => c.id === event.clip);
  const screen = w.interfaces.find((s) => s.id === event.screen);
  const layers = useMemo(() => paintedLayers(screen?.layout) as ScreenLayer[], [screen?.layout]);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [error, fail] = useState(''),
    [busy, working] = useState(false);
  const full = event.tracks.length >= maxTracks;
  const ready = preferred(w.audioAsset) ?? preferred(sounds[0]);
  function patch(track: Track, changes: Partial<Track>, group?: string) {
    update(
      { tracks: event.tracks.map((t) => (t.id === track.id ? { ...t, ...changes } : t)) },
      group && track.id + ':' + group,
    );
  }
  async function addFile(file: File) {
    if (full || busy) return;
    working(true);
    fail('');
    try {
      const { sample } = await importAudio(w.id, file);
      if (!mounted.current) return;
      const p = w.editor.latest.current.plan;
      const c = p.creative;
      if (!c || p !== w.plan || (p.assets && p.assets.length >= 300))
        throw Error(ui('The project changed. Try again.'));
      const asset = importedAsset(file, sample, 'wav');
      const track = newTrack(asset.versions[0].id);
      w.change({
        ...p,
        assets: [...(p.assets ?? []), asset],
        creative: {
          ...c,
          events: c.events.map((e) => (e.id === event.id ? { ...e, tracks: [...e.tracks, track] } : e)),
        },
      });
    } catch (e) {
      if (mounted.current) fail(message(e));
    } finally {
      if (mounted.current) working(false);
    }
  }
  return (
    <>
      <section className="mc-studio mc-event">
        <CuePlayer project={w.id} media={media} clip={clip} event={event} screen={screen} sounds={audio} />
        <div className="mc-tracks">
          <div className="sf-line mc-track-header">
            <h3>
              {ui('Tracks')} · {event.tracks.length}
            </h3>
            <button
              className="sf-btn push"
              disabled={busy || full || (w.plan.assets?.length ?? 0) >= 300}
              onClick={() => input.current?.click()}
            >
              <FileUp />
              {ui(busy ? 'Working…' : 'Import audio')}
            </button>
            <input
              ref={input}
              type="file"
              hidden
              aria-label={ui('Track file')}
              accept="audio/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void addFile(file);
              }}
            />
            {sounds.length > 0 ? (
              <button
                className="sf-btn"
                disabled={busy || full}
                onClick={() => update({ tracks: [...event.tracks, newTrack(ready)] })}
              >
                <Plus />
                {ui('Add track')}
              </button>
            ) : (
              <button className="sf-btn" onClick={openLibrary}>
                <Music />
                {ui('Sound library')}
              </button>
            )}
          </div>
          {error && (
            <small role="alert" className="problem">
              {error}
            </small>
          )}
          {!event.tracks.length && (
            <small>{ui('Layer up to eight sounds. Play the event to audition them together.')}</small>
          )}
          {event.tracks.map((t, i) => (
            <div className="mc-track" role="group" aria-label={ui('Track') + ' ' + (i + 1)} key={t.id}>
              <div className="mc-track-top sf-line">
                <button
                  className="ic"
                  aria-pressed={t.muted}
                  aria-label={ui(t.muted ? 'Unmute track' : 'Mute track')}
                  title={ui(t.muted ? 'Unmute track' : 'Mute track')}
                  onClick={() => patch(t, { muted: !t.muted })}
                >
                  {t.muted ? <VolumeX /> : <Volume2 />}
                </button>
                <MediaPicker
                  label={ui('Track') + ' ' + (i + 1)}
                  items={sounds}
                  value={t.audio}
                  change={(audio) => patch(t, { audio })}
                />
                <button
                  className="ic"
                  aria-label={ui('Remove track')}
                  title={ui('Remove track')}
                  onClick={() => update({ tracks: event.tracks.filter((row) => row.id !== t.id) })}
                >
                  <Trash2 />
                </button>
              </div>
              <div className="mc-track-bottom">
                <Waveform pcm={audio?.voices.get(t.id)} />
                <Volume label={ui('Volume')} gain={t.gain} change={(gain) => patch(t, { gain }, 'gain')} />
                <NumberField
                  label={ui('Pitch (st)')}
                  value={t.pitch}
                  min={-12}
                  max={12}
                  set={(pitch) => patch(t, { pitch })}
                />
                <NumberField
                  label={ui('Delay (ms)')}
                  value={t.delay}
                  min={0}
                  max={5000}
                  set={(delay) => patch(t, { delay })}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
      <aside className="mc-inspector mc-fields">
        <h3>{ui('Mix')}</h3>
        <Volume
          label={ui('Master volume')}
          gain={event.master}
          change={(master) => update({ master }, 'master')}
        />
        <h3>{ui('Animation trigger')}</h3>
        <label>
          {ui('Sprite clip')}
          <select
            aria-label={ui('Sprite clip')}
            value={event.clip ?? ''}
            onChange={(e) => update({ clip: e.target.value || null, frame: 0 })}
          >
            <option value="">{ui('None')}</option>
            {w.plan.creative?.clips.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name || ui('Untitled')}
              </option>
            ))}
          </select>
        </label>
        {clip ? (
          <>
            <NumberField
              label={ui('Trigger frame')}
              min={1}
              max={clip.times.length}
              value={event.frame + 1}
              set={(n) => update({ frame: n - 1 })}
            />
            <div className="sf-line">
              <small>
                {cueOffset(clip, event)} ms · {clip.times.length} {ui('Frames')}
              </small>
              <button className="chat-link push" onClick={() => openClip(clip.id)}>
                {ui('Edit clip')}
                <ArrowUpRight />
              </button>
            </div>
          </>
        ) : (
          <small>{ui('Without a clip the event starts immediately.')}</small>
        )}
        <h3>{ui('UI cue')}</h3>
        <label>
          {ui('Screen')}
          <select
            aria-label={ui('Screen')}
            value={event.screen ?? ''}
            onChange={(e) => update({ screen: e.target.value || null, layer: null })}
          >
            <option value="">{ui('None')}</option>
            {w.interfaces
              .filter((s) => s.layout || s.id === event.screen)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title || ui('Untitled')}
                </option>
              ))}
          </select>
        </label>
        {screen ? (
          <>
            <label>
              {ui('Target layer')}
              <select
                aria-label={ui('Target layer')}
                value={event.layer ?? ''}
                onChange={(e) => update({ layer: e.target.value || null })}
              >
                <option value="">{ui('Entire screen')}</option>
                {event.layer && !layers.some((l) => l.id === event.layer) && (
                  <option value={event.layer} disabled>
                    {ui('Hidden layer')}
                  </option>
                )}
                {layers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name || l.kind}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {ui('Effect')}
              <select
                aria-label={ui('Effect')}
                value={event.effect}
                onChange={(e) => update({ effect: e.target.value as Cue['effect'] })}
              >
                <option value="pulse">{ui('Pulse')}</option>
                <option value="flash">{ui('Flash')}</option>
                <option value="shake">{ui('Shake')}</option>
              </select>
            </label>
            <button className="chat-link" onClick={() => openScreen(screen.id, event.layer ?? undefined)}>
              {ui('Edit layout')}
              <ArrowUpRight />
            </button>
          </>
        ) : (
          <small>{ui('Choose a Game UI layout to preview feedback on a screen or layer.')}</small>
        )}
      </aside>
    </>
  );
}
