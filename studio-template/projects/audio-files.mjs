import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { checkWave, maxClip, events, cueSamples } from './hotaru-audio.mjs';
import { audioPack, soundMix, samplesOf } from './sounds.mjs';
import { requireThat, directory, readFile, digest, writeAtomic } from './files.mjs';

export const waveLimit = 44 + maxClip * 2;
export const soundLimit = 10 * 1024 * 1024;
function sampleFile(folder, key) {
  requireThat(/^[a-f0-9]{64}$/.test(key), 'Invalid sample.');
  return join(directory(join(folder, 'samples')), key + '.wav');
}
export function loadSample(folder, key) {
  const data = readFile(sampleFile(folder, key), waveLimit);
  requireThat(digest(data) === key && checkWave(data), 'This audio clip is missing or damaged.', 422);
  return data;
}
export function saveSample(folder, data) {
  requireThat(checkWave(data), 'Use mono PCM at 24 kHz, up to 20 seconds.', 422);
  const key = digest(data);
  const file = sampleFile(folder, key);
  if (!existsSync(file) || digest(readFile(file, waveLimit)) !== key) writeAtomic(file, data);
  return key;
}
export function decodeSample(encoded) {
  requireThat(
    typeof encoded === 'string' &&
      encoded.length <= 4 * Math.ceil(waveLimit / 3) &&
      /^[a-zA-Z0-9+/]+={0,2}$/.test(encoded),
    'Invalid audio data.',
    422,
  );
  const bytes = Buffer.from(encoded, 'base64');
  requireThat(checkWave(bytes) && bytes.toString('base64') === encoded, 'Invalid WAV data.', 422);
  return bytes;
}
export function readClips(workspace, samples, other = []) {
  const expected = new Set([...samplesOf(workspace), ...other]);
  requireThat(Object.keys(samples).length === expected.size, 'Unexpected set of audio clips.', 422);
  const data = new Map();
  for (const id of expected) {
    const bytes = decodeSample(samples[id]);
    requireThat(digest(bytes) === id, 'Audio clip does not match this version.', 422);
    data.set(id, bytes);
  }
  return data;
}
export function encodeMix(data, read) {
  const mix = soundMix.parse(data),
    samples = {};
  for (const key of samplesOf({ draft: mix })) samples[key] = read(key).toString('base64');
  return Buffer.from(JSON.stringify({ ...mix, samples }));
}
export function importMix(input, folder) {
  const { samples = {}, ...mix } = audioPack.parse(input);
  const clips = readClips({ draft: mix }, samples);
  for (const bytes of clips.values()) saveSample(folder, bytes);
  return mix;
}
export function verifyMix(mix, read) {
  const data = soundMix.parse(mix);
  for (const key of events) {
    const value = data.events[key];
    const pcm = cueSamples(key, value, value.sample ? read(value.sample) : null);
    requireThat(
      pcm.length > 0 && pcm.every((n) => Number.isFinite(n) && Math.abs(n) <= 1),
      'Sound could not be rendered.',
      422,
    );
  }
}
