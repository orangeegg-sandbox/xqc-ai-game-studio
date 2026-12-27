// Optional real Godot 4 exercise on an isolated, generated Studio ZIP.
import assert from 'node:assert/strict';
import { randomUUID as uid } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { creativePack } from '../projects/creative-pack.mjs';
import { digest } from '../projects/files.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';
import { createObject } from '../projects/objects.mjs';
import { emptyScreen, makeLayer } from '../projects/screen-layout.mjs';
import { newClip, newEvent, newTrack } from '../projects/creative.mjs';
import { lanternSheet, wave } from './creative-fixture.mjs';
import { godotBinary, godotRunEnv } from '../projects/godot-run.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'studio-cues-'));
try {
  const root = join(scratch, 'Night Ferry');
  mkdirSync(root);
  const store = createStore(join(scratch, 'Studio'));
  const sprite = lanternSheet(),
    audio = wave();
  const plan = emptyPlan('Night Ferry');
  const screen = createObject(plan, { kind: 'interface', title: 'Tickets', body: '' });
  const layout = (screen.layout = emptyScreen());
  const button = makeLayer(layout, 'button', 'Purchase');
  layout.layers.push(button);
  function asset(name, format, bytes) {
    const v = {
      id: uid(),
      name,
      format,
      blob: digest(bytes),
      source: 'manual',
      created: 100,
      credit: 'Local test',
      prompt: 'Hidden request',
    };
    return {
      id: uid(),
      name,
      versions: [v],
      selected: v.id,
      brief: 'Private notes',
      kind: format === 'wav' ? 'audio' : 'sprite',
      sections: [],
      scenes: [],
    };
  }
  const sheet = asset('Night lantern', 'png', sprite);
  const sound = asset('Soft bell', 'wav', audio);
  plan.assets = [sheet, sound];
  const clip = {
    ...newClip('Lantern rise', sheet.selected, 8, 1),
    first: 1,
    times: [100, 100, 150, 100, 100, 100],
  };
  const event = {
    ...newEvent('Boarding chime', clip.id),
    screen: screen.id,
    layer: button.id,
    frame: 2,
    tracks: [newTrack(sound.selected), { ...newTrack(sound.selected), delay: 120, pitch: 2 }],
  };
  const flash = { ...newEvent('Gate flash'), effect: 'flash', screen: screen.id };
  const shake = { ...newEvent('Shake'), effect: 'shake', screen: screen.id, layer: button.id };
  const bell = { ...newEvent('Bell'), tracks: [newTrack(sound.selected)] };
  plan.creative = { clips: [clip], events: [event, flash, shake, bell] };
  const item = store.make(
    plan,
    new Map([[digest(sprite), sprite]]),
    new Map(),
    new Map([[digest(audio), audio]]),
  );
  const zip = (kind, id) =>
    unzipSync(creativePack(store, item.id, { id, revision: item.revision, kind, format: 'zip' }).bytes);
  function extract(files, folder = root) {
    for (const [file, bytes] of Object.entries(files)) {
      assert.ok(!file.includes('..') && !file.startsWith('/') && !file.includes('\\') && !file.includes(':'));
      mkdirSync(dirname(join(folder, file)), { recursive: true });
      writeFileSync(join(folder, file), bytes, { flag: 'wx' });
    }
  }
  const files = zip('cue', event.id);
  extract(files);
  const binary = godotBinary({ root });
  const manifest = JSON.parse(Buffer.from(files['cue.json']));
  const env = godotRunEnv(scratch);
  const probe = resolve('scripts/check-cue-player.gd');
  function run(name, dir, args) {
    const log = join(scratch, name + '.log');
    const result = spawnSync(binary, ['--path', dir, '--log-file', log, '--disable-crash-handler', ...args], {
      cwd: scratch,
      env,
      timeout: 65000,
      windowsHide: true,
      encoding: 'utf8',
    });
    const output = [
      result.stdout,
      result.stderr,
      result.error?.message,
      existsSync(log) ? readFileSync(log, 'utf8') : '',
    ].join('\n');
    assert.equal(result.status, 0, output.slice(-2700));
    assert.doesNotMatch(output, /SCRIPT ERROR|Parse Error|^ERROR:/im);
  }

  function gameData(pack) {
    return Object.fromEntries(
      Object.entries(pack).filter(
        ([name]) => name === 'cue.json' || name === 'mix.wav' || name.startsWith('media/'),
      ),
    );
  }
  function invalid(folder, edit) {
    const data = structuredClone(manifest),
      part = gameData(files);
    edit(data, part);
    part['cue.json'] = Buffer.from(JSON.stringify(data));
    extract(part, join(root, folder));
  }
  function expectedPoses() {
    const image = PNG.sync.read(sprite);
    let elapsed = 0;
    return manifest.clip.frames.map(({ x, y, width, height, durationMs }, index) => {
      const bytes = Buffer.alloc(width * height * 4);
      for (let row = 0; row < height; row++) {
        const offset = 4 * ((row + y) * image.width + x);
        image.data.copy(bytes, 4 * row * width, offset, offset + 4 * width);
      }
      const value = [elapsed, index, digest(bytes)];
      elapsed += durationMs;
      return value;
    });
  }
  assert.ok(binary, 'Set STUDIO_GODOT to a compatible Godot 4 executable.');
  assert.ok(files['project.godot'] && files['godot/Example.tscn'] && files['godot/StudioCue.gd']);
  assert.equal(manifest.event.atMs, 200);
  assert.deepEqual(Buffer.from(files[manifest.clip.sheet]), sprite);
  // A project can open in the editor yet lose PNG/WAV bytes in a packaged
  // build. Exercise both paths. The pack needs no installed export template.
  const standalone = join(scratch, 'Standalone'),
    pck = join(standalone, 'cue.pck');
  mkdirSync(standalone);
  writeFileSync(
    join(root, 'export_presets.cfg'),
    [
      '[preset.0]',
      'name="Local Pack"',
      'platform="Windows Desktop"',
      'runnable=true',
      'export_filter="all_resources"',
      'include_filter="*.json"',
      'exclude_filter=""',
      'script_export_mode=1',
      '[preset.0.options]',
      'binary_format/embed_pck=false',
    ].join('\n'),
  );
  run('import', root, ['--headless', '--import']);
  run('pack', root, ['--headless', '--export-pack', 'Local Pack', pck]);
  run('standalone', standalone, [
    '--headless',
    '--main-pack',
    pck,
    '--fixed-fps',
    '60',
    '--quit-after',
    '80',
    '--script',
    probe,
    '--',
    standalone,
    'pack',
  ]);
  const packed = JSON.parse(readFileSync(join(standalone, 'results.json'), 'utf8'));
  assert.equal(packed.id, event.id);
  assert.equal(packed.frame, 3);
  assert.equal(packed.mix, digest(files['mix.wav'].subarray(44)));
  assert.ok(packed.pulse > 1.1);
  assert.deepEqual(packed.events, [[event.id, screen.id, button.id, 200, 2, true]]);
  for (const [name, kind, data] of [
    ['solo', 'clip', clip],
    ['bell', 'cue', bell],
    ['shake', 'cue', shake],
    ['flash', 'cue', flash],
  ]) {
    extract(gameData(zip(kind, data.id)), join(root, name));
  }
  invalid('bad-sheet', (m) => (m.clip.sheet = '../' + m.clip.sheet));
  invalid('bad-mix', (m) => (m.event.mix = '../mix.wav'));
  invalid('bad-frame', (m) => (m.clip.frames[0].x = m.clip.width + 1));
  invalid('bad-time', (m) => m.event.atMs++);
  invalid('bad-ui', (m) => (m.event.ui.screen = '../Play'));
  invalid('bad-wave', (m, p) => (p['mix.wav'] = Buffer.from('unsupported')));
  invalid('bad-png', (m, p) => (p[m.clip.sheet] = Buffer.from('unsupported')));
  invalid('bad-format', (m) => (m.format = 5));
  invalid('bad-media', (m) => (m.media[0].path = []));
  invalid('bad-duration', (m) => (m.clip.durationMs = '650'));
  invalid('bad-link', (m) => (m.event.clip = 42));
  invalid('bad-name', (m) => (m.event.mix = { file: 'mix.wav' }));
  invalid('bad-mix-length', (m) => (m.event.durationMs = '2705'));
  invalid('bad-trigger', (m) => (m.event.atMs = '200'));
  run('native', root, [
    '--windowed',
    '--resolution',
    '960x540',
    '--audio-driver',
    'Dummy',
    '--position',
    '-30000,-30000',
    '--fixed-fps',
    '60',
    '--disable-vsync',
    '--quit-after',
    '620',
    '--script',
    probe,
    '--',
    scratch,
  ]);
  const report = JSON.parse(readFileSync(join(scratch, 'results.json'), 'utf8'));
  const png = readFileSync(join(scratch, 'event.png'));
  mkdirSync(resolve('../.studio/checks'), { recursive: true });
  writeFileSync(resolve('../.studio/checks/godot-cue-player.png'), png);
  assert.equal(report.id, event.id);
  assert.equal(report.trigger, 200);
  assert.equal(report.duration, 200 + manifest.event.durationMs);
  assert.equal(report.mix, digest(files['mix.wav'].subarray(44)));
  assert.equal(report.rate, 24000);
  assert.equal(report.stereo, false);
  assert.ok(report.idle && !report.wrong_event && !report.wrong_layer && !report.wrong_screen);
  assert.deepEqual(report.poses, expectedPoses());
  assert.deepEqual(report.before, [0, false, 1]);
  assert.deepEqual(report.events, [[event.id, screen.id, button.id, 200, 2, true]]);
  assert.equal(report.pulse[0], 400);
  assert.ok(report.pulse[1] > 1.11 && report.pulse[2] > 1.11 && report.pulse[3]);
  assert.deepEqual(report.reset, [1, 0]);
  assert.deepEqual(report.ends, [event.id]);
  assert.ok(report.finished && report.end_time >= report.duration && report.end_time < report.duration + 17);
  assert.equal(report.final_frame, clip.times.length - 1);
  assert.ok(report.replay[0] === 2 && report.replay[1] > 1);
  assert.deepEqual(report.stopped, [false, false, 1, 0]);
  assert.deepEqual(report.solo, [true, true, true, 0, 2, 1, 64, true]);
  assert.deepEqual(report.bell, [true, 0, true, -1, 0]);
  for (const effect of ['flash', 'shake', 'reduced']) assert.ok(report[effect].every(Boolean), effect);
  for (const [folder, closed, stopped] of report.rejected) assert.ok(closed && stopped, folder);
  const frame = PNG.sync.read(png);
  assert.equal(frame.width, 960);
  assert.equal(frame.height, 540);
  // A bright pixel inside the lantern catches a missing on-screen texture
  // even when the source texture and the text in the UI both loaded.
  const center = 4 * (280 + 267 * frame.width);
  assert.ok(frame.data[center] > 220 && frame.data[center + 1] > 145);
  console.log(
    'Godot source and standalone PCK passed. All six poses matched the original sheet. The WAV and UI fired once at 200 ms. Loop, audio-only, UI-only, replay and invalid packs passed.',
  );
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 2 });
}
