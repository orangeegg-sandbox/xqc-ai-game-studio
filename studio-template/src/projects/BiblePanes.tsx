import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Columns2, Rows2, Maximize2, Minimize2, X, ChevronDown, FileText } from 'lucide-react';
import { ResizeHandle } from '../components/ResizeHandle';
import { useText } from '../language';
import type { BibleDoc } from '../tabs/GameBibleTab';
import {
  closePane,
  leaves,
  page,
  paneGeometry,
  paneLimit,
  replaceGroup,
  resizePane,
  restoreLayout,
  serializeLayout,
  splitPane,
  type Direction,
  type Layout,
  type Pane,
} from './paneLayout';
import './bible-panes.css';

export function useBiblePanes(project: string | undefined, docs: BibleDoc[], target?: { id: string }) {
  const storage = project && 'studio:bible-panes:' + project;
  const [layout, set] = useState<Layout>(() => {
    if (storage) {
      try {
        const saved = restoreLayout(localStorage.getItem(storage) ?? '', new Set(docs.map((d) => d.id)));
        if (saved) return saved;
      } catch {
        /* Browser preferences are optional. */
      }
    }
    // Mount the requested document directly. Creating every Overview
    // editor only to destroy it again was expensive on each tab change.
    const key = target?.id.replace(/^sb-/, 'sec-');
    const initial = key && docs.find((d) => d.id === key || d.sections.some((s) => s.id === key));
    const root = page(0, initial ? initial.id : docs[0].id, project ? 'edit' : 'preview');
    if (initial && initial !== docs[0]) root.history.push(docs[0].id);
    return { root, active: 0 };
  });
  const [maximized, maximize] = useState(false);
  const panes = leaves(layout.root);
  const current = panes.find((p) => p.id === layout.active)!;
  const multiple = panes.length > 1;
  const canSplit = !!storage && panes.length < paneLimit;
  const serialized = multiple ? serializeLayout(layout) : '';
  useEffect(() => {
    if (!storage) return;
    try {
      if (serialized) localStorage.setItem(storage, serialized);
      else localStorage.removeItem(storage);
    } catch {
      /* The layout still works in memory. */
    }
  }, [storage, serialized]);

  const update = useCallback((id: number, action: (pane: Pane) => Partial<Pane>) => {
    set((old) => {
      const pane = leaves(old.root).find((p) => p.id === id);
      if (!pane) return old;
      const changes = action(pane);
      if (Object.entries(changes).every(([key, value]) => pane[key as keyof Pane] === value)) return old;
      return { ...old, root: replaceGroup(old.root, pane, { ...pane, ...changes })! };
    });
  }, []);
  function activate(id: number) {
    set((old) => (old.active === id ? old : { ...old, active: id }));
  }
  function split(id: number, axis: Direction, doc?: string) {
    if (!canSplit) return;
    maximize(false);
    set((old) => splitPane(old, id, axis, doc));
  }
  function close(id: number) {
    maximize(false);
    set((old) => closePane(old, id));
  }
  function resize(path: string, ratio: number) {
    set((old) => resizePane(old, path, ratio));
  }
  function visit(id: number, doc: string, changes: Partial<Pane> = {}) {
    update(id, (p) =>
      p.doc === doc
        ? changes
        : {
            doc,
            history: [...p.history.slice(-9), p.doc],
            section: '',
            jump: undefined,
            ...changes,
          },
    );
  }
  function jump(section: string, heading?: number) {
    update(current.id, () => ({ map: false, section, jump: { section, heading } }));
  }
  // Opening a Canvas link or a search hit targets just one editor. Switching
  // focus between panes must never replay the last navigation request.
  useLayoutEffect(() => {
    if (!target?.id) return;
    const key = target.id.replace(/^sb-/, 'sec-');
    const doc = docs.find((d) => d.id === key || d.sections.some((s) => s.id === key));
    if (!doc) return;
    const destination = current.doc === doc.id ? current : (panes.find((p) => p.doc === doc.id) ?? current);
    activate(destination.id);
    visit(
      destination.id,
      doc.id,
      key === doc.id ? { map: false } : { map: false, section: key, jump: { section: key } },
    );
  }, [target]);

  // Deletion and undo can remove a page from several panes at once.
  useLayoutEffect(() => {
    for (const pane of panes) {
      if (!docs.some((d) => d.id === pane.doc))
        update(pane.id, () => ({ doc: docs[0].id, section: '', jump: undefined, map: false }));
    }
  }, [docs]);
  return {
    layout,
    current,
    multiple,
    canSplit,
    activate,
    update,
    visit,
    jump,
    close,
    split,
    resize,
    maximized,
    maximize,
  };
}

