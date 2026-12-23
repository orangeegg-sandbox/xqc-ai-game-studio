import assert from 'node:assert/strict';
import test from 'node:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { inspectModel, loadModel } from '../projects/models.mjs';
import { PNG } from 'pngjs';
import { loadSample } from '../projects/audio-files.mjs';
import { prepareProject, updateProject } from '../projects/project-change.mjs';
import { projectContext } from '../projects/project-context.mjs';
import { createStore } from '../projects/store.mjs';
import { digest } from '../projects/files.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { defaultEngine, engineSchema } from '../projects/design.mjs';
import { packageProject } from '../projects/delivery.mjs';
import { checkPackage, inspectFolder, installPackage, restorePackage } from '../projects/folder-sync.mjs';
import { createGemini } from '../projects/generators.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { assetService } from '../projects/asset-service.mjs';
import { encodeWav } from '../projects/hotaru-audio.mjs';
import { selectionContext } from '../projects/selection.mjs';

function glb(patch = () => {}) {
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: 42 }],
    bufferViews: [
      { buffer: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
  };
  patch(json);
  const doc = JSON.stringify(json),
    length = Math.ceil(doc.length / 4) * 4,
    bytes = Buffer.alloc(28 + length + 44);
  for (const [offset, value] of [
    [0, 0x46546c67],
    [4, 2],
    [8, bytes.length],
    [12, length],
    [16, 0x4e4f534a],
    [20 + length, 44],
    [24 + length, 0x004e4942],
  ])
    bytes.writeUInt32LE(value, offset);
  bytes.write(doc.padEnd(length), 20);
  const at = length + 28;
  bytes.writeFloatLE(1, at + 12);
  bytes.writeFloatLE(1, at + 28);
  bytes.writeUInt16LE(1, at + 38);
  bytes.writeUInt16LE(2, at + 40);
  return bytes;
}
const png = readFileSync('public/harbour-target.png');
function version(data, format) {
  return {
    id: randomUUID(),
    format,
    source: 'manual',
    created: 0,
    blob: digest(data),
    prompt: 'unpublished artist note',
    credit: 'original',
    name: 'provisional',
  };
}
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'studio-package-test-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const store = createStore(base),
    plan = emptyPlan('Test');
  const mesh = glb(),
    clip = Buffer.from(encodeWav(new Float32Array(700).fill(0.2)));
  plan.delivery = defaultEngine('godot');
  const scene = {
    id: randomUUID(),
    title: 'Arrival',
    x: 0,
    y: 0,
    kind: 'ending',
    action: 'View',
    intent: 'private intention',
    outcome: 'Done',
    grants: 'fire',
    image: null,
  };
  plan.scenes = [scene];
  plan.start = scene.id;
  plan.sections = [{ id: randomUUID(), title: 'Private notes', text: 'other hidden requirements' }];
  plan.assets = [
    [png, 'png', 'image'],
    [mesh, 'glb', 'model'],
    [clip, 'wav', 'audio'],
  ].map(([data, format, kind]) => {
    const v = version(data, format);
    return {
      id: randomUUID(),
      name: 'Lantern ' + kind,
      kind,
      brief: 'private sketch',
      sections: [],
      scenes: [scene.id],
      selected: v.id,
      versions: [v],
    };
  });
  const map = (bytes) => new Map([[digest(bytes), bytes]]);
  const item = store.make(plan, map(png), new Map(), map(clip), map(mesh));
  const params = {
    revision: item.revision,
    assets: plan.assets.map((a) => a.id),
    characters: [],
    story: true,
    mix: false,
    hud: false,
  };
  const build = async (p = params) =>
    unzipSync(await packageProject(store, item.id, p, new AbortController().signal));
  return { store, item, params, build, clip, mesh };
}
test('chat creates reversible local PNG, WAV and GLB edits without changing the export versions', (t) => {
  const { store, item, mesh, clip } = fixture(t);
  const [image, model, audio] = item.plan.assets;
  const project = projectContext(item.plan, 'Edit the lantern artwork, audio and model.', null, null, 'edit');
  assert.doesNotMatch(JSON.stringify(project), /unpublished artist note/);
  const r = {
    project: item.id,
    revision: item.revision,
    planContent: digest(JSON.stringify(item.plan)),
    context: { project },
    images: [],
    created: Date.now(),
    agent: 'codex',
  };
  const edit = (asset, change) => ({ tool: 'editMedia', asset: asset.id, version: asset.selected, change });
  prepareProject(store, {}, r, [
    edit(image, { kind: 'resize', width: 80, height: 45 }),
    edit(image, { kind: 'crop', x: 0, y: 0, width: 4, height: 6 }),
    edit(model, { kind: 'scale', percent: 175 }),
    edit(audio, { kind: 'volume', percent: 50 }),
    edit(audio, { kind: 'trim', startMs: 1, endMs: 26 }),
  ]);
  assert.deepEqual(store.get(item.id), item);
  const control = { signal: new AbortController().signal, dir: store.folder(item.id), emit() {} };
  updateProject(store, {}, r, control, false);
  const after = store.get(item.id);
  const [art, scaled, sound] = after.plan.assets;
  for (const [i, asset] of after.plan.assets.entries()) {
    assert.equal(asset.selected, item.plan.assets[i].selected);
    assert.deepEqual(asset.versions[0], item.plan.assets[i].versions[0]);
    assert.equal(asset.versions[1].credit, 'original');
    assert.equal(asset.versions[1].source, 'local');
  }
  const resized = PNG.sync.read(store.image(item.id, art.versions[1].blob));
  assert.deepEqual([resized.width, resized.height], [80, 45]);
  const original = PNG.sync.read(png),
    cropped = PNG.sync.read(store.image(item.id, art.versions[2].blob));
  assert.deepEqual([cropped.width, cropped.height], [4, 6]);
  assert.deepEqual(cropped.data.subarray(0, 16), original.data.subarray(0, 16));
  const folder = store.folder(item.id);
  const quieter = loadSample(folder, sound.versions[1].blob);
  assert.ok(Math.abs(quieter.readInt16LE(44) - clip.readInt16LE(44) * 0.5) <= 1);
  assert.equal(loadSample(folder, sound.versions[2].blob).length, 44 + 25 * 24 * 2);
  const enlarged = loadModel(folder, scaled.versions[1].blob);
  assert.equal(inspectModel(enlarged).triangles, 1);
  const json = JSON.parse(enlarged.toString('utf8', 20, 20 + enlarged.readUInt32LE(12)));
  assert.deepEqual(json.nodes[json.scenes[0].nodes[0]], { children: [0], scale: [1.75, 1.75, 1.75] });
  assert.deepEqual(mesh.subarray(-44), enlarged.subarray(-44));
  r.restoreRevision = after.revision;
  updateProject(store, {}, r, control, true);
  assert.deepEqual(store.get(item.id).plan, item.plan);
});
test('the GLB reader bounds mesh allocation, rejects dependencies and checks the scene graph', () => {
  const data = glb();
  assert.equal(inspectModel(data).triangles, 1);
  for (const bad of [
    (d) => (d.buffers[0].uri = 'texture.bin'),
    (d) => (d.bufferViews[0].byteOffset = 2048),
    (d) => (d.images = [{ uri: 'https://example.invalid/thing.png' }]),
    (d) => (d.nodes[0].children = [0]),
    (d) => (d.meshes[0].primitives[0].mode = 1),
    (d) => (d.accessors[0].count = 1e8),
    (d) => (d.meshes[0].primitives[0].extensions = { unknown: {} }),
    (d) => (d.scene = 2),
    (d) => (d.accessors[1].count = 2),
    (d) => (d.animations = [{}]),
  ])
    assert.throws(() => inspectModel(glb(bad)));
  const broken = Buffer.from(data);
  broken.writeUInt16LE(40, broken.length - 4);
  assert.throws(() => inspectModel(broken));
});
test('asset candidates survive a backup and invalid, duplicate and extra files cannot be substituted', (t) => {
  const { store, item, mesh } = fixture(t);
  const copy = store.backup(item.id, item.plan);
  const result = store.copy(copy);
  assert.notEqual(result.id, item.id);
  assert.deepEqual(result.plan, item.plan);
  assert.equal(Object.keys(copy.models).length, 1);
  assert.equal(Object.keys(copy.samples).length, 1);
  assert.throws(() => store.copy({ ...copy, samples: {} }));
  assert.throws(() => store.copy({ ...copy, models: {} }));
  assert.throws(() => store.copy({ ...copy, models: { [digest(mesh)]: png.toString('base64') } }));
  const another = structuredClone(copy);
  another.plan.assets[0].selected = another.plan.assets[1].selected;
  assert.throws(() => store.copy(another));
});
test('engine folders are relative and delivery excludes hidden notes, unused assets and credentials', async (t) => {
  const { item, build, params } = fixture(t);
  for (const kind of ['unity', 'three', 'godot', 'unreal', 'custom']) {
    const profile = defaultEngine(kind);
    for (const bad of [
      '/folder',
      '../folder',
      'folder/../Assets',
      'content\\assets',
      'C:/assets',
      'folder/CON',
      './private',
      'textures//build',
      'folders.',
      'src/assets/hidden:bin',
    ])
      assert.throws(() => engineSchema.parse({ ...profile, folders: { ...profile.folders, model: bad } }));
  }
  assert.throws(() =>
    engineSchema.parse({ ...defaultEngine('unity'), folders: defaultEngine('three').folders }),
  );
  const files = await build();
  const { meta } = await checkPackage(item.id, item.plan.delivery, files);
  assert.equal(meta.story.scenes[0].assets.length, 3);
  assert.equal(meta.files.length, 3);
  assert.doesNotMatch(JSON.stringify(meta), /private|hidden|artist note|provisional|token|credentials/i);
  const partial = await build({ ...params, assets: [params.assets[0]], story: false });
  assert.equal(Object.keys(partial).length, 2);
  assert.ok(!JSON.stringify(Object.keys(partial)).includes('model'));
  await assert.rejects(build({ ...params, revision: randomUUID() }));
  await assert.rejects(build({ ...params, assets: [randomUUID()] }));
  await assert.rejects(build({ ...params, root: 'C:/' }));
  const path = meta.files[0].path;
  files[path][0] ^= 1;
  await assert.rejects(checkPackage(item.id, item.plan.delivery, files));
});
function memoryFolder() {
  const disk = new Map([
    ['project.godot', new Uint8Array([1])],
    ['unrelated.txt', new Uint8Array([2])],
  ]);
  let failure = '';
  function folder(prefix) {
    return {
      getDirectoryHandle: async (name) => folder(prefix + name + '/'),
      removeEntry: async (name) => {
        disk.delete(prefix + name);
      },
      getFileHandle: async (name, { create = false } = {}) => {
        const key = prefix + name;
        if (!disk.has(key)) {
          if (!create) throw new DOMException('File does not exist', 'NotFoundError');
          disk.set(key, new Uint8Array());
        }
        return {
          getFile: async () => new Blob([disk.get(key)]),
          createWritable: async () => {
            let pending;
            return {
              write: async (b) => {
                if (key === failure) throw Error('Write failed');
                pending = b;
              },
              abort: async () => {},
              close: async () => {
                disk.set(key, new Uint8Array(pending));
              },
            };
          },
        };
      },
    };
  }
  return {
    disk,
    root: folder(''),
    fail: (path) => {
      failure = path;
    },
  };
}
test('folder installs reverse partial writes and protect changes made between scan, install and rollback', async (t) => {
  const { build, item } = fixture(t);
  const pack = await checkPackage(item.id, item.plan.delivery, await build());
  const { disk, root, fail } = memoryFolder();
  const preview = await inspectFolder(root, pack);
  const snapshot = structuredClone(disk);
  fail(preview[1].path);
  await assert.rejects(installPackage(root, pack, preview));
  assert.deepEqual(disk, snapshot);
  fail('');
  disk.set(preview[1].path, new Uint8Array([3]));
  await assert.rejects(installPackage(root, pack, preview));
  assert.equal(disk.size, 3);
  disk.delete(preview[1].path);
  const undo = await installPackage(root, pack, preview);
  const prior = disk.get(preview[0].path);
  assert.ok(prior);
  disk.set(preview[0].path, new Uint8Array([4]));
  const changed = structuredClone(disk);
  await assert.rejects(restorePackage(root, undo));
  assert.deepEqual(disk, changed);
  disk.set(preview[0].path, prior);
  await restorePackage(root, undo);
  assert.deepEqual(disk, snapshot);
});
test('the Gemini adapter sends only the selected image and text to its fixed endpoint and never replays failed jobs', async (t) => {
  const { item, store } = fixture(t);
  const calls = [];
  const client = createGemini({ STUDIO_GEMINI_API_KEY: 'test-only' }, async (url, opts) => {
    calls.push({ url, opts });
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: 'image/png', data: png.toString('base64') } }] } },
        ],
      }),
    );
  });
  const jobs = createJobs(store, {}, { agent: { id: 'codex', available: () => false } });
  const service = assetService(store, jobs, { gemini: client });
  const asset = item.plan.assets[0];
  asset.reference = digest(png);
  const saved = store.save(item.id, item.revision, item.plan);
  const req = {
    asset: asset.id,
    revision: saved.revision,
    provider: 'gemini',
    requestId: randomUUID(),
    prompt: 'One Lantern',
    consent: true,
    includeImage: true,
  };
  const signal = new AbortController().signal;
  const result = await service.run(item.id, 'generate', req, signal);
  assert.equal(result.blob, digest(png));
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\//);
  assert.equal(calls[0].opts.redirect, 'error');
  assert.doesNotMatch(calls[0].opts.body, /test-only|other hidden|private sketch/);
  assert.equal(JSON.parse(calls[0].opts.body).contents[0].parts.length, 2);
  await assert.rejects(service.run(item.id, 'generate', req, signal));
  await assert.rejects(service.run(item.id, 'generate', { ...req, provider: 'unsupported' }, signal));
  assert.equal(calls.length, 1);
  const output = selectionContext(item.plan, { kind: 'asset', id: asset.id });
  assert.equal(output.brief, 'private sketch');
  assert.doesNotMatch(JSON.stringify(output), /artist note|test-only/);
});
