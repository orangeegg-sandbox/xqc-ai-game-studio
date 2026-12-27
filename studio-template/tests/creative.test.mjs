import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { unzipSync } from 'fflate';
import { digest } from '../projects/files.mjs';
import { emptyPlan, planSchema } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';
import { createObject } from '../projects/objects.mjs';
import {
  newClip,
  newEvent,
  newTrack,
  changeRange,
  clipDuration,
  cueOffset,
  frameIndex,
  frameBox,
  creativeExport,
} from '../projects/creative.mjs';
import { voiceSamples, renderMix } from '../projects/creative-wave.mjs';
import { creativePack } from '../projects/creative-pack.mjs';
import { sampleRate, encodeWav } from '../projects/hotaru-audio.mjs';
import { mergePlans } from '../projects/shared-plan.mjs';
import { selectionSchema } from '../projects/targets.mjs';
import { emptyScreen, makeLayer } from '../projects/screen-layout.mjs';
import { agentPlan, visibility } from '../projects/audience.mjs';
import { projectContext, sources } from '../projects/project-context.mjs';
import { proposeProject } from '../projects/project-tools.mjs';
import { localPlan } from '../projects/local-planner.mjs';
import { selectionContext } from '../projects/selection.mjs';
import { retainLinks } from '../projects/design.mjs';
import { lanternSheet, wave } from '../scripts/creative-fixture.mjs';

const sprite = lanternSheet(),
  audio = wave();
function scene() {
  const plan = emptyPlan('Lantern Harbour');
  const screen = createObject(plan, { kind: 'interface', title: 'Boarding', body: '' });
  const layout = (screen.layout = emptyScreen());
  const button = makeLayer(layout, 'button', 'Purchase');
  layout.layers.push(button);
  const asset = (name, format, bytes) => {
    const v = {
      id: randomUUID(),
      name,
      format,
      blob: digest(bytes),
      source: 'manual',
      created: 100,
      credit: 'Credit',
      prompt: 'Hidden generation request',
    };
    return {
      id: randomUUID(),
      name,
      versions: [v],
      selected: v.id,
      brief: 'Private notes',
      kind: format === 'wav' ? 'audio' : 'sprite',
      sections: [],
      scenes: [],
    };
  };
  const sheet = asset('Lantern', 'png', sprite),
    sound = asset('Soft bell', 'wav', audio);
  plan.assets = [sheet, sound];
  const clip = newClip('Ascend', sheet.selected, 8, 1);
  clip.times[1] = 124;
  const cue = {
    ...newEvent('Last ferry', clip.id),
    screen: screen.id,
    layer: button.id,
    frame: 3,
    tracks: [newTrack(sound.selected), { ...newTrack(sound.selected), delay: 200, pitch: 2 }],
  };
  plan.creative = { clips: [clip], events: [cue] };
  return { plan, clip, cue, screen, sheet, sound, button };
}

test('ordinary games keep an empty plan, custom sheets and event references are checked at every boundary', () => {
  assert.equal(emptyPlan('Blank').creative, undefined);
  const { plan, clip, cue } = scene();
  assert.ok(planSchema.safeParse(plan).success);
  for (const patch of [
    { columns: 0 },
    { rows: 65 },
    { first: 1 },
    { sheet: '../sheet.png' },
    { sheet: cue.tracks[0].audio },
    { sheet: randomUUID() },
    { times: [15] },
    { times: Array(257).fill(90) },
    { times: [5400] },
    { url: 'https://example.invalid' },
  ]) {
    assert.equal(
      planSchema.safeParse({ ...plan, creative: { ...plan.creative, clips: [{ ...clip, ...patch }] } })
        .success,
      false,
      JSON.stringify(patch),
    );
  }
  for (const patch of [
    { clip: randomUUID() },
    { frame: 8 },
    { master: 101 },
    { screen: null },
    { layer: randomUUID() },
    { frame: -1 },
    { id: clip.id },
    { tracks: [newTrack(clip.sheet)] },
    { tracks: [...cue.tracks, cue.tracks[0]] },
    { tracks: Array.from({ length: 9 }, () => newTrack(null)) },
    { tracks: [{ ...newTrack(null), pitch: 20 }] },
    { tracks: [{ ...newTrack(null), delay: 10000 }] },
  ]) {
    assert.equal(
      planSchema.safeParse({ ...plan, creative: { ...plan.creative, events: [{ ...cue, ...patch }] } })
        .success,
      false,
      JSON.stringify(patch),
    );
  }
  assert.ok(selectionSchema.safeParse({ kind: 'clip', id: clip.id }).success);
  assert.ok(selectionSchema.safeParse({ kind: 'cue', id: cue.id }).success);
  assert.equal(selectionSchema.safeParse({ kind: 'cue', id: cue.id, body: 'request' }).success, false);
});

