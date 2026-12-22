import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createStore } from '../projects/store.mjs';
import { createGames } from '../projects/games.mjs';
import { saveSample, encodeMix, importMix, verifyMix, loadSample } from '../projects/audio-files.mjs';
import {
  checkWave,
  encodeWav,
  defaultMix,
  events,
  cueSamples,
  sampleRate,
  maxClip,
} from '../projects/hotaru-audio.mjs';
import { soundMix, soundsSchema, starterMix } from '../projects/sounds.mjs';
import { digest } from '../projects/files.mjs';

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'studio-cues-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const item = store.create('Local audio');
  const dir = store.folder(item.id);
  const wav = Buffer.from(encodeWav(cueSamples('talk', starterMix.events.talk)));
  const key = saveSample(dir, wav);
  const mix = structuredClone(starterMix);
  mix.events.close = { ...mix.events.close, instrument: 'sample', sample: key, name: 'sound.wav' };
  const bank = {
    draft: mix,
    applied: starterMix,
    previous: starterMix,
    favorites: ['close'],
    takes: [{ id: randomUUID(), name: 'Saved', event: 'close', recipe: mix.events.close }],
  };
  return { root, store, item, dir, key, wav, mix, bank };
}
test('each event has deterministic non-silent bounded samples and a decodable WAV header', () => {
  assert.deepEqual(defaultMix, starterMix);
  assert.deepEqual(Object.keys(starterMix.events), events);
  for (const k of events) {
    const cue = starterMix.events[k],
      pcm = cueSamples(k, cue);
    assert.equal(pcm[0], 0);
    assert.ok(pcm.at(-1) === 0);
    assert.ok(pcm.every((n) => Number.isFinite(n) && Math.abs(n) < 1));
    assert.ok(pcm.some((n) => Math.abs(n) > 0.01));
    assert.equal(digest(encodeWav(pcm)), digest(encodeWav(cueSamples(k, cue))));
    assert.ok(checkWave(encodeWav(pcm)));
    assert.ok(cueSamples(k, { ...cue, gain: 0 }).every((n) => n === 0));
  }
});
test('WAV validation checks the exact canonical structure, format, duration and sample rate', (t) => {
  const { wav } = workspace(t);
  for (const offset of [0, 4, 8, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40]) {
    const modified = Buffer.from(wav);
    modified[offset] ^= 255;
    assert.equal(checkWave(modified), false);
  }
  assert.equal(checkWave(encodeWav(new Float32Array(maxClip + 1))), false);
  assert.equal(checkWave(encodeWav(new Float32Array(sampleRate * 0.01))), false);
  assert.equal(checkWave(wav.subarray(0, -1)), false);
});
test('imported clips are stored once, verified on recovery and bound to the selected mix', (t) => {
  const { item, store, dir, key, wav, mix, bank } = workspace(t);
  const saved = store.save(item.id, item.revision, { ...item.plan, sounds: bank });
  const backup = store.backup(item.id, saved.plan);
  assert.deepEqual(Object.keys(backup.samples), [key]);
  const clone = store.copy(backup);
  assert.deepEqual(loadSample(store.folder(clone.id), key), wav);
  assert.deepEqual(clone.plan.sounds, saved.plan.sounds);
  const pack = JSON.parse(encodeMix(mix, (k) => loadSample(dir, k)));
  assert.deepEqual(importMix(pack, dir), mix);
  verifyMix(mix, (k) => loadSample(dir, k));
  assert.equal(
    cueSamples('close', { ...mix.events.close, pitch: 12 }, wav).length,
    Math.ceil((wav.length - 44) / 4),
  );
  const bad = Buffer.from(wav);
  bad[211] ^= 255;
  backup.samples[key] = bad.toString('base64');
  assert.throws(() => store.copy(backup), /version/);
  assert.throws(() => importMix({ ...pack, samples: {} }, dir));
  assert.throws(() => store.copy({ ...backup, samples: {} }));
  assert.throws(() =>
    createGames(store).applyMix(item.id, { revision: saved.revision, build: '1'.repeat(64) }),
  );
  writeFileSync(join(dir, 'samples', key + '.wav'), bad);
  assert.throws(() => store.backup(saved.id, saved.plan), /damaged/);
  assert.deepEqual(loadSample(store.folder(clone.id), key), wav);
});
test('untrusted mixes cannot request new events, high gain, external assets or unbounded playback', (t) => {
  const { bank } = workspace(t);
  for (const mutate of [
    (b) => (b.draft.events.talk.url = 'https://example.invalid'),
    (b) => (b.draft.events.talk.pitch = 50),
    (b) => (b.draft.events.close.sample = '../../bad'),
    (b) => (b.draft.events.light.gain = 101),
    (b) => (b.draft.events.step.delay = -50),
    (b) => (b.draft.master = 123),
    (b) => (b.draft.events.river.tempo = 0),
    (b) => delete b.draft.events.river,
    (b) => (b.draft.events.extra = b.draft.events.step),
    (b) => b.takes.push(b.takes[0]),
    (b) => b.favorites.push(b.favorites[0]),
  ]) {
    const copy = structuredClone(bank);
    mutate(copy);
    assert.equal(soundsSchema.safeParse(copy).success, false, String(mutate));
  }
  assert.throws(() => soundMix.parse({ ...starterMix, paths: [] }));
});
