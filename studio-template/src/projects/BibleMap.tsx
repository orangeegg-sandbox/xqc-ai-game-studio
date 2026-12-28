import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { FileText, Folder, Maximize, Minus, Network, Plus, Scan } from 'lucide-react';
import { cardWidth, documentLayout } from '../../projects/document-layout.mjs';
import { boardWindow, inWindow } from '../../projects/canvas-window.mjs';
import { relatedPages } from '../../projects/document-graph.mjs';
import type { Book } from './BibleNavigation';
import { useImageUrls } from './ui';
import { useLanguage, useText } from '../language';
import './bible-map.css';

export function useMapView() {
  const [local, scope] = useState(false);
  const [horizontal, orient] = useState(false);
  const [fit, reset] = useState(0);
  return { local, scope, horizontal, orient, fit, reset };
}

type View = ReturnType<typeof useMapView>;
export function MapTools({ view }: { view: View }) {
  const { ui, language } = useLanguage();
  return (
    <>
      <div className="bn-segment" role="group" aria-label={ui('Map scope')}>
        <button aria-pressed={!view.local} onClick={() => view.scope(false)}>
          <Folder />
          {ui('Project')}
        </button>
        <button aria-pressed={view.local} onClick={() => view.scope(true)}>
          <Scan />
          {language === 'en' ? ui('Local') : ui('Local map')}
        </button>
      </div>
      <div className="bn-segment" role="group" aria-label={ui('Layout direction')}>
        <button
          aria-pressed={!view.horizontal}
          aria-label={ui('Top to bottom')}
          title={ui('Top to bottom')}
          onClick={() => view.orient(false)}
        >
          <Network />
        </button>
        <button
          aria-pressed={view.horizontal}
          aria-label={ui('Left to right')}
          title={ui('Left to right')}
          onClick={() => view.orient(true)}
        >
          <Network style={{ transform: 'rotate(-90deg)' }} />
        </button>
      </div>
      <button className="bn-fit" onClick={() => view.reset((n) => n + 1)}>
        {ui('Fit view')}
      </button>
    </>
  );
}