test('a frame range preserves per-cell timing and clips use exact boundaries including uneven grids', () => {
  const { clip, cue } = scene();
  assert.equal(clipDuration(clip), 824);
  assert.equal(cueOffset(clip, cue), 324);
  assert.equal(frameIndex(clip, 223), 1);
  assert.equal(frameIndex(clip, 224), 2);
  assert.equal(frameIndex(clip, 824), 0);
  assert.equal(frameIndex(clip, 824, false), 7);
  const edit = changeRange(clip, 1, 6);
  assert.deepEqual(edit.times, [124, 100, 100, 100, 100, 100]);
  assert.deepEqual(changeRange(edit, 0, 7).times, clip.times);
  assert.equal(changeRange(edit, 0, 2999, 64, 64).times.length, 256);
  assert.deepEqual(frameBox({ ...edit, columns: 4, rows: 2 }, 4, 82, 41), {
    x: 21,
    y: 21,
    width: 20,
    height: 20,
  });
});

test('audio gain, muting, delays and pitch are rendered once and aligned to the trigger', () => {
  const input = encodeWav(new Float32Array(sampleRate / 10).fill(0.5));
  const clean = voiceSamples(input, 0),
    octave = voiceSamples(input, 12);
  assert.equal(clean.length, 2400);
  assert.equal(octave.length, 1200);
  const tracks = [
    { ...newTrack(), gain: 40, delay: 100 },
    { ...newTrack(), gain: 50, delay: 50 },
  ];
  const voices = new Map([
    [tracks[0].id, clean],
    [tracks[1].id, octave],
  ]);
  const mix = renderMix({ tracks, master: 50 }, voices);
  assert.equal(mix.pcm.length, 4800);
  assert.equal(mix.pcm[1199], 0);
  assert.ok(Math.abs(mix.pcm[1200] - 0.125) < 0.001);
  assert.ok(Math.abs(mix.pcm[2400] - 0.1) < 0.001);
  tracks[0].muted = true;
  assert.equal(renderMix({ tracks, master: 50 }, voices).pcm.length, 2400);
  tracks[1].muted = true;
  assert.equal(renderMix({ tracks, master: 50 }, voices), undefined);
  assert.throws(() => voiceSamples(Buffer.from('fake'), 0));
});

test('manual deletes detach only the broken bindings and leave an editable draft', () => {
  const { plan, clip, cue, screen, sound } = scene();
  const changed = structuredClone(plan);
  changed.sections[0].layout.layers = [];
  changed.assets = [sound];
  changed.creative.clips[0].times = [50, 100];
  const next = retainLinks(changed, plan);
  assert.ok(planSchema.safeParse(next).success);
  const event = next.creative.events[0];
  assert.equal(next.creative.clips[0].sheet, null);
  assert.equal(event.frame, 1);
  assert.equal(event.clip, clip.id);
  assert.equal(event.layer, null);
  assert.equal(event.screen, null);
  assert.deepEqual(event.tracks, cue.tracks);
  const detached = retainLinks(
    { ...next, creative: { ...next.creative, clips: [] }, assets: [], sections: [] },
    next,
  );
  assert.ok(planSchema.safeParse(detached).success);
  const e = detached.creative.events[0];
  assert.equal(e.frame, 0);
  assert.equal(e.clip, null);
  assert.equal(e.screen, null);
  assert.equal(e.tracks[1].audio, null);
  assert.equal(e.tracks[1].delay, 200);
});

test('private sources protect derived clips and events from Chat, related rows, tasks and delivery', () => {
  const { plan, sheet, clip, cue, screen, sound } = scene();
  const target = { kind: 'cue', id: cue.id };
  const task = { id: randomUUID(), title: 'Review sound', note: '', criteria: '', status: 'queued', target };
  plan.tasks = [task];
  const scope = selectionContext(plan, target);
  assert.match(scope.text, /frame 4 · 324 ms/);
  assert.match(scope.text, /Soft bell/);
  assert.doesNotMatch(JSON.stringify(scope), /Hidden generation request|\.png|\.wav/);
  const row = sources(plan).find((r) => r.id === cue.id);
  assert.deepEqual(new Set(row.depends), new Set([clip.id, sound.id, screen.id]));
  for (const source of [sheet, clip, cue, screen, sound]) {
    plan.humanOnly = [source.id];
    assert.ok(planSchema.safeParse(plan).success);
    const policy = visibility(plan);
    assert.ok(policy.hidden.has(task.id));
    assert.equal(agentPlan(plan).creative.events.length, 0);
    assert.equal(selectionContext(plan, target), undefined);
    assert.doesNotMatch(
      JSON.stringify(projectContext(plan, 'Review', target, null, 'edit')),
      /Last ferry|Review sound/,
    );
    assert.match(creativeExport(plan, 'cue', cue.id, policy).issue, /Human only/);
  }
  plan.humanOnly = [sheet.id];
  const next = retainLinks({ ...plan, assets: [sound] }, plan);
  assert.equal(agentPlan(next).creative.clips.length, 0);
  assert.equal(agentPlan(next).creative.events.length, 0);
});

