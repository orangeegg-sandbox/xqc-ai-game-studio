import { PNG } from 'pngjs';
import { pngInfo, requireThat } from './files.mjs';

// Decode inside an isolated worker. Scan a bounded RGBA buffer regardless
// of the original colour type. The importer only writes non-interlaced PNGs.
function decode(bytes) {
  const { width, height } = pngInfo(bytes);
  requireThat(bytes[28] === 0 && bytes[24] === 8, 'Import this image as an 8-bit non-interlaced PNG first.');
  const source = PNG.sync.read(bytes);
  requireThat(source.data.length === width * height * 4, 'Invalid image data.');
  return source;
}
const rgb = (color) => [color >> 16, (color >> 8) & 255, color & 255];
const colorHex = (key) => '#' + key.toString(16).padStart(6, '0');
const distance = (r, g, b, c) => (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
const samples = (colors) => colors.map((c) => rgb(parseInt(c.slice(1), 16)));
function metrics({ data, width, height }, colors) {
  const palette = samples(colors);
  let visible = 0,
    clipped = 0,
    offPalette = 0;
  const histogram = new Map();
  const stride = Math.max(1, Math.ceil(Math.sqrt((width * height) / 65000)));
  let total = 0;
  for (let y = 0; y < height; y += stride)
    for (let x = 0; x < width; x += stride) {
      total++;
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) continue;
      visible++;
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      const key = ((r & 240) << 16) | ((g & 240) << 8) | (b & 240);
      histogram.set(key, (histogram.get(key) ?? 0) + 1);
      if (!x || !y || x + stride >= width || y + stride >= height) clipped++;
      if (palette.length && !palette.some((c) => distance(r, g, b, c) < 52 ** 2)) offPalette++;
    }
  return {
    width,
    height,
    opaque: Math.round((visible / total) * 100),
    touchesEdge: clipped > 0,
    palette: [...histogram.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k]) => colorHex(k)),
    outside: palette.length && visible ? Math.round((offPalette / visible) * 100) : null,
  };
}
function pixelGrid(source, side, colors) {
  const palette = samples(colors);
  const scale = side / Math.max(source.width, source.height);
  const width = Math.max(1, Math.round(source.width * scale)),
    height = Math.max(1, Math.round(source.height * scale));
  const data = Buffer.alloc(width * height * 4);
  let visible = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = Math.floor((x * source.width) / width),
        sy = Math.floor((y * source.height) / height);
      const endX = Math.max(sx + 1, Math.floor(((x + 1) * source.width) / width));
      const endY = Math.max(sy + 1, Math.floor(((y + 1) * source.height) / height));
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let row = sy; row < endY; row++)
        for (let col = sx; col < endX; col++) {
          const i = (row * source.width + col) * 4,
            weight = source.data[i + 3];
          r += source.data[i] * weight;
          g += source.data[i + 1] * weight;
          b += source.data[i + 2] * weight;
          a += weight;
        }
      if (a < 128 * (endX - sx) * (endY - sy)) continue;
      visible++;
      r = Math.round(r / a);
      g = Math.round(g / a);
      b = Math.round(b / a);
      if (palette.length) {
        const match = palette.reduce((best, c) =>
          distance(r, g, b, c) < distance(r, g, b, best) ? c : best,
        );
        [r, g, b] = match;
      }
      const out = (y * width + x) * 4;
      data[out] = r;
      data[out + 1] = g;
      data[out + 2] = b;
      data[out + 3] = 255;
    }
  requireThat(visible, 'No opaque pixels remain at this resolution.', 422);
  return { width, height, data };
}

