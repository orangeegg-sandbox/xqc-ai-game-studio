import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID as id } from 'node:crypto';
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { createEngineBridge } from '../projects/engine-bridge.mjs';
import { gameDirectory, gameFile } from '../projects/engine-files.mjs';
import { describeGodot, proposeGodot } from '../projects/godot-scene.mjs';
import { digest } from '../projects/files.mjs';
import { createStore } from '../projects/store.mjs';
import { createGames } from '../projects/games.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { writeBibleImage } from '../projects/markdown-images.mjs';

const scenePath = 'Port/Gate.tscn';
const settings = 'config_version=5\n[application]\nrun/main_scene="res://' + scenePath + '"\n';
const source =
  '\uFEFF' +
  [
    '[gd_scene load_steps=2 format=3]',
    '[sub_resource type="GDScript" id="GDScript_gate"]',
    'script/source = "extends Node',
    '[node name=\\"FalseLabel\\" type=\\"Label\\"]',
    'text = \\"This stays in the script\\"',
    '"',
    '[node name="Dock" type="Node2D" unique_id=14]',
    'script = SubResource("GDScript_gate")',
    '[node name="Birds Eye" type="Camera2D" parent="." unique_id=15]',
    'position = Vector2( 004.50, -7e1 ) ; keep this',
    '[node name="Gate" type="Label" parent="." unique_id=16]',
    'offset_top = +103.50',
    'text = "Arrival; [bay]"  ; comment',
    'metadata/history = [{',
    '"text": "Archived",',
    '"value": 3,',
    '}]',
    '[node name="Hint" type="LineEdit" parent="Gate"]',
    'placeholder_text = "Type here"',
    '[node name="Charge" type="ProgressBar" parent="."]',
    'value = 10.0',
    '',
  ].join('\r\n');

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-engine-'));
  const root = join(dir, '渡輪');
  const store = createStore(join(dir, 'studio'));
  mkdirSync(join(root, 'Port'), { recursive: true });
  const write = (file, data) => writeFileSync(join(root, file), data);
  write('project.godot', settings);
  write('Alternative.tscn', source);
  write(scenePath, source);
  const plan = emptyPlan('A harbor study');
  const section = id(),
    hidden = id(),
    document = id();
  plan.documents = [{ id: document, title: 'Archive', slug: 'archive' }];
  const picture = PNG.sync.write(new PNG({ width: 2, height: 2, fill: true }));
  const blob = digest(picture);
  plan.sections = [
    {
      id: section,
      title: 'Arrival at the pier',
      text: 'Point to the right ferry.\n\n' + writeBibleImage({ name: 'Harbor', blob }),
    },
    { id: hidden, title: 'Private note', document, text: 'Discarded plan.' },
  ];
  plan.humanOnly = [document];
  const item = store.make(plan, new Map([[blob, picture]]));
  const project = item.id,
    revision = item.revision;
  const games = createGames(store);
  const bridge = createEngineBridge(store, {
    games,
    runGodot: () => assert.fail('Do not run a real game from a Node test'),
    ...options,
  });
  const session = {};
  const connect = (kind = 'godot', change = {}) =>
    bridge.request(session, project, 'connect', {
      kind,
      root,
      revision: store.get(project).revision,
      ...change,
    });
  const status = () => bridge.status(session, project);
  const call = (action, payload = {}, signal) =>
    bridge.request(session, project, action, { token: status().token, ...payload }, signal);
  const read = () => readFileSync(join(root, scenePath), 'utf8');
  const snapshot = { revision, path: scenePath, hash: digest(source) };
  const change = { ...snapshot, section, node: 'Gate', key: 'text', value: 'Take ferry 2' };
  const render = {
    ...snapshot,
    section,
    run: true,
    camera: 'Birds Eye',
    frames: 12,
    sizes: ['1280x720', '1024x640'],
  };
  t.after(() => {
    bridge.dispose();
    games.dispose();
    rmSync(dir, { recursive: true, force: true, maxRetries: 2 });
  });
  return {
    dir,
    root,
    write,
    read,
    store,
    item,
    project,
    revision,
    section,
    hidden,
    blob,
    bridge,
    session,
    connect,
    status,
    call,
    snapshot,
    change,
    render,
    games,
  };
}
const frame = ({ width, height }) => ({ png: PNG.sync.write(new PNG({ width, height, fill: true })) });

