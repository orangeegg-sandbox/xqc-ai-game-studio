import { PNG } from 'pngjs';
import { digest, pngInfo, requireThat, StudioError } from './files.mjs';
import { loadSample, saveSample } from './audio-files.mjs';
import { encodeWav, sampleRate, checkWave } from './hotaru-audio.mjs';
import { inspectModel, loadModel, saveModel } from './models.mjs';

function imageEdit(bytes, change, reserve) {
  const size = pngInfo(bytes);
  requireThat(['resize', 'crop', 'mirror', 'tint'].includes(change.kind), 'Choose an image edit.');
  // Studio imports non-interlaced PNG. Keep decompression bounded by IHDR.
  requireThat(bytes[28] === 0 && bytes[24] === 8, 'Import this image as an 8-bit non-interlaced PNG first.');
  const width = change.width ?? size.width,
    height = change.height ?? size.height;
  const left = change.x ?? 0,
    top = change.y ?? 0;
  if (change.kind === 'crop')
    requireThat(left + width <= size.width && top + height <= size.height, 'Keep the crop inside the image.');
  reserve(size.width * size.height + width * height);
  const source = PNG.sync.read(bytes),
    data = Buffer.alloc(width * height * 4);
  const tint = change.kind === 'tint' ? Buffer.from(change.color.slice(1), 'hex') : null;
  const blend = (change.percent ?? 0) / 100;
  // Nearest-neighbour keeps the hard edges of sprite sheets. Compare at
  // pixel centres so that both upsampling and downsampling stay aligned.
  for (let y = 0; y < height; y++) {
    const sy =
      change.kind === 'resize'
        ? Math.floor(((y + 0.5) * size.height) / height)
        : change.axis === 'vertical'
          ? height - 1 - y
          : top + y;
    for (let x = 0; x < width; x++) {
      const sx =
        change.kind === 'resize'
          ? Math.floor(((x + 0.5) * size.width) / width)
          : change.axis === 'horizontal'
            ? width - 1 - x
            : left + x;
      const pos = 4 * (sy * size.width + sx),
        dest = 4 * (y * width + x);
      for (let c = 0; c < 3; c++) {
        const v = source.data[pos + c];
        data[dest + c] = tint ? Math.round(v * (1 - blend) + tint[c] * blend) : v;
      }
      data[dest + 3] = source.data[pos + 3];
    }
  }
  const output = PNG.sync.write({ width, height, data });
  pngInfo(output);
  return output;
}
function audioEdit(bytes, change) {
  requireThat(['volume', 'trim'].includes(change.kind), 'Choose an audio edit.');
  const frames = (bytes.length - 44) / 2;
  const start = ((change.startMs ?? 0) * sampleRate) / 1000;
  const end = change.endMs === undefined ? frames : (change.endMs * sampleRate) / 1000;
  requireThat(end > start && end <= frames, 'Keep the trim inside the audio clip.');
  const gain = (change.percent ?? 100) / 100;
  const pcm = new Float32Array(end - start);
  for (let i = 0; i < pcm.length; i++) pcm[i] = (bytes.readInt16LE(44 + 2 * (start + i)) * gain) / 32767;
  const output = Buffer.from(encodeWav(pcm));
  requireThat(checkWave(output), 'Keep at least 20 ms of audio.');
  return output;
}
function modelEdit(bytes, change) {
  requireThat(change.kind === 'scale', 'Choose a scale for this static model.');
  // Wrap each scene at its root. Existing node transforms, materials, UVs
  // and the entire binary buffer stay byte-for-byte intact.
  const bin = 20 + bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, bin));
  for (const scene of doc.scenes) {
    if (!scene.nodes?.length) continue;
    const index = doc.nodes.length;
    doc.nodes.push({ children: scene.nodes, scale: Array(3).fill(change.percent / 100) });
    scene.nodes = [index];
  }
  const json = Buffer.from(JSON.stringify(doc)),
    padding = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
  const out = Buffer.concat([bytes.subarray(0, 20), json, padding, bytes.subarray(bin)]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length + padding.length, 12);
  inspectModel(out);
  return out;
}

// The same deterministic transform runs when preparing and replaying a plan.
// Only after the replay matches the approved fingerprint can bytes be stored.
export function localMedia(store, record) {
  const pending = [];
  let pixels = 0,
    total = 0;
  const reserve = (n) =>
    requireThat((pixels += n) <= 2 * 4096 * 4096, 'Split large image edits across messages.', 413);
  function render(version, change) {
    const folder = store.folder(record.project);
    const { format, blob } = version;
    let bytes;
    try {
      if (format === 'wav') bytes = audioEdit(loadSample(folder, blob), change);
      else if (format === 'glb') bytes = modelEdit(loadModel(folder, blob), change);
      else bytes = imageEdit(store.image(record.project, blob), change, reserve);
    } catch (error) {
      if (error instanceof StudioError) throw error;
      throw new StudioError('This candidate could not be edited locally.', 422);
    }
    requireThat((total += bytes.length) <= 32 * 1024 * 1024, 'Split large asset edits across messages.', 413);
    pending.push({ format, bytes, folder });
    return digest(bytes);
  }
  function save() {
    for (const { format, bytes, folder } of pending) {
      if (format === 'wav') saveSample(folder, bytes);
      else if (format === 'glb') saveModel(folder, bytes);
      else store.putImage(record.project, bytes);
    }
  }
  return { files: record.context.files, render, save };
}
