import { useEffect, useRef, useState } from 'react';
import { Check, Download, FileUp, Music, Film } from 'lucide-react';
import {
  creativeExport,
  emptyCreative,
  maxAxis,
  maxClips,
  maxEvents,
  newClip,
  newEvent,
  newTrack,
} from '../../projects/creative.mjs';
import { useText } from '../language';
import {
  type Plan,
  type DesignAsset,
  type AssetVersion,
  download,
  message,
  projectPath,
  request,
  uid,
  upload,
} from './api';
import { Dialog, Field } from './ui';
import { NumberField } from './ScreenResponsive';
import type { Workspace } from './workspace';

export type Creative = NonNullable<Plan['creative']>;
export type Clip = Creative['clips'][number];
export type Cue = Creative['events'][number];
export type Track = Cue['tracks'][number];
export type Media = { asset: DesignAsset; version: AssetVersion; number: number };
export type Versions = Map<string, Media>;
export type View = 'clip' | 'cue';

export function importedAsset(file: File, blob: string, format: 'png' | 'wav'): DesignAsset {
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 160) || file.name.slice(0, 160);
  const version: AssetVersion = {
    id: uid(),
    name: file.name.slice(0, 160),
    created: Date.now(),
    format,
    blob,
    source: 'manual',
    credit: '',
    prompt: '',
  };
  return {
    id: uid(),
    name,
    kind: format === 'png' ? 'sprite' : 'audio',
    brief: '',
    scenes: [],
    sections: [],
    versions: [version],
    selected: null,
  };
}
export function preferred(asset?: DesignAsset) {
  return asset?.selected ?? asset?.versions.at(-1)?.id ?? null;
}