test('the Godot outline ignores embedded code and preserves UTF-8, CRLF, comments and untouched spelling', () => {
  const bytes = Buffer.from(source);
  const info = describeGodot(scenePath, bytes);
  assert.deepEqual(
    info.nodes.map((n) => n.path),
    ['.', 'Birds Eye', 'Gate', 'Gate/Hint', 'Charge'],
  );
  assert.deepEqual(info.cameras, ['Birds Eye']);
  assert.deepEqual(info.nodes[0].properties, []);
  assert.equal(info.nodes[2].properties[1].value, 'Arrival; [bay]');
  assert.ok(!JSON.stringify(info).includes('GDScript_gate'));
  for (const [node, key, value] of [
    ['Birds Eye', 'position', [128.75, 200]],
    ['Gate', 'offset_top', 94],
    ['Gate', 'text', '第二班 "船" \\ [到站]'],
    ['Gate/Hint', 'placeholder_text', 'Line 1'],
    ['Charge', 'value', 85],
  ]) {
    const patch = proposeGodot(bytes, { node, key, value });
    assert.equal(patch.change.key, key);
    assert.equal(patch.change.after, value);
    const changed = patch.bytes.toString();
    assert.ok(changed.startsWith('\uFEFF'));
    assert.equal(changed.split('\r\n').length, source.split('\r\n').length);
    assert.ok(changed.includes('  ; comment'));
    const restored = proposeGodot(patch.bytes, { node, key, value: patch.change.before }, patch.literal);
    assert.deepEqual(restored.bytes, bytes);
  }
  assert.throws(() => proposeGodot(bytes, { node: '.', key: 'script', value: 'ignored' }), /editable/);
  assert.throws(
    () => proposeGodot(bytes, { node: 'Gate', key: 'text', value: 'multi\nline' }),
    /supported value/,
  );
  assert.throws(
    () => proposeGodot(bytes, { node: 'Gate', key: 'text', value: 'Arrival; [bay]' }),
    /already has/,
  );
  assert.throws(
    () => proposeGodot(bytes, { node: 'Birds Eye', key: 'position', value: [Infinity, 0] }),
    /supported value/,
  );
  assert.throws(
    () => describeGodot(scenePath, Buffer.from(source.replace('value = 10.0', 'value = 10\nvalue = 33'))),
    /Duplicate/,
  );
  assert.throws(
    () => describeGodot(scenePath, Buffer.from(source + '[node name="Gate" type="Node2D" parent="."]')),
    /unique nodes/,
  );
  assert.throws(() => describeGodot(scenePath, Buffer.from(source + 'invalid = "unterminated')), /Malformed/);
  assert.throws(() => describeGodot(scenePath, Buffer.from([0xff, 0x00])), /UTF-8/);
});

test('a connection is local to one session, ignores hidden trees and rejects links and project replacement', async (t) => {
  const f = fixture(t);
  const { root, dir, store, project } = f;
  for (const name of ['.git', 'node_modules', 'Library', 'other']) {
    mkdirSync(join(root, name));
    f.write(name + '/Ignore.tscn', source);
  }
  mkdirSync(join(root, 'other', '.gamestudio'));
  symlinkSync(join(root, 'Port'), join(root, 'alias'), 'junction');
  linkSync(join(root, scenePath), join(root, 'extra.tscn'));
  assert.throws(() => gameFile(root, scenePath), /linked/);
  rmSync(join(root, 'extra.tscn'));
  assert.throws(() => gameDirectory(join(root, 'alias'), store, project), /links/);
  assert.throws(() => gameDirectory(store.folder(project), store, project), /outside Studio/);
  assert.throws(() => gameDirectory(join(root, 'other'), store, project), /outside Studio/);
  assert.throws(() => gameDirectory(dir, store, project), /outside Studio/);
  assert.throws(() => gameFile(root, 'Port/../project.godot'), /unavailable/);
  assert.throws(() => gameFile(root, 'alias/Gate.tscn'), /linked/);
  await assert.rejects(f.connect('godot', { revision: id() }), /project changed/);
  await assert.rejects(f.connect('godot', { command: 'ignored' }));
  const live = await f.connect();
  assert.deepEqual(live.scenes, [scenePath, 'Alternative.tscn']);
  assert.equal(f.bridge.binding(f.session, project).root, live.root);
  assert.equal(f.bridge.binding({}, project), undefined);
  await assert.rejects(
    f.bridge.request({}, project, 'inspect', { token: live.token, path: scenePath }),
    /Connect the game/,
  );
  await assert.rejects(f.call('inspect', { path: 'project.godot' }), /indexed scene/);
  await assert.rejects(f.call('inspect', { token: id(), path: scenePath }), /Connect the game/);
  await assert.rejects(f.connect(), /Disconnect/);
  f.write('New.tscn', source);
  assert.equal((await f.call('refresh')).scenes.length, 3);
  renameSync(root, join(dir, 'parked'));
  mkdirSync(root);
  assert.throws(() => f.bridge.binding(f.session, project), /folder changed/);
  await f.bridge.request(f.session, project, 'disconnect', { token: live.token });
  assert.deepEqual(f.status(), { connected: false });
});

