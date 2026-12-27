import { z } from 'zod';
import { paintedLayers } from './screen-layout.mjs';

// Independent of the Hotaru sprite tags and fixed sound keys. The only media
// references here are stable asset version IDs. Never accept a path or URL.
export const maxClips = 128,
  maxEvents = 128,
  maxTracks = 8;
export const maxFrames = 256,
  maxAxis = 64,
  minTime = 16,
  maxTime = 5000;
const id = z.uuid(),
  ref = id.nullable(),
  name = z.string().max(100),
  gain = z.int().min(0).max(100);
const axis = z.int().min(1).max(maxAxis);
const clip = z
  .strictObject({
    id,
    name,
    sheet: ref,
    columns: axis,
    rows: axis,
    first: z
      .int()
      .min(0)
      .max(maxAxis * maxAxis - 1),
    times: z.array(z.int().min(minTime).max(maxTime)).min(1).max(maxFrames),
    loop: z.boolean(),
  })
  .refine((c) => c.first + c.times.length <= c.columns * c.rows, 'Choose a frame inside the sheet.');
const track = z.strictObject({
  id,
  audio: ref,
  gain,
  pitch: z.int().min(-12).max(12),
  delay: z.int().min(0).max(5000),
  muted: z.boolean(),
});
const event = z.strictObject({
  id,
  name,
  clip: ref,
  frame: z
    .int()
    .min(0)
    .max(maxFrames - 1),
  screen: ref,
  layer: ref,
  effect: z.enum(['pulse', 'flash', 'shake']),
  master: gain,
  tracks: z.array(track).max(maxTracks),
});
export const creativeSchema = z.strictObject({
  clips: z.array(clip).max(maxClips),
  events: z.array(event).max(maxEvents),
});
export const emptyCreative = () => ({ clips: [], events: [] });
/** @param {string | null} [audio] */
export const newTrack = (audio = null) => ({
  id: crypto.randomUUID(),
  audio,
  gain: 70,
  pitch: 0,
  delay: 0,
  muted: false,
});
export const newClip = (name, sheet, columns = 1, rows = 1, ms = 100) => ({
  id: crypto.randomUUID(),
  name,
  sheet,
  columns,
  rows,
  first: 0,
  times: Array(Math.min(maxFrames, columns * rows)).fill(ms),
  loop: true,
});
/** @param {string} name @param {string | null} [clip] @returns {import("zod").infer<typeof event>} */
export const newEvent = (name, clip = null) => ({
  id: crypto.randomUUID(),
  name,
  clip,
  frame: 0,
  screen: null,
  layer: null,
  effect: 'pulse',
  master: 80,
  tracks: [],
});
export function creativeMedia(p) {
  const index = new Map();
  for (const asset of p.assets ?? [])
    for (const [i, version] of asset.versions.entries())
      if (version.format !== 'glb') index.set(version.id, { asset, version, number: i + 1 });
  return index;
}
export const clipDuration = (clip) => clip?.times.reduce((sum, ms) => sum + ms, 0) ?? 0;
export const cueOffset = (clip, event) =>
  event && clip ? clip.times.slice(0, event.frame).reduce((sum, ms) => sum + ms, 0) : 0;
