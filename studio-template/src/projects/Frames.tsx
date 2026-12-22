import { useText } from '../language';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ImageOff } from 'lucide-react';
import { useImage } from './ui';
import type { Mark, Version } from './api';

export type Tool = 'pan' | 'circle' | 'pin' | 'text';
export type Layout = 'pair' | 'wipe' | 'overlay';
export type Geometry = Pick<Mark, 'x' | 'y' | 'rx' | 'ry' | 'shape'>;
export type Pan = { x: number; y: number };
export const blankPan: Pan = { x: 0, y: 0 };
type Size = { width: number; height: number };
type Props = {
  project: string;
  version?: Version;
  notes: Mark[];
  active?: string;
  tool: Tool;
  zoom: number;
  pan: Pan;
  setPan: (p: Pan) => void;
  add: (g: Geometry) => void;
  select: (id: string) => void;
  measure: (v: string, size: Size) => void;
  visible: boolean;
  hideMarks: boolean;
};
const clamp = (n: number) => Math.min(1, Math.max(0, n));
function point(el: HTMLElement, e: PointerEvent) {
  const rect = el.getBoundingClientRect();
  return { x: clamp((e.clientX - rect.left) / rect.width), y: clamp((e.clientY - rect.top) / rect.height) };
}
function shapeOf(tool: Tool, a: Pan, b: Pan): Geometry {
  if (tool === 'circle')
    return {
      shape: 'circle',
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      rx: Math.abs(a.x - b.x) / 2,
      ry: Math.abs(a.y - b.y) / 2,
    };
  return { shape: tool === 'pin' ? 'pin' : 'text', ...b, rx: 0, ry: 0 };
}

export function Frame({
  project,
  version,
  notes,
  active,
  tool,
  zoom,
  pan,
  setPan,
  add,
  select,
  measure,
  visible,
  hideMarks,
}: Props) {
  const ui = useText();
  const url = useImage(project, version?.blob);
  const parent = useRef<HTMLDivElement>(null);
  const [natural, size] = useState<Size>();
  const [failed, fail] = useState(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const start = useRef<{ p: Pan; screen: Pan; pan: Pan } | null>(null);
  const [ghost, draw] = useState<Geometry>();
  const side = version?.side === 'A' ? 'a' : 'b';
  useEffect(() => {
    const el = parent.current!;
    const observer = new ResizeObserver((entries) =>
      setBox({ width: entries[0].contentRect.width, height: entries[0].contentRect.height }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const ratio = natural ? Math.min(box.width / natural.width, box.height / natural.height) * zoom : 0;
  const width = (natural?.width ?? 1) * ratio,
    height = (natural?.height ?? 1) * ratio;
  const allowPan = zoom > 1;
  const panX = pan.x * Math.max(0, width - box.width),
    panY = pan.y * Math.max(0, height - box.height);
  const cancel = () => {
    start.current = null;
    draw(undefined);
  };
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!visible || e.button !== 0 || start.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { p: point(e.currentTarget, e), screen: { x: e.clientX, y: e.clientY }, pan };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const first = start.current;
    if (!first) return;
    if (tool !== 'pan') {
      draw(shapeOf(tool, first.p, point(e.currentTarget, e)));
      return;
    }
    if (allowPan) {
      const offset = (n: number) => Math.max(-0.5, Math.min(0.5, n));
      setPan({
        x: width > box.width ? offset(first.pan.x + (e.clientX - first.screen.x) / (width - box.width)) : 0,
        y:
          height > box.height
            ? offset(first.pan.y + (e.clientY - first.screen.y) / (height - box.height))
            : 0,
      });
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const first = start.current;
    if (!first) return;
    cancel();
    if (tool === 'pan') return;
    const g = shapeOf(tool, first.p, point(e.currentTarget, e));
    if (g.shape === 'circle' && (g.rx * width < 4 || g.ry * height < 4)) {
      g.rx = Math.min(0.075, g.x, 1 - g.x);
      g.ry = Math.min((0.075 * width) / height, g.y, 1 - g.y);
    }
    add(g);
  }
  return (
    <div ref={parent} className="sf-frame" data-side={side} data-version={version?.id}>
      {!version ? (
        <div className="sf-placeholder">
          <ImageOff />
          {ui('Waiting for image')}
        </div>
      ) : failed || url === '' ? (
        <div className="sf-placeholder">
          <ImageOff />
          {ui('Missing image. Restore a backup.')}
        </div>
      ) : !url ? (
        <div className="sf-placeholder">{ui('Loading…')}</div>
      ) : (
        <div
          className={'sf-plane ' + tool}
          style={{
            width,
            height,
            left: (box.width - width) / 2 + panX,
            top: (box.height - height) / 2 + panY,
            pointerEvents: visible ? 'auto' : 'none',
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
        >
          <img
            draggable={false}
            src={url}
            alt={version.label}
            onError={() => fail(true)}
            onLoad={(e) => {
              const dims = { width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight };
              size(dims);
              measure(version.id, dims);
            }}
          />
          <svg aria-hidden="true" width="100%" height="100%">
            {[...(hideMarks ? [] : notes), ...(ghost ? [ghost] : [])].map((n, i) =>
              n.shape === 'circle' ? (
                <ellipse
                  key={i}
                  cx={n.x * width}
                  cy={n.y * height}
                  rx={n.rx * width}
                  ry={n.ry * height}
                  fill="none"
                  className={'sf-ring ' + ('id' in n && n.id === active ? 'active' : '')}
                />
              ) : null,
            )}
          </svg>
          {!hideMarks &&
            notes.map((n) => (
              <button
                type="button"
                key={n.id}
                aria-label={ui('Mark ') + n.number}
                className={'sf-marker ' + n.status + (active === n.id ? ' active' : '')}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => select(n.id)}
                style={{
                  left: Math.min(width - 14, Math.max(14, (n.x + n.rx * 0.7) * width)),
                  top: Math.min(height - 14, Math.max(14, (n.y - n.ry * 0.7) * height)),
                }}
              >
                {n.number}
                {n.shape === 'text' && <span>{n.comment || ui('Text')}</span>}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
