// The isolated game and Sounds use the same synthesis and playback functions.
// No network, microphone, file paths or device settings are used here.
export const sampleRate = 24000;
export const events = /** @type {const} */ (['music', 'river', 'step', 'talk', 'light', 'wish', 'close']);
export const loops = (key) => key === 'music' || key === 'river';
export const defaultMix = {
  format: 'hotaru-sounds-1',
  master: 78,
  events: {
    music: { instrument: 'koto', gain: 35, pitch: 0, tempo: 100, delay: 0 },
    river: { instrument: 'water', gain: 24, pitch: 0, tempo: 100, delay: 0 },
    step: { instrument: 'wood', gain: 42, pitch: 0, tempo: 100, delay: 0 },
    talk: { instrument: 'chime', gain: 63, pitch: 0, tempo: 100, delay: 0 },
    light: { instrument: 'bell', gain: 70, pitch: 0, tempo: 100, delay: 30 },
    wish: { instrument: 'koto', gain: 72, pitch: 0, tempo: 100, delay: 80 },
    close: { instrument: 'wood', gain: 39, pitch: 7, tempo: 100, delay: 0 },
  },
};
export const maxClip = sampleRate * 20;
export function encodeWav(data) {
  const bytes = new Uint8Array(44 + data.length * 2);
  const h = new DataView(bytes.buffer);
  function word(n, v) {
    h.setUint16(n, v, true);
  }
  function size(n, v) {
    h.setUint32(n, v, true);
  }
  function text(n, s) {
    for (let i = 0; i < s.length; i++) bytes[n + i] = s.charCodeAt(i);
  }
  text(0, 'RIFF');
  size(4, bytes.length - 8);
  text(8, 'WAVEfmt ');
  size(16, 16);
  word(20, 1);
  word(22, 1);
  size(24, sampleRate);
  size(28, sampleRate * 2);
  word(32, 2);
  word(34, 16);
  text(36, 'data');
  size(40, bytes.length - 44);
  for (let i = 0; i < data.length; i++)
    h.setInt16(44 + 2 * i, Math.round(32767 * Math.max(-1, Math.min(1, data[i]))), true);
  return bytes;
}
export function checkWave(bytes) {
  if (!bytes || bytes.length < 44 + sampleRate * 0.04 || bytes.length > 44 + maxClip * 2 || bytes.length % 2)
    return false;
  const h = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (i) => h.getUint16(i, true),
    size = (i) => h.getUint32(i, true);
  return (
    size(0) === 0x46464952 &&
    size(4) === bytes.length - 8 &&
    size(8) === 0x45564157 &&
    size(12) === 0x20746d66 &&
    size(16) === 16 &&
    word(20) === 1 &&
    word(22) === 1 &&
    size(24) === sampleRate &&
    size(28) === sampleRate * 2 &&
    word(32) === 2 &&
    word(34) === 16 &&
    size(36) === 0x61746164 &&
    size(40) === bytes.length - 44
  );
}
function fromWav(bytes, pitch) {
  if (!checkWave(bytes)) throw Error('Invalid audio file');
  const view = new DataView(bytes.buffer, bytes.byteOffset + 44, bytes.length - 44);
  const n = view.byteLength / 2;
  const out = new Float32Array(Math.ceil(n / pitch));
  const value = (i) => view.getInt16(i * 2, true) / 32768;
  for (let i = 0; i < out.length; i++) {
    const p = i * pitch,
      k = Math.floor(p);
    out[i] = value(k) + (value(Math.min(n - 1, k + 1)) - value(k)) * (p - k);
  }
  return out;
}
const notes = {
  talk: [72, 76],
  light: [74, 78, 81, 86],
  wish: [69, 76, 78, 83, 88, 86],
  close: [69],
  step: [51],
  river: [62, 69, 74, 76],
  // Original pentatonic phrase. Nulls leave room between the two answers.
  music: [
    50,
    57,
    62,
    null,
    66,
    69,
    71,
    null,
    64,
    62,
    null,
    57,
    54,
    57,
    62,
    66,
    76,
    null,
    74,
    69,
    66,
    null,
    64,
    62,
    null,
    57,
    64,
    62,
    59,
    null,
    57,
    null,
  ],
};
function synth(key, instrument, pitch, tempo) {
  const seq = notes[key],
    loop = loops(key);
  const spacing = (key === 'music' ? 0.375 : key === 'river' ? 1.5 : key === 'wish' ? 0.22 : 0.135) / tempo;
  const tail =
    instrument === 'wood' ? 0.16 : instrument === 'koto' ? 1.75 : instrument === 'bell' ? 2.3 : 1.18;
  const length = loop ? spacing * seq.length : spacing * (seq.length - 1) + tail;
  const out = new Float32Array(Math.round(length * sampleRate));
  let seed = 93767;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  if (instrument === 'water') {
    let low = 0,
      spark = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / sampleRate,
        noise = random();
      low += (noise - low) * 0.068 * pitch;
      spark += (noise - spark) * 0.31 * pitch;
      const motion =
        0.74 +
        0.14 * Math.sin(((2 * Math.PI * t) / length) * 3) +
        0.12 * Math.sin(((2 * Math.PI * t) / length) * 5);
      out[i] = (low * 0.86 + (noise - spark) * 0.07) * motion * (loop ? 1 : Math.exp(-3.8 * t));
    }
    return out;
  }
  // Render each pitch once. A damped sinusoid has a second-order
  // recurrence, so a long phrase needs no per-sample trig or exponentials.
  const cache = new Map();
  function tone(midi) {
    const wave = new Float32Array(Math.round(tail * sampleRate));
    const freq = 440 * 2 ** ((midi - 69) / 12) * pitch;
    const wood = instrument === 'wood',
      pluck = instrument === 'koto';
    const partials = wood
      ? [
          [1, 1, 39],
          [1.57, 0.34, 47],
          [2.57, 0.3, 52],
        ]
      : pluck
        ? [
            [1, 1, 3.7],
            [2.004, 0.47, 7.7],
            [3.005, 0.26, 10.7],
          ]
        : instrument === 'bell'
          ? [
              [1, 0.75, 2.5],
              [2.71, 0.22, 7.5],
              [0.997, 0.23, 2.5],
            ]
          : [
              [1, 1, 5],
              [2.003, 0.14, 10],
            ];
    for (const [ratio, level, decay] of partials) {
      const angle = (2 * Math.PI * freq * ratio) / sampleRate,
        r = Math.exp(-decay / sampleRate);
      const a = 2 * r * Math.cos(angle),
        b = r * r;
      let prev = 0,
        y = level * r * Math.sin(angle);
      for (let i = 1; i < wave.length; i++) {
        wave[i] += y;
        const next = a * y - b * prev;
        prev = y;
        y = next;
      }
    }
    const attack = sampleRate * (wood ? 0.002 : pluck ? 0.004 : 0.012);
    let noise = wood ? 0.58 : pluck ? 0.16 : 0;
    const fade = Math.exp(-100 / sampleRate);
    for (let i = 0; i < wave.length; i++) {
      if (noise > 0.0001) {
        wave[i] += random() * noise;
        noise *= fade;
      }
      wave[i] *= Math.min(1, i / attack, (wave.length - i) / 80);
    }
    return wave;
  }
  function strike(midi, start, volume) {
    const at = Math.round(start * sampleRate);
    if (!cache.has(midi)) cache.set(midi, tone(midi));
    const wave = cache.get(midi);
    for (let i = 0; i < wave.length; i++) {
      const k = loop ? (at + i) % out.length : at + i;
      if (k >= out.length) break;
      out[k] += wave[i] * volume;
    }
  }
  for (let i = 0; i < seq.length; i++) {
    const n = seq[i];
    if (n === null) continue;
    const t = spacing * i;
    strike(n, t, key === 'music' ? (i % 4 === 0 ? 0.85 : 0.61) : 0.75);
    if (key === 'music' && instrument !== 'wood') {
      if (i % 8 === 0) strike([38, 35, 31, 33][i / 8], t, 0.49);
      strike(n, t + 0.19, 0.08);
    }
  }
  return out;
}
export function cueSamples(event, recipe, bytes) {
  if (
    !events.includes(event) ||
    !Number.isInteger(recipe.pitch) ||
    Math.abs(recipe.pitch) > 12 ||
    !Number.isInteger(recipe.tempo) ||
    recipe.tempo < 50 ||
    recipe.tempo > 160 ||
    !Number.isInteger(recipe.gain) ||
    recipe.gain < 0 ||
    recipe.gain > 100 ||
    !Number.isInteger(recipe.delay) ||
    recipe.delay < 0 ||
    recipe.delay > 600
  )
    throw Error('Invalid sound settings');
  const pitch = 2 ** (recipe.pitch / 12);
  const data =
    recipe.instrument === 'sample'
      ? fromWav(bytes, pitch)
      : synth(event, recipe.instrument, pitch, recipe.tempo / 100);
  const gain = (recipe.gain / 100) * (recipe.instrument === 'sample' ? 0.45 : 0.33);
  const edge = recipe.instrument === 'water' ? 200 : 50;
  for (let i = 0; i < data.length; i++) {
    const fade = Math.min(1, i / edge, (data.length - 1 - i) / edge);
    data[i] = Math.tanh(data[i]) * gain * fade;
  }
  return data;
}
export function startVoice(context, destination, data, loop, delay = 0) {
  const source = context.createBufferSource();
  const buffer = context.createBuffer(1, data.length, sampleRate);
  buffer.getChannelData(0).set(data);
  source.buffer = buffer;
  source.loop = loop;
  source.connect(destination);
  source.start(context.currentTime + delay / 1000);
  return source;
}
export function startMix(context, config) {
  if (
    !Number.isInteger(config.master) ||
    config.master < 0 ||
    config.master > 100 ||
    config.format !== 'hotaru-sounds-1'
  )
    throw Error('Invalid mix');
  const master = context.createGain();
  master.gain.value = config.master / 100;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -8;
  limiter.ratio.value = 12;
  master.connect(limiter).connect(context.destination);
  const voices = new Map(),
    cache = new Map();
  function trigger(key) {
    if (!events.includes(key)) return;
    const recipe = config.events[key];
    if (!recipe.gain) return;
    if (!cache.has(key)) {
      const sample =
        recipe.sample && Uint8Array.from(atob(config.samples[recipe.sample]), (ch) => ch.charCodeAt(0));
      cache.set(key, cueSamples(key, recipe, sample));
    }
    voices.get(key)?.stop();
    const source = startVoice(context, master, cache.get(key), loops(key), recipe.delay);
    voices.set(key, source);
    source.onended = () => {
      source.disconnect();
      if (voices.get(key) === source) voices.delete(key);
    };
  }
  function stop() {
    for (const voice of voices.values()) voice.stop();
    voices.clear();
    master.disconnect();
    limiter.disconnect();
  }
  trigger('river');
  trigger('music');
  return { trigger, stop };
}