export function changeRange(clip, first, last, columns = clip.columns, rows = clip.rows) {
  const start = Math.min(Math.max(0, first), columns * rows - 1);
  const end = Math.min(Math.max(start, last), start + maxFrames - 1, columns * rows - 1);
  const times = Array.from(
    { length: end - start + 1 },
    (_, i) => clip.times[start + i - clip.first] ?? clip.times.at(-1),
  );
  return { ...clip, columns, rows, first: start, times };
}
export function frameIndex(clip, elapsed, loop = clip.loop) {
  const total = clipDuration(clip);
  let time = Math.max(0, elapsed);
  if (loop) time %= total;
  for (const [i, ms] of clip.times.entries()) {
    if (time < ms) return i;
    time -= ms;
  }
  return clip.times.length - 1;
}
// Row-major, zero-based. Round boundaries rather than rounding the cell size
// so even an unevenly divided sheet can be previewed without losing pixels.
export function frameBox(clip, n, width, height) {
  const k = clip.first + n,
    col = k % clip.columns,
    row = Math.floor(k / clip.columns);
  const x = Math.round((col * width) / clip.columns),
    y = Math.round((row * height) / clip.rows);
  return {
    x,
    y,
    width: Math.round(((col + 1) * width) / clip.columns) - x,
    height: Math.round(((row + 1) * height) / clip.rows) - y,
  };
}
export function validateCreative(plan, ids, check) {
  const c = plan.creative;
  if (!c) return;
  const media = creativeMedia(plan);
  const screens = new Map(
    plan.sections.filter((s) => s.object?.kind === 'interface').map((s) => [s.id, s.layout]),
  );
  ids(c.clips);
  ids(c.events);
  const clips = new Map(c.clips.map((clip) => [clip.id, clip]));
  for (const clip of c.clips)
    check(!clip.sheet || media.get(clip.sheet)?.version.format === 'png', 'Choose a PNG sheet.');
  for (const e of c.events) {
    ids(e.tracks);
    check(
      e.clip ? e.frame < clips.get(e.clip)?.times.length : e.frame === 0,
      'Choose a frame inside the clip.',
    );
    check(
      e.screen
        ? screens.get(e.screen) && (!e.layer || screens.get(e.screen).layers.some((l) => l.id === e.layer))
        : !e.layer,
      'Choose an available screen and layer.',
    );
    for (const t of e.tracks)
      check(!t.audio || media.get(t.audio)?.version.format === 'wav', 'Choose a WAV version.');
  }
}
// A manual removal keeps names, timings and mix settings recoverable. An
// imported plan must pass strict validation instead of silently unlinking.
export function retainCreative(p, old) {
  if (!p.creative || !old) return p;
  const { clips, events } = p.creative;
  const media = creativeMedia(p);
  const screens = new Map(
    p.sections.filter((s) => s.object?.kind === 'interface').map((s) => [s.id, s.layout]),
  );
  const byId = new Map(clips.map((c) => [c.id, c]));
  let changed = false;
  const updatedClips = clips.map((c) => {
    if (!c.sheet || media.has(c.sheet)) return c;
    changed = true;
    return { ...c, sheet: null };
  });
  const updatedEvents = events.map((e) => {
    const tracks = e.tracks.map((t) => (t.audio && !media.has(t.audio) ? { ...t, audio: null } : t));
    const clip = byId.get(e.clip);
    const frame = clip ? Math.min(e.frame, clip.times.length - 1) : 0;
    // Deleting a button must not turn its feedback into a full-screen flash.
    const layout = screens.get(e.screen);
    const layer = layout?.layers.some((l) => l.id === e.layer) ? e.layer : null;
    const screen = layout && (!e.layer || layer) ? e.screen : null;
    if (
      (clip?.id ?? null) === e.clip &&
      frame === e.frame &&
      screen === e.screen &&
      layer === e.layer &&
      tracks.every((t, i) => t === e.tracks[i])
    )
      return e;
    changed = true;
    return { ...e, clip: clip?.id ?? null, frame, screen, layer, tracks };
  });
  return changed ? { ...p, creative: { clips: updatedClips, events: updatedEvents } } : p;
}

