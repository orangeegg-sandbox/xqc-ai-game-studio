import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import {
  clamp,
  fitLayer,
  minLayer,
  screenImages,
  paintedLayers,
  boundsFor,
  changeLayer,
  safeBounds,
} from '../../projects/screen-layout.mjs';
import { useText } from '../language';
import type { ScreenLayout, ScreenLayer } from './api';
import { drawScreen, layerNames } from './screenDrawing';
import { useImageUrls } from './ui';

export function useScreenArt(project: string, frame: ScreenLayout) {
  const keys = screenImages({ layers: paintedLayers(frame) }) as string[];
  const urls = useImageUrls(project, keys);
  const [decoded, set] = useState(new Map<string, HTMLImageElement>());
  const cache = useRef(new Map<string, Promise<HTMLImageElement>>());
  const [failed, fail] = useState(false);
  useEffect(() => {
    let closed = false;
    fail(false);
    const entries = cache.current;
    const wanted = new Set(Object.values(urls));
    for (const url of entries.keys()) if (!wanted.has(url)) entries.delete(url);
    const images = Object.entries(urls).map(async ([key, url]) => {
      if (!url) throw Error('Image unavailable');
      if (!entries.has(url)) {
        const image = new Image();
        image.src = url;
        entries.set(
          url,
          image.decode().then(() => image),
        );
      }
      return [key, await entries.get(url)!] as const;
    });
    void Promise.allSettled(images).then((results) => {
      if (closed) return;
      fail(results.some((result) => result.status === 'rejected'));
      set(new Map(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))));
    });
    return () => {
      closed = true;
    };
  }, [urls]);
  return { decoded, failed, keys, ready: keys.every((key) => decoded.has(key)) };
}

type Drag = {
  id: number;
  layer: ScreenLayer;
  dx: number;
  dy: number;
  scale: number;
  resize: boolean;
};

export default function ScreenStage({
  frame,
  art,
  canvas,
  selected,
  select,
  move,
  preview,
  guides,
  jump,
  remove,
  duplicate,
}: {
  frame: ScreenLayout;
  art: ReturnType<typeof useScreenArt>;
  canvas: RefObject<HTMLCanvasElement | null>;
  selected?: string;
  select: (id: string) => void;
  move: (before: ScreenLayer, next: ScreenLayer, batch?: string) => void;
  preview: boolean;
  guides: boolean;
  jump: (target: string) => void;
  remove: () => void;
  duplicate: () => void;
}) {
  const ui = useText();
  const drag = useRef<Drag | null>(null);
  const [ghost, show] = useState<ScreenLayer>();
  const view: ScreenLayout = !ghost || preview ? frame : changeLayer(frame, ghost, {});
  const rendered = paintedLayers(view) as ScreenLayer[];
  const active = rendered.find((l) => l.id === selected && !l.locked);
  const safe = safeBounds(frame);
  useLayoutEffect(() => {
    if (canvas.current) drawScreen(canvas.current, view, art.decoded);
  }, [canvas, view, art.decoded]);
  function stop() {
    drag.current = null;
    show(undefined);
  }
  useEffect(() => {
    if (drag.current) stop();
  }, [frame, preview]);

  function begin(e: PointerEvent<HTMLButtonElement>, layer: ScreenLayer, resize = false) {
    if (e.button !== 0 || !e.isPrimary || drag.current || !canvas.current) return;
    select(layer.id);
    if (layer.locked) return;
    const scale = frame.width / canvas.current.getBoundingClientRect().width;
    drag.current = { layer, id: e.pointerId, dx: e.clientX, dy: e.clientY, scale, resize };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointer(e: PointerEvent, done = false) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = Math.round((e.clientX - d.dx) * d.scale);
    const dy = Math.round((e.clientY - d.dy) * d.scale);
    const l = d.layer;
    const area = boundsFor(frame, l);
    const next = d.resize
      ? {
          ...l,
          width: clamp(l.width + dx, minLayer, area.x + area.width - l.x),
          height: clamp(l.height + dy, minLayer, area.y + area.height - l.y),
        }
      : fitLayer(frame, { ...l, x: l.x + dx, y: l.y + dy });
    if (!done) return show(next);
    stop();
    if (next.x !== l.x || next.y !== l.y || next.width !== l.width || next.height !== l.height) move(l, next);
  }
  function keys(e: KeyboardEvent, layer: ScreenLayer, resize = false) {
    if (e.key === 'Escape') {
      stop();
      select('');
      return;
    }
    if (layer.locked) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicate();
      return;
    }
    const step = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    const area = boundsFor(frame, layer);
    const next = resize
      ? {
          ...layer,
          width: clamp(layer.width + dx, minLayer, area.x + area.width - layer.x),
          height: clamp(layer.height + dy, minLayer, area.y + area.height - layer.y),
        }
      : fitLayer(frame, { ...layer, x: layer.x + dx, y: layer.y + dy });
    move(layer, next, layer.id + (resize ? ':size' : ':move'));
  }
  const pos = (x: number, y: number) => ({
    left: (x / frame.width) * 100 + '%',
    top: (y / frame.height) * 100 + '%',
  });
  return (
    <div className="sl-viewport">
      <div
        className="sl-frame"
        data-preview={preview}
        style={{
          aspectRatio: frame.width + '/' + frame.height,
          width: 'min(100cqw, ' + (100 * frame.width) / frame.height + 'cqh)',
        }}
        onPointerMove={(e) => pointer(e)}
        onPointerUp={(e) => pointer(e, true)}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        <canvas
          ref={canvas}
          width={frame.width}
          height={frame.height}
          aria-label={ui('Layout preview')}
          onPointerDown={() => select('')}
        />
        {guides && (safe.width < frame.width || safe.height < frame.height) && (
          <div
            className="sl-safe"
            aria-hidden="true"
            style={{
              ...pos(safe.x, safe.y),
              width: (safe.width / frame.width) * 100 + '%',
              height: (safe.height / frame.height) * 100 + '%',
            }}
          />
        )}
        {rendered.map((l) => {
          const target = l.kind === 'button' && l.target;
          if (l.hidden || (preview && !target)) return null;
          const name = l.name || ui(layerNames[l.kind]);
          return (
            <button
              key={l.id}
              className="sl-hit"
              data-locked={l.locked}
              style={{
                ...pos(l.x, l.y),
                width: (l.width / frame.width) * 100 + '%',
                height: (l.height / frame.height) * 100 + '%',
              }}
              aria-label={preview && l.kind === 'button' ? l.text || name : name}
              aria-pressed={preview ? undefined : selected === l.id}
              onPointerDown={preview ? undefined : (e) => begin(e, l)}
              onFocus={preview ? undefined : () => select(l.id)}
              onClick={() => (preview && target ? jump(target) : select(l.id))}
              onKeyDown={preview ? undefined : (e) => keys(e, l)}
            />
          );
        })}
        {!preview && active && (
          <button
            className="sl-handle"
            aria-label={ui('Resize layer')}
            style={pos(active.x + active.width, active.y + active.height)}
            onPointerDown={(e) => begin(e, active, true)}
            onKeyDown={(e) => keys(e, active, true)}
          />
        )}
      </div>
      {!art.ready && (
        <span className="sl-loading" role="status">
          {ui(art.failed ? 'Cannot read image' : 'Loading…')}
        </span>
      )}
    </div>
  );
}