test('only an approved visible requirement can change a file, and recovery survives reconnect without shipping in backups', async (t) => {
  let codeBusy = false;
  const f = fixture(t, { hasImplementationChanges: () => codeBusy });
  const { revision } = f;
  const game = await f.connect();
  const scene = await f.call('inspect', { path: scenePath });
  assert.equal(scene.hash, f.snapshot.hash);
  await assert.rejects(f.call('propose', { ...f.change, section: f.hidden }), /Game Bible/);
  await assert.rejects(f.call('propose', { ...f.change, key: 'script' }), /editable/);
  const p = await f.call('propose', f.change);
  assert.equal(f.read(), source);
  assert.equal(p.change.before, 'Arrival; [bay]');
  const approval = { ticket: p.ticket, approve: true, revision };
  await assert.rejects(f.call('apply', { ...approval, approve: false }));
  await assert.rejects(f.call('apply', { ...approval, ticket: id() }), /Review/);
  await assert.rejects(f.call('apply', { ...approval, revision: id() }), /project changed/);
  codeBusy = true;
  await assert.rejects(f.call('apply', approval), /operation/);
  codeBusy = false;
  const applied = await f.call('apply', approval);
  assert.equal(f.read(), source.replace('Arrival; [bay]', 'Take ferry 2'));
  assert.equal(applied.scene.hash, digest(f.read()));
  assert.equal(f.status().recovery.id, p.ticket);
  assert.equal(f.store.get(f.project).revision, revision);
  const archive = f.store.backup(f.project, f.item.plan);
  assert.ok(!JSON.stringify(archive).includes(game.token));
  assert.ok(!JSON.stringify(archive).includes('Take ferry 2'));
  const copy = f.store.copy(archive);
  assert.equal(f.bridge.binding(f.session, copy.id), undefined);
  await f.call('disconnect');
  const next = await f.connect();
  assert.notEqual(next.token, game.token);
  assert.deepEqual(next.recovery, applied.status.recovery);
  await assert.rejects(f.call('restore', { ...approval, token: game.token }), /Connect the game/);
  codeBusy = true;
  await assert.rejects(f.call('restore', approval), /operation/);
  codeBusy = false;
  const restored = await f.call('restore', approval);
  assert.equal(restored.scene.hash, scene.hash);
  assert.equal(f.read(), source);
  assert.equal(f.status().recovery, undefined);
  await assert.rejects(f.call('restore', approval), /unavailable/);
});

test('external scene edits invalidate proposals and rollback without overwriting work', async (t) => {
  const f = fixture(t);
  await f.connect();
  const { ticket } = await f.call('propose', f.change);
  const body = { revision: f.revision, ticket, approve: true };
  f.write(scenePath, source + '; manual change');
  await assert.rejects(f.call('apply', body), /scene changed/);
  assert.ok(f.read().endsWith('; manual change'));
  assert.equal(f.status().recovery, undefined);
  f.write(scenePath, source);
  await f.call('apply', body);
  f.write(scenePath, f.read() + '; later change');
  await assert.rejects(f.call('restore', body), /scene changed/);
  assert.ok(f.read().endsWith('; later change'));
  assert.equal(f.status().recovery.id, ticket);
});

