import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { z } from 'zod';
import { AlertTriangle, LoaderCircle } from 'lucide-react';
import { useText } from '../language';
import { api, request, projectPath, message, type GameLayout, type HudScreen } from './api';
import { moveLayer, positionOf } from './hud-layout';
import { Picture } from './ui';
import { hudScreen } from '../../projects/hud.mjs';

const unit = z.number().min(-8192).max(8192);
const rect = z.strictObject({
  id: z.string().max(40),
  x: unit,
  y: unit,
  w: unit.positive(),
  h: unit.positive(),
});
const metrics = z.strictObject({
  width: unit.positive(),
  height: unit.positive(),
  screen: hudScreen,
  rects: z.array(rect).max(40),
  issues: z
    .array(z.strictObject({ kind: z.enum(['overlap', 'overflow']), ids: z.array(z.string().max(40)).max(2) }))
    .max(600),
});
export type Metrics = z.infer<typeof metrics>;
type Rect = z.infer<typeof rect>;
type Instance = { url: string; ticket: string; build: string };
type Drag = {
  id: string;
  left: number;
  top: number;
  dx: number;
  dy: number;
  x: number;
  y: number;
  pointer: number;
};
type Props = {
  project: string;
  build: string;
  layout: GameLayout;
  screen: HudScreen;
  selected: string;
  reference?: string;
  version?: string;
  audition?: string;
  pose?: { slot: 'traveler' | 'keeper'; row: number; frame: number };
  width: number;
  guides: boolean;
  play: boolean;
  editable: boolean;
  name: (id: string) => string;
  select: (id: string) => void;
  move: (id: string, x: number, y: number) => void;
  report: (m: Metrics | undefined) => void;
  stop: () => void;
};
function verify(url: string) {
  const host = new URL(url);
  if (
    host.protocol !== 'http:' ||
    host.hostname !== '127.0.0.1' ||
    !host.port ||
    host.origin === location.origin ||
    host.username ||
    host.password ||
    host.search ||
    host.hash ||
    !/^\/studio-game-ui\/[a-f0-9]{36}\/$/.test(host.pathname)
  )
    throw Error('Unexpected Game UI preview origin.');
  return host;
}