export type BiblePanes = ReturnType<typeof useBiblePanes>;
export function SplitButtons({ panes, id }: { panes: BiblePanes; id: number }) {
  const ui = useText();
  return (
    <div className="bp-split">
      {(['right', 'down'] as const).map((axis) => {
        const text = ui(axis === 'right' ? 'Split right' : 'Split down');
        const Icon = axis === 'right' ? Columns2 : Rows2;
        const shortcut = axis === 'right' ? 'Ctrl+\\' : 'Ctrl+Shift+\\';
        return (
          <button
            key={axis}
            type="button"
            title={panes.canSplit ? text + ' · ' + shortcut : ui('Close a pane to split again.')}
            aria-label={text}
            disabled={!panes.canSplit}
            onClick={() => panes.split(id, axis)}
          >
            <Icon />
          </button>
        );
      })}
    </div>
  );
}

export function PaneTitle({
  panes,
  pane,
  docs,
  title,
  children,
  tools,
}: {
  panes: BiblePanes;
  pane: Pane;
  docs: BibleDoc[];
  title: (doc: BibleDoc) => string;
  children?: ReactNode;
  tools: ReactNode;
}) {
  const ui = useText();
  const name = title(docs.find((d) => d.id === pane.doc) ?? docs[0]);
  const zoom = ui(panes.maximized ? 'Restore panes' : 'Maximize pane');
  return (
    <div className="bp-title">
      {children}
      <label title={name}>
        <FileText />
        <strong>{name}</strong>
        <ChevronDown />
        <select
          aria-label={ui('Document in pane')}
          value={pane.doc}
          onChange={(e) => panes.visit(pane.id, e.target.value, { map: false })}
        >
          {docs.map((d) => (
            <option key={d.id} value={d.id}>
              {title(d)}
            </option>
          ))}
        </select>
      </label>
      <div className="bp-tools">{tools}</div>
      <SplitButtons panes={panes} id={pane.id} />
      <button type="button" aria-label={zoom} title={zoom} onClick={() => panes.maximize(!panes.maximized)}>
        {panes.maximized ? <Minimize2 /> : <Maximize2 />}
      </button>
      <button
        type="button"
        data-close-pane=""
        aria-label={ui('Close pane')}
        title={ui('Close pane')}
        onClick={() => panes.close(pane.id)}
      >
        <X />
      </button>
    </div>
  );
}

export function PaneGrid({
  panes,
  darkMode,
  render,
}: {
  panes: BiblePanes;
  darkMode: boolean;
  render: (pane: Pane) => ReactNode;
}) {
  const ui = useText();
  const frame = useRef<HTMLDivElement>(null);
  const [size, measure] = useState({ width: 0, height: 0 });
  const { layout, multiple, activate, resize } = panes;
  const divided = multiple && !panes.maximized;
  useLayoutEffect(() => {
    // Only split panes need pixel geometry. A single pane fills the grid in CSS.
    if (!divided) return;
    const el = frame.current!;
    const read = () => {
      const width = el.clientWidth, height = el.clientHeight;
      measure(old => old.width === width && old.height === height ? old : { width, height });
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [divided]);
  const geometry = paneGeometry(layout.root, size);
  const previousCount = useRef(geometry.panes.length);
  useLayoutEffect(() => {
    if (geometry.panes.length !== previousCount.current) {
      previousCount.current = geometry.panes.length;
      frame.current
        ?.querySelector<HTMLElement>('[data-pane-active="true"] main')
        ?.focus({ preventScroll: true });
    }
  }, [geometry.panes.length]);
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el || !divided) return;
    if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight)
      el.querySelector('[data-pane-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [layout.active, divided, size]);
  return (
    <div className="bp-grid" data-many={multiple} ref={frame}>
      <div
        className="bp-stage"
        style={divided ? { width: geometry.width, height: geometry.height } : undefined}
      >
        {geometry.panes.map(({ pane, rect }, i) => {
          const active = pane.id === layout.active;
          return (
            <div
              key={pane.id}
              data-bible-pane={pane.id}
              data-pane-active={active}
              hidden={!divided && !active}
              style={divided ? rect : undefined}
              role={multiple ? 'group' : undefined}
              aria-label={multiple ? ui('Editor pane') + ' ' + (i + 1) : undefined}
              onPointerDownCapture={(e) => {
                if (!active && !(e.target as Element).closest('[data-close-pane]')) activate(pane.id);
              }}
              onFocusCapture={(e) => {
                if (!active && !e.target.closest('[data-close-pane]')) activate(pane.id);
              }}
            >
              {render(pane)}
            </div>
          );
        })}
        {divided &&
          geometry.bars.map(({ path, fork, rect, min, max, size, space }) => {
            const change = (n: number) => resize(path, n / space);
            const label = ui(fork.axis === 'right' ? 'Resize editor columns' : 'Resize editor rows');
            return (
              <div
                key={'divider' + path}
                className="bp-divider"
                style={rect}
                onDoubleClick={() => resize(path, 0.5)}
              >
                {fork.axis === 'right' ? (
                  <ResizeHandle
                    side="right"
                    width={size}
                    minWidth={min}
                    maxWidth={max}
                    onResize={change}
                    darkMode={darkMode}
                    ariaLabel={label}
                  />
                ) : (
                  <ResizeHandle
                    orientation="vertical"
                    edge="bottom"
                    height={size}
                    minHeight={min}
                    maxHeight={max}
                    onResize={change}
                    darkMode={darkMode}
                    ariaLabel={label}
                  />
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