test('camera captures need explicit run, verified scene and distinct sizes before opening the native runtime', async (t) => {
  const calls = [];
  const f = fixture(t, {
    runGodot: async (_game, data) => {
      calls.push(data);
      return frame(data);
    },
  });
  await f.connect();
  for (const override of [
    { run: false },
    { run: undefined },
    { section: f.hidden },
    { camera: 'absent' },
    { frames: 0 },
    { sizes: [] },
    { sizes: ['1024x640', '1024x640'] },
    { sizes: ['10000x10000'] },
    { access: 'auto' },
    { hash: 'f'.repeat(64) },
  ])
    await assert.rejects(f.call('capture', { ...f.render, ...override }));
  assert.equal(calls.length, 0);
  const { item, review } = await f.call('capture', f.render);
  const first = item.plan.reviews[0];
  assert.equal(first.id, review);
  assert.deepEqual(first.sections, [f.section]);
  assert.equal(first.versions[0].blob, f.blob);
  assert.equal(first.target, first.versions[0].id);
  assert.equal(first.active, first.versions.at(-1).id);
  assert.deepEqual(
    first.versions.map((v) => v.side),
    ['A', 'B', 'B'],
  );
  assert.deepEqual(
    calls.map((t) => [t.width, t.height, t.camera, t.frames]),
    [
      [1280, 720, 'Birds Eye', 12],
      [1024, 640, 'Birds Eye', 12],
    ],
  );
  const reopened = f.games.describe(f.store.get(f.project));
  assert.deepEqual(reopened.proofs, item.proofs);
  const proof = reopened.proofs[first.active];
  assert.equal(proof.mode, 'native');
  assert.equal(proof.scene, scenePath);
  assert.deepEqual(proof.size, [1024, 640]);
  assert.equal(proof.viewpoint, 'Birds Eye');
  assert.ok(!JSON.stringify(proof).includes(f.status().token));
  const retry = { ...f.render, review, revision: item.revision, sizes: ['720x1280'] };
  await assert.rejects(f.call('capture', { ...retry, section: id() }), /Game Bible/);
  const second = await f.call('capture', retry);
  assert.equal(second.item.plan.reviews.length, 1);
  assert.equal(second.item.plan.reviews[0].versions.length, 4);
});

test('cancelled, failed or outdated renders never append a partial review', async (t) => {
  let action;
  const f = fixture(t, { runGodot: (game, data, s) => action(data, s) });
  await f.connect();
  action = async (data, s) =>
    new Promise((_, reject) => s.addEventListener('abort', () => reject(Error('cancelled'))));
  const controller = new AbortController();
  const pending = f.call('capture', f.render, controller.signal);
  assert.equal(f.bridge.busy(f.project), true);
  await assert.rejects(f.call('refresh'), /operation/);
  controller.abort();
  await assert.rejects(pending, /cancelled/);
  assert.equal(f.bridge.busy(f.project), false);
  action = async (data) => {
    if (data.width === 1024) throw Error('second size failed');
    return frame(data);
  };
  await assert.rejects(f.call('capture', f.render), /second size/);
  assert.equal(f.store.get(f.project).revision, f.revision);
  action = async (data) => {
    f.write(scenePath, source + '; changed');
    return frame(data);
  };
  await assert.rejects(f.call('capture', f.render), /scene changed/);
  assert.equal(f.store.get(f.project).plan.reviews.length, 0);
  f.write(scenePath, source);
  action = async (data) => {
    f.store.save(f.project, f.revision, { ...f.item.plan, name: 'Changed in a different tab' });
    return frame(data);
  };
  await assert.rejects(f.call('capture', f.render), /project changed/);
  assert.equal(f.store.get(f.project).plan.reviews.length, 0);
  assert.equal(f.store.get(f.project).plan.name, 'Changed in a different tab');
});

test('a host preview is single-instance and stops on disconnect or session expiry', async (t) => {
  const stops = [];
  const f = fixture(t, {
    runGodot: async (game, data, signal, interactive) => {
      assert.equal(interactive, true);
      const { promise, resolve } = Promise.withResolvers();
      return {
        closed: promise,
        close() {
          stops.push(game.token);
          resolve(0);
        },
      };
    },
  });
  const first = await f.connect();
  const payload = { ...f.snapshot, run: true, size: '1280x720' };
  await f.call('play', payload);
  assert.equal(f.status().playing, true);
  await assert.rejects(f.call('play', payload), /Stop the current/);
  await f.call('stop');
  assert.deepEqual(stops, [first.token]);
  await f.call('play', payload);
  await f.call('disconnect');
  const second = await f.connect();
  await f.call('play', payload);
  f.bridge.release(f.session);
  assert.equal(f.status().connected, false);
  assert.deepEqual(stops, [first.token, first.token, second.token]);
});

