import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AudioLines, Play, Square } from 'lucide-react';
import { clipDuration, frameIndex, cueOffset } from '../../projects/creative.mjs';
import { paintedLayers } from '../../projects/screen-layout.mjs';
import { sampleRate } from '../../projects/hotaru-audio.mjs';
import { voiceSamples } from '../../projects/creative-wave.mjs';
import { showFeedback, cueEffectMs } from '../../engines/cues/player.mjs';
import { useText } from '../language';
import { message, request, projectPath, type ScreenLayout, type ScreenLayer, type Section } from './api';
import { useScreenArt } from './ScreenStage';
import { drawScreen } from './screenDrawing';
import { useSheet, drawCell } from './CreativeClip';
import type { Cue, Clip, Versions } from './CreativeDialogs';
import { Waveform } from './Waveform';

export type Voices = Map<string, Float32Array>;

export function useVoices(project: string, event: Cue, media: Versions) {
  const sequence = JSON.stringify(
    event.tracks.flatMap((t) => {
      const entry = t.audio && media.get(t.audio);
      return entry ? [{ id: t.id, hash: entry.version.blob, pitch: t.pitch }] : [];
    }),
  );
  const [load, update] = useState<{ sequence: string; voices: Voices; error?: string }>();
  const old = useRef(new Map<string, { bytes: Uint8Array; pitch: number; pcm: Float32Array }>());
  useEffect(() => {
    const ctrl = new AbortController();
    const tracks = JSON.parse(sequence) as { id: string; hash: string; pitch: number }[];
    const files = new Map<string, Promise<Uint8Array>>();
    const current = old.current;
    const next = new Map<string, { bytes: Uint8Array; pitch: number; pcm: Float32Array }>();
    const reload = async (hash: string) => {
      const res = await request(projectPath(project) + '/samples/' + hash, undefined, ctrl.signal);
      return new Uint8Array(await res.arrayBuffer());
    };
    Promise.all(
      tracks.map(async ({ id, hash, pitch }) => {
        const key = hash + '/' + pitch;
        const last = current.get(key);
        const bytes = last?.bytes ?? [...current].find(([k]) => k.startsWith(hash + '/'))?.[1].bytes;
        if (!bytes && !files.has(hash)) files.set(hash, reload(hash));
        const wav = bytes ?? (await files.get(hash)!);
        ctrl.signal.throwIfAborted();
        if (!next.has(key)) next.set(key, last ?? { bytes: wav, pitch, pcm: voiceSamples(wav, pitch) });
        return [id, next.get(key)!.pcm] as const;
      }),
    )
      .then((rows) => {
        if (ctrl.signal.aborted) return;
        old.current = next;
        update({ sequence, voices: new Map(rows) });
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) update({ sequence, voices: new Map(), error: message(e) });
      });
    return () => ctrl.abort();
  }, [project, sequence]);
  return load?.sequence === sequence ? load : undefined;
}

function UiStage({
  project,
  frame,
  layer,
  target,
}: {
  project: string;
  frame: ScreenLayout;
  layer?: ScreenLayer;
  target: RefObject<HTMLCanvasElement | null>;
}) {
  const art = useScreenArt(project, frame);
  const root = useRef<HTMLCanvasElement>(null);
  const ui = useText();
  useLayoutEffect(() => {
    const canvas = root.current,
      feedback = target.current;
    if (!canvas || !feedback) return;
    drawScreen(canvas, frame, art.decoded);
    const { x, y, width, height } = layer ?? { x: 0, y: 0, width: frame.width, height: frame.height };
    feedback.width = width;
    feedback.height = height;
    feedback.getContext('2d')!.drawImage(canvas, x, y, width, height, 0, 0, width, height);
  }, [frame, layer, art.decoded]);
  return (
    <div className="mc-ui-preview">
      <div
        style={{
          width: 'min(100cqw, ' + (100 * frame.width) / frame.height + 'cqh)',
          aspectRatio: frame.width + '/' + frame.height,
        }}
      >
        <canvas width={frame.width} height={frame.height} ref={root} aria-label={ui('UI cue preview')} />
        <canvas
          aria-hidden="true"
          ref={target}
          style={
            layer
              ? {
                  left: (100 * layer.x) / frame.width + '%',
                  top: (100 * layer.y) / frame.height + '%',
                  width: (100 * layer.width) / frame.width + '%',
                  height: (100 * layer.height) / frame.height + '%',
                }
              : undefined
          }
        />
      </div>
      {!art.ready && <small>{ui(art.failed ? 'Cannot read image' : 'Loading…')}</small>}
    </div>
  );
}

