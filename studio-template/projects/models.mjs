import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { digest, directory, readFile, writeAtomic, requireThat, StudioError, pngInfo } from './files.mjs';

export const modelLimit = 16 * 1024 * 1024;
const valid = (ok) =>
  requireThat(
    ok,
    'Choose a self-contained static GLB 2.0 with triangle meshes and embedded PNG or JPEG textures.',
    422,
  );
const nat = (n) => Number.isSafeInteger(n) && n >= 0;
function jpegSize(bytes) {
  valid(bytes.readUInt16BE(0) === 0xffd8);
  for (let i = 2; i + 8 < bytes.length;) {
    valid(bytes[i] === 0xff);
    const marker = bytes[i + 1],
      length = bytes.readUInt16BE(i + 2);
    valid(length > 1 && length + i + 2 <= bytes.length);
    if ([192, 193, 194].includes(marker))
      return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) };
    i += length + 2;
  }
  valid(false);
}
const formats = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export function inspectModel(bytes) {
  try {
    valid(Buffer.isBuffer(bytes) && bytes.length > 32 && bytes.length <= modelLimit);
    const word = (offset) => bytes.readUInt32LE(offset);
    valid(word(0) === 0x46546c67 && word(4) === 2 && word(8) === bytes.length && word(16) === 0x4e4f534a);
    const offset = 20 + word(12);
    valid(
      offset < bytes.length - 8 &&
        offset < 2 * 1024 * 1024 &&
        offset % 4 === 0 &&
        word(offset + 4) === 0x004e4942 &&
        word(offset) + offset + 8 === bytes.length,
    );
    const bin = bytes.subarray(offset + 8);
    const doc = JSON.parse(bytes.toString('utf8', 20, offset), (key, value) => {
      valid(!['uri', '__proto__', 'constructor', 'prototype', 'sparse'].includes(key));
      if (key === 'extensions')
        valid(
          Object.keys(value).every((k) =>
            [
              'KHR_materials_unlit',
              'KHR_materials_emissive_strength',
              'KHR_texture_transform',
              'KHR_materials_ior',
              'KHR_materials_specular',
            ].includes(k),
          ),
        );
      if (typeof value === 'number') valid(Number.isFinite(value));
      return value;
    });
    const { buffers, bufferViews, accessors, meshes, nodes, images = [], scenes } = doc;
    valid(
      doc.asset?.version === '2.0' &&
        buffers?.length === 1 &&
        nat(buffers[0].byteLength) &&
        bin.length >= buffers[0].byteLength &&
        bin.length - buffers[0].byteLength < 4,
    );
    valid(!doc.animations?.length && !doc.skins?.length && !doc.cameras?.length);
    for (const array of [bufferViews, accessors, meshes, nodes, scenes])
      valid(Array.isArray(array) && array.length > 0 && array.length <= 4096);
    valid(images.length <= 32 && nodes.length <= 2048 && meshes.length <= 512 && scenes.length <= 8);
    for (const v of bufferViews) {
      const base = v.byteOffset ?? 0;
      valid(
        v.buffer === 0 &&
          nat(base) &&
          nat(v.byteLength) &&
          v.byteLength > 0 &&
          base + v.byteLength <= buffers[0].byteLength,
      );
    }
    let pixels = 0;
    for (const image of images) {
      const view = bufferViews[image.bufferView],
        start = view?.byteOffset ?? 0;
      valid(view && ['image/png', 'image/jpeg'].includes(image.mimeType));
      const data = bin.subarray(start, start + view.byteLength);
      const { width, height } = image.mimeType === 'image/png' ? pngInfo(data) : jpegSize(data);
      pixels += width * height;
      valid(width > 0 && height > 0 && width <= 4096 && height <= 4096 && pixels <= 16777216);
    }
    let allocated = 0;
    for (const a of accessors) {
      const v = bufferViews[a.bufferView],
        start = a.byteOffset ?? 0;
      valid(
        v &&
          nat(a.count) &&
          a.count > 0 &&
          nat(start) &&
          Object.hasOwn(formats, a.componentType) &&
          Object.hasOwn(sizes, a.type),
      );
      const element = formats[a.componentType] * sizes[a.type],
        stride = v.byteStride ?? element;
      allocated += element * a.count;
      valid(
        allocated <= 48 * 1024 * 1024 &&
          nat(stride) &&
          stride >= element &&
          stride <= 252 &&
          start + (a.count - 1) * stride + element <= v.byteLength,
      );
    }
    let triangleBudget = 0;
    const totals = meshes.map((m) => {
      valid(Array.isArray(m.primitives) && m.primitives.length > 0 && m.primitives.length <= 256);
      return m.primitives.reduce((sum, p) => {
        valid((p.mode ?? 4) === 4 && !p.targets?.length);
        const loc = accessors[p.attributes?.POSITION];
        valid(loc?.type === 'VEC3' && loc.componentType === 5126);
        const v = bufferViews[loc.bufferView];
        const indices = p.indices === undefined ? null : accessors[p.indices];
        if (p.indices !== undefined)
          valid(indices?.type === 'SCALAR' && [5121, 5123, 5125].includes(indices.componentType));
        const count = indices?.count ?? loc.count;
        triangleBudget += count / 3;
        valid(count % 3 === 0 && triangleBudget <= 350000);
        for (const index of Object.values(p.attributes)) valid(accessors[index]?.count === loc.count);
        for (let i = 0; i < loc.count; i++) {
          const pt = (v.byteOffset ?? 0) + (loc.byteOffset ?? 0) + (v.byteStride ?? 12) * i;
          for (const axis of [0, 4, 8]) valid(Math.abs(bin.readFloatLE(pt + axis)) <= 1e6);
        }
        if (indices) {
          const view = bufferViews[indices.bufferView],
            n = formats[indices.componentType];
          for (let i = 0; i < count; i++)
            valid(
              bin.readUIntLE(
                (view.byteOffset ?? 0) + (indices.byteOffset ?? 0) + (view.byteStride ?? n) * i,
                n,
              ) < loc.count,
            );
        }
        return sum + count / 3;
      }, 0);
    });
    let triangles = 0;
    for (const [i, scene] of scenes.entries()) {
      const visited = new Set();
      let total = 0;
      function visit(key, depth) {
        valid(nat(key) && nodes[key] && !visited.has(key) && depth <= 64);
        visited.add(key);
        const node = nodes[key];
        if (node.mesh !== undefined) {
          valid(nat(node.mesh) && totals[node.mesh]);
          total += totals[node.mesh];
        }
        for (const child of node.children ?? []) visit(child, depth + 1);
      }
      for (const key of scene.nodes ?? []) visit(key, 0);
      valid(total <= 350000);
      if (i === (doc.scene ?? 0)) triangles = total;
    }
    valid(triangles > 0);
    return { triangles, meshes: meshes.length, textures: images.length, bytes: bytes.length };
  } catch (e) {
    if (e instanceof StudioError) throw e;
    valid(false);
  }
}
function pathFor(folder, key) {
  valid(/^[a-f0-9]{64}$/.test(key));
  return join(directory(join(folder, 'models')), key + '.glb');
}
export function saveModel(folder, bytes) {
  const info = inspectModel(bytes),
    blob = digest(bytes),
    file = pathFor(folder, blob);
  if (!existsSync(file) || digest(readFile(file, modelLimit)) !== blob) writeAtomic(file, bytes);
  return { blob, ...info };
}
export function loadModel(folder, key) {
  const data = readFile(pathFor(folder, key), modelLimit);
  requireThat(digest(data) === key, 'Model file changed or is damaged.', 422);
  inspectModel(data);
  return data;
}