test('static web preview serves only snapshot assets from its private origin and never runs a package script', async (t) => {
  const f = fixture(t);
  f.write('package.json', JSON.stringify({ name: 'offline', scripts: { start: 'do not run' } }));
  f.write(
    'index.html',
    '<!doctype html><meta charset="utf-8"><canvas id="Light"></canvas><script>document.title="Sample";</script><script src="./run.js"></script>',
  );
  f.write('run.js', 'document.title="Original";');
  f.write('credentials.js', 'not a runtime file');
  f.write('notes.json', '{}');
  f.write('.env', '/ignored');
  const game = await f.connect('three');
  assert.deepEqual(game.scenes, ['index.html']);
  const scene = await f.call('inspect', { path: 'index.html' });
  assert.equal(scene.nodes[0].name, 'Light');
  const { url } = await f.call('play', {
    revision: f.revision,
    path: scene.path,
    hash: scene.hash,
    size: '1024x640',
    run: true,
  });
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{36}\/$/);
  const html = await fetch(url);
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-security-policy'), /sha256-/);
  assert.match(html.headers.get('content-security-policy'), /connect-src 'self'/);
  assert.match(html.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  f.write('run.js', 'document.title="Changed later";');
  assert.match(await (await fetch(url + 'run.js')).text(), /Original/);
  for (const name of [
    'project.godot',
    'Port/Gate.tscn',
    'package.json',
    'credentials.js',
    '.env',
    'notes.json',
    '/api/studio/session',
    '/run.js',
  ])
    assert.equal((await fetch(new URL(name, url))).status, 404);
  await f.call('stop');
  await assert.rejects(fetch(url));
});

test('Unity YAML, Unreal modules, binary maps and custom scenes have safe read-only outlines', async (t) => {
  const f = fixture(t);
  await assert.rejects(f.connect('unity'), /Unity/);
  await assert.rejects(f.connect('unreal'), /Unreal/);
  await assert.rejects(f.connect('three'), /web project/);
  mkdirSync(join(f.root, 'ProjectSettings'));
  mkdirSync(join(f.root, 'Assets'));
  f.write('ProjectSettings/ProjectVersion.txt', 'm_EditorVersion: 6000.2.0f1');
  f.write(
    'Assets/Start.unity',
    '%YAML 1.1\n--- !u!1 &12\nGameObject:\n  m_Name: Dock\n--- !u!4 &29\nTransform:\n  m_Name: Not a GameObject\n',
  );
  f.write('Assets/Hero.prefab', '%YAML 1.1\n--- !u!1 &12\nGameObject:\n  m_Name: Hero\n');
  const unity = await f.connect('unity');
  assert.deepEqual(unity.scenes, ['Assets/Start.unity', 'Assets/Hero.prefab']);
  const scene = await f.call('inspect', { path: unity.scenes[0] });
  assert.equal(scene.nodes.length, 1);
  assert.equal(scene.nodes[0].name, 'Dock');
  assert.deepEqual(scene.nodes[0].properties, []);
  await assert.rejects(f.call('propose', { ...f.change, path: scene.path, hash: scene.hash }), /Godot/);
  await assert.rejects(
    f.call('capture', { ...f.render, path: scene.path, hash: scene.hash, camera: '' }),
    /web build/,
  );
  await f.call('disconnect');
  f.write(
    'Harbor.uproject',
    JSON.stringify({
      Modules: [{ Name: 'Main' }],
      Plugins: [
        { Name: 'Water', Enabled: true },
        { Name: 'Disabled', Enabled: false },
      ],
    }),
  );
  f.write('Port/Start.umap', Buffer.from([0, 255, 0, 255, 0, 255]));
  const unreal = await f.connect('unreal');
  assert.deepEqual(unreal.scenes, ['Port/Start.umap', 'Harbor.uproject']);
  const map = await f.call('inspect', { path: unreal.scenes[0] });
  assert.deepEqual(map.nodes, []);
  assert.equal(map.size, 6);
  assert.equal(map.hash, undefined);
  assert.deepEqual(
    (await f.call('inspect', { path: 'Harbor.uproject' })).nodes.map((n) => n.name),
    ['Main', 'Water'],
  );
  await f.call('disconnect');
  f.write('Port/One.level.json', JSON.stringify({ nodes: [{ name: 'Custom pier' }] }));
  f.write(
    'Port/Two.scene.json',
    JSON.stringify({ object: { type: 'Scene', children: [{ name: 'Moon', type: 'Mesh' }] } }),
  );
  const custom = await f.connect('custom');
  assert.ok(custom.scenes.includes('Port/One.level.json'));
  assert.equal((await f.call('inspect', { path: 'Port/One.level.json' })).nodes[0].name, 'Custom pier');
  assert.deepEqual(
    (await f.call('inspect', { path: 'Port/Two.scene.json' })).nodes.map((n) => n.name),
    ['Scene', 'Moon'],
  );
  assert.ok(existsSync(join(f.root, 'Port', 'Two.scene.json')));
});
