import { useEffect, useState } from 'react';
import { MousePointer2, TextCursor } from 'lucide-react';
import { useText } from '../language';
import { request } from './api';

type Coords = { x: number; y: number };
type Point = Coords & { editing: boolean } & (
    { kind: 'bible'; section: string } | { kind: 'canvas'; board: string }
  );
type Peer = { id: string; name: string; point: Point };
type Visible = Peer & Coords;
const sectionSelector = 'article[data-bible] section[data-section-id]';
const boardSelector = '[data-peer-board]';
const planeSelector = '[data-peer-plane]';
const fieldSelector = '[contenteditable="true"],textarea,input:not([type="file"])';
const colours = ['#5a49ab', '#2163af', '#a63f75', '#027561', '#a14d18', '#8a4093'];

function planeFrame(board: Element) {
  const plane = board.querySelector<HTMLElement>(planeSelector);
  if (!plane?.offsetWidth) return;
  const { left, top, width } = plane.getBoundingClientRect();
  if (width) return { left, top, scale: width / plane.offsetWidth };
}

// Only consider points on the working surface. Toolbars, dialogs, chat,
// settings and other controls never submit text, URLs or coordinates.
function sample({ x, y }: Coords, editing: boolean): Point | null {
  const current = document.elementFromPoint(x, y);
  if (!current || current.closest('[role="dialog"]')) return null;
  const section = current.closest<HTMLElement>(sectionSelector);
  if (section?.dataset.sectionId) {
    const box = section.getBoundingClientRect();
    if (box.width && box.height)
      return {
        kind: 'bible',
        section: section.dataset.sectionId,
        x: (x - box.left) / box.width,
        y: (y - box.top) / box.height,
        editing,
      };
  }
  const board = current.closest<HTMLElement>(boardSelector);
  if (board?.dataset.peerBoard && (current === board || current.closest(planeSelector))) {
    const f = planeFrame(board);
    if (f)
      return {
        kind: 'canvas',
        board: board.dataset.peerBoard,
        x: (x - f.left) / f.scale,
        y: (y - f.top) / f.scale,
        editing,
      };
  }
  return null;
}

function caret(): Coords | undefined {
  const field = document.activeElement;
  if (!field?.matches(fieldSelector) || !field.closest(sectionSelector + ',' + planeSelector)) return;
  const selection = window.getSelection();
  const range =
    selection?.rangeCount && field.contains(selection.anchorNode) ? selection.getRangeAt(0) : null;
  const box = range?.getBoundingClientRect();
  const bounds = field.getBoundingClientRect();
  return box?.height
    ? { x: box.left, y: box.top + box.height / 2 }
    : { x: bounds.left + 8, y: bounds.top + 12 };
}

function place(point: Point): Coords | undefined {
  if (point.kind === 'canvas') {
    const board = document.querySelector('[data-peer-board="' + point.board + '"]');
    const f = board && planeFrame(board);
    if (!f) return;
    const x = f.left + point.x * f.scale,
      y = f.top + point.y * f.scale;
    const covered = document.elementFromPoint(x, y);
    if (
      covered &&
      covered.closest(boardSelector) === board &&
      (covered === board || covered.closest(planeSelector))
    )
      return { x, y };
  } else {
    const target = sectionSelector + '[data-section-id="' + point.section + '"]';
    for (const el of document.querySelectorAll<HTMLElement>(target)) {
      const box = el.getBoundingClientRect();
      const x = box.left + point.x * box.width,
        y = box.top + point.y * box.height;
      if (document.elementFromPoint(x, y)?.closest(sectionSelector) === el) return { x, y };
    }
  }
}

// This component owns its own samples and redraws. Pointer movement must
// never re-render the parent editor or create a project revision.
export function LivePointers({ room, project, share }: { room: string; project: string; share: boolean }) {
  const ui = useText();
  const [visible, paint] = useState<Visible[]>([]);
  useEffect(() => {
    let pointer: Coords | undefined;
    let typing = false,
      active = 0,
      disposed = false,
      running = false;
    let timeout = 0,
      redraw = 0,
      peers: Peer[] = [];
    const controller = new AbortController();
    const { signal } = controller;
    function draw() {
      redraw = 0;
      const next = peers.flatMap((peer) => {
        const pos = place(peer.point);
        return pos ? [{ ...peer, ...pos }] : [];
      });
      paint((old) => (JSON.stringify(next) === JSON.stringify(old) ? old : next));
    }
    function scheduleDraw() {
      if (peers.length && !redraw) redraw = requestAnimationFrame(draw);
    }
    let last = 0;
    function queue(delay: number) {
      if (disposed || running) return;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(sync, Math.max(delay, 100 - (Date.now() - last)));
    }
    function pointerMove(e: PointerEvent) {
      pointer = { x: e.clientX, y: e.clientY };
      typing = false;
      active = Date.now();
      queue(0);
      if (e.buttons) scheduleDraw();
    }
    function focus() {
      typing = true;
      active = Date.now();
      queue(0);
    }
    function clear() {
      pointer = undefined;
      typing = false;
      active = 0;
      queue(0);
    }
    async function sync() {
      if (disposed || running) return;
      running = true;
      last = Date.now();
      let next = 450;
      try {
        const awake = !document.hidden && share && last - active < 8000;
        const pos = awake && (typing ? caret() : pointer);
        const point = pos ? sample(pos, typing) : null;
        const res = await request('presence/pointers', { room, project, point }, signal);
        const result: Peer[] = await res.json();
        if (disposed) return;
        if (result.length || peers.length) {
          peers = result;
          draw();
        }
        if (last - active < 600 || peers.length) next = 100;
      } catch {
        if (!disposed) {
          peers = [];
          paint([]);
        }
        next = 1800;
      } finally {
        running = false;
        if (!document.hidden) queue(active > last ? 0 : next);
      }
    }
    if (share) {
      document.addEventListener('pointermove', pointerMove, { capture: true, passive: true, signal });
      document.addEventListener(
        'pointerout',
        (e) => {
          if (!e.relatedTarget) clear();
        },
        { capture: true, signal },
      );
      for (const key of ['input', 'focusin', 'selectionchange'])
        document.addEventListener(key, focus, { signal });
      window.addEventListener('blur', clear, { signal });
    }
    document.addEventListener('visibilitychange', clear, { signal });
    window.addEventListener('resize', scheduleDraw, { signal });
    document.addEventListener('scroll', scheduleDraw, { capture: true, passive: true, signal });
    void sync();
    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(timeout);
      cancelAnimationFrame(redraw);
    };
  }, [room, project, share]);
  return (
    <div className="co-pointers" aria-hidden="true">
      {visible.map(({ id, name, x, y, point }) => {
        const colour = colours[Array.from(id).reduce((sum, c) => sum + c.charCodeAt(0), 0) % colours.length];
        return (
          <div
            className="co-cursor"
            key={id}
            style={{ transform: 'translate(' + x + 'px,' + y + 'px)', color: colour }}
          >
            {point.editing ? <TextCursor /> : <MousePointer2 />}
            <b style={{ background: colour }}>
              {name}
              {point.editing ? ' · ' + ui('Editing') : ''}
            </b>
          </div>
        );
      })}
    </div>
  );
}
