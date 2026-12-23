import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  sampleRate,
  events,
  encodeWav,
  maxClip,
  cueSamples,
  loops,
  startVoice,
} from '../../projects/hotaru-audio.mjs';
import { samplesOf } from '../../projects/sounds.mjs';
import { api, message, projectPath, request, type Mix, type SoundEvent } from './api';
import { textNow } from '../language';

export async function importAudio(project: string, file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error(textNow('Choose an audio clip up to 8 MB and 20 seconds.'));
  let decoded: AudioBuffer;
  try {
    decoded = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw Error(textNow('Could not decode this clip. Try a WAV file.'));
  }
  if (decoded.length > maxClip || decoded.length < sampleRate * 0.02)
    throw Error(textNow('Choose an audio clip up to 8 MB and 20 seconds.'));
  const mono = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / decoded.numberOfChannels;
  }
  return saveSamples(project, mono);
}
export function saveSamples(project: string, mono: Float32Array) {
  const data = encodeWav(mono);
  let binary = '';
  for (let i = 0; i < data.length; i += 16384) binary += String.fromCharCode(...data.subarray(i, i + 16384));
  return api<{ sample: string }>(projectPath(project) + '/sounds/clip', { wav: btoa(binary) });
}
export function useCues(project: string, mix: Mix) {
  const hashes = [...samplesOf({ draft: mix })].sort().join('/');
  const [media, store] = useState<Record<string, Uint8Array>>({});
  const [failure, fail] = useState('');
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    fail('');
    Promise.all(
      hashes
        .split('/')
        .filter(Boolean)
        .map(async (key) => {
          const res = await request(projectPath(project) + '/samples/' + key, undefined, signal);
          return [key, new Uint8Array(await res.arrayBuffer())] as const;
        }),
    )
      .then((rows) => {
        if (!signal.aborted) store(Object.fromEntries(rows));
      })
      .catch((e) => {
        if (!signal.aborted) fail(message(e));
      });
    return () => controller.abort();
  }, [hashes, project]);
  const cache = useRef(new Map<SoundEvent, { key: string; data: Float32Array }>());
  const tracks = useMemo(() => {
    const next: Partial<Record<SoundEvent, Float32Array>> = {};
    for (const event of events) {
      const recipe = mix.events[event];
      const sample = recipe.instrument === 'sample' ? media[recipe.sample] : undefined;
      if (recipe.instrument === 'sample' && !sample) continue;
      const key = JSON.stringify(recipe),
        last = cache.current.get(event);
      const data = last?.key === key ? last.data : cueSamples(event, recipe, sample);
      next[event] = data;
      cache.current.set(event, { data, key });
    }
    return next;
  }, [mix.events, media]);
  return { tracks, failure };
}

export function useAudition(
  mix: Mix,
  tracks: Partial<Record<SoundEvent, Float32Array>>,
  fail: (v: string) => void,
) {
  const device = useRef<AudioContext | null>(null);
  const output = useRef<GainNode | null>(null);
  const [muted, mute] = useState(false),
    [backing, back] = useState(false);
  const [playing, play] = useState<SoundEvent>();
  const stop = useCallback(() => play(undefined), []);
  const gain = muted ? 0 : mix.master / 100;
  const targetGain = useRef(gain);
  targetGain.current = gain;
  const sound = playing && tracks[playing];
  const delay = playing ? mix.events[playing].delay : 0;
  const music = backing && playing !== 'music' ? tracks.music : undefined;
  const audition = useCallback(
    (event: SoundEvent) => {
      fail('');
      if (playing === event) {
        stop();
        return;
      }
      try {
        const audio = (device.current ??= new AudioContext());
        void audio.resume().catch((e) => {
          stop();
          fail(message(e));
        });
        play(event);
      } catch (e) {
        fail(message(e));
      }
    },
    [playing, stop, fail],
  );
  useEffect(() => {
    const audio = device.current;
    if (!audio || !playing || !sound) return;
    const bus = audio.createGain();
    bus.gain.value = targetGain.current;
    bus.connect(audio.destination);
    output.current = bus;
    const voice = startVoice(audio, bus, sound, loops(playing), delay);
    const bed = music ? startVoice(audio, bus, music, true) : null;
    voice.onended = stop;
    return () => {
      voice.onended = null;
      voice.stop();
      voice.disconnect();
      bed?.stop();
      bed?.disconnect();
      bus.disconnect();
      output.current = null;
    };
  }, [playing, sound, music, delay, stop]);
  useEffect(() => {
    if (output.current && device.current)
      output.current.gain.setTargetAtTime(gain, device.current.currentTime, 0.008);
  }, [gain, playing, sound, music, delay]);
  useEffect(
    () => () => {
      void device.current?.close().catch(() => {});
      device.current = null;
    },
    [],
  );
  return { muted, mute, playing, stop, audition, backing, back };
}
