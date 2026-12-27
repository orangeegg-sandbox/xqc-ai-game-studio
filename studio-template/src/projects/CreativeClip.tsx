import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AudioLines, ChevronLeft, ChevronRight, Pause, Play, Repeat } from 'lucide-react';
import {
  changeRange,
  clipDuration,
  frameBox,
  frameIndex,
  maxAxis,
  maxFrames,
  maxTime,
  minTime,
} from '../../projects/creative.mjs';
import { useText } from '../language';
import { useImage } from './ui';
import { NumberField } from './ScreenResponsive';
import { MediaPicker, type Clip, type Cue, type Versions } from './CreativeDialogs';
import type { DesignAsset } from './api';

export function useSheet(project: string, clip: Clip | undefined, media: Versions) {
  const ui = useText();
  const url = useImage(project, clip?.sheet ? media.get(clip.sheet)?.version.blob : undefined);
  const [loaded, save] = useState<{ url: string; image?: HTMLImageElement }>();
  useEffect(() => {
    if (!url) return;
    let closed = false;
    const image = new Image();
    image.src = url;
    image
      .decode()
      .then(() => {
        if (!closed) save({ url, image });
      })
      .catch(() => {
        if (!closed) save({ url });
      });
    return () => {
      closed = true;
    };
  }, [url]);
  const image = loaded && loaded.url === url ? loaded.image : undefined;
  const error = !clip
    ? ''
    : !clip.sheet
      ? ui('Choose a sprite sheet first.')
      : url === '' || (loaded && url === loaded.url && !image)
        ? ui('Cannot read image')
        : image && (image.naturalWidth < clip.columns || image.naturalHeight < clip.rows)
          ? ui('Use fewer columns or rows for this sheet.')
          : '';
  return { image: error ? undefined : image, error, url };
}

export function drawCell(canvas: HTMLCanvasElement, clip: Clip, image: HTMLImageElement, index: number) {
  const cell = frameBox(clip, index, image.naturalWidth, image.naturalHeight);
  if (canvas.width !== cell.width || canvas.height !== cell.height) {
    canvas.width = cell.width;
    canvas.height = cell.height;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, cell.width, cell.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, cell.x, cell.y, cell.width, cell.height, 0, 0, cell.width, cell.height);
  canvas.dataset.frame = String(index + 1);
}