export function BibleMap({ book, view, urls }: { book: Book; view: View; urls: Record<string, string> }) {
  const ui = useText();
  const { active, docs, graph, filter } = book;
  // Inspect immediately, but keep the first click's Local layout under the
  // pointer long enough for a native double-click to reach the same card.
  const [pending, hold] = useState<{ anchor: string; target: string }>();
  const pinned = pending?.target === active.id && graph.parent.has(pending.anchor);
  const here = view.local ? (pinned ? pending.anchor : active.id) : '';
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => hold(undefined), 500);
    return () => window.clearTimeout(timer);
  }, [pending]);
  const layout = useMemo(() => documentLayout(graph, view.horizontal, here), [graph, view.horizontal, here]);
  const byId = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs]);
  const covers = useMemo(() => {
    const result = new Map<string, string>();
    for (const doc of docs) {
      const first =
        doc.sections.flatMap((s) => s.insertedMedia ?? []).find((m) => m.blob)?.blob ??
        doc.sections.find((s) => s.markdown?.images.length)?.markdown?.images[0];
      if (first) result.set(doc.id, first);
    }
    return result;
  }, [docs]);
  const frame = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ w: 1, h: 1 });
  const [custom, adjust] = useState<{ x: number; y: number; scale: number }>();
  const [hover, point] = useState('');
  const [trace, select] = useState(false);
  const [showLinks, links] = useState(true);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const marker = useId().replaceAll(':', '');
  const focus = hover || (trace && !filter.active ? active.id : '');
  const related = focus && graph.parent.has(focus) ? relatedPages(graph, focus) : undefined;
  const fit = Math.max(0.01, Math.min(1, size.w / layout.width, (size.h - 42) / layout.height));
  const scale = custom?.scale ?? fit;
  const x = custom?.x ?? (size.w - layout.width * scale) / 2;
  const y = custom?.y ?? (size.h - 42 - layout.height * scale) / 2;
  // A map needs one cover per nearby document. Reuse any image already
  // shown in a neighbouring editor pane, and leave the other pages alone.
  const area = boardWindow({ x, y }, scale, size);
  const nearby =
    size.w > 1
      ? layout.nodes
          .filter((n) =>
            inWindow(
              area,
              n.x - cardWidth / 2,
              n.y - layout.heightPerCard / 2,
              cardWidth,
              layout.heightPerCard,
            ),
          )
          .map((n) => covers.get(n.id))
          .filter((hash) => hash && !urls[hash])
      : [];
  const thumbnails = useImageUrls(book.local?.id, nearby);
  useLayoutEffect(() => {
    const el = frame.current!;
    const ro = new ResizeObserver(() => resize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    const preventPageZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    el.addEventListener('wheel', preventPageZoom, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', preventPageZoom);
    };
  }, []);
  useLayoutEffect(() => {
    adjust(undefined);
  }, [view.fit, layout.width, layout.height, view.horizontal, here, size]);
  const previous = useRef(active.id);
  useLayoutEffect(() => {
    if (previous.current === active.id) return;
    previous.current = active.id;
    select(true);
    const node = layout.nodes.find((n) => n.id === active.id);
    if (!node || !custom || here) return;
    const left = x + node.x * scale,
      top = y + node.y * scale;
    if (left < 0 || left > size.w || top < 0 || top > size.h - 42)
      adjust({ scale, x: size.w / 2 - node.x * scale, y: (size.h - 42) / 2 - node.y * scale });
  }, [active.id, layout, custom, here, scale, size, x, y]);
  function zoom(next: number, cx = size.w / 2, cy = (size.h - 42) / 2) {
    const value = Math.max(Math.min(fit, 0.25), Math.min(2.5, next));
    adjust({ scale: value, x: cx - ((cx - x) * value) / scale, y: cy - ((cy - y) * value) / scale });
  }
  const empty = filter.active && !layout.nodes.some((n) => filter.matches.has(n.id));
  return (
    <section className="bn-map" aria-label={ui('Visual Concept Map')}>
      <div className="bn-map-heading">
        <h2>
          {ui('Visual Concept Map ·')} {layout.nodes.length}{' '}
          {ui(layout.nodes.length === 1 ? 'document' : 'documents')}
        </h2>
        <p>{ui('Select a card to inspect it. Double-click to open the document.')}</p>
      </div>
      <div
        className="bn-frame"
        ref={frame}
        tabIndex={0}
        data-layout={view.horizontal ? 'lr' : 'tb'}
        style={{ backgroundPosition: x + 'px ' + y + 'px' }}
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as Element).closest('button,.bn-dock')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX - x, y: e.clientY - y };
          point('');
          select(false);
        }}
        onPointerMove={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          adjust({ scale, x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            const box = e.currentTarget.getBoundingClientRect();
            zoom(scale * Math.exp(-e.deltaY / 380), e.clientX - box.left, e.clientY - box.top);
          } else if (scale > fit) adjust({ scale, x: x - e.deltaX, y: y - e.deltaY });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            point('');
            select(false);
          }
          if (e.key === '+' || e.key === '=') zoom(scale * 1.25);
          if (e.key === '-') zoom(scale / 1.25);
          if (e.key === '0') adjust(undefined);
        }}
      >
        <div
          className="bn-world"
          data-small={scale < 0.8}
          style={{
            width: layout.width,
            height: layout.height,
            transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')',
          }}
        >
          <svg width={layout.width} height={layout.height} aria-hidden="true">
            <defs>
              {['tree', 'cross', 'from', 'to'].map((kind) => (
                <marker
                  key={kind}
                  id={marker + kind}
                  viewBox="0 0 8 8"
                  refX={7}
                  refY={4}
                  markerWidth={7}
                  markerHeight={7}
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M1 1L7 4L1 7" fill="none" className={'bn-line ' + kind} />
                </marker>
              ))}
            </defs>
            {layout.edges.map(({ from, to, cross, path }) => {
              if (cross && !showLinks) return null;
              const kind = from === focus ? 'from' : to === focus ? 'to' : cross ? 'cross' : 'tree';
              const dim =
                (!!related && focus !== from && focus !== to) ||
                !filter.visible.has(from) ||
                !filter.visible.has(to);
              return (
                <path
                  key={from + to}
                  d={path}
                  className={'bn-line ' + kind}
                  data-cross={cross}
                  data-from={from}
                  data-to={to}
                  fill="none"
                  opacity={dim ? 0.18 : 1}
                  markerEnd={'url(#' + marker + kind + ')'}
                />
              );
            })}
          </svg>
          {layout.nodes.map((n) => {
            const doc = byId.get(n.id)!;
            const count = relatedPages(graph, n.id).size - 1;
            const cover = covers.get(n.id);
            const thumb =
              doc.sections.find((s) => s.figure)?.figure?.src ??
              doc.sections
                .flatMap((s) => s.insertedMedia ?? [])
                .find((m) => m.kind === 'image' && m.previewUrl)?.previewUrl ??
              (cover && (urls[cover] || thumbnails[cover]));
            const dim = !filter.matches.has(n.id) || (related && !related.has(n.id));
            const relation =
              focus === n.id
                ? 'self'
                : graph.parent.get(n.id) === focus || graph.outgoing.get(focus)?.includes(n.id)
                  ? 'out'
                  : related?.has(n.id)
                    ? 'in'
                    : '';
            return (
              <button
                key={n.id}
                type="button"
                className="bn-card"
                data-id={n.id}
                data-rank={n.rank}
                data-dim={!!dim}
                data-relation={relation}
                aria-pressed={n.id === active.id}
                title={book.title(doc)}
                aria-label={book.title(doc)}
                {...book.actions.context(n.id)}
                style={
                  {
                    width: cardWidth,
                    height: layout.heightPerCard,
                    left: n.x - cardWidth / 2,
                    top: n.y - layout.heightPerCard / 2,
                  } as CSSProperties
                }
                onMouseEnter={() => point(n.id)}
                onMouseLeave={() => point('')}
                onFocus={(e) => {
                  if (!e.currentTarget.matches(':focus-visible')) return;
                  point(n.id);
                  if (custom)
                    adjust({ scale, x: size.w / 2 - n.x * scale, y: (size.h - 42) / 2 - n.y * scale });
                }}
                onBlur={() => point('')}
                onClick={(e) => {
                  if (here && e.detail === 1 && n.id !== active.id) hold({ anchor: here, target: n.id });
                  select(true);
                  book.select(n.id);
                }}
                onDoubleClick={() => book.open(n.id)}
                onKeyDown={(e) => {
                  book.actions.context(n.id).onKeyDown?.(e);
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    book.open(n.id);
                  }
                }}
              >
                <span className="bn-art">
                  {thumb ? <img src={thumb} alt="" draggable={false} /> : <FileText />}
                </span>
                <strong>{book.title(doc)}</strong>
                <small>
                  {doc.sections.length} {ui(doc.sections.length === 1 ? 'section' : 'sections')} · {count}{' '}
                  {ui(count === 1 ? 'link' : 'links')}
                </small>
              </button>
            );
          })}
        </div>
        {empty && (
          <div className="bn-map-empty">
            <span>{ui('No matching documents')}</span>
            {filter.matches.size && view.local ? (
              <button onClick={() => view.scope(false)}>{ui('Show project map')}</button>
            ) : (
              <button onClick={filter.clear}>{ui('Clear filters')}</button>
            )}
          </div>
        )}
        <div className="bn-dock" role="group" aria-label={ui('Map controls')}>
          <button aria-label={ui('Zoom out')} onClick={() => zoom(scale / 1.25)}>
            <Minus />
          </button>
          <button
            className="bn-scale"
            aria-label={ui('Actual size')}
            title={ui('Actual size')}
            onClick={() => zoom(1)}
          >
            {Math.round(scale * 100)}%
          </button>
          <button aria-label={ui('Zoom in')} onClick={() => zoom(scale * 1.25)}>
            <Plus />
          </button>
          <button title={ui('Fit view')} onClick={() => adjust(undefined)}>
            <Maximize />
            {ui('Fit')}
          </button>
          <span className="bn-key">
            <i />
            {ui('Hierarchy')}
          </span>
          <button
            className="bn-cross"
            aria-pressed={showLinks}
            aria-label={ui('Show cross-links')}
            title={ui('Show cross-links')}
            onClick={() => links(!showLinks)}
          >
            <i />
            {ui('Links')}
          </button>
        </div>
      </div>
    </section>
  );
}