// A textured, closed extrusion. Merge runs on each face of the silhouette
// so complexity follows the outline instead of emitting one cube per pixel.
function relief(grid, texture, depth) {
  const { width: w, height: h, data } = grid;
  const filled = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] !== 0;
  const pos = [],
    norm = [],
    uv = [],
    indices = [];
  const unit = 1 / Math.max(w, h);
  function quad(normal, corners) {
    const base = pos.length / 3;
    for (const [x, y, z, u = x, v = y] of corners) {
      pos.push((x - w / 2) * unit, (h - y) * unit, (z * depth) / 200);
      norm.push(...normal);
      uv.push(u / w, v / h);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function runs(n, include, draw) {
    for (let a = 0; a < n;) {
      if (!include(a)) {
        a++;
        continue;
      }
      let b = a + 1;
      while (b < n && include(b)) b++;
      draw(a, b);
      a = b;
    }
  }
  for (let y = 0; y < h; y++) {
    runs(
      w,
      (x) => filled(x, y),
      (a, b) => {
        quad(
          [0, 0, 1],
          [
            [a, y + 1, 1],
            [b, y + 1, 1],
            [b, y, 1],
            [a, y, 1],
          ],
        );
        quad(
          [0, 0, -1],
          [
            [a, y, -1],
            [b, y, -1],
            [b, y + 1, -1],
            [a, y + 1, -1],
          ],
        );
      },
    );
    for (const dy of [-1, 1])
      runs(
        w,
        (x) => filled(x, y) && !filled(x, y + dy),
        (a, b) => {
          const row = y + (dy > 0 ? 1 : 0);
          const edge = (x, z) => [x, row, z, x, y + 0.5];
          quad([0, -dy, 0], [edge(a, -dy), edge(b, -dy), edge(b, dy), edge(a, dy)]);
        },
      );
  }
  for (let x = 0; x < w; x++)
    for (const dx of [-1, 1])
      runs(
        h,
        (y) => filled(x, y) && !filled(x + dx, y),
        (a, b) => {
          const col = x + (dx > 0 ? 1 : 0);
          const edge = (y, z) => [col, y, z, x + 0.5, y];
          quad([dx, 0, 0], [edge(b, dx), edge(b, -dx), edge(a, -dx), edge(a, dx)]);
        },
      );
  const parts = [],
    bufferViews = [],
    accessors = [];
  let length = 0;
  function view(bytes) {
    const id = bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength }) - 1;
    parts.push(bytes);
    length += bytes.byteLength;
    return id;
  }
  function attribute(values, type, componentType, n, bounds = {}) {
    const bytes = Buffer.from(new (componentType === 5126 ? Float32Array : Uint32Array)(values).buffer);
    return (
      accessors.push({ bufferView: view(bytes), componentType, type, count: values.length / n, ...bounds }) -
      1
    );
  }
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], Math.fround(pos[i]));
    max[axis] = Math.max(max[axis], Math.fround(pos[i]));
  }
  const attributes = {
    POSITION: attribute(pos, 'VEC3', 5126, 3, { min, max }),
    NORMAL: attribute(norm, 'VEC3', 5126, 3),
    TEXCOORD_0: attribute(uv, 'VEC2', 5126, 2),
  };
  const primitive = { attributes, indices: attribute(indices, 'SCALAR', 5125, 1), material: 0 };
  const image = view(texture);
  const doc = {
    asset: { version: '2.0', generator: 'Studio pixel relief' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [primitive] }],
    materials: [
      { pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.82 } },
    ],
    samplers: [{ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }],
    textures: [{ sampler: 0, source: 0 }],
    images: [{ bufferView: image, mimeType: 'image/png' }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: length }],
  };
  function pad(bytes, value) {
    return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, value)]);
  }
  const json = pad(Buffer.from(JSON.stringify(doc)), 32),
    bin = pad(Buffer.concat(parts), 0);
  const head = (...words) => Buffer.from(new Uint32Array(words).buffer);
  return Buffer.concat([
    head(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a),
    json,
    head(bin.length, 0x004e4942),
    bin,
  ]);
}

export function makePixels(bytes, options) {
  const source = decode(bytes);
  if (options.action === 'inspect') return metrics(source, options.colors);
  const grid = pixelGrid(source, options.side, options.colors);
  const texture = PNG.sync.write(grid);
  return options.action === 'relief' ? relief(grid, texture, options.depth) : texture;
}