test('first custom clips merge by identity and independent mixer edits keep both contributors', () => {
  const { plan, clip } = scene();
  const base = structuredClone(plan);
  delete base.creative;
  const second = structuredClone(base);
  second.creative = { clips: [{ ...clip, id: randomUUID() }], events: [] };
  const both = mergePlans(base, plan, second);
  assert.ok(both.valid);
  assert.equal(both.plan.creative.clips.length, 2);
  assert.deepEqual(both.conflicts, []);
  const a = structuredClone(plan),
    b = structuredClone(plan);
  a.creative.events[0].tracks[0].gain = 23;
  b.creative.events[0].tracks[1].pitch = 4;
  const merged = mergePlans(plan, a, b);
  assert.ok(merged.valid);
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.plan.creative.events[0].tracks[0].gain, 23);
  assert.equal(merged.plan.creative.events[0].tracks[1].pitch, 4);
});

test('bounded Chat edits require a reviewed visible clip or track, with offline commands in both languages', () => {
  const { plan, clip, cue } = scene();
  function turn(kind, id, prompt) {
    const project = projectContext(plan, prompt, { kind, id }, null, 'edit');
    const reply = localPlan({ prompt, context: { project } });
    return { project, reply, ops: reply.operations };
  }
  for (const prompt of ['Set frames 2-3 to 90 ms', '設定第2至3幀為90毫秒']) {
    const { project, ops } = turn('clip', clip.id, prompt);
    const c = proposeProject(plan, project, ops);
    assert.deepEqual(c.plan.creative.clips[0].times, [100, 90, 90, 100, 100, 100, 100, 100]);
    assert.equal(c.changes[0].tab, 'anim-mocap');
    assert.throws(() => proposeProject(plan, project, [{ ...ops[0], to: 130 }]));
    assert.throws(() => proposeProject(plan, { ...project, access: 'read' }, ops));
  }
  for (const prompt of ['Set track 2 volume to 41%', '設定音軌 2 音量為 41%']) {
    const { project, ops } = turn('cue', cue.id, prompt);
    const c = proposeProject(plan, project, ops);
    assert.equal(c.plan.creative.events[0].tracks[1].gain, 41);
    assert.equal(c.changes[0].tab, 'sounds');
    assert.throws(() => proposeProject(plan, project, [{ ...ops[0], track: randomUUID() }]));
    assert.throws(() => proposeProject(plan, project, [{ ...ops[0], track: null, change: { pitch: 5 } }]));
    assert.throws(() => proposeProject(plan, project, [{ ...ops[0], change: { gain: 101 } }]));
    assert.throws(() => proposeProject(plan, project, [{ ...ops[0], change: { audio: randomUUID() } }]));
    const hidden = { ...plan, humanOnly: [clip.id] };
    assert.throws(() => proposeProject(hidden, project, ops));
  }
  assert.equal(turn('clip', clip.id, 'Set frames 1-200 to 70 ms').reply.decision, 'clarify');
  assert.equal(turn('cue', cue.id, 'Set track 3 volume to 10%').reply.decision, 'clarify');
  const { project, ops } = turn('cue', cue.id, 'Set master volume to 80%');
  assert.equal(ops[0].track, null);
  assert.throws(() => proposeProject(planSchema.parse(plan), project, ops), /already matches/);
});