export function HudStage({
  project,
  build,
  layout,
  screen,
  selected,
  reference,
  version,
  audition,
  pose,
  width,
  guides,
  play,
  editable,
  name,
  select,
  move,
  report,
  stop,
}: Props) {
  const ui = useText();
  const [instance, connect] = useState<Instance>();
  const [split, slide] = useState(50);
  const [ready, loaded] = useState(false);
  const [error, fail] = useState('');
  const [attempt, retry] = useState(0);
  const [scale, resize] = useState(1);
  const [bounds, show] = useState<Metrics>();
  const [drag, position] = useState<Drag>();
  const holder = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const seq = useRef(0);
  const stopRef = useRef(stop);
  stopRef.current = stop;
  const height = (width * 9) / 16;
  const live = useMemo(
    () => (drag ? moveLayer(layout, drag.id, screen, drag.x, drag.y) : layout),
    [layout, drag, screen],
  );
  const root = projectPath(project) + '/hud/';
  useEffect(() => {
    let disposed = false,
      session: Instance | undefined;
    loaded(false);
    connect(undefined);
    fail('');
    show(undefined);
    report(undefined);
    const release = (ticket: string) =>
      void request(root + 'close', { ticket }, undefined, true).catch(() => {});
    const onHide = (event: PageTransitionEvent) => {
      if (event.persisted) return;
      disposed = true;
      if (session) {
        release(session.ticket);
        session = undefined;
      }
    };
    window.addEventListener('pagehide', onHide);
    const open = async () => {
      const response = await api<Instance>(root + 'open', { version, audition });
      if (disposed) {
        release(response.ticket);
        return;
      }
      session = response;
      verify(response.url);
      if (response.build !== build)
        throw Error(ui('The game changed. Reopen the project before editing its interface.'));
      connect(response);
    };
    // A StrictMode remount should not allocate an extra preview server.
    const timer = window.setTimeout(() => {
      open().catch((e) => {
        if (!disposed) fail(message(e));
      });
    }, 0);
    return () => {
      disposed = true;
      window.removeEventListener('pagehide', onHide);
      window.clearTimeout(timer);
      if (session) release(session.ticket);
    };
  }, [root, build, attempt, report, version, audition]);
  useEffect(() => {
    if (bounds || error) return;
    const timer = window.setTimeout(() => fail(ui('This game preview could not start.')), 24000);
    return () => window.clearTimeout(timer);
  }, [bounds, error, attempt, ui]);
  useLayoutEffect(() => {
    const box = holder.current!;
    function fit() {
      resize(box.clientWidth / width);
    }
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, [width]);

  useLayoutEffect(() => {
    if (!instance) return;
    const origin = verify(instance.url).origin;
    function receive(event: MessageEvent) {
      const dest = frame.current?.contentWindow;
      if (!dest || event.source !== dest || event.origin !== origin) return;
      if (event.data?.type === 'hotaru:ready') {
        loaded(true);
        return;
      }
      if (event.data?.type === 'hotaru:stop') {
        stopRef.current();
        return;
      }
      if (event.data?.seq !== seq.current) return;
      if (event.data.type === 'hotaru:error') {
        show(undefined);
        report(undefined);
        fail(ui('This game preview could not start.'));
        return;
      }
      if (event.data.type !== 'hotaru:metrics') return;
      const parsed = metrics.safeParse(event.data.measured);
      if (
        !parsed.success ||
        parsed.data.screen !== screen ||
        parsed.data.width !== width ||
        parsed.data.height !== height
      )
        return;
      show(parsed.data);
      report(parsed.data);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [instance, report, screen, width, height, ui]);

  useLayoutEffect(() => {
    position(undefined);
    show(undefined);
    report(undefined);
  }, [screen, width, play, editable, report]);
  useLayoutEffect(() => {
    if (!instance || !ready || !frame.current) return;
    const target = verify(instance.url).origin;
    const current = ++seq.current;
    const id = requestAnimationFrame(() => {
      frame.current?.contentWindow?.postMessage(
        { type: 'hotaru:layout', seq: current, layout: live, screen, play },
        target,
      );
      if (play) frame.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [instance, ready, live, screen, play, width, editable]);

  useLayoutEffect(() => {
    if (!instance || !ready || !version || !pose || play || bounds?.screen !== screen) return;
    frame.current?.contentWindow?.postMessage({ type: 'hotaru:pose', ...pose }, verify(instance.url).origin);
  }, [instance, ready, version, pose, bounds, screen, play]);

  function start(event: PointerEvent<HTMLButtonElement>, r: Rect) {
    if (!editable || event.button !== 0 || !event.isPrimary) return;
    const p = positionOf(layout, r.id, screen);
    if (!p) return;
    select(r.id);
    event.currentTarget.setPointerCapture(event.pointerId);
    position({
      pointer: event.pointerId,
      id: r.id,
      left: event.clientX,
      top: event.clientY,
      x: p.x,
      y: p.y,
      dx: Math.max(1, (0.96 * width - r.w) * scale),
      dy: Math.max(1, (0.94 * height - r.h) * scale),
    });
  }
  function motion(event: PointerEvent<HTMLButtonElement>, end = false) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const p = positionOf(layout, drag.id, screen);
    if (!p) return;
    const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
    const x = clamp(p.x + ((event.clientX - drag.left) * 100) / drag.dx);
    const y = clamp(p.y + ((event.clientY - drag.top) * 100) / drag.dy);
    if (end) {
      position(undefined);
      if (x !== p.x || y !== p.y) move(drag.id, x, y);
    } else if (x !== drag.x || y !== drag.y) position({ ...drag, x, y });
  }
  const active = bounds?.screen === screen && bounds.width === width ? bounds : undefined;
  return (
    <div className="gu-stage" ref={holder} data-play={play} data-screen={screen}>
      {instance && !error && (
        <iframe
          ref={frame}
          key={instance.ticket}
          title={ui('Game UI preview')}
          src={instance.url + '?capture=arrival&studio=1&screen=title&editor=' + location.port}
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin"
          style={{ width, height, transform: 'scale(' + scale + ')' }}
          tabIndex={play ? 0 : -1}
          aria-hidden={!play}
        />
      )}
      {!error && !active && (
        <div role="status" className="gu-loading">
          <LoaderCircle className="animate-spin" />
          {ui('Loading game…')}
        </div>
      )}
      {error && (
        <div role="alert" className="gu-loading">
          <AlertTriangle />
          {error}
          <button
            className="sf-btn"
            onClick={() => {
              stop();
              retry((n) => n + 1);
            }}
          >
            {ui('Retry preview')}
          </button>
        </div>
      )}
      {reference && active && (
        <div className="gu-reveal">
          <div style={{ clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' }}>
            <Picture id={project} blob={reference} alt={ui('Reference A')} />
          </div>
          <i style={{ left: split + '%' }}>↔</i>
          <input
            type="range"
            min="0"
            max="100"
            value={split}
            aria-label={ui('Reference wipe')}
            onChange={(e) => slide(Number(e.target.value))}
          />
        </div>
      )}
      {!play && active && (
        <>
          {guides && (
            <div className="gu-guides" aria-hidden="true">
              <i />
              <b />
            </div>
          )}
          {editable &&
            active.rects.map((r) => {
              if (!positionOf(layout, r.id, screen)) return null;
              const invalid = active.issues.some((i) => i.ids.includes(r.id));
              const display = selected === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  className="gu-hit"
                  data-widget={r.id}
                  data-issue={invalid}
                  data-drag={drag?.id === r.id}
                  aria-pressed={display}
                  aria-label={name(r.id)}
                  style={{
                    left: (r.x / width) * 100 + '%',
                    top: (r.y / height) * 100 + '%',
                    width: (r.w / width) * 100 + '%',
                    height: (r.h / height) * 100 + '%',
                  }}
                  onPointerDown={(e) => start(e, r)}
                  onPointerMove={(e) => motion(e)}
                  onPointerUp={(e) => motion(e, true)}
                  onPointerCancel={() => position(undefined)}
                  onLostPointerCapture={() => position(undefined)}
                  onClick={() => select(r.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      position(undefined);
                      return;
                    }
                    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    select(r.id);
                    const step = e.shiftKey ? 5 : 1;
                    const p = positionOf(layout, r.id, screen)!;
                    move(
                      r.id,
                      p.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
                      p.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
                    );
                  }}
                >
                  {display && (
                    <span
                      aria-hidden="true"
                      className={r.y * scale < 26 ? 'at-bottom' : ''}
                      data-right={r.x > width * 0.5}
                    >
                      {drag ? drag.x + '%, ' + drag.y + '%' : name(r.id)}
                    </span>
                  )}
                </button>
              );
            })}
        </>
      )}
    </div>
  );
}