// A clip follows the media's audience and an event follows all of its inputs.
// Hide the whole entry, including its name, if even one source is restricted.
export function creativePrivacy(plan, policy) {
  if (!plan.creative) return;
  const media = creativeMedia(plan);
  const { hidden, owners } = policy;
  const source = (id) => {
    const v = media.get(id);
    if (!v) return;
    if (hidden.has(v.asset.id) || policy.media.has(v.version.blob) || policy.media.has(v.version.reference))
      return v.asset.id;
  };
  const inherit = (id, from) => {
    if (from && !hidden.has(id)) {
      hidden.add(id);
      owners.set(id, owners.get(from) ?? from);
    }
  };
  for (const c of plan.creative.clips) inherit(c.id, source(c.sheet));
  for (const e of plan.creative.events) {
    for (const key of [e.clip, e.screen]) if (hidden.has(key)) inherit(e.id, key);
    for (const t of e.tracks) inherit(e.id, source(t.audio));
    if (e.layer) {
      const l = plan.sections.find((s) => s.id === e.screen)?.layout?.layers.find((l) => l.id === e.layer);
      if (l && policy.media.has(l.blob)) inherit(e.id, e.screen);
    }
  }
}
export function creativeRows(plan) {
  if (!plan.creative) return [];
  const clips = new Map(plan.creative.clips.map((c) => [c.id, c])),
    media = creativeMedia(plan);
  const source = (id) => media.get(id)?.asset;
  const name = (id) => source(id)?.name;
  return [
    ...plan.creative.clips.map((c) => ({
      id: c.id,
      kind: 'clip',
      title: c.name,
      detail: c.columns + '×' + c.rows,
      body: [
        name(c.sheet),
        c.columns + '×' + c.rows,
        'Frames ' + (c.first + 1) + '–' + (c.first + c.times.length),
        c.loop ? 'Loop' : 'Once',
        c.times.join(', ') + ' ms',
      ]
        .filter(Boolean)
        .join(' · '),
      related: [source(c.sheet)?.id].filter(Boolean),
    })),
    ...plan.creative.events.map((e) => {
      const clip = clips.get(e.clip),
        screen = plan.sections.find((s) => s.id === e.screen);
      const layer = e.layer && paintedLayers(screen?.layout).find((l) => l.id === e.layer);
      return {
        id: e.id,
        kind: 'cue',
        title: e.name,
        detail: clip?.name ?? screen?.title,
        body: [
          'Master ' + e.master + '%',
          clip && clip.name + ' · frame ' + (e.frame + 1) + ' · ' + cueOffset(clip, e) + ' ms',
          screen && (!e.layer || layer) && [screen.title, layer?.name, e.effect].filter(Boolean).join(' · '),
          ...e.tracks.map((t) =>
            [name(t.audio), t.muted ? 'Muted' : t.gain + '%', t.pitch + ' st', t.delay + ' ms']
              .filter(Boolean)
              .join(' · '),
          ),
        ]
          .filter(Boolean)
          .join('\n'),
        related: [e.clip, e.screen, ...e.tracks.map((t) => source(t.audio)?.id)].filter(Boolean),
      };
    }),
  ];
}

// Both Studio's export dialog and the service derive the eligible versions.
// No caller-supplied version, filename, layer text or image is trusted.
export function creativeExport(plan, kind, id, policy) {
  const creative = plan.creative;
  const event = kind === 'cue' ? creative?.events.find((e) => e.id === id) : undefined;
  const clip = creative?.clips.find((c) => c.id === (event?.clip ?? (kind === 'clip' ? id : undefined)));
  const screen = event?.screen ? plan.sections.find((s) => s.id === event.screen) : undefined;
  const layer = event?.layer ? paintedLayers(screen?.layout).find((l) => l.id === event.layer) : undefined;
  const versions = creativeMedia(plan);
  const ids = new Set(
    [clip?.sheet, ...(event?.tracks ?? []).filter((t) => !t.muted).map((t) => t.audio)].filter(Boolean),
  );
  const media = [...ids].map((k) => versions.get(k)).filter(Boolean);
  const missing = (event?.tracks ?? []).some((t) => !t.muted && !t.audio);
  const issue = !(kind === 'cue' ? event : clip)
    ? 'Choose an available clip or event.'
    : policy.hidden.has(id) || policy.hidden.has(clip?.id) || policy.hidden.has(screen?.id)
      ? 'Human only items stay out of engine packs.'
      : clip && !clip.sheet
        ? 'Choose a sprite sheet first.'
        : event?.layer && !layer
          ? 'Choose a visible UI layer.'
          : missing || ids.size !== media.length
            ? 'Choose a sound for every active track.'
            : !media.length && !screen
              ? 'Add a sound, sprite clip or UI cue first.'
              : new Set(media.map((m) => m.asset.id)).size !== media.length
                ? 'Use one version per asset in the mix.'
                : media.some(({ asset, version }) => asset.selected !== version.id)
                  ? 'Select the listed versions for export.'
                  : '';
  return { event, clip, screen, layer, media, issue };
}