test('validated portable packs only include selected inputs and stable IDs, never raw project fields', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-cue-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const { plan, cue, clip, sound, screen, button } = scene();
  const made = store.make(
    plan,
    new Map([[digest(sprite), sprite]]),
    new Map(),
    new Map([[digest(audio), audio]]),
  );
  const request = { id: cue.id, revision: made.revision, kind: 'cue', format: 'zip' };
  const load = (patch) => creativePack(store, made.id, { ...request, ...patch });
  const zip = unzipSync(load().bytes);
  const manifest = JSON.parse(Buffer.from(zip['cue.json']).toString());
  assert.equal(manifest.format, 'studio-cue-1');
  assert.equal(manifest.event.atMs, 324);
  assert.equal(manifest.event.ui.layer, button.id);
  assert.equal(manifest.event.ui.screen, screen.id);
  assert.equal(manifest.clip.frames.length, 8);
  assert.deepEqual(manifest.clip.frames[1], { x: 64, y: 0, width: 64, height: 64, durationMs: 124 });
  assert.doesNotMatch(JSON.stringify(manifest), /Hidden generation request|Private notes|Purchase|Boarding/);
  assert.deepEqual(Buffer.from(zip[manifest.clip.sheet]), sprite);
  assert.deepEqual(Buffer.from(zip[manifest.event.tracks[0].path]), audio);
  assert.deepEqual(Buffer.from(zip['mix.wav']), load({ format: 'wav' }).bytes);
  assert.ok(zip['player.mjs'] && zip['index.html']);
  for (const name of ['project.godot', 'godot/Example.tscn', 'godot/Example.gd', 'godot/StudioCue.gd']) {
    const source = readFileSync(new URL('../engines/cues/' + name, import.meta.url));
    assert.deepEqual(Buffer.from(zip[name]), source);
    assert.doesNotMatch(source.toString(), /Hidden generation request|Private notes|Purchase|Boarding/);
  }
  const keep = '[remap]\n\nimporter="keep"\n';
  assert.equal(Buffer.from(zip[manifest.clip.sheet + '.import']).toString(), keep);
  assert.equal(Buffer.from(zip['mix.wav.import']).toString(), keep);
  assert.equal(Object.keys(zip).filter((name) => name.endsWith('.import')).length, 2);
  assert.equal(unzipSync(load({ kind: 'clip', id: clip.id }).bytes)['mix.wav'], undefined);
  assert.throws(() => load({ id: randomUUID() }));
  assert.throws(() => load({ revision: randomUUID() }));
  assert.throws(() => load({ asset: sound.id }));
  assert.throws(() => load({ kind: 'clip', id: clip.id, format: 'wav' }));
  const copy = store.copy(store.backup(made.id, plan));
  assert.deepEqual(copy.plan.creative, plan.creative);
  sound.selected = null;
  const saved = store.save(made.id, made.revision, plan);
  assert.throws(() => load({ revision: saved.revision }), /Select the listed/);
  plan.humanOnly = [cue.id];
  const hidden = store.save(made.id, saved.revision, plan);
  assert.throws(() => load({ revision: hidden.revision }), /Human only/);
});

test('the Godot example is static, leaves unrelated assets out and exports UI-only cues without media', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'studio-cue-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = createStore(root);
  const { plan, cue, sound, screen, sheet } = scene();
  cue.name = 'Keep "data" inside JSON / ../';
  const muted = { ...sound.versions[0], id: randomUUID(), name: 'Muted variant', credit: 'Unused text' };
  sound.versions.push(muted);
  cue.tracks.push({ ...newTrack(muted.id), muted: true });
  const ui = { ...newEvent('Feedback'), screen: screen.id };
  plan.creative.events.push(ui);
  const made = store.make(
    plan,
    new Map([[digest(sprite), sprite]]),
    new Map(),
    new Map([[digest(audio), audio]]),
  );
  function pack(id, revision = made.revision) {
    return unzipSync(creativePack(store, made.id, { id, revision, kind: 'cue', format: 'zip' }).bytes);
  }
  const zip = pack(cue.id);
  const data = JSON.parse(Buffer.from(zip['cue.json']));
  assert.equal(data.event.name, cue.name);
  assert.equal(data.media.length, 2);
  assert.equal(data.event.tracks.length, 2);
  assert.ok(!JSON.stringify(data).includes(muted.id));
  assert.doesNotMatch(
    JSON.stringify(data),
    /Muted variant|Unused text|Private notes|Hidden generation request/,
  );
  assert.ok(Object.keys(zip).every((path) => !path.includes('..') && !path.includes(muted.id)));
  const only = pack(ui.id);
  const visible = JSON.parse(Buffer.from(only['cue.json']));
  assert.equal(visible.event.ui.layer, null);
  assert.deepEqual(visible.media, []);
  assert.ok(!Object.keys(only).some((path) => /\.png|\.wav|\.import/.test(path)));
  for (const file of ['project.godot', 'godot/Example.tscn', 'godot/Example.gd', 'godot/StudioCue.gd']) {
    assert.deepEqual(only[file], zip[file]);
    assert.ok(!Buffer.from(only[file]).toString().includes(cue.name));
  }
  for (const source of [screen, sheet, sound]) {
    const hidden = store.save(made.id, store.get(made.id).revision, { ...plan, humanOnly: [source.id] });
    assert.throws(() => pack(cue.id, hidden.revision), /Human only/);
  }
});