function previewLabel(index: number, count: number) {
  return index + 1 + ' / ' + count;
}
export function CreativeClip({
  project,
  clip,
  media,
  sheets,
  update,
  createEvent,
  events,
  openEvent,
}: {
  project: string;
  clip: Clip;
  media: Versions;
  sheets: DesignAsset[];
  update: (patch: Partial<Clip>, group?: string) => void;
  createEvent?: (f: number) => void;
  events: Cue[];
  openEvent: (id: string) => void;
}) {
  const ui = useText(),
    { image, url, error } = useSheet(project, clip, media);
  const [played, play] = useState(false),
    [speed, rate] = useState(1);
  const [choice, choose] = useState({ anchor: 0, end: 0 });
  const [onion, ghost] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    prior = useRef<HTMLCanvasElement>(null);
  const strip = useRef<HTMLDivElement>(null),
    label = useRef<HTMLOutputElement>(null);
  const pointer = useRef(0);
  const last = clip.times.length - 1;
  const active = Math.min(last, choice.end);
  const first = Math.min(active, choice.anchor),
    end = Math.min(last, Math.max(active, choice.anchor));
  const duration = clipDuration(clip);
  const src = media.get(clip.sheet ?? '');
  function select(index: number, multiple = false) {
    play(false);
    choose({ anchor: multiple ? Math.min(choice.anchor, last) : index, end: index });
    strip.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function resize(columns: number, rows: number) {
    const full = clip.first === 0 && clip.times.length === Math.min(maxFrames, clip.columns * clip.rows);
    update(changeRange(clip, clip.first, full ? columns * rows - 1 : clip.first + last, columns, rows));
    select(0);
  }
  function range(a: number, b: number) {
    update(changeRange(clip, a, b));
    select(0);
  }
  function setTime(ms: number) {
    const times = clip.times.slice();
    times.fill(ms, first, end + 1);
    update({ times });
    play(false);
  }
  useLayoutEffect(() => {
    const main = canvas.current,
      bar = strip.current;
    if (!image || !main || !bar) return;
    let previous = -1;
    function paint(index: number) {
      if (previous === index) return;
      bar!.children[previous]?.removeAttribute('data-playing');
      drawCell(main!, clip, image!, index);
      if (prior.current && index > 0) drawCell(prior.current, clip, image!, index - 1);
      if (prior.current) prior.current.hidden = !index || !onion;
      if (label.current) label.current.value = previewLabel(index, clip.times.length);
      if (played) bar!.children[index]?.setAttribute('data-playing', 'true');
      pointer.current = previous = index;
    }
    paint(active);
    let token = 0;
    if (played) {
      const at = active === last ? 0 : clip.times.slice(0, active).reduce((sum, n) => sum + n, 0);
      const start = performance.now();
      function tick(now: number) {
        const time = at + (now - start) * speed;
        paint(frameIndex(clip, time));
        if (time >= duration && !clip.loop) {
          play(false);
          choose({ anchor: last, end: last });
          return;
        }
        token = requestAnimationFrame(tick);
      }
      token = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(token);
      bar.children[previous]?.removeAttribute('data-playing');
    };
  }, [clip, active, played, image, onion, speed]);
  useEffect(() => {
    play(false);
  }, [clip.sheet]);
  const index = clip.first + active;
  const n = clip.columns * clip.rows;
  const paused = () => (played ? select(pointer.current) : play(true));
  return (
    <>
      <section className="mc-studio">
        <div className="mc-stage mc-checker">
          {image ? (
            <div className="mc-sprite">
              <canvas aria-label={ui('Sprite preview')} ref={canvas} />
              <canvas ref={prior} aria-hidden="true" hidden />
            </div>
          ) : (
            <small role="status">{error || ui('Loading…')}</small>
          )}
        </div>
        <div className="mc-controls sf-line">
          <button
            className="ic"
            title={ui('Previous frame')}
            aria-label={ui('Previous frame')}
            onClick={() => select(Math.max(0, active - 1))}
            disabled={!active}
          >
            <ChevronLeft />
          </button>
          <button
            className="sf-btn primary"
            aria-label={ui(played ? 'Pause animation' : 'Play animation')}
            title={ui(played ? 'Pause animation' : 'Play animation')}
            disabled={!image}
            onClick={paused}
          >
            {played ? <Pause /> : <Play />}
          </button>
          <button
            className="ic"
            title={ui('Next frame')}
            aria-label={ui('Next frame')}
            onClick={() => select(Math.min(last, active + 1))}
            disabled={active === last}
          >
            <ChevronRight />
          </button>
          <output ref={label}>{previewLabel(active, clip.times.length)}</output>
          <small>· {duration} ms</small>
          <button
            className="ic push"
            title={ui('Loop')}
            aria-label={ui('Loop')}
            aria-pressed={clip.loop}
            onClick={() => update({ loop: !clip.loop })}
          >
            <Repeat />
          </button>
          <select
            value={speed}
            aria-label={ui('Preview speed')}
            onChange={(e) => rate(Number(e.target.value))}
          >
            {[0.25, 0.5, 1, 1.5, 2].map((n) => (
              <option value={n} key={n}>
                {n}×
              </option>
            ))}
          </select>
        </div>
        <div
          className="mc-strip"
          ref={strip}
          onKeyDown={(e) => {
            const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
            if (!step) return;
            e.preventDefault();
            const next = Math.min(last, Math.max(0, active + step));
            select(next, e.shiftKey);
            (strip.current?.children[next] as HTMLElement)?.focus();
          }}
        >
          {clip.times.map((ms, i) => {
            const k = clip.first + i;
            const x = clip.columns === 1 ? 0 : ((k % clip.columns) / (clip.columns - 1)) * 100;
            const y = clip.rows === 1 ? 0 : (Math.floor(k / clip.columns) / (clip.rows - 1)) * 100;
            const aspect = image ? image.naturalWidth / clip.columns / (image.naturalHeight / clip.rows) : 1;
            return (
              <button
                key={i}
                aria-label={ui('Frame') + ' ' + (i + 1)}
                aria-pressed={i >= first && i <= end}
                onClick={(e) => select(i, e.shiftKey)}
                tabIndex={i === active ? 0 : -1}
              >
                <small>{i + 1}</small>
                <span
                  style={{
                    width: Math.min(54, 54 * aspect),
                    height: Math.min(54, 54 / aspect),
                    backgroundImage: url ? 'url(' + url + ')' : undefined,
                    backgroundSize: clip.columns * 100 + '% ' + clip.rows * 100 + '%',
                    backgroundPosition: x + '% ' + y + '%',
                  }}
                />
                <b>{ms} ms</b>
              </button>
            );
          })}
        </div>
        <div className="mc-timing sf-line">
          <NumberField
            label={ui('Frame duration (ms)')}
            value={clip.times[active]}
            mixed={clip.times.slice(first, end + 1).some((t) => t !== clip.times[active])}
            min={minTime}
            max={maxTime}
            set={setTime}
          />
          <button
            className="sf-btn"
            onClick={() => {
              play(false);
              choose({ anchor: 0, end: last });
            }}
          >
            {ui('All frames')}
          </button>
          <small>
            {first === end
              ? ui('Shift-click to select a range.')
              : ui('Frames') + ' ' + (first + 1) + '–' + (end + 1)}
          </small>
          {createEvent && (
            <button className="sf-btn push" onClick={() => createEvent(played ? pointer.current : active)}>
              <AudioLines />
              {ui('Bind event')}
            </button>
          )}
        </div>
      </section>
      <aside className="mc-inspector mc-fields">
        <h3>{ui('Sprite sheet')}</h3>
        <MediaPicker
          items={sheets}
          label={ui('Sheet asset')}
          value={clip.sheet}
          change={(sheet) => update({ sheet })}
        />
        {image && (
          <div className="mc-sheet">
            <div>
              <img src={url} alt={src?.asset.name} />
              <i
                style={{
                  left: ((index % clip.columns) * 100) / clip.columns + '%',
                  top: (Math.floor(index / clip.columns) * 100) / clip.rows + '%',
                  width: 100 / clip.columns + '%',
                  height: 100 / clip.rows + '%',
                }}
              />
            </div>
            <small>
              {image.naturalWidth} × {image.naturalHeight} px · {clip.columns} × {clip.rows}
            </small>
          </div>
        )}
        <div className="mc-pair">
          <NumberField
            label={ui('Columns')}
            min={1}
            max={maxAxis}
            value={clip.columns}
            set={(c) => resize(c, clip.rows)}
          />
          <NumberField
            label={ui('Rows')}
            min={1}
            max={maxAxis}
            value={clip.rows}
            set={(r) => resize(clip.columns, r)}
          />
        </div>
        <h3>{ui('Frame range')}</h3>
        <div className="mc-pair">
          <NumberField
            label={ui('First cell')}
            min={1}
            max={n}
            value={clip.first + 1}
            set={(v) => range(v - 1, clip.first + last)}
          />
          <NumberField
            label={ui('Last cell')}
            min={clip.first + 1}
            max={Math.min(n, clip.first + maxFrames)}
            value={clip.first + last + 1}
            set={(v) => range(clip.first, v - 1)}
          />
        </div>
        <label className="mc-checkbox">
          <input type="checkbox" checked={onion} onChange={(e) => ghost(e.target.checked)} />
          {ui('Onion skin')}
        </label>
        {events.length > 0 && (
          <>
            <h3>{ui('Events')}</h3>
            {events.map((event) => (
              <button className="mc-binding sf-line" key={event.id} onClick={() => openEvent(event.id)}>
                <AudioLines />
                <span className="mc-cut">{event.name || ui('Untitled')}</span>
                <small className="push">
                  {ui('Frame')} {event.frame + 1}
                </small>
              </button>
            ))}
          </>
        )}
      </aside>
    </>
  );
}