export function MediaPicker({
  items,
  value,
  change,
  label,
  optional = false,
}: {
  items: DesignAsset[];
  value: string | null;
  change: (v: string | null) => void;
  label: string;
  optional?: boolean;
}) {
  const ui = useText();
  const found = items.find((a) => a.versions.some((v) => v.id === value));
  return (
    <div className="mc-source">
      <label>
        {label}
        <select
          aria-label={label}
          value={found?.id ?? ''}
          onChange={(e) => change(preferred(items.find((a) => a.id === e.target.value)))}
        >
          <option value="" disabled={!optional}>
            {ui(optional ? 'None' : 'Choose an asset')}
          </option>
          {items.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name || ui('Untitled')}
            </option>
          ))}
        </select>
      </label>
      {found && (
        <label>
          {ui('Version')}
          <select
            aria-label={label + ' · ' + ui('Version')}
            value={value ?? ''}
            onChange={(e) => change(e.target.value)}
          >
            {found.versions.map((v, i) => (
              <option key={v.id} value={v.id}>
                v{i + 1}
                {v.id === found.selected ? ' ✓' : ''} · {v.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

export function NewCreative({
  w,
  mode,
  sheets,
  sounds,
  anchor,
  close,
  opened,
}: {
  w: Workspace;
  mode: View;
  sheets: DesignAsset[];
  sounds: DesignAsset[];
  anchor?: { clip: Clip; frame: number };
  close: () => void;
  opened: (mode: View, id: string) => void;
}) {
  const ui = useText(),
    sprite = mode === 'clip';
  const [name, rename] = useState('');
  const [sheet, choose] = useState<string | null>(() =>
    preferred(sheets.find((s) => s.id === w.asset) ?? sheets[0]),
  );
  const [audio, pick] = useState<string | null>(() => preferred(w.audioAsset));
  const [clipId, bind] = useState(anchor?.clip.id ?? '');
  const [file, select] = useState<File>();
  const [columns, cols] = useState(1),
    [rows, lines] = useState(1);
  const [problem, fail] = useState(''),
    [busy, wait] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const ready = !!name.trim() && (!sprite || file || sheet) && !busy;
  async function create() {
    if (!ready) return;
    wait(true);
    fail('');
    try {
      const imported =
        sprite && file ? importedAsset(file, (await upload(w.id, file, true)).blob, 'png') : undefined;
      if (!mounted.current) return;
      const latest = w.editor.latest.current.plan;
      if (latest !== w.plan) throw Error(ui('The project changed. Try again.'));
      const library: Creative = latest.creative ?? emptyCreative();
      if (imported && (latest.assets?.length ?? 0) >= 300) throw Error(ui('Asset limit reached'));
      const creative = { ...library };
      let key: string;
      if (sprite) {
        const version = imported?.versions[0].id ?? sheet;
        if (
          !version ||
          (!imported && !sheets.some((a) => a.versions.some((v) => v.id === version))) ||
          library.clips.length >= maxClips
        )
          throw Error(ui('Choose an available asset.'));
        const clip = newClip(name.trim(), version, columns, rows);
        creative.clips = [...library.clips, clip];
        key = clip.id;
      } else {
        const clip = library.clips.find((c) => c.id === clipId);
        if (
          library.events.length >= maxEvents ||
          (clipId && !clip) ||
          (audio && !sounds.some((a) => a.versions.some((v) => v.id === audio)))
        )
          throw Error(ui('The project changed. Try again.'));
        const event = newEvent(name.trim(), clip?.id ?? null);
        if (clip && clip.id === anchor?.clip.id) event.frame = Math.min(anchor.frame, clip.times.length - 1);
        if (audio) event.tracks = [newTrack(audio)];
        creative.events = [...library.events, event];
        key = event.id;
      }
      w.change({
        ...latest,
        ...(imported ? { assets: [...(latest.assets ?? []), imported] } : {}),
        creative,
      });
      opened(mode, key);
    } catch (e) {
      fail(message(e));
      wait(false);
    }
  }
  return (
    <Dialog title={ui(sprite ? 'New clip' : 'New event')} close={close}>
      <form
        className="sf-stack mc-fields"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Field label={ui(sprite ? 'Clip name' : 'Event name')} value={name} update={rename} max={100} focus />
        {sprite ? (
          <fieldset disabled={busy}>
            {sheets.length > 0 && !file && (
              <MediaPicker label={ui('Sprite sheet')} items={sheets} value={sheet} change={choose} />
            )}
            <input
              ref={input}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label={ui('Sprite sheet file')}
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                e.target.value = '';
                if (!picked) return;
                fail('');
                if (picked.size > 16 * 1024 * 1024) {
                  fail(ui('Choose a PNG, JPG or WebP file up to 16 MB.'));
                  return;
                }
                wait(true);
                try {
                  const bitmap = await createImageBitmap(picked);
                  const { width, height } = bitmap;
                  bitmap.close();
                  if (!mounted.current) return;
                  if (Math.max(width, height) > 4096) {
                    fail(ui('Choose a sheet up to 4096 pixels per side.'));
                    return;
                  }
                  select(picked);
                  cols(width % height === 0 && width / height <= maxAxis ? width / height : 1);
                  lines(height % width === 0 && height / width <= maxAxis ? height / width : 1);
                  rename((s) => s || picked.name.replace(/\.[^.]+$/, '').slice(0, 100));
                } catch {
                  fail(ui('Cannot read image'));
                } finally {
                  if (mounted.current) wait(false);
                }
              }}
            />
            <div className="sf-line">
              <button
                className="sf-btn"
                type="button"
                onClick={() => input.current?.click()}
                disabled={(w.plan.assets?.length ?? 0) >= 300}
              >
                <FileUp />
                {ui('Import sheet')}
              </button>
              {!!file && (
                <>
                  <span className="mc-cut">{file.name}</span>
                  <button type="button" className="chat-link" onClick={() => select(undefined)}>
                    {ui('Clear')}
                  </button>
                </>
              )}
            </div>
            <div className="mc-pair">
              <NumberField label={ui('Columns')} value={columns} min={1} max={maxAxis} set={cols} />
              <NumberField label={ui('Rows')} value={rows} min={1} max={maxAxis} set={lines} />
            </div>
            <small>{ui('Count cells across and down. Frames run left to right, then down.')}</small>
          </fieldset>
        ) : (
          <>
            {sounds.length > 0 && (
              <MediaPicker items={sounds} label={ui('First sound')} optional value={audio} change={pick} />
            )}
            {!!w.plan.creative?.clips.length && (
              <label>
                {ui('Sprite clip')}
                <select aria-label={ui('Sprite clip')} value={clipId} onChange={(e) => bind(e.target.value)}>
                  <option value="">{ui('None')}</option>
                  {w.plan.creative.clips.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name || ui('Untitled')}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <small>{ui('You can add sounds, choose a trigger frame and link Game UI in the mixer.')}</small>
          </>
        )}
        {problem && (
          <small role="alert" className="problem">
            {problem}
          </small>
        )}
        <button className="sf-btn primary" type="submit" disabled={!ready}>
          {sprite ? <Film /> : <Music />}
          {ui(busy ? 'Working…' : sprite ? 'Create clip' : 'Create event')}
        </button>
      </form>
    </Dialog>
  );
}

export function ExportCreative({
  w,
  mode,
  id,
  close,
}: {
  w: Workspace;
  mode: View;
  id: string;
  close: () => void;
}) {
  const ui = useText();
  const [busy, wait] = useState(false),
    [error, fail] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const pack = creativeExport(w.plan, mode, id, w.policy);
  const media = pack.media as Media[];
  const pick = pack.issue === 'Select the listed versions for export.';
  const review = pick || !pack.issue;
  const item = pack.event ?? pack.clip;
  const audio = !!pack.event?.tracks.some((t: Track) => !t.muted && t.audio);
  function approve() {
    w.edit((p) => {
      if (p !== w.plan) {
        fail(ui('The project changed. Try again.'));
        return p;
      }
      return {
        ...p,
        assets: p.assets?.map((a) => {
          const version = media.find((m) => m.asset.id === a.id)?.version;
          return version && a.selected !== version.id
            ? { ...a, selected: version.id, fileStem: a.fileStem || a.name || 'asset' }
            : a;
        }),
      };
    });
  }
  async function exportPack(format: 'zip' | 'wav') {
    if (busy || pack.issue) return;
    wait(true);
    fail('');
    const active = (controller.current = new AbortController());
    try {
      const saved = await w.editor.flush();
      if (active.signal.aborted) return;
      if (saved.plan !== w.plan) throw Error(ui('The project changed. Try again.'));
      const res = await request(
        projectPath(w.id) + '/creative/export',
        { revision: saved.revision, kind: mode, id, format },
        active.signal,
      );
      const bytes = await res.blob();
      if (active.signal.aborted) return;
      if (w.editor.latest.current.plan !== w.plan) throw Error(ui('The project changed. Try again.'));
      download((item?.name || mode) + '.' + format, bytes);
      close();
    } catch (e) {
      if (!active.signal.aborted) {
        fail(message(e));
        wait(false);
      }
    }
  }
  return (
    <Dialog title={ui('Export engine pack')} close={close}>
      <div className="sf-stack mc-export">
        {review && (
          <>
            <b>{item?.name || ui('Untitled')}</b>
            <p>
              {ui(
                'The ZIP includes selected media and examples for browsers and Godot 4. Extract it into an empty folder. UI cues use screen and layer IDs.',
              )}
            </p>
            {media.map(({ asset, version, number }) => (
              <div key={asset.id} className="sf-line">
                {version.format === 'wav' ? <Music /> : <Film />}
                <span className="mc-cut">
                  {asset.name || version.name} · v{number}
                </span>
                <small className="push">{asset.selected === version.id ? <Check /> : ui('In review')}</small>
              </div>
            ))}
          </>
        )}
        {pack.issue && <small role="status">{ui(pack.issue as Parameters<typeof ui>[0])}</small>}
        {error && (
          <small role="alert" className="problem">
            {error}
          </small>
        )}
        {pick ? (
          <>
            <small>{ui('This updates the game versions in Assets. You can undo this choice.')}</small>
            <button className="sf-btn primary" onClick={approve}>
              {ui('Select for export')}
            </button>
          </>
        ) : (
          !pack.issue && (
            <div className="sf-line">
              {audio && (
                <button className="sf-btn" disabled={busy} onClick={() => void exportPack('wav')}>
                  <Download />
                  {ui('Mix WAV')}
                </button>
              )}
              <button className="sf-btn primary push" disabled={busy} onClick={() => void exportPack('zip')}>
                <Download />
                {ui(busy ? 'Working…' : 'Download ZIP')}
              </button>
            </div>
          )
        )}
      </div>
    </Dialog>
  );
}
