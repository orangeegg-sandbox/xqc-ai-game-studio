// Disposable local games only. A real Chrome build is always exercised.
// Use --require-godot in a native verification run to require Godot 4 too.
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../projects/store.mjs';
import { digest } from '../projects/files.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { godotBinary, runGodot } from '../projects/godot-run.mjs';
import { writeBibleImage } from '../projects/markdown-images.mjs';
import { fixture } from './studio-browser.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'studio-bridge-'));
const native = join(scratch, 'Night Ferry');
const web = join(scratch, 'Moonlight');
const folderRequests = [];
const label = 'Board at Pier 3';
const selector = 'Port.tscn';
const game = join(native, selector);

function makeNative() {
  mkdirSync(native);
  writeFileSync(
    join(native, 'project.godot'),
    [
      'config_version=5',
      '[application]',
      'config/name="Night Ferry"',
      'run/main_scene="res://Port.tscn"',
      'config/features=PackedStringArray("4.7", "GL Compatibility")',
      '[display]',
      'window/size/viewport_width=1280',
      'window/size/viewport_height=720',
      'window/stretch/mode="canvas_items"',
      '[rendering]',
      'renderer/rendering_method="gl_compatibility"',
      'environment/defaults/default_clear_color=Color(0.09, 0.15, 0.24, 1)',
    ].join('\n'),
  );
  const scene = [
    '[gd_scene format=3]',
    '[node name="Port" type="Node2D"]',
    '[node name="View" type="Camera2D" parent="."]',
    'position = Vector2(640, 360)',
  ];
  const shape = (name, color, points) =>
    scene.push(
      '[node name="' + name + '" type="Polygon2D" parent="."]',
      'color = Color(' + color + ', 1)',
      'polygon = PackedVector2Array(' + points.join(', ') + ')',
    );
  const rect = (name, c, x, y, w, h) => shape(name, c, [x, y, x + w, y, x + w, y + h, x, y + h]);
  const gold = [1, 0.84, 0.54],
    ocean = [0.12, 0.26, 0.37],
    land = [0.05, 0.09, 0.16];
  const moon = Array.from({ length: 64 }, (_, i) => [
    930 + Math.cos((i * Math.PI) / 32) * 86,
    203 + Math.sin((i * Math.PI) / 32) * 86,
  ]);
  shape('Moon', gold, moon.flat());
  shape(
    'Peaks',
    [0.2, 0.32, 0.41],
    [0, 283, 127, 223, 300, 337, 540, 238, 870, 345, 1110, 239, 1280, 296, 1280, 445, 0, 445],
  );
  shape(
    'Hills',
    [0.11, 0.21, 0.3],
    [0, 350, 272, 296, 489, 380, 650, 279, 991, 396, 1280, 282, 1280, 440, 0, 440],
  );
  rect('Harbor', ocean, 0, 400, 1280, 320);
  for (let i = 0; i < 14; i++)
    rect('Ripple' + i, [0.83, 0.66, 0.44], 837 + ((i * 31) % 120), 420 + i * 19, 62 + ((i * 43) % 96), 4);
  rect('Dock', land, 0, 520, 745, 31);
  for (let i = 0; i < 5; i++) rect('Post' + i, land, 88 + i * 142, 485, 22, 200);
  rect('Beam', land, 311, 237, 18, 294);
  rect('Board', gold, 111, 208, 408, 128);
  rect('Inset', land, 117, 214, 396, 116);
  scene.push(
    '[node name="Sign" type="Label" parent="."]',
    'offset_left = 122.0',
    'offset_top = 218.0',
    'offset_right = 508.0',
    'offset_bottom = 326.0',
    'theme_override_font_sizes/font_size = 42',
    'theme_override_colors/font_color = Color(1, 0.84, 0.54, 1)',
    'horizontal_alignment = 1',
    'vertical_alignment = 1',
    'text = "Welcome"',
    '',
  );
  const source = scene.join('\n');
  writeFileSync(game, source);
  return source;
}

