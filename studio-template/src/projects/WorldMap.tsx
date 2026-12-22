import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Minus, Plus, Scan, Flag, LockKeyhole } from 'lucide-react';
import { useText } from '../language';
import { biomes, localPoint, stepBy, colors } from './RoomBoard';
import { type Stage, type Tile, openWorld } from './Planning';
import { useImageUrls } from './ui';
import { useSceneArt } from './useSceneArt';
import type { Workspace } from './workspace';

type Props = {
  connect?: (id: string) => void;
  w: Workspace;
  selected: string;
  stages: Stage[];
  move: (id: string, p: Tile) => void;
};
const clamp = (n: number, max: number) => Math.min(max, Math.max(-max, Math.round(n)));
export function WorldMap({ w, stages, selected, move, connect }: Props) {
  const ui = useText();
  const base = useId().replaceAll(':', '');
  const svg = useRef<SVGSVGElement>(null);
  const art = useSceneArt(w.id, w.plan);
  const images = useImageUrls(
    w.id,
    stages.map((s) => s.scene.image),
  );
  const drag = useRef<{ id?: string; client: Tile; unit: Tile; origin: Tile; pointer: number } | undefined>(
    undefined,
  );
  const [pan, shift] = useState<Tile>({ x: 0, y: 0 });
  const [draft, draftRoom] = useState<Tile & { id: string }>();
  const [zoom, scale] = useState(1);
  const previous = useRef(selected);
  const bounds = useMemo(() => {
    const rooms = stages.map((s) => s.room);
    const x = Math.min(...rooms.map((r) => r.x)) * 10 - 54,
      y = Math.min(...rooms.map((r) => r.y)) * 10 - 65;
    const width = Math.max(...rooms.map((r) => r.x + r.width)) * 10 + 54 - x;
    const height = Math.max(...rooms.map((r) => r.y + r.height)) * 10 + 60 - y;
    return { x, y, width, height };
  }, [stages]);
  const vw = Math.max(360, bounds.width) / zoom,
    vh = Math.max(260, bounds.height) / zoom;
  const cx = bounds.x + bounds.width / 2,
    cy = bounds.y + bounds.height / 2;
  const active = stages.map((s) =>
    draft?.id === s.scene.id ? { ...s, room: { ...s.room, x: draft.x, y: draft.y } } : s,
  );
  const byKey = new Map(active.map((t) => [t.scene.id, t]));
  function fit() {
    shift({ x: 0, y: 0 });
    scale(1);
  }
  function start(e: PointerEvent, id?: string) {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (id) {
      if (connect) {
        connect(id);
        return;
      }
      w.selectScene(id);
      w.selectPoint('');
    }
    const el = svg.current!,
      unit = el.getScreenCTM()!.inverse();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = {
      id,
      pointer: e.pointerId,
      client: { x: e.clientX, y: e.clientY },
      unit: { x: unit.a, y: unit.d },
      origin: (id ? byKey.get(id)?.room : pan) ?? pan,
    };
  }
  function offset(e: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const x = (e.clientX - d.client.x) * d.unit.x,
      y = (e.clientY - d.client.y) * d.unit.y;
    return d.id
      ? { id: d.id, x: clamp(d.origin.x + x / 10, 10000), y: clamp(d.origin.y + y / 10, 10000) }
      : { id: '', x: d.origin.x - x, y: d.origin.y - y };
  }
  function zoomTo(next: number, x = cx + pan.x, y = cy + pan.y) {
    const z = Math.max(0.25, Math.min(maxZoom, next));
    shift({ x: x - cx - ((x - cx - pan.x) * zoom) / z, y: y - cy - ((y - cy - pan.y) * zoom) / z });
    scale(z);
  }
  const maxZoom = Math.max(20, Math.max(bounds.width, bounds.height) / 64);
  function focus({ room }: Stage) {
    shift({ x: (room.x + room.width / 2) * 10 - cx, y: (room.y + room.height / 2) * 10 - cy });
    // SVG uses preserveAspectRatio=meet. A long, narrow world is constrained
    // by its long axis. Base the zoom on actual pixels per world unit.
    const el = svg.current;
    const matrix = el?.getScreenCTM();
    if (!el || !matrix?.a) return;
    const fitScale = Math.min(
      el.clientWidth / (room.width * 10 + 105),
      el.clientHeight / (room.height * 10 + 95),
    );
    scale(Math.max(1, Math.min(maxZoom, (zoom * fitScale) / matrix.a)));
  }
  useEffect(() => {
    if (previous.current === selected) return;
    previous.current = selected;
    const stage = byKey.get(selected),
      el = svg.current;
    if (!stage || !el || drag.current) return;
    const box = el.querySelector<SVGGElement>('[aria-pressed="true"]')?.getBoundingClientRect();
    const surface = el.getBoundingClientRect();
    if (
      box &&
      (box.width < 55 ||
        box.right < surface.left ||
        box.left > surface.right ||
        box.bottom < surface.top ||
        box.top > surface.bottom)
    )
      focus(stage);
  }, [selected]);
  return (
    <div className="wm-field wm-overview">
      <svg
        ref={svg}
        role="group"
        aria-label={ui('World map')}
        viewBox={[cx - vw / 2 + pan.x, cy - vh / 2 + pan.y, vw, vh].join(' ')}
        onPointerDown={(e) => start(e)}
        onWheel={(e) => {
          const pos = localPoint(svg.current!, e.clientX, e.clientY);
          zoomTo(zoom * (e.deltaY > 0 ? 0.87 : 1.15), pos.x, pos.y);
        }}
        onPointerMove={(e) => {
          const p = offset(e);
          if (p) {
            if (p.id) draftRoom(p);
            else shift({ x: p.x, y: p.y });
          }
        }}
        onPointerCancel={() => {
          drag.current = undefined;
          draftRoom(undefined);
        }}
        onPointerUp={(e) => {
          const p = offset(e);
          if (!p) return;
          const start = drag.current!.origin;
          if (p.id && (start.x !== p.x || start.y !== p.y)) move(p.id, { x: p.x, y: p.y });
          drag.current = undefined;
          draftRoom(undefined);
        }}
      >
        <defs>
          <marker
            id={base + 'arr'}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0 0 10 5 0 10Z" fill="#6675a8" />
          </marker>
          <pattern id={base + 'grid'} width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M0 0H10V10" stroke="#647680" opacity=".25" strokeWidth=".65" fill="none" />
          </pattern>
        </defs>
        {w.plan.links.map((link) => {
          const a = byKey.get(link.from)?.room,
            b = byKey.get(link.to)?.room;
          if (!a || !b) return null;
          const dx = b.x + b.width / 2 - a.x - a.width / 2,
            dy = b.y + b.height / 2 - a.y - a.height / 2;
          const flat = Math.abs(dx) >= Math.abs(dy);
          const edge = (r: typeof a, side: number) => [
            (r.x + r.width / 2) * 10 + (flat ? (r.width * 5 + 3) * Math.sign(dx) * side : 0),
            (r.y + r.height / 2) * 10 + (flat ? 0 : (r.height * 5 + 3) * Math.sign(dy) * side),
          ];
          const [x, y] = edge(a, 1),
            [u, v] = edge(b, -1),
            mx = (x + u) / 2,
            my = (y + v) / 2;
          const d =
            'M' + x + ' ' + y + 'C' + (flat ? [mx, y, mx, v] : [x, my, u, my]).join(' ') + ' ' + u + ' ' + v;
          const lock = link.requires.trim();
          return (
            <g key={link.id} pointerEvents="none">
              <title>{link.label + (lock ? ' · ' + lock : '')}</title>
              <path
                d={d}
                stroke={lock ? '#bc843c' : '#6675a8'}
                strokeWidth="2"
                strokeDasharray={lock ? '5 4' : undefined}
                fill="none"
                markerStart={link.both ? 'url(#' + base + 'arr)' : undefined}
                markerEnd={'url(#' + base + 'arr)'}
              />
              {lock && (
                <g transform={'translate(' + mx + ' ' + my + ')'}>
                  <circle r="10" fill="#fff5df" stroke="#daa450" />
                  <LockKeyhole x="-6" y="-6" width="12" height="12" color="#9d5e20" />
                </g>
              )}
            </g>
          );
        })}
        {active.map(({ scene, room }, i) => {
          const W = room.width * 10,
            H = room.height * 10,
            palette = biomes[room.palette];
          const pick = scene.id === selected;
          const url = images[scene.image ?? ''] || art[scene.id];
          const key = base + scene.id;
          const label = scene.title || ui('Untitled');
          return (
            <g
              key={scene.id}
              className="wm-room"
              role="button"
              tabIndex={0}
              aria-label={ui('Room') + ' · ' + label}
              aria-pressed={pick}
              data-room={scene.id}
              transform={'translate(' + room.x * 10 + ' ' + room.y * 10 + ')'}
              onPointerDown={(e) => start(e, scene.id)}
              onDoubleClick={() => {
                if (!connect) openWorld(w, scene.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (connect) connect(scene.id);
                  else openWorld(w, scene.id);
                  return;
                }
                const diff = stepBy(e.key);
                if (!diff) return;
                e.preventDefault();
                w.selectScene(scene.id);
                move(scene.id, { x: clamp(room.x + diff[0], 10000), y: clamp(room.y + diff[1], 10000) });
              }}
            >
              <title>{label + ' · ' + room.width + ' × ' + room.height}</title>
              <clipPath id={key}>
                <rect width={W} height={H} rx="6" />
              </clipPath>
              <rect width={W} height={H} y="4" rx="6" fill="#253343" opacity=".12" />
              <rect width={W} height={H} fill={palette[0]} stroke={palette[2]} strokeWidth="1.5" rx="6" />
              <g clipPath={'url(#' + key + ')'} pointerEvents="none">
                <rect width={W} height={H} fill={'url(#' + base + 'grid)'} />
                {url && !room.features.length && (
                  <image
                    href={url}
                    width={W}
                    height={H}
                    opacity=".88"
                    preserveAspectRatio={scene.image ? 'xMidYMid slice' : 'xMidYMid meet'}
                  />
                )}
                {room.features.map((f) => (
                  <rect
                    key={f.id}
                    x={10 * f.x + 0.7}
                    y={10 * f.y + 0.7}
                    width={f.w * 10 - 1.4}
                    height={f.h * 10 - 1.4}
                    rx={f.kind === 'wall' ? 1 : 4}
                    stroke={f.kind === 'wall' ? '#4e535e' : f.kind === 'camera' ? colors.camera : '#fff'}
                    strokeDasharray={f.kind === 'camera' ? '4 3' : undefined}
                    strokeWidth="1.1"
                    fill={f.kind === 'camera' ? 'none' : colors[f.kind]}
                  />
                ))}
                <circle
                  cx={room.spawn.x * 10 + 5}
                  cy={room.spawn.y * 10 + 5}
                  r="4.5"
                  fill="#116e55"
                  stroke="white"
                  strokeWidth="1.4"
                />
              </g>
              {pick && (
                <rect
                  className="wm-selection"
                  x="-4"
                  y="-4"
                  width={W + 8}
                  height={H + 8}
                  rx="8"
                  stroke="var(--accent)"
                  fill="none"
                  strokeWidth="2"
                />
              )}
              <g className="wm-name" transform="translate(0 -23)">
                <rect
                  width={W}
                  height="19"
                  rx="4"
                  fill={pick ? 'var(--accent)' : 'var(--paper)'}
                  stroke={pick ? 'none' : 'var(--line)'}
                />
                <text
                  x="6"
                  y="13.4"
                  fontSize="10.5"
                  fontWeight="600"
                  fill={pick ? 'var(--paper)' : 'var(--ink)'}
                >
                  {String(i + 1).padStart(2, '0')} · {label.slice(0, Math.floor((W - 38) / 10))}
                </text>
              </g>
              {w.plan.start === scene.id && (
                <g transform="translate(5 5)">
                  <rect width="23" height="21" rx="4" fill="#176956" />
                  <Flag color="#fff" x="5" y="4" width="13" height="13" />
                </g>
              )}
              {scene.kind === 'ending' && (
                <g transform={'translate(' + (W - 41) + ' 5)'}>
                  <rect width="36" height="19" rx="4" fill="#2e354f" />
                  <text x="18" y="13" textAnchor="middle" fontSize="9.5" fill="white">
                    {ui('End')}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="wm-zoom sf-line">
        <button className="ic" aria-label={ui('Zoom out')} onClick={() => zoomTo(zoom / 1.35)}>
          <Minus />
        </button>
        <button onClick={fit}>{ui('Fit All')}</button>
        <button className="ic" aria-label={ui('Zoom in')} onClick={() => zoomTo(zoom * 1.35)}>
          <Plus />
        </button>
        <button
          className="ic"
          title={ui('Focus room')}
          aria-label={ui('Focus room')}
          onClick={() => focus(byKey.get(selected)!)}
        >
          <Scan />
        </button>
      </div>
    </div>
  );
}
