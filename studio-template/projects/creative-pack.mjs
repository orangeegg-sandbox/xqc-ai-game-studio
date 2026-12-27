import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { zipSync } from 'fflate';
import { visibility } from './audience.mjs';
import { creativeExport, clipDuration, cueOffset, frameBox } from './creative.mjs';
import { voiceSamples, renderMix } from './creative-wave.mjs';
import { encodeWav, sampleRate } from './hotaru-audio.mjs';
import { loadSample } from './audio-files.mjs';
import { requireThat, pngInfo } from './files.mjs';
const delivery = z.strictObject({
  revision: z.uuid(),
  kind: z.enum(['clip', 'cue']),
  id: z.uuid(),
  format: z.enum(['wav', 'zip']),
});

// The most a request can read is one validated sheet and eight mono WAVs.
// All file names are generated here, including in the standalone example.
export function creativePack(store, project, input) {
  const { revision, kind, id, format } = delivery.parse(input);
  const state = store.get(project);
  requireThat(state.revision === revision, 'The project changed. Reopen the latest version.', 409);
  const { plan } = state;
  const { event, clip, screen, layer, media, issue } = creativeExport(plan, kind, id, visibility(plan));
  requireThat(!issue, issue, 409);
  const bundle = {},
    mediaList = [],
    voices = new Map(),
    files = new Map();
  let sprite;
  for (const { asset, version } of media) {
    const path = 'media/' + version.id + '.' + version.format;
    files.set(version.id, path);
    mediaList.push({ asset: asset.id, version: version.id, path, name: asset.name, credit: version.credit });
    if (version.format === 'png') {
      const data = store.image(project, version.blob);
      const { width, height } = pngInfo(data);
      requireThat(
        width >= clip.columns && height >= clip.rows,
        'Use fewer columns or rows for this sheet.',
        409,
      );
      sprite = {
        ...clip,
        sheet: path,
        width,
        height,
        durationMs: clipDuration(clip),
        frames: clip.times.map((durationMs, i) => ({ ...frameBox(clip, i, width, height), durationMs })),
      };
      bundle[path] = data;
    } else {
      const data = loadSample(store.folder(project), version.blob);
      bundle[path] = data;
      for (const track of event.tracks)
        if (!track.muted && track.audio === version.id) voices.set(track.id, voiceSamples(data, track.pitch));
    }
  }
  const mix = event && renderMix(event, voices);
  if (mix) bundle['mix.wav'] = encodeWav(mix.pcm);
  if (format === 'wav') {
    requireThat(mix, 'Add a sound to the event first.', 409);
    return { name: 'event.wav', bytes: Buffer.from(bundle['mix.wav']) };
  }
  const ui = screen && {
    screen: screen.id,
    layer: layer?.id ?? null,
    effect: event.effect,
    ...(screen.layout ? { size: [screen.layout.width, screen.layout.height] } : {}),
    ...(layer ? { bounds: [layer.x, layer.y, layer.width, layer.height] } : {}),
  };
  const cue = event && {
    id: event.id,
    name: event.name,
    clip: event.clip,
    frame: event.frame,
    atMs: cueOffset(clip, event),
    master: event.master,
    tracks: event.tracks
      .filter((t) => !t.muted)
      .map(({ id, audio, gain, delay, pitch }) => ({ id, path: files.get(audio), gain, delay, pitch })),
    ui,
    ...(mix ? { mix: 'mix.wav', durationMs: Math.ceil((mix.pcm.length * 1000) / sampleRate) } : {}),
  };
  bundle['cue.json'] = Buffer.from(
    JSON.stringify({ format: 'studio-cue-1', clip: sprite, event: cue, media: mediaList }, null, 2) + '\n',
  );
  // Godot must keep the original atlas and mixed PCM available to FileAccess
  // after a PCK export. These fixed sidecars never include user-supplied text.
  const keep = Buffer.from('[remap]\n\nimporter="keep"\n');
  if (sprite) bundle[sprite.sheet + '.import'] = keep;
  if (mix) bundle['mix.wav.import'] = keep;
  // Both players use the same approved files and manifest. Keep their
  // source byte-for-byte independent of project text and model responses.
  for (const file of [
    'player.mjs',
    'index.html',
    'example.mjs',
    'README.md',
    'project.godot',
    'godot/StudioCue.gd',
    'godot/Example.gd',
    'godot/Example.tscn',
  ])
    bundle[file] = readFileSync(new URL('../engines/cues/' + file, import.meta.url));
  return { name: 'studio-cue.zip', bytes: Buffer.from(zipSync(bundle, { level: 0 })) };
}
