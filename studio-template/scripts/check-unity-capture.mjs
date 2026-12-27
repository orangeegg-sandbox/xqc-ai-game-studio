// Opt-in native check, Windows Unity 6. No existing game path is accepted.
// Use a graphics device in batch mode. No package manager or editor UI.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID as id } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { emptyPlan } from '../projects/model.mjs';
import { createStore } from '../projects/store.mjs';
import { createGames } from '../projects/games.mjs';
import { createEngineBridge } from '../projects/engine-bridge.mjs';
import { digest } from '../projects/files.mjs';

const editor = process.env.STUDIO_TEST_UNITY_DATA;
assert.ok(
  editor && isAbsolute(editor),
  'Point STUDIO_TEST_UNITY_DATA at an installed Unity 6 Editor/Data directory.',
);
const unity = join(dirname(editor), 'Unity.exe');
const version = basename(dirname(dirname(editor)));
assert.ok(
  process.platform === 'win32' && existsSync(unity) && /^6000\.\d+\.\d+f\d+$/.test(version),
  'Use an installed Windows Unity 6 editor.',
);
const scratch = mkdtempSync(join(tmpdir(), 'studio-unity-local-'));
const game = join(scratch, 'Game'),
  kit = join(scratch, 'Kit'),
  log = join(scratch, 'editor.log');
const scene = 'Assets/Harbor.unity';
const store = createStore(join(scratch, 'Studio')),
  games = createGames(store),
  bridge = createEngineBridge(store, { games });