type Playback = { cancel: () => void; gains: Map<string, GainNode> };
export function CuePlayer({
  project,
  event,
  clip,
  media,
  screen,
  sounds,
}: {
  project: string;
  event: Cue;
  clip?: Clip;
  media: Versions;
  screen?: Section;
  sounds: ReturnType<typeof useVoices>;
}) {
  const ui = useText();
  const { image, error } = useSheet(project, clip, media);
  const canvas = useRef<HTMLCanvasElement>(null),
    target = useRef<HTMLCanvasElement>(null),
    bar = useRef<HTMLDivElement>(null);
  const time = useRef<HTMLOutputElement>(null);
  const [playing, play] = useState(false),
    [failure, fail] = useState('');
  const playback = useRef<Playback | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const offset = cueOffset(clip, event);
  const layers = useMemo(() => paintedLayers(screen?.layout) as ScreenLayer[], [screen?.layout]);
  const layer = layers.find((l) => l.id === event.layer);
  const active = event.tracks.filter((t) => !t.muted);
  const total = Math.ceil(
    Math.max(
      clipDuration(clip),
      offset + (screen ? cueEffectMs : 0),
      ...active.map((t) => offset + t.delay + ((sounds?.voices.get(t.id)?.length ?? 0) * 1000) / sampleRate),
    ),
  );
  const warning =
    error ||
    sounds?.error ||
    (event.layer && !layer
      ? ui('Choose a visible UI layer.')
      : active.some((t) => !t.audio)
        ? ui('Choose a sound for every active track.')
        : !total
          ? ui('Add a sound, sprite clip or UI cue first.')
          : '');
  const ready = !!sounds && (!clip || image) && active.every((t) => sounds.voices.has(t.id)) && !warning;
  const still = () => {
    if (canvas.current && clip && image) drawCell(canvas.current, clip, image, event.frame);
    if (bar.current) bar.current.style.setProperty('--elapsed', String(offset / Math.max(1, total)));
    if (time.current) time.current.value = offset + ' ms';
  };
  function stop() {
    playback.current?.cancel();
    playback.current = null;
    play(false);
    still();
  }
  const version = JSON.stringify([
    clip,
    event.frame,
    event.layer,
    event.effect,
    event.screen,
    sounds?.sequence,
    event.tracks.map((t) => t.delay),
  ]);
  useLayoutEffect(() => {
    stop();
    fail('');
    return () => {
      playback.current?.cancel();
      playback.current = null;
    };
  }, [version, image]);
  // Only the gain nodes move during a volume or mute adjustment. The other
  // tracks and the sprite stay on the same playback clock.
  useEffect(() => {
    const context = audio.current;
    if (!context) return;
    for (const t of event.tracks)
      playback.current?.gains
        .get(t.id)
        ?.gain.setTargetAtTime(t.muted ? 0 : (event.master * t.gain) / 10000, context.currentTime, 0.008);
  }, [event.tracks, event.master]);
  useEffect(
    () => () => {
      void audio.current?.close().catch(() => {});
      audio.current = null;
    },
    [],
  );
  function start() {
    if (playing) {
      stop();
      return;
    }
    if (!ready || !sounds) return;
    fail('');
    const gains = new Map<string, GainNode>();
    const sources: AudioBufferSourceNode[] = [];
    let raf = 0,
      animation: Animation | undefined;
    const run = (playback.current = {
      gains,
      cancel: () => {
        cancelAnimationFrame(raf);
        animation?.cancel();
        for (const s of sources) {
          s.stop();
          s.disconnect();
        }
        for (const g of gains.values()) g.disconnect();
      },
    });
    try {
      const context = sounds.voices.size ? (audio.current ??= new AudioContext()) : undefined;
      if (context) {
        void context.resume().catch((e) => {
          if (playback.current === run) {
            stop();
            fail(message(e));
          }
        });
        for (const t of event.tracks) {
          const pcm = sounds.voices.get(t.id);
          if (!pcm) continue;
          const voice = context.createBufferSource(),
            volume = context.createGain();
          const stream = context.createBuffer(1, pcm.length, sampleRate);
          stream.getChannelData(0).set(pcm);
          voice.buffer = stream;
          volume.gain.value = t.muted ? 0 : (event.master * t.gain) / 10000;
          voice.connect(volume).connect(context.destination);
          gains.set(t.id, volume);
          sources.push(voice);
        }
      }
      play(true);
      const clock = () => (context ? context.currentTime * 1000 : performance.now());
      const begin = clock() + (context ? 20 : 0);
      if (context)
        event.tracks
          .filter((t) => sounds.voices.has(t.id))
          .forEach((t, i) => sources[i].start((begin + offset + t.delay) / 1000));
      let index = -1;
      function tick() {
        if (playback.current !== run) return;
        const ms = Math.max(0, clock() - begin);
        if (ms >= offset && target.current && !animation)
          animation = showFeedback(target.current, event.effect);
        if (canvas.current && image && clip) {
          const f = frameIndex(clip, ms, false);
          if (index !== f) {
            drawCell(canvas.current, clip, image, f);
            index = f;
          }
        }
        if (bar.current) bar.current.style.setProperty('--elapsed', String(Math.min(1, ms / total)));
        if (time.current) time.current.value = Math.round(ms) + ' ms';
        if (ms >= total) {
          stop();
          return;
        }
        raf = requestAnimationFrame(tick);
      }
      tick();
    } catch (e) {
      stop();
      fail(message(e));
    }
  }
  return (
    <section className="mc-cue-preview">
      <div className="mc-stage mc-checker">
        {clip && image && (
          <div className="mc-sprite">
            <canvas aria-label={ui('Sprite preview')} ref={canvas} />
          </div>
        )}
        {screen?.layout && <UiStage project={project} frame={screen.layout} layer={layer} target={target} />}
        {!clip && !screen && (
          <div className="mc-audio-stage">
            {sounds?.voices.size ? <Waveform pcm={sounds.voices.values().next().value} /> : <AudioLines />}
          </div>
        )}
      </div>
      <div className="mc-controls sf-line">
        <button className="sf-btn primary" onClick={start} disabled={!playing && !ready}>
          {playing ? <Square /> : <Play />}
          {ui(playing ? 'Stop' : 'Play event')}
        </button>
        <div className="mc-time" ref={bar}>
          <i style={{ left: (offset / Math.max(1, total)) * 100 + '%' }} />
        </div>
        <small>
          <output ref={time}>{offset} ms</output> / {total} ms
        </small>
      </div>
      {(failure || warning) && (
        <small role="status" className={failure ? 'problem' : ''}>
          {failure || warning}
        </small>
      )}
    </section>
  );
}
