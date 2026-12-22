import { useId, useMemo, useState, useRef, type CSSProperties, type PointerEvent } from 'react';
import {
  Flag,
  UserRound,
  Swords,
  Box,
  Scan,
  BrickWall,
  DoorOpen,
  Goal,
  MapPin,
  LockKeyhole,
  Check,
} from 'lucide-react';
import { floorOf, tileIn } from '../../projects/world.mjs';
import { useText } from '../language';
import type { Workspace } from './workspace';
import { featureNames, type Stage, type Tile } from './Planning';
import { useSceneArt } from './useSceneArt';

export const symbols = {
  character: UserRound,
  encounter: Swords,
  objective: Goal,
  prop: Box,
  camera: Scan,
  wall: BrickWall,
  spawn: Flag,
  exit: DoorOpen,
};
export const colors = {
  character: '#137c78',
  encounter: '#be4142',
  objective: '#bb7214',
  prop: '#7654ad',
  camera: '#4465c5',
  wall: '#534f4a',
  spawn: '#14795a',
  exit: '#335574',
};
export const biomes = {
  grove: ['#c9debd', '#b2cda6', '#759d71', '#3e6a50'],
  river: ['#bbdedd', '#add2d6', '#6596a1', '#3b707d'],
  clay: ['#efd7b5', '#e6c49c', '#b68664', '#975638'],
  slate: ['#dadbd6', '#c4c8c7', '#899697', '#586970'],
  night: ['#455974', '#384e68', '#627c99', '#bbbfdc'],
} as const;

