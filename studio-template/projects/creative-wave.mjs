import { checkWave, sampleRate } from './hotaru-audio.mjs';

// Studio preview and the engine pack share pitch and timing. Resample only
// when a version or pitch changes. Gain changes never re-decode a source.
export function voiceSamples(bytes, pitch) {
  if (!checkWave(bytes)) throw Error('Invalid audio file.');
  const view = new DataView(bytes.buffer, bytes.byteOffset + 44, bytes.byteLength - 44);
  const n = view.byteLength / 2;
  const ratio = 2 ** (pitch / 12);
  const count = Math.ceil(n / ratio);
  const pcm = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const index = i * ratio,
      pos = Math.min(n - 1, Math.floor(index));
    const a = view.getInt16(pos * 2, true);
    const b = view.getInt16(Math.min(n - 1, pos + 1) * 2, true);
    pcm[i] = (a + (b - a) * (index - pos)) / 32768;
  }
  return pcm;
}
// Offsets below are relative to the event, never to the start of an
// animation. This also keeps a cue on a late frame a small WAV file.
export function renderMix(event, voices) {
  let length = 0;
  const layers = [];
  for (const t of event.tracks) {
    if (t.muted) continue;
    const pcm = voices.get(t.id);
    if (!pcm) throw Error('Choose a sound for every active track.');
    const start = Math.round((t.delay * sampleRate) / 1000);
    layers.push({ pcm, start, gain: (t.gain * event.master) / 10000 });
    length = Math.max(length, pcm.length + start);
  }
  if (!length) return;
  const out = new Float32Array(length);
  for (const { start, pcm, gain } of layers)
    for (let i = 0; i < pcm.length; i++) out[start + i] += pcm[i] * gain;
  let peak = 0;
  for (const n of out) peak = Math.max(peak, Math.abs(n));
  return { pcm: out, peak };
}
