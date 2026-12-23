// Explicit optional native check. It only opens the freshly exported sample.
// No installed editor settings, existing games or online accounts are needed.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve, sep, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { randomUUID as uid } from 'node:crypto';
import assert from 'node:assert/strict';
import { workshop } from '../projects/workshop.mjs';
import { retainLinks } from '../projects/design.mjs';
import { guardBundle } from '../projects/guard-bundle.mjs';
import { guardValues, inspectValues, compareValues } from '../projects/connectors.mjs';

const exe = process.env.STUDIO_TEST_GODOT;
assert.ok(exe && isAbsolute(exe), 'Set STUDIO_TEST_GODOT to the absolute path to a Godot 4.7 executable.');
const scratch = mkdtempSync(join(tmpdir(), 'studio-guard-'));
const path = join(scratch, 'godot'),
  profile = join(scratch, 'profile'),
  cache = join(scratch, 'cache');
const engine = 'godot',
  plugin = 'lantern-guard',
  id = uid(),
  revision = uid();
const { plan } = workshop();
const kit = unzipSync(guardBundle({ get: () => ({ plan, revision }) }, id, { engine, revision, plugin }));
function launch(args) {
  const run = spawnSync(exe, ['--path', path, ...args], {
    windowsHide: true,
    timeout: 95000,
    encoding: 'utf8',
    env: {
      ...process.env,
      APPDATA: profile,
      LOCALAPPDATA: cache,
      XDG_DATA_HOME: profile,
      XDG_CONFIG_HOME: profile,
      XDG_CACHE_HOME: cache,
      HOME: profile,
    },
  });
  const log = [run.stdout, run.stderr, run.error?.message].filter(Boolean).join('\n');
  assert.equal(run.status, 0, log.slice(-2600));
  assert.doesNotMatch(log, /SCRIPT ERROR|Parse Error|Failed to load script/i);
  return log;
}
function verify(p) {
  const log = launch(['--headless', '--quit-after', '30', '--', '--guard-check']);
  const line = log.split(/\r?\n/).find((l) => l.startsWith('STUDIO_GUARD_OK '));
  assert.ok(line, log);
  const checks = JSON.parse(line.slice('STUDIO_GUARD_OK '.length));
  assert.deepEqual(checks.cases, ['block', 'won', 'won', 'miss']);
  assert.deepEqual(checks.values, guardValues(p, id, engine).values);
  assert.ok(resolve(checks.report).startsWith(scratch + sep));
  const raw = readFileSync(checks.report, 'utf8');
  const evidence = inspectValues(p, id, plugin, engine, 'runtime.json', raw);
  assert.ok(compareValues(p, p.connectors[0], evidence).every((row) => row.state === 'match'));
  return evidence;
}
try {
  mkdirSync(profile);
  mkdirSync(cache);
  for (const [key, bytes] of Object.entries(kit)) {
    const dest = resolve(path, key);
    assert.ok(dest.startsWith(path + sep));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, bytes, { flag: 'wx' });
  }
  const evidence = verify(plan);
  const next = structuredClone(plan);
  next.sections.find((s) => s.title === 'Perfect guard').object.properties[0].value = '200 ms';
  const revised = retainLinks(next, plan);
  assert.equal(
    compareValues(revised, revised.connectors[0], evidence).filter((r) => r.state === 'changed').length,
    2,
  );
  const config = join(path, 'assets', 'Story', 'studio-values-lantern-guard.json');
  writeFileSync(config, JSON.stringify(guardValues(revised, id, engine)));
  verify(revised);
  console.log(
    'Native Godot runtime loaded 160 ms and 200 ms in sequence. Both edge cases, the report and stale detection passed.',
  );
  if (process.env.STUDIO_TEST_RENDER === '1') {
    const log = launch([
      '--audio-driver',
      'Dummy',
      '--resolution',
      '1280x720',
      '--quit-after',
      '80',
      '--',
      '--guard-snapshot',
    ]);
    const home = log
      .split(/\r?\n/)
      .find((l) => l.startsWith('STUDIO_CAPTURE_OK '))
      ?.slice('STUDIO_CAPTURE_OK '.length);
    assert.ok(home && resolve(home).startsWith(scratch + sep), log);
    mkdirSync('../.studio/checks', { recursive: true });
    for (const t of [0, 500, 700, 820]) {
      const src = join(home, 'guard-' + t + '.png');
      const data = readFileSync(src);
      assert.ok(data.length > 9000);
      assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [1280, 720]);
      copyFileSync(src, '../.studio/checks/guard-godot-' + t + '.png');
    }
    console.log('Captured four native 1280 x 720 viewport frames.');
  }
  // Add an isolated harness to the copy only. All plugin methods being
  // exercised are the identical methods from the distributed addon.
  const script = join(path, 'addons', 'studio_values', 'plugin.gd');
  const code = readFileSync(script, 'utf8').replace(
    'add_tool_menu_item(ACTION, _choose)',
    'add_tool_menu_item(ACTION, _choose)\n\t_exercise.call_deferred()',
  );
  writeFileSync(
    script,
    code +
      `
func _exercise() -> void:
  for frame in range(65):
    await get_tree().process_frame
  EditorInterface.open_scene_from_path("res://Main.tscn")
  for frame in range(25):
    await get_tree().process_frame
  var node := EditorInterface.get_edited_scene_root()
  assert(is_instance_valid(node))
  var selection := EditorInterface.get_selection()
  selection.clear()
  selection.add_node(node)
  target = node
  assert(node.get("window_ms") == 160)
  _preview("res://assets/Story/studio-values-lantern-guard.json")
  if changes.size() != 2:
    print("MAPPING ",changes," / ",confirm.dialog_text)
    for entry in node.get_property_list():
      if entry.name == "window_ms":
        print("WINDOW ",entry)
  assert(changes.size() == 2)
  confirm.hide()
  _apply()
  assert(node.get("opens_ms") == 400 and node.get("window_ms") == 200)
  var manager := get_undo_redo()
  var undo := manager.get_history_undo_redo(manager.get_object_history_id(node))
  assert(undo.undo())
  assert(node.get("window_ms") == 160 and node.get("opens_ms") == 440)
  _preview("res://assets/Story/studio-values-lantern-guard.json")
  confirm.hide()
  node.set("window_ms", 161)
  _apply()
  assert(node.get("window_ms") == 161 and node.get("opens_ms") == 440)
  node.set("window_ms",160)
  print("STUDIO_EDITOR_OK")
`.replace(/^ +/gm, (s) => '\t'.repeat(s.length / 2)),
  );
  const editor = launch(['--headless', '--editor', '--quit-after', '220']);
  assert.ok(editor.includes('STUDIO_EDITOR_OK'), editor.slice(-1700));
  console.log(
    'Godot editor imported the mapped values on a selected node, applied, undid and refused a stale preview.',
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
