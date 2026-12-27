import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID as id } from 'node:crypto';
import { PNG } from 'pngjs';
import { createStore } from '../projects/store.mjs';
import { emptyPlan } from '../projects/model.mjs';
import { createJobs } from '../projects/jobs.mjs';
import { assetService } from '../projects/asset-service.mjs';
import { createMeshy } from '../projects/meshy.mjs';
import { digest } from '../projects/files.mjs';
import { loadModel, inspectModel } from '../projects/models.mjs';
import { makePixels } from '../projects/pixel-assets.mjs';
import { artColors } from '../projects/art-direction.mjs';

function temp(t) {
  const folder = mkdtempSync(join(tmpdir(), 'studio-batch-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
function reference() {
  const png = new PNG({ width: 16, height: 24 });
  for (let y = 4; y < 20; y++)
    for (let x = 3; x < 13; x++) {
      if (x > 6 && x < 10 && y < 12) continue;
      png.data.set([y < 13 ? 255 : 100, 20, 30, 255], (y * 16 + x) * 4);
    }
  return PNG.sync.write(png);
}
function sample(t, meshy) {
  const store = createStore(temp(t)),
    png = reference(),
    plan = emptyPlan('Lantern market');
  const photo = {
    id: id(),
    created: 1,
    source: 'manual',
    format: 'png',
    name: 'Red gate',
    blob: digest(png),
    credit: '',
    prompt: '',
  };
  plan.sections = [{ id: id(), title: 'Goal', text: 'Only #ffffff and #000000.' }];
  plan.artDirection = plan.sections[0].id;
  const [art, sprite, mesh] = (plan.assets = ['image', 'sprite', 'model'].map((kind) => ({
    id: id(),
    name: kind,
    kind,
    brief: 'Gate',
    sections: [],
    scenes: [],
    versions: kind === 'image' ? [photo] : [],
    selected: null,
  })));
  const item = store.make(plan, new Map([[photo.blob, png]]));
  function service() {
    const jobs = createJobs(store, {}, { agent: { available: () => false } });
    return assetService(store, jobs, { meshy });
  }
  const svc = service();
  const common = {
    includeImage: false,
    source: { asset: art.id, version: photo.id },
    direction: plan.artDirection,
  };
  const work = (action, payload, server = svc) =>
    server.run(
      item.id,
      action,
      { revision: store.get(item.id).revision, asset: sprite.id, ...payload },
      new AbortController().signal,
    );
  return { store, art, sprite, mesh, photo, png, plan, item, common, work, service };
}
test('local pixel art, palette checks and closed textured GLB work from a reviewed version without model access', async (t) => {
  const s = sample(t);
  const data = await s.work('inspect', { asset: s.art.id, version: s.photo.id });
  assert.deepEqual([data.width, data.height, data.touchesEdge], [16, 24, false]);
  assert.equal(data.outside, 100);
  assert.deepEqual(artColors({ body: 'sample #Ea3204 #ea3204 #ffeeffaa' }), ['#ea3204']);
  const base = { ...s.common, side: 48, depth: 12, useColors: true };
  const picture = await s.work('pixels', base);
  const png = PNG.sync.read(s.store.image(s.item.id, picture.blob));
  assert.equal(png.width, 32);
  assert.equal(png.height, 48);
  assert.ok([...png.data].every((value) => value === 0 || value === 255));
  const model = await s.work('pixels', { ...base, asset: s.mesh.id });
  const glb = loadModel(s.store.folder(s.item.id), model.blob);
  const info = inspectModel(glb);
  assert.equal(info.textures, 1);
  assert.ok(info.triangles < 500);
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  assert.equal(doc.meshes[0].primitives[0].material, 0);
  // Check winding, positive surface area and the directions of all six faces.
  const start = 28 + glb.readUInt32LE(12);
  const read = (k, i) => glb.readFloatLE(start + doc.bufferViews[k].byteOffset + i * 4);
  const vec = (k, i) => [0, 1, 2].map((j) => read(k, 3 * i + j));
  const faces = new Set();
  for (let j = 0; j < doc.accessors[0].count; j += 4) {
    const p = vec(0, j),
      u = vec(0, j + 1).map((x, i) => x - p[i]),
      v = vec(0, j + 2).map((x, i) => x - p[i]),
      normal = vec(1, j);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(cross.reduce((sum, x, i) => sum + x * normal[i], 0) > 0);
    faces.add(normal.join(','));
  }
  assert.equal(faces.size, 6);
  assert.equal(s.store.get(s.item.id).plan.assets[2].selected, null);
  await assert.rejects(s.work('pixels', { ...base, side: 4096 }));
  await assert.rejects(s.work('pixels', { ...base, source: { ...base.source, version: id() } }));
  await assert.rejects(s.work('pixels', { ...base, includeImage: true }));
  s.store.save(s.item.id, s.item.revision, { ...s.plan, humanOnly: [s.art.id] });
  await assert.rejects(s.work('pixels', base));
  await assert.rejects(s.work('inspect', { asset: s.art.id, version: s.photo.id }));
});
test('a Meshy job is claimed once, survives restart and can be collected only for its original visible asset', async (t) => {
  let created = 0,
    received = 0;
  const task = id();
  const s = sample(t, {
    available: () => true,
    async create(input) {
      created++;
      assert.ok(input.reference.equals(s.png));
      assert.match(input.prompt, /#ffffff/);
      return { task, resource: 'image-to-3d' };
    },
    async collect(saved) {
      received++;
      assert.equal(saved.task, task);
      return { bytes: makePixels(s.png, { action: 'relief', side: 24, colors: [], depth: 10 }), credits: 12 };
    },
  });
  const payload = {
    ...s.common,
    asset: s.mesh.id,
    provider: 'meshy',
    model: 'gpt-image-2',
    triangles: 800,
    consent: true,
    requestId: id(),
    prompt: 'An arch',
  };
  await assert.rejects(s.work('meshy', { ...payload, consent: false }));
  await assert.rejects(s.work('meshy', { ...payload, prompt: 'A'.repeat(800) }));
  assert.equal(created, 0);
  const accepted = await s.work('meshy', payload);
  assert.equal(accepted.task, task);
  const fresh = s.service();
  await assert.rejects(s.work('meshy', payload, fresh));
  const collect = { asset: s.mesh.id, ticket: accepted.ticket };
  await assert.rejects(s.work('result', { ticket: accepted.ticket }, fresh));
  await assert.rejects(s.work('result', { ...collect, ticket: id() }, fresh));
  const result = await s.work('result', collect, fresh);
  assert.equal(result.credits, 12);
  assert.ok(result.triangles > 0);
  const disabled = s.store.save(s.item.id, s.item.revision, { ...s.plan, disabledTools: ['meshy'] });
  await assert.rejects(s.work('meshy', { ...payload, requestId: id() }));
  await assert.rejects(s.work('result', collect));
  s.store.save(s.item.id, disabled.revision, { ...s.plan, humanOnly: [s.art.id] });
  await assert.rejects(s.work('result', collect));
  assert.equal(created, 1);
  assert.equal(received, 1);
});
test('the host-only CLI receives one explicit create, private payload, bounded wait and no credentials on the command line', async (t) => {
  const root = temp(t);
  const cli = join(root, 'dist', 'index.js');
  mkdirSync(join(root, 'dist'));
  writeFileSync(cli, '');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'meshy-cli', version: '0.8.7' }));
  const task = id(),
    png = reference(),
    signal = new AbortController().signal;
  const seen = [];
  const connector = createMeshy(
    {
      STUDIO_MESHY_CLI: cli,
      MESHY_API_KEY: 'unit-test',
      STUDIO_DEEPSEEK_API_KEY: 'secret',
      NODE_OPTIONS: 'private',
    },
    async (node, args, options) => {
      seen.push(options.cwd);
      assert.equal(node, process.execPath);
      assert.equal(options.shell, false);
      assert.equal(options.env.STUDIO_DEEPSEEK_API_KEY, undefined);
      assert.equal(options.env.NODE_OPTIONS, undefined);
      assert.equal(options.env.MESHY_API_KEY, 'unit-test');
      assert.deepEqual(args.slice(-3), ['--format', 'json', '--no-update-check']);
      assert.doesNotMatch(args.join(' '), /unit-test|brief for lantern/);
      assert.ok(['text-to-image', 'image-to-image', 'text-to-3d', 'image-to-3d'].includes(args[1]));
      let result;
      if (args[2] === 'create') {
        assert.ok(args.includes('--async'));
        assert.ok(args.includes('--operation-id'));
        assert.equal(existsSync(join(options.cwd, 'reference.png')), args[1].startsWith('image-'));
        assert.match(readFileSync(join(options.cwd, 'brief.json'), 'utf8'), /brief for lantern/);
        if (args[1].endsWith('3d')) assert.ok(args.includes('smart-topology'));
        result = { submission: { state: 'accepted', task_id: task } };
      } else {
        assert.equal(args[2], 'wait');
        assert.equal(args[3], task);
        writeFileSync(join(options.cwd, 'candidate.png'), png);
        result = { task: { task_id: task, status: 'SUCCEEDED', consumed_credits: 7 } };
      }
      return { stdout: JSON.stringify({ schema_version: 'meshy.cli/v1', ok: true, result }) };
    },
  );
  assert.equal(connector.available(), true);
  for (const kind of ['sprite', 'model'])
    for (const reference of [undefined, png]) {
      const job = await connector.create(
        {
          requestId: id(),
          kind,
          reference,
          prompt: 'brief for lantern',
          model: 'gpt-image-2',
          triangles: 500,
        },
        signal,
      );
      if (kind === 'sprite') assert.equal((await connector.collect(job, signal)).credits, 7);
    }
  assert.equal(seen.length, 6);
  assert.ok(seen.every((dir) => !existsSync(dir)));
  await assert.rejects(connector.collect({ task: '../../outside', resource: 'text-to-image' }, signal));
  const uncertain = createMeshy({ STUDIO_MESHY_CLI: cli }, async () => {
    throw Object.assign(new Error('private'), { code: 10 });
  });
  await assert.rejects(
    uncertain.create({ requestId: id(), kind: 'image', prompt: 'Lantern', model: 'gpt-image-2' }, signal),
    /did not confirm/,
  );
});