export function localPoint(el: SVGSVGElement, x: number, y: number) {
  const m = el.getScreenCTM();
  return new DOMPoint(x, y).matrixTransform(m?.inverse());
}
export function stepBy(key: string) {
  return (
    { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<
      string,
      number[]
    >
  )[key];
}
type Actor = Tile & {
  id: string;
  kind: keyof typeof colors;
  title: string;
  w: number;
  h: number;
  required?: boolean;
  gate?: string;
  locked?: boolean;
};
type Props = {
  w: Pick<Workspace, 'id' | 'plan'>;
  stage: Stage;
  selected?: string;
  placing?: boolean;
  choose?: (id: string) => void;
  move?: (id: string, p: Tile) => void;
  clickTile: (p: Tile, id?: string) => void;
  player?: Tile;
  crop?: Tile & { w: number; h: number };
  path?: Tile[];
  completed?: Set<string>;
  inventory?: Set<string>;
};

export function RoomBoard({
  w,
  stage,
  selected,
  placing,
  move,
  choose,
  clickTile,
  player,
  crop,
  path,
  completed,
  inventory,
}: Props) {
  const { room, scene } = stage;
  const ui = useText();
  const base = useId().replaceAll(':', '');
  const [ground, shade, line, bold] = biomes[room.palette];
  const art = useSceneArt(w.id, w.plan, scene.id);
  const floor = useMemo(() => floorOf(room), [room]);
  const grid = useRef<SVGSVGElement>(null);
  const drag = useRef<{ obj: Actor; start: Tile; pointer: number } | undefined>(undefined);
  const [draft, preview] = useState<Actor>();
  const [hover, aim] = useState<Tile>();
  const features: Actor[] = [
    ...room.features.filter((f) => f.kind === 'camera'),
    ...room.features.filter((f) => f.kind === 'wall'),
    ...room.features.filter((f) => !['wall', 'camera'].includes(f.kind)),
    { ...room.spawn, id: 'spawn', kind: 'spawn', title: ui('Player spawn'), w: 1, h: 1 },
    ...stage.exits.map(({ edge, x, y }) => ({
      id: edge.id,
      kind: 'exit' as const,
      x,
      y,
      w: 1,
      h: 1,
      title: edge.label || w.plan.scenes.find((s) => s.id === edge.to)?.title || ui('Exit'),
      gate: edge.requires.trim(),
      locked: !!edge.requires.trim() && !inventory?.has(edge.requires.trim()),
    })),
  ];
  const tx = (e: PointerEvent) => localPoint(grid.current!, e.clientX, e.clientY);
  const coord = (e: PointerEvent) => {
    const p = tx(e);
    return tileIn(room, { x: Math.floor(p.x / 40), y: Math.floor(p.y / 40) });
  };
  function start(e: PointerEvent<SVGGElement>, obj: Actor) {
    if (placing || e.button !== 0) return;
    e.stopPropagation();
    if (player) {
      if (obj.kind !== 'wall') clickTile(obj, obj.id);
      return;
    }
    choose?.(obj.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { obj, start: tx(e), pointer: e.pointerId };
  }
  function current(e: PointerEvent) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    const pos = tx(e);
    const next = tileIn(room, {
      ...d.obj,
      x: d.obj.x + (pos.x - d.start.x) / 40,
      y: d.obj.y + (pos.y - d.start.y) / 40,
    });
    return { ...d.obj, ...next };
  }
  function finish(e: PointerEvent) {
    const next = current(e),
      original = drag.current?.obj;
    if (!next) return;
    drag.current = undefined;
    preview(undefined);
    if (next.x !== original?.x || next.y !== original?.y) move?.(next.id, next);
  }
  const W = room.width * 40,
    H = room.height * 40;
  const obstacles = features.filter((a) => a.kind === 'wall');
  const object = (original: Actor) => {
    const a = draft?.id === original.id ? draft : original;
    const active = selected === a.id && !player;
    const done = completed?.has(a.id),
      dead = !['wall', 'camera'].includes(a.kind) && !floor.reachable(a);
    const hue = dead ? '#ad2449' : done ? '#4c7859' : colors[a.kind];
    const Icon = done ? Check : a.kind === 'exit' && a.locked ? LockKeyhole : symbols[a.kind];
    const large = a.kind === 'camera' || a.kind === 'wall';
    const label =
      (a.kind in featureNames ? ui(featureNames[a.kind as keyof typeof featureNames]) + ' · ' : '') +
      a.title +
      ' (' +
      a.x +
      ', ' +
      a.y +
      ')';
    const image = art[a.id];
    return (
      <g
        key={a.id}
        role="button"
        aria-label={label}
        aria-pressed={active}
        data-marker={a.id}
        tabIndex={player || placing || crop ? -1 : 0}
        className={'wm-token' + (active ? ' wm-picked' : '')}
        transform={'translate(' + a.x * 40 + ' ' + a.y * 40 + ')'}
        style={{ pointerEvents: player && large ? 'none' : undefined }}
        onPointerDown={(e) => start(e, a)}
        onKeyDown={(e) => {
          if (player || placing) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            choose?.(a.id);
          }
          const dir = stepBy(e.key);
          if (dir) {
            e.preventDefault();
            choose?.(a.id);
            move?.(a.id, tileIn(room, { ...a, x: a.x + dir[0], y: a.y + dir[1] }));
          }
        }}
      >
        <title>{label}</title>
        <rect
          width={a.w * 40}
          height={a.h * 40}
          fill="transparent"
          pointerEvents={a.kind === 'camera' ? 'none' : undefined}
        />
        {a.kind === 'wall' ? (
          <g>
            <rect
              x="1"
              y="2"
              width={a.w * 40 - 2}
              height={a.h * 40 - 2}
              rx="5"
              fill="#535965"
              stroke="#424852"
              strokeWidth="2"
            />
            <rect
              x="1"
              y="1"
              width={a.w * 40 - 2}
              height={a.h * 40 - 7}
              rx="4"
              fill={'url(#' + base + 'bricks)'}
            />
          </g>
        ) : a.kind === 'camera' ? (
          <g>
            <rect
              x="2"
              y="2"
              width={a.w * 40 - 4}
              height={a.h * 40 - 4}
              fill={hue}
              fillOpacity=".06"
              pointerEvents="stroke"
              stroke={hue}
              strokeDasharray="8 5"
              strokeWidth="2.5"
            />
            <path
              transform={'translate(' + a.w * 20 + ' ' + a.h * 20 + ')'}
              d="M-8 0H8 M0 -8V8"
              stroke={hue}
              strokeWidth="1.75"
            />
            <rect x="2" y="2" width="29" height="25" fill={hue} rx="4" />
            <Icon x="6" y="4" width="20" height="20" color="white" />
          </g>
        ) : (
          <g>
            <ellipse cx="20" cy="34" rx="16" ry="5" fill="#15262c" opacity=".20" />
            {image ? (
              <g>
                <rect x="-3" y="-5" width="46" height="43" rx="7" fill="#fff" stroke={hue} strokeWidth="2" />
                <image
                  href={image}
                  x="-2"
                  y="-4"
                  width="44"
                  height="41"
                  preserveAspectRatio="xMidYMid meet"
                />
                <circle cx="35" cy="0" r="10" fill={hue} />
                <Icon x="28" y="-7" width="14" height="14" color="white" />
              </g>
            ) : (
              <g>
                <rect
                  x="3"
                  y="2"
                  width="34"
                  height="34"
                  rx={a.kind === 'exit' ? 6 : 17}
                  fill={hue}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <Icon x="10" y="9" width="20" height="20" color="#fff" strokeWidth="2.2" />
              </g>
            )}
            {a.required && !done && (
              <circle cx="34" cy="5" r="5" fill="#feca48" stroke="white" strokeWidth="1.5" />
            )}
            {dead && (
              <text x="19" y="-5" fill="#a51e43" fontSize="15" fontWeight="800">
                !
              </text>
            )}
          </g>
        )}
        <rect
          className="wm-focus"
          pointerEvents="none"
          x="-2"
          y="-2"
          rx="6"
          width={a.w * 40 + 4}
          height={a.h * 40 + 4}
          strokeWidth="3"
          fill="none"
        />
        {!large && (
          <g
            className="wm-tag"
            pointerEvents="none"
            transform={
              'translate(' +
              Math.max(-49, Math.min(89, 20 + (a.x === 0 ? 48 : a.x === room.width - 1 ? -48 : 0))) +
              ' ' +
              (a.y < 1 ? 55 : -12) +
              ')'
            }
          >
            <rect x="-65" y="-14" width="130" height="24" rx="6" fill="#182439" />
            <text y="3" fill="white" fontSize="13" textAnchor="middle">
              {a.title.slice(0, 15)}
              {a.title.length > 15 ? '…' : ''}
            </text>
          </g>
        )}
      </g>
    );
  };
  const renderOrder = features
    .filter((f) => !crop || !['spawn', 'camera'].includes(f.kind))
    .sort((a, b) => Number(a.id === selected && !player) - Number(b.id === selected && !player));
  return (
    <div
      className="wm-field"
      style={{ '--tiles': crop ? crop.w / crop.h : room.width / room.height } as CSSProperties}
    >
      <svg
        ref={grid}
        role="group"
        aria-label={ui('Room grid')}
        className={'wm-floor' + (placing ? ' wm-placing' : '')}
        viewBox={crop ? [crop.x * 40, crop.y * 40, crop.w * 40, crop.h * 40].join(' ') : '0 0 ' + W + ' ' + H}
        onPointerMove={(e) => {
          aim(coord(e));
          const obj = current(e);
          if (obj) preview(obj);
        }}
        onPointerLeave={() => aim(undefined)}
        onPointerUp={finish}
        onPointerCancel={() => {
          drag.current = undefined;
          preview(undefined);
        }}
        onPointerDown={(e) => {
          if (e.button === 0) clickTile(coord(e));
        }}
      >
        <defs>
          <pattern id={base + 'grass'} width="200" height="160" patternUnits="userSpaceOnUse">
            <rect width="200" height="160" fill={ground} />
            <path fill={shade} opacity=".55" d="M0 0H40V40H0ZM80 80H120V120H80ZM160 120H200V160H160Z" />
            <path
              d="M0 40H200M0 80H200M0 120H200M0 160H200M40 0V160M80 0V160M120 0V160M160 0V160M200 0V160"
              stroke={line}
              strokeOpacity=".28"
              fill="none"
              strokeWidth="1.3"
            />
            <g stroke={line} opacity=".5" strokeLinecap="round" strokeWidth="2">
              <path d="M11 19h3M20 19h8M107 139h4M128 108h5M65 56h2M161 55h4" />
              <path
                d={
                  room.palette === 'river'
                    ? 'M128 23h12m4 0h6m-18 5h12M40 92h18m-8 4h15'
                    : 'M136 23l-2 -4m6 5l2 -6M46 96l-3 -3m7 3l2 -6'
                }
              />
            </g>
          </pattern>
          <pattern id={base + 'bricks'} width="40" height="40" patternUnits="userSpaceOnUse">
            <rect width="40" height="40" fill="#7b8490" />
            <rect x="1" y="1" width="38" height="17" fill="#aeb3b5" rx="3" />
            <path fill="#949da5" d="M0 21H18V37H0ZM21 21H40V37H21Z" />
            <path d="M4 3H32M24 23H40M0 23H16" stroke="#e5e8df" strokeWidth="2" opacity=".6" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill={'url(#' + base + 'grass)'} />
        <rect
          x="2"
          y="2"
          width={W - 4}
          height={H - 4}
          stroke={bold}
          strokeWidth="4"
          strokeOpacity=".44"
          fill="none"
        />
        {!crop &&
          obstacles.length > 0 &&
          !player &&
          Array.from({ length: room.height }, (_, y) =>
            Array.from({ length: room.width }, (_, x) =>
              !floor.reachable({ x, y }) && floor.walkable({ x, y }) ? (
                <rect
                  key={x + '-' + y}
                  x={x * 40}
                  y={y * 40}
                  width="40"
                  height="40"
                  fill="#c5254e"
                  fillOpacity=".15"
                />
              ) : null,
            ),
          )}
        {hover && !player && (
          <rect
            x={hover.x * 40 + 1}
            y={hover.y * 40 + 1}
            width="38"
            height="38"
            rx="4"
            fill={placing ? '#665eee' : '#fff'}
            fillOpacity=".38"
            stroke={bold}
          />
        )}
        {renderOrder.map(object)}
        {path?.map((t) => (
          <circle
            key={t.x + '-' + t.y}
            cx={t.x * 40 + 20}
            cy={t.y * 40 + 20}
            r="4"
            fill="#fff"
            stroke="#4f46e5"
          />
        ))}
        {player && (
          <g transform={'translate(' + player.x * 40 + ' ' + player.y * 40 + ')'} pointerEvents="none">
            <ellipse cx="20" cy="35" rx="16" ry="5" fill="#263547" opacity=".3" />
            <circle cx="20" cy="20" r="19" fill="#fff" stroke="#4338ca" strokeWidth="2.5" />
            <path d="M10 31l4-13h12l4 13-10 3Z" fill="#4542ac" />
            <path d="M13 21h14l4 4-5 2-4-3-8 1Z" fill="#e56032" />
            <circle cx="20" cy="14" r="8" fill="#f9c48a" />
            <path d="M11 15C10 2 30 1 29 16L20 10Z" fill="#352b51" />
            <path d="M17 15v2m6-2v2" stroke="#252032" strokeWidth="2" />
          </g>
        )}
      </svg>
      {!player && !crop && (
        <div className="wm-coordinates" aria-hidden="true">
          <MapPin />
          {hover ? hover.x + ' , ' + hover.y : '– , –'}
          <span>
            {room.width} × {room.height}
          </span>
        </div>
      )}
    </div>
  );
}
