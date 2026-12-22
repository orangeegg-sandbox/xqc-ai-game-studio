import { useText } from '../language';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Check, Scan, Undo2 } from 'lucide-react';
import { ImageInput, useImage } from './ui';
import { message, upload } from './api';
import type { Slot } from './CharacterDraft';

type Point = { x: number; y: number };
type Rect = Point & { w: number; h: number };
type Props = {
  id: string;
  initial?: string;
  slot: Slot;
  choices: { key: string; name: string }[];
  finish: (art: string, reference?: string) => void;
};

function extent(list: Point[]): Rect {
  const xs = list.map((p) => p.x),
    ys = list.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

// All points are in image coordinates. Changing the viewport never changes
// the cut path. The original picture and its review annotations stay intact.
export function TraceCharacter({ id, initial, slot, choices, finish }: Props) {
  const ui = useText();
  const [ref, select] = useState(initial);
  const image = useImage(id, ref);
  const [view, zoom] = useState<Rect>();
  const [bounds, size] = useState<Rect>();
  const [points, path] = useState<Point[]>([]);
  const [drag, box] = useState<Rect>();
  const [pieces, save] = useState<HTMLCanvasElement[]>([]);
  const [working, run] = useState(false);
  const [error, fail] = useState('');
  const photo = useRef<HTMLImageElement>(null);
  const down = useRef<Point | null>(null);
  const grid = useRef<SVGSVGElement>(null);
  const order = slot === 'keeper' ? [ui('Full body')] : [ui('Right side'), ui('Front'), ui('Back view')];
  function reset() {
    down.current = null;
    zoom(undefined);
    box(undefined);
    path([]);
    fail('');
  }
  function source(next: string) {
    reset();
    if (next !== ref) size(undefined);
    select(next);
  }
  function at(e: PointerEvent<SVGSVGElement>) {
    const matrix = grid.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
    const area = view ?? bounds!;
    return {
      x: Math.max(area.x, Math.min(p.x, area.x + area.w)),
      y: Math.max(area.y, Math.min(p.y, area.y + area.h)),
    };
  }
  useEffect(() => reset(), [image]);
  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 || !bounds || working) return;
    const p = at(e);
    down.current = p;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (view) path((old) => [...old, p]);
    else box(extent([p]));
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!down.current) return;
    const p = at(e);
    if (!view) box(extent([down.current, p]));
    else
      path((old) => {
        const last = old.at(-1);
        if (
          old.length >= 2048 ||
          (last && Math.hypot(last.x - p.x, last.y - p.y) < Math.max(view.w, view.h) * 0.012)
        )
          return old;
        return [...old, p];
      });
  }
  function end(e: PointerEvent<SVGSVGElement>) {
    if (!down.current) return;
    if (!view) {
      const r = extent([down.current, at(e)]);
      if (r.w >= 10 && r.h >= 15) {
        zoom(r);
        fail('');
      } else fail(ui('Drag around the whole character. Leave space above the head and below the feet.'));
      box(undefined);
    }
    down.current = null;
  }
  async function accept() {
    if (points.length < 3 || !photo.current || working) return;
    run(true);
    fail('');
    try {
      const area = extent(points);
      if (area.w < 6 || area.h < 15) throw Error(ui('The selection is too small.'));
      const part = document.createElement('canvas');
      part.width = 512;
      part.height = 640;
      const g = part.getContext('2d')!;
      const factor = Math.min(480 / area.w, 602 / area.h);
      g.imageSmoothingEnabled = false;
      g.translate((512 - area.w * factor) / 2, 620 - area.h * factor);
      g.scale(factor, factor);
      g.translate(-area.x, -area.y);
      g.beginPath();
      points.forEach(({ x, y }) => g.lineTo(x, y));
      g.closePath();
      g.clip();
      g.drawImage(photo.current, 0, 0);
      const frames = [...pieces, part];
      if (frames.length < order.length) {
        save(frames);
        reset();
        return;
      }
      const merged = document.createElement('canvas');
      merged.width = 512 * frames.length;
      merged.height = 640;
      const ctx = merged.getContext('2d')!;
      frames.forEach((c, i) => ctx.drawImage(c, i * 512, 0));
      const blob = await new Promise<Blob>((resolve, reject) =>
        merged.toBlob((b) => (b ? resolve(b) : reject(Error(ui('Capture failed.')))), 'image/png'),
      );
      const art = await upload(id, new File([blob], 'character.png', { type: 'image/png' }));
      finish(art.blob, ref);
    } catch (e) {
      fail(message(e));
    } finally {
      run(false);
    }
  }
  const area = view ?? bounds;
  return (
    <fieldset className="sf-stack" disabled={working}>
      <div className="sf-line">
        <select aria-label={ui('Source image')} value={ref ?? ''} onChange={(e) => source(e.target.value)}>
          {!ref && <option value="">{ui('Choose reference')}</option>}
          {ref && !choices.some((o) => o.key === ref) && <option value={ref}>{ui('Uploaded image')}</option>}
          {choices.map((o) => (
            <option key={o.key} value={o.key}>
              {o.name}
            </option>
          ))}
        </select>
        <ImageInput label={ui('Upload concept')} id={id} done={source} />
      </div>
      <div className="sf-line spread">
        <b>
          {pieces.length + 1} / {order.length}　{order[pieces.length]}
        </b>
        <small>
          {view
            ? ui('Click or trace the outline. The last point will connect to the first.')
            : ui('Drag a box around the entire character.')}
        </small>
      </div>
      <div className="sc-trace">
        {image && (
          <img
            ref={photo}
            alt=""
            hidden
            src={image}
            onLoad={(e) =>
              size({ x: 0, y: 0, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
            }
          />
        )}
        {image && area ? (
          <svg
            ref={grid}
            viewBox={[area.x, area.y, area.w, area.h].join(' ')}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => {
              down.current = null;
              box(undefined);
            }}
            aria-label={ui('Character outline editor')}
            role="img"
          >
            <image href={image} x="0" y="0" width={bounds!.w} height={bounds!.h} preserveAspectRatio="none" />
            {drag && (
              <rect
                x={drag.x}
                y={drag.y}
                width={drag.w}
                height={drag.h}
                fill="#fbbf2433"
                stroke="#fff"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {points.length > 0 && (
              <>
                <polygon
                  points={points.map((p) => p.x + ',' + p.y).join(' ')}
                  fill="#fda4af20"
                  stroke="#ffe570"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
                {points.length < 96 &&
                  points.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={Math.max(area.w, area.h) * 0.007} fill="#fff" />
                  ))}
              </>
            )}
          </svg>
        ) : (
          <span>{ui('Choose or upload a picture of the character')}</span>
        )}
      </div>
      <div className="sf-line">
        {pieces.length > 0 && (
          <button
            type="button"
            className="sc-text"
            onClick={() => {
              save((old) => old.slice(0, -1));
              reset();
            }}
          >
            {ui('Previous view')}
          </button>
        )}
        <button type="button" className="sf-btn" disabled={!view} onClick={reset}>
          <Scan />
          {ui('Reselect')}
        </button>
        <button
          type="button"
          className="sf-btn"
          disabled={!points.length}
          onClick={() => path((old) => old.slice(0, -1))}
        >
          <Undo2 />
          {ui('Back one step')}
        </button>
        <button
          type="button"
          className="sf-btn primary push"
          disabled={points.length < 3 || working}
          onClick={() => void accept()}
        >
          <Check />
          {pieces.length + 1 === order.length ? ui('Use artwork') : ui('Confirm view')}
        </button>
      </div>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <small>
        {slot === 'traveler'
          ? ui(
              'Four-way walking needs three views. Upload them separately or choose Keeper for a single idle pose.',
            )
          : ui('Make an idle animation from the selected silhouette.')}
        {ui('Tracing stays on this device.')}
      </small>
    </fieldset>
  );
}
