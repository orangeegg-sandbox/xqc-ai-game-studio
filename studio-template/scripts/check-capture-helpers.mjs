// Optional developer check. No Unity or Unreal editor is launched.
// Set STUDIO_TEST_UNITY_DATA to the Unity 6 Editor/Data directory to compile
// against the local managed editor APIs. Python uses a simulated editor.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { digest } from '../projects/files.mjs';

const temp = mkdtempSync(join(tmpdir(), 'studio-helper-'));
const unity = process.env.STUDIO_TEST_UNITY_DATA;
function run(program, args) {
  const result = spawnSync(program, args, {
    encoding: 'utf8',
    cwd: temp,
    timeout: 50000,
    windowsHide: true,
    env: {
      ...process.env,
      DOTNET_CLI_TELEMETRY_OPTOUT: '1',
      DOTNET_NOLOGO: '1',
      DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
    },
  });
  assert.equal(result.status, 0, [result.stderr, result.stdout, result.error?.message].join('\n'));
}
try {
  if (unity) {
    assert.ok(isAbsolute(unity));
    const engine = join(unity, 'Managed', 'UnityEngine');
    const references = [
      'UnityEditor.CoreModule',
      'UnityEngine.CoreModule',
      'UnityEngine.JSONSerializeModule',
      'UnityEngine.ScreenCaptureModule',
      'UnityEngine.ImageConversionModule',
    ];
    run('dotnet', [
      '--roll-forward',
      'Major',
      join(unity, 'DotNetSdkRoslyn', 'csc.dll'),
      '/nologo',
      '/target:library',
      '/nostdlib',
      '/out:Capture.dll',
      '/reference:' + join(unity, 'NetStandard', 'ref', '2.1.0', 'netstandard.dll'),
      ...references.map((name) => '/reference:' + join(engine, name + '.dll')),
      resolve('engines/capture/StudioCapture.cs'),
    ]);
    assert.ok(readFileSync(join(temp, 'Capture.dll')).length > 1000);
    console.log('Unity helper compiled against the selected Unity editor assemblies. No Play mode run.');
  } else console.log('STUDIO_TEST_UNITY_DATA not set. Skipping Unity helper compilation.');
  const kit = {
    format: 'studio-scene-kit-1',
    id: digest('sample'),
    engine: 'unreal',
    scene: 'Content/Shop.umap',
    fields: [
      { key: 'price', type: 'number' },
      { key: 'dock', type: 'text' },
      { key: 'colour', type: 'colour' },
    ],
  };
  const png = PNG.sync.write(new PNG({ width: 1280, height: 720, fill: true }));
  writeFileSync(join(temp, 'request.json'), JSON.stringify(kit));
  writeFileSync(join(temp, 'sample.png'), png);
  copyFileSync('engines/capture/studio_capture.py', join(temp, 'studio_capture.py'));
  const python = process.env.STUDIO_TEST_PYTHON || (process.platform === 'win32' ? 'py' : 'python3');
  const args = python === 'py' ? ['-3.13'] : [];
  run(python, [
    ...args,
    '-I',
    '-B',
    '-c',
    String.raw`
from pathlib import Path
from types import SimpleNamespace as Stub
import runpy

root = Path.cwd()
helper = runpy.run_path(str(root / 'studio_capture.py'))
callbacks, logs, errors = [], [], []
properties = {'price': 47, 'dock': 'South pier', 'colour': Stub(r=255,g=221,b=170)}
actor = Stub(get_editor_property=lambda key: properties[key])
subsystem = Stub(
    get_game_world=lambda:None,
    get_editor_world=lambda:Stub(get_path_name=lambda:'/Game/Shop.Shop'),
    get_selected_level_actors=lambda:[actor],
)
def screenshot(width, height, output):
    assert (width, height) == (1280, 720)
    assert Path(output).parent.parent == root
    Path(output).write_bytes((root / 'sample.png').read_bytes())
    return Stub(is_task_done=lambda:True)
unreal = Stub(
    get_editor_subsystem=lambda name:subsystem, UnrealEditorSubsystem=1, EditorActorSubsystem=2,
    AutomationLibrary=Stub(take_high_res_screenshot=screenshot),
    register_slate_post_tick_callback=lambda callback:callbacks.append(callback) or callback,
    unregister_slate_post_tick_callback=callbacks.remove, log_error=errors.append, log=logs.append,
)
helper['capture'](unreal,root)
assert len(callbacks) == 1
callbacks[0](0.01)
assert not errors and len(logs) == 1 and not callbacks
subsystem.get_game_world=lambda:object()
try:
    helper['capture'](unreal,root)
    raise AssertionError('Should not run in Play mode')
except ValueError:
    pass
`,
  ]);
  const outputs = readdirSync(temp).filter((name) => name.startsWith('Return-'));
  assert.equal(outputs.length, 1);
  const report = JSON.parse(readFileSync(join(temp, outputs[0], 'report.json')));
  assert.equal(report.engine, 'unreal');
  assert.equal(report.source, 'editor');
  assert.equal(report.request, kit.id);
  assert.equal(report.scene, kit.scene);
  assert.equal(report.sha256, digest(png));
  assert.deepEqual(Object.fromEntries(report.values.map((v) => [v.key, v.value])), {
    price: '47',
    dock: 'South pier',
    colour: '#FFDDAA',
  });
  console.log(
    'Unreal Python helper passed with a simulated editor viewport and actor. No Unreal Editor run.',
  );
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 2 });
}