let child, closed, result;
function logs() {
  if (!existsSync(log)) return;
  const text = readFileSync(log, 'utf8').split(/\r?\n/);
  const lines = text.filter((line) =>
    /STUDIO_UNITY|Studio capture:|error CS\d+|No valid Unity Editor license|[Ee]rrors while resolving|fatal error|[Cc]annot open project|[Bb]atchmode.*(?:error|fail)/i.test(
      line,
    ),
  );
  for (const line of lines.slice(-16))
    console.log(
      line
        .replaceAll(scratch, '<sample>')
        .replace(/[a-z]:[\\/][^ \t]+/gi, '<path>')
        .slice(0, 220),
    );
}
async function waitForScene() {
  const start = Date.now();
  while (!existsSync(join(scratch, 'ready'))) {
    if (result)
      throw Error('The Unity editor stopped before preparing the isolated scene (' + result.code + ').');
    if (Date.now() - start > 140000) throw Error('Unity did not prepare the isolated scene in time.');
    await delay(250);
  }
  console.log('Prepared the temporary scene with Unity ' + version + '.');
}
function makePlan() {
  const plan = emptyPlan('A ticket for the ferry');
  const price = id(),
    route = id(),
    section = id();
  plan.sections = [
    {
      id: section,
      title: 'Night ferry ticket',
      text: 'Check the festival price and route.',
      object: {
        kind: 'custom',
        asset: null,
        properties: [
          { id: price, name: 'Price', value: '55 coins' },
          { id: route, name: 'Route', value: 'Pier 3' },
        ],
      },
    },
  ];
  plan.connectors = [
    {
      manifest: {
        format: 'studio-values-plugin-1',
        id: 'kiosk',
        version: 1,
        name: 'Ticket kiosk',
        engines: ['unity'],
        fields: [
          { key: 'price', label: 'Price', type: 'number', unit: 'coins' },
          { key: 'route', label: 'Route', type: 'text' },
        ],
      },
      enabled: true,
      checks: [],
      links: { price, route },
    },
  ];
  return store.make(plan);
}
try {
  for (const dir of ['Assets/Editor', 'Packages', 'ProjectSettings'])
    mkdirSync(join(game, dir), { recursive: true });
  mkdirSync(kit);
  writeFileSync(join(scratch, 'disposable.studio'), 'Test only');
  writeFileSync(join(game, 'ProjectSettings/ProjectVersion.txt'), 'm_EditorVersion: ' + version + '\n');
  const dependencies = {};
  for (const name of ['imageconversion', 'jsonserialize', 'screencapture']) {
    const module = 'com.unity.modules.' + name;
    const pkg = JSON.parse(
      readFileSync(join(editor, 'Resources/PackageManager/BuiltInPackages', module, 'package.json')),
    );
    assert.equal(pkg.type, 'module');
    dependencies[module] = pkg.version;
  }
  writeFileSync(join(game, 'Packages/manifest.json'), JSON.stringify({ dependencies }));
  const helper = readFileSync('engines/capture/StudioCapture.cs');
  writeFileSync(join(game, 'Assets/Editor/StudioCapture.cs'), helper);
  copyFileSync('scripts/unity-kit/CaptureSmoke.cs', join(game, 'Assets/Editor/CaptureSmoke.cs'));
  copyFileSync('scripts/unity-kit/Fare.cs', join(game, 'Assets/Fare.cs'));
  const env = {
    TEMP: scratch,
    TMP: scratch,
    UPM_CACHE_ROOT: join(scratch, 'Cache'),
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
  };
  for (const key of [
    'SystemRoot',
    'SystemDrive',
    'WINDIR',
    'ComSpec',
    'PATH',
    'PATHEXT',
    'ProgramData',
    'ProgramFiles',
    'ProgramFiles(x86)',
    'ProgramW6432',
    'CommonProgramFiles',
    'CommonProgramFiles(x86)',
    'LOCALAPPDATA',
    'APPDATA',
    'USERPROFILE',
    'USERNAME',
    'USERDOMAIN',
    'COMPUTERNAME',
    'HOMEDRIVE',
    'HOMEPATH',
    'OS',
    'NUMBER_OF_PROCESSORS',
    'PROCESSOR_ARCHITECTURE',
    'DOTNET_ROOT',
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  child = spawn(
    unity,
    [
      '-batchmode',
      '-noUpm',
      '-force-d3d11',
      '-projectPath',
      game,
      '-logFile',
      log,
      '-executeMethod',
      'CaptureSmoke.Prepare',
    ],
    {
      windowsHide: true,
      stdio: 'ignore',
      shell: false,
      cwd: scratch,
      env,
    },
  );
  closed = new Promise((done) => {
    child.once('error', (error) => {
      result = { code: error.code };
      done();
    });
    child.once('close', (code, signal) => {
      result = { code, signal };
      done();
    });
  });
  await waitForScene();
  const original = readFileSync(join(game, scene));
  const item = makePlan(),
    session = {};
  const call = (action, body) => bridge.request(session, item.id, action, body);
  const { token } = await call('connect', { root: game, kind: 'unity', revision: item.revision });
  const outline = await call('inspect', { token, path: scene });
  assert.ok(outline.nodes.some((n) => n.name === 'Ticket kiosk'));
  const payload = {
    token,
    path: scene,
    hash: outline.hash,
    revision: item.revision,
    section: item.plan.sections[0].id,
    plugin: 'kiosk',
  };
  const files = unzipSync(await call('kit', payload));
  assert.deepEqual(Buffer.from(files['StudioCapture.cs']), helper);
  writeFileSync(join(kit, 'request.tmp'), files['request.json']);
  renameSync(join(kit, 'request.tmp'), join(kit, 'request.json'));
  await Promise.race([closed, delay(90000, null, { ref: false })]);
  assert.ok(result, 'Unity did not stop in time after Play mode.');
  logs();
  assert.equal(result.code, 0, 'Unity exited without a successful Play mode check.');
  assert.equal(readFileSync(join(scratch, 'played'), 'utf8'), '47');
  const dirs = readdirSync(kit).filter((s) => /^Return-[a-f0-9]{32}$/.test(s));
  assert.equal(dirs.length, 1);
  const output = join(kit, dirs[0]);
  const report = JSON.parse(readFileSync(join(output, 'report.json'), 'utf8'));
  const png = readFileSync(join(output, 'capture.png'));
  assert.equal(report.sha256, digest(png));
  assert.equal(report.source, 'runtime');
  assert.equal(report.capture, 'camera');
  assert.equal(report.scene, scene);
  assert.deepEqual(report.values, [
    { key: 'price', value: '47' },
    { key: 'route', value: 'Pier 3' },
  ]);
  const image = PNG.sync.read(png);
  console.log('Captured ' + image.width + ' × ' + image.height + ' from the temporary Unity game.');
  const pixel = (x, y) =>
    Array.from(image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 3));
  assert.ok(image.width >= 100 && image.height >= 100);
  assert.ok(
    pixel(Math.floor(image.width / 2), Math.floor(image.height / 2))[0] > 180 && pixel(2, 2)[0] < 100,
    'Missing the rendered ticket.',
  );
  // Read the glyphs back from pixels, independently of the report's price.
  // The camera spans 6.5 world units and the ticket uses 20 pixels per unit.
  const scale = image.height / (6.5 * 20);
  const glyph = (digit) =>
    Array.from({ length: 15 }, (_, index) => {
      const x = Math.floor(image.width / 2 + (42 + digit * 40 + (index % 3) * 10 - 72) * scale);
      const y = Math.floor(image.height / 2 + (Math.floor(index / 3) * 10 - 20) * scale);
      return pixel(x, y)[0] < 100 ? '1' : '0';
    }).join('');
  assert.deepEqual([glyph(0), glyph(1)], ['101101111001001', '111001010010010']);
  assert.deepEqual(readFileSync(join(game, scene)), original);
  const preview = await call('check-return', { ...payload, imageHash: digest(png), report });
  assert.equal(preview.capture, 'camera');
  assert.deepEqual(
    preview.rows.map((row) => [row.design, row.actual]),
    [
      [55, 47],
      ['Pier 3', 'Pier 3'],
    ],
  );
  assert.equal(store.get(item.id).revision, item.revision);
  const imported = await call('import-return', {
    token,
    revision: item.revision,
    ticket: preview.ticket,
    approve: true,
    png: png.toString('base64'),
  });
  const saved = store.get(item.id);
  const review = saved.plan.reviews.find((r) => r.id === imported.review);
  assert.equal(review.versions[0].source, 'manual');
  assert.match(review.versions[0].label, /Unity · Main Camera/);
  assert.equal(review.versions[0].captureId, null);
  assert.deepEqual(saved.plan.connectors[0].checks[0].values, { price: 47, route: 'Pier 3' });
  assert.equal(saved.plan.sections[0].object.properties[0].value, '55 coins');
  mkdirSync(resolve('../.studio/checks'), { recursive: true });
  writeFileSync(resolve('../.studio/checks/unity-ticket.png'), png);
  console.log(
    'Unity Main Camera and Studio import passed. The PNG and live field both read 47, and the saved design retained 55.',
  );
} catch (e) {
  if (!result || !existsSync(join(scratch, 'ready'))) logs();
  throw e;
} finally {
  if (closed && !result) {
    writeFileSync(join(scratch, 'cancel'), 'stop');
    await Promise.race([closed, delay(5000, null, { ref: false })]);
    if (!result) child.kill();
    await closed;
  }
  bridge.dispose();
  games.dispose();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 5 });
}
