import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowRight,
  Check,
  Circle,
  Minus,
  Eraser,
  PenLine,
  Redo2,
  Square,
  Type,
  Undo2,
  House,
  Trash2,
  Image,
} from 'lucide-react';
import { drawing } from '../../projects/board-data.mjs';
import { paint, png, touched, villageSketch, type Point } from './sketch';
import { Dialog, useImage } from './ui';
import { message, upload, uid, type CanvasAttachment, type SketchMark } from './api';
import { useLanguage } from '../language';
import type { Workspace } from './workspace';
const tools = {
  pen: [PenLine, 'Pencil'],
  line: [Minus, 'Line'],
  rect: [Square, 'Rectangle'],
  ellipse: [Circle, 'Ellipse'],
  arrow: [ArrowRight, 'Arrow'],
  label: [Type, 'Text'],
  erase: [Eraser, 'Eraser'],
} as const;
type Tool = keyof typeof tools;
const palette = ['#314b56', '#bf5e3c', '#25778f', '#60866a', '#5941bc', '#e3a52d', '#e12957', '#ffffff'];
type Props = {
  w: Workspace;
  edit?: CanvasAttachment;
  base?: string;
  initialName: string;
  close: () => void;
  save: (item: CanvasAttachment) => Promise<void>;
};
type Gesture = { pointer: number; stroke?: SketchMark; before: SketchMark[]; temp: SketchMark[] };
const limit = 60;
export function SketchEditor({ w, edit, base, initialName, save, close }: Props) {
  const { ui, language } = useLanguage();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [src, load] = useState<HTMLImageElement>();
  const url = useImage(w.id, base);
  const [title, rename] = useState(initialName.slice(0, 160));
  const [tool, pick] = useState<Tool>('pen'),
    [color, tint] = useState(base ? '#e12957' : palette[0]);
  const [weight, size] = useState(5),
    [label, caption] = useState('');
  const [marks, set] = useState<SketchMark[]>(edit?.drawing?.marks ?? []);
  const [undo, past] = useState<SketchMark[][]>([]),
    [redo, future] = useState<SketchMark[][]>([]);
  const [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [discard, ask] = useState(false);
  const [hide, original] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  const ready = !base || !!src;
  const restore = !marks.length && edit?.base;
  // Imported asset-library PNGs can be larger than an editable drawing.
  const scale = src ? Math.min(1, 1920 / Math.max(src.naturalWidth, src.naturalHeight)) : 1;
  const width = edit?.drawing?.width ?? (src ? Math.max(1, Math.round(src.naturalWidth * scale)) : 1200);
  const height = edit?.drawing?.height ?? (src ? Math.max(1, Math.round(src.naturalHeight * scale)) : 750);
  useEffect(() => {
    if (!url) return;
    let live = true;
    const img = new window.Image();
    img.onload = () => {
      if (live) load(img);
    };
    img.onerror = () => {
      if (live) fail(ui('Cannot read image'));
    };
    img.src = url;
    return () => {
      live = false;
    };
  }, [url, ui]);
  useEffect(() => {
    if (canvas.current && ready) paint(canvas.current.getContext('2d')!, hide ? [] : marks, src);
  }, [ready, src, width, height, marks, hide]);
  function commit(next: SketchMark[]) {
    if (next === marks) return;
    if (next.length && !drawing.safeParse({ width, height, marks: next }).success) {
      fail(ui('Sketch limit reached. Undo or remove some lines.'));
      if (canvas.current) paint(canvas.current.getContext('2d')!, marks, src);
      return;
    }
    past((u) => [...u.slice(1 - limit), marks]);
    future([]);
    set(next);
    fail('');
  }
  function step(back: boolean) {
    if (busy || gesture.current) return;
    const from = back ? undo : redo,
      next = from.at(-1);
    if (!next) return;
    if (back) {
      past(from.slice(0, -1));
      future([...redo, marks]);
    } else {
      future(from.slice(0, -1));
      past([...undo, marks]);
    }
    set(next);
    original(false);
    fail('');
  }
  function point(e: PointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    const coord = (v: number, scale: number) => Math.min(scale, Math.max(0, Math.round(v * scale)));
    return [
      coord((e.clientX - rect.left) / rect.width, width),
      coord((e.clientY - rect.top) / rect.height, height),
    ];
  }
  function erase(g: Gesture, p: Point) {
    const ctx = canvas.current!.getContext('2d')!;
    for (let i = g.temp.length - 1; i >= 0; i--) {
      if (touched(ctx, g.temp[i], p, Math.max(3, (7 * width) / canvas.current!.clientWidth))) {
        g.temp = g.temp.filter((_, k) => k !== i);
        paint(ctx, g.temp, src);
        break;
      }
    }
  }
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready || hide || gesture.current || busy || e.button !== 0) return;
    const p = point(e);
    e.preventDefault();
    if (tool === 'label' && !label.trim()) {
      fail(ui('Enter label text and tap the drawing.'));
      return;
    }
    const stroke: SketchMark | undefined =
      tool === 'erase'
        ? undefined
        : {
            tool,
            color,
            weight,
            points: tool === 'label' || tool === 'pen' ? [p] : [p, p],
            ...(tool === 'label' ? { text: label.trim() } : {}),
          };
    const g = { pointer: e.pointerId, stroke, before: marks, temp: marks };
    gesture.current = g;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!stroke) erase(g, p);
    else paint(e.currentTarget.getContext('2d')!, marks, src, stroke);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const p = point(e),
      m = g.stroke;
    if (!m) {
      erase(g, p);
      return;
    }
    if (m.tool === 'pen') {
      const prev = m.points.at(-1)!;
      if (m.points.length < 4096 && Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 1.5) m.points.push(p);
    } else if (m.tool === 'label') m.points[0] = p;
    else m.points[1] = p;
    paint(e.currentTarget.getContext('2d')!, g.temp, src, m);
  }
  function finish(e: PointerEvent<HTMLCanvasElement>, cancel = false) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (!cancel && g.stroke) move(e);
    gesture.current = null;
    if (cancel) {
      paint(e.currentTarget.getContext('2d')!, g.before, src);
      return;
    }
    const a = g.stroke;
    if (
      a &&
      a.points.length === 2 &&
      a.tool !== 'pen' &&
      Math.hypot(a.points[0][0] - a.points[1][0], a.points[0][1] - a.points[1][1]) < 1
    ) {
      paint(e.currentTarget.getContext('2d')!, marks, src);
      return;
    }
    commit(a ? [...g.temp, a] : g.temp);
  }
  function startVillage() {
    const seed = villageSketch(language === 'zh-Hant');
    commit(seed.marks);
    rename(ui('Willowbank village'));
    pick('pen');
  }
  async function submit() {
    if (busy || !canvas.current || !ready || gesture.current) return;
    wait(true);
    fail('');
    try {
      if (restore && edit) {
        await save({ id: edit.id, title: title.trim(), blob: restore });
        return;
      }
      const doc = drawing.parse({ width, height, marks });
      paint(canvas.current.getContext('2d')!, marks, src);
      const blob = await png(canvas.current);
      const uploaded = await upload(w.id, new File([blob], 'sketch.png', { type: 'image/png' }));
      await save({ id: edit?.id ?? uid(), title: title.trim(), base, blob: uploaded.blob, drawing: doc });
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  function leave() {
    if (busy) return;
    if (undo.length || title !== initialName) ask(true);
    else close();
  }
  return (
    <Dialog title={ui(edit?.drawing ? 'Edit sketch' : 'Sketch')} close={leave} wide>
      <div
        className="sk-editor"
        onKeyDown={(e) => {
          if (
            (e.metaKey || e.ctrlKey) &&
            !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName) &&
            ['z', 'y'].includes(e.key.toLowerCase())
          ) {
            e.preventDefault();
            step(e.key.toLowerCase() === 'z' && !e.shiftKey);
          }
        }}
      >
        <div className="sf-line">
          <input
            disabled={busy}
            aria-label={ui('Sketch name')}
            maxLength={160}
            value={title}
            onChange={(e) => rename(e.target.value)}
          />
          {!base && !marks.length && width === 1200 && height === 750 && (
            <button className="sf-btn" disabled={busy} onClick={startVillage}>
              <House />
              {ui('Village layout')}
            </button>
          )}
          {base && (
            <button className="sf-btn" disabled={busy} aria-pressed={hide} onClick={() => original(!hide)}>
              <Image />
              {ui(hide ? 'Show marks' : 'View original')}
            </button>
          )}
        </div>
        <fieldset className="sk-tools" disabled={busy || hide}>
          {(Object.keys(tools) as Tool[]).map((k) => {
            const [Icon, name] = tools[k];
            return (
              <button
                type="button"
                key={k}
                className="ic"
                aria-label={ui(name)}
                aria-pressed={tool === k}
                title={ui(name)}
                onClick={() => {
                  pick(k);
                  fail('');
                }}
              >
                <Icon />
              </button>
            );
          })}
          <span className="cx-divider" />
          {palette.map((v) => (
            <button
              type="button"
              key={v}
              className="sk-color"
              aria-label={v}
              aria-pressed={v === color}
              style={{ background: v }}
              onClick={() => {
                tint(v);
                if (tool === 'erase') pick('pen');
              }}
            />
          ))}
          <input
            type="range"
            min={1}
            max={26}
            value={weight}
            onChange={(e) => size(+e.target.value)}
            aria-label={ui('Stroke width')}
          />
          <button
            type="button"
            className="ic push"
            aria-label={ui('Undo')}
            title={ui('Undo')}
            disabled={!undo.length}
            onClick={() => step(true)}
          >
            <Undo2 />
          </button>
          <button
            type="button"
            className="ic"
            aria-label={ui('Redo')}
            title={ui('Redo')}
            disabled={!redo.length}
            onClick={() => step(false)}
          >
            <Redo2 />
          </button>
          <button
            type="button"
            className="ic danger"
            aria-label={ui('Clear sketch')}
            title={ui('Clear sketch')}
            disabled={!marks.length}
            onClick={() => commit([])}
          >
            <Trash2 />
          </button>
        </fieldset>
        {tool === 'label' && (
          <input
            autoFocus
            type="text"
            value={label}
            maxLength={100}
            onChange={(e) => caption(e.target.value)}
            aria-label={ui('Label text')}
            placeholder={ui('Enter label text and tap the drawing.')}
          />
        )}
        <div className="sk-frame">
          {ready ? (
            <canvas
              width={width}
              height={height}
              ref={canvas}
              aria-label={ui('Sketch canvas')}
              tabIndex={0}
              onPointerDown={down}
              onPointerMove={move}
              onPointerCancel={(e) => finish(e, true)}
              onPointerUp={(e) => finish(e)}
              onLostPointerCapture={(e) => finish(e, true)}
              style={{
                cursor: hide ? 'default' : tool === 'label' ? 'text' : 'crosshair',
                width: 'min(100cqw, calc(100cqh * ' + width / height + '))',
              }}
            />
          ) : (
            <small>{ui(url === '' ? 'Cannot read image' : 'Loading…')}</small>
          )}
        </div>
        <div className="sf-line">
          {error ? (
            <p role="alert" className="problem">
              {error}
            </p>
          ) : (
            <small>
              {ui(tools[tool][1])} · {width} × {height}
            </small>
          )}
          <button className="sf-btn push" type="button" disabled={busy} onClick={leave}>
            {ui('Cancel')}
          </button>
          <button
            className="sf-btn primary"
            type="button"
            disabled={busy || hide || !ready || !title.trim() || (!marks.length && !restore)}
            onClick={submit}
          >
            <Check />
            {ui(busy ? 'Working…' : restore ? 'Restore original' : 'Save sketch')}
          </button>
        </div>
      </div>
      {discard && (
        <Dialog title={ui('Discard changes?')} close={() => ask(false)}>
          <div className="sf-line">
            <button className="sf-btn" onClick={() => ask(false)}>
              {ui('Keep editing')}
            </button>
            <button className="sf-btn danger push" onClick={close}>
              {ui('Discard changes')}
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