function makeWeb() {
  mkdirSync(web);
  for (const file of ['three.core.min.js', 'three.module.min.js'])
    copyFileSync(join('node_modules', 'three', 'build', file), join(web, file));
  writeFileSync(
    join(web, 'index.html'),
    '<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><canvas id="Moon"></canvas><script type="module" src="./game.js"></script>',
  );
  writeFileSync(
    join(web, 'game.js'),
    [
      'import * as T from "./three.module.min.js";',
      'const scene=new T.Scene();scene.background=new T.Color(0x161f39);',
      'const camera=new T.PerspectiveCamera(40,innerWidth/innerHeight,.1,100);camera.position.z=5;',
      'const renderer=new T.WebGLRenderer({canvas:document.querySelector("canvas"),antialias:true});renderer.setSize(innerWidth,innerHeight);',
      'const moon=new T.Mesh(new T.SphereGeometry(.8,96,64),new T.MeshBasicMaterial({color:0xffdf73}));scene.add(moon);',
      'renderer.setAnimationLoop(()=>renderer.render(scene,camera));',
    ].join('\n'),
  );
}

try {
  const source = makeNative();
  makeWeb();
  const binary = godotBinary({ root: native });
  if (process.argv.includes('--require-godot'))
    assert.ok(binary, 'Set STUDIO_GODOT to a Godot 4 executable.');
  let reference;
  if (binary)
    reference = (
      await runGodot(
        { root: native },
        { path: selector, camera: 'View', width: 1280, height: 720, frames: 8 },
        new AbortController().signal,
      )
    ).png;
  else console.log('Godot unavailable. Checking inspection, editing, rollback and real web preview only.');
  await fixture(
    async ({ root, page, context, click, button, url, shot }) => {
      page.setDefaultTimeout(14000);
      const store = createStore(root);
      const plan = emptyPlan('Night Ferry');
      const study = reference
        ? '\n\n' + writeBibleImage({ name: 'Original harbor sign', blob: digest(reference) })
        : '';
      plan.sections = [
        {
          id: id(),
          title: 'Arrival at the harbor',
          text:
            'Guide the player to the correct ferry. Change the sign to “Board at Pier 3” and keep the moon visible.' +
            study,
        },
        { id: id(), title: 'Private alternate route', text: 'Leave this out.' },
      ];
      plan.humanOnly = [plan.sections[1].id];
      const item = store.make(plan, reference ? new Map([[digest(reference), reference]]) : new Map());
      const current = () => store.get(item.id);
      const route = url + '?project=' + item.id + '&tab=bible&notour=1';
      await page.goto(route);
      const header = page.locator('header.studio-top');
      const dialog = page.getByRole('dialog');
      const bridge = dialog.locator('.eb-root');
      const press = (name) => click(name, bridge);
      const named = (name) =>
        bridge.getByRole(
          ['New value', 'Game folder', '遊戲資料夾', '新值'].includes(name) ? 'textbox' : 'combobox',
          { name, exact: true },
        );
      const visible = () =>
        bridge
          .getByRole('alert')
          .count()
          .then((count) => assert.equal(count, 0));
      const fit = async () =>
        assert.ok(
          await dialog.evaluate((d) => {
            const body = d.querySelector('.sf-dialog-body');
            return (
              d.clientWidth <= innerWidth &&
              d.clientHeight <= innerHeight &&
              body.scrollWidth <= body.clientWidth + 1
            );
          }),
        );
      async function connect() {
        await press('Connect game');
        await bridge.locator('.eb-tree').waitFor();
        await visible();
        await fit();
      }
      await click('Project connections', header);
      await click('Open existing game', dialog);
      await named('Engine').selectOption('godot');
      // Browse fills the field only. A second Browse followed by Cancel
      // must preserve the selection and never connect the game implicitly.
      for (const count of [1, 2]) {
        const response = page.waitForResponse('**/locations/browse');
        await press('Browse');
        assert.ok((await response).ok());
        await page.waitForFunction(() => document.getElementById('eb-folder')?.disabled === false);
        assert.deepEqual(folderRequests, Array(count).fill('engine'));
        assert.equal(await named('Game folder').inputValue(), native);
        assert.equal(await bridge.locator('.eb-tree').count(), 0);
        await visible();
      }
      await connect();
      assert.equal(await named('Game Bible requirement').locator('option').count(), 2);
      assert.equal(await named('Game scene').inputValue(), selector);
      assert.equal(await named('New value').inputValue(), 'Welcome');
      await bridge.getByRole('searchbox').fill('Sign');
      assert.equal(await bridge.locator('.eb-tree button').count(), 1);
      await bridge.getByRole('searchbox').fill('');
      await named('New value').fill(label);
      await press('Review change');
      await bridge.locator('ins').filter({ hasText: label }).waitFor();
      assert.equal(readFileSync(game, 'utf8'), source);
      await shot('engine-scene-review');
      await page.setViewportSize({ width: 1024, height: 640 });
      await fit();
      await shot('engine-scene-compact');
      await press('Apply to scene');
      await bridge.getByText('Scene updated and verified.').waitFor();
      assert.equal(readFileSync(game, 'utf8'), source.replace('"Welcome"', '"' + label + '"'));
      await press('Run & compare');
      await named('Camera').selectOption('View');
      await named('Second capture').selectOption('1024x640');
      assert.ok(await button('Capture both sizes', bridge).isDisabled());
      if (binary) {
        await bridge.getByRole('checkbox').check();
        await fit();
        await shot('engine-capture');
        await press('Capture both sizes');
        await page.locator('.rv-proof').waitFor({ timeout: 105000 });
        await page.setViewportSize({ width: 1370, height: 840 });
        await page.locator('.rv-slot.side-B img').first().waitFor();
        const first = current().plan.reviews[0];
        assert.deepEqual(first.sections, [plan.sections[0].id]);
        assert.deepEqual(
          first.versions.map((v) => v.side),
          ['A', 'B', 'B'],
        );
        assert.equal(first.versions[0].blob, digest(reference));
        assert.notEqual(first.versions[1].blob, digest(reference));
        await shot('engine-compare');
        await click('Run & compare', page.locator('.review-workspace'));
        await named('Camera').waitFor();
        assert.equal(await named('Compare destination').inputValue(), first.id);
        assert.equal(await named('Camera').inputValue(), 'View');
        assert.ok(!(await bridge.getByRole('checkbox').isChecked()));
      }
      await press('Inspect');
      await press('Restore previous value');
      await press('Restore scene');
      await bridge.getByText('Original scene restored.').waitFor();
      assert.equal(readFileSync(game, 'utf8'), source);
      await press('Disconnect');
      await named('Engine').selectOption('three');
      await named('Game folder').fill(web);
      await connect();
      await press('Run & compare');
      await bridge.getByRole('checkbox').check();
      const popup = context.waitForEvent('page');
      await press('Play scene');
      const player = await popup;
      await player.locator('canvas#Moon').waitFor();
      assert.notEqual(new URL(player.url()).origin, new URL(url).origin);
      await player.close();
      await press('Stop preview');
      await press('Capture & compare');
      await bridge.waitFor({ state: 'detached', timeout: 50000 });
      await page.locator('.rv-proof').filter({ hasText: 'Three.js' }).waitFor();
      const webReview = current().plan.reviews.at(-1);
      assert.match(webReview.versions.at(-1).label, /^Three\.js · 1280×720/);
      await page.goto(route);
      await click('Toggle light or dark mode', header);
      await click('Settings', header);
      await dialog.getByLabel('Interface language').selectOption('zh-Hant');
      await click('完成', dialog);
      await click('專案連接', header);
      await click('開啟現有遊戲', dialog);
      await named('遊戲引擎').selectOption('godot');
      await named('遊戲資料夾').fill(native);
      await press('連接遊戲');
      await named('新值').waitFor();
      await fit();
      await shot('engine-scene-zh');
      await press('中斷連接');
      await named('遊戲資料夾').waitFor();
      await bridge.getByRole('status').waitFor({ state: 'detached' });
      await page.keyboard.press('Escape');
      await bridge.waitFor({ state: 'detached' });
      console.log(
        'Scene inspector, reviewed change, Compare, rollback, web preview and both languages passed.',
      );
    },
    {
      agent: { available: () => false },
      desktop: {
        choose: async (_, purpose) => {
          folderRequests.push(purpose);
          return folderRequests.length === 1 ? native : null;
        },
      },
    },
  );
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
}
