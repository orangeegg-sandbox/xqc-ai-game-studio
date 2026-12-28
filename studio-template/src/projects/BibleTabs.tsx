import { useLayoutEffect, useRef, type DragEvent, type KeyboardEvent } from 'react';
import { FileText, Plus, X } from 'lucide-react';
import { useText } from '../language';
import type { BibleDoc } from '../tabs/GameBibleTab';
import type { BiblePanes } from './BiblePanes';
import type { useBibleDocuments } from './BibleDocuments';
import type { Edge, Pane, TabDrag } from './paneLayout';

const tabType = 'application/x-studio-editor-tab';

function edgeAt(box: DOMRect, x: number, y: number): Edge | undefined {
  const width = Math.min(110, box.width * 0.23);
  const height = Math.min(90, box.height * 0.23);
  const dx = Math.min(x - box.left, box.right - x) / width;
  const dy = Math.min(y - box.top, box.bottom - y) / height;
  if (dx >= 1 && dy >= 1) return;
  if (dx < dy) return x < box.left + box.width / 2 ? 'left' : 'right';
  return y < box.top + box.height / 2 ? 'up' : 'down';
}

// Only a drag started inside this Bible can open or move tabs. Handle it
// before a rich editor accepts the drop, leaving text, files, references
// and tree-to-tree moves to their own handlers.
export function useTabDrag(
  enabled: boolean,
  canSplit: boolean,
  place: (source: TabDrag, pane: number, edge?: Edge, gap?: number, copy?: boolean) => void,
) {
  const ui = useText();
  const drag = useRef<{ source: TabDrag; token: string } | null>(null);
  const marker = useRef<HTMLElement | null>(null);
  function clearMarker() {
    if (marker.current) {
      delete marker.current.dataset.tabDrop;
      delete marker.current.dataset.dropHint;
      marker.current = null;
    }
  }
  function end() {
    drag.current = null;
    clearMarker();
  }
  function start(e: DragEvent<HTMLDivElement>) {
    end();
    const el = (e.target as Element).closest<HTMLElement>('[data-bible-tab],.bn-row[data-reference-id]');
    if (!el || !el.draggable) return;
    const doc = el.dataset.bibleTab ?? el.dataset.referenceId;
    if (!doc) return;
    const group = el.closest<HTMLElement>('[data-bible-pane]');
    const from = group ? Number(group.dataset.biblePane) : undefined;
    const token = crypto.randomUUID();
    drag.current = { source: { doc, from }, token };
    e.dataTransfer.setData(tabType, token);
    if (group) e.dataTransfer.effectAllowed = 'copyMove';
  }
  function track(e: DragEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || !e.dataTransfer.types.includes(tabType)) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.target as Element;
    const pane = el.closest<HTMLElement>('[data-bible-pane]');
    if (!pane) return clearMarker();
    const id = Number(pane.dataset.biblePane);
    const title = el.closest('.bp-title');
    const copy = current.source.from !== undefined && (e.ctrlKey || e.metaKey);
    const body = pane.querySelector<HTMLElement>('.bp-body')!;
    const edge = !title && canSplit ? edgeAt(body.getBoundingClientRect(), e.clientX, e.clientY) : undefined;
    let gap: number | undefined;
    let mark = body;
    let position: string = edge ?? 'center';
    if (title) {
      const strip = title.querySelector<HTMLElement>('.bp-tabs')!;
      const tabs = Array.from(strip.querySelectorAll<HTMLElement>('[data-bible-tab]'));
      const index = tabs.findIndex((t) => {
        const box = t.getBoundingClientRect();
        return e.clientX < box.left + box.width / 2;
      });
      gap = index === -1 ? tabs.length : index;
      mark = tabs[gap] ?? tabs.at(-1) ?? strip;
      position = gap === tabs.length ? 'after' : 'before';
      if (e.type === 'dragover' && strip.scrollWidth > strip.clientWidth) {
        const bounds = strip.getBoundingClientRect();
        if (e.clientX < bounds.left + 20) strip.scrollLeft -= 16;
        if (e.clientX > bounds.right - 20) strip.scrollLeft += 16;
      }
    }
    e.dataTransfer.dropEffect = current.source.from === undefined ? 'link' : copy ? 'copy' : 'move';
    if (e.type === 'drop') {
      end();
      if (e.dataTransfer.getData(tabType) === current.token) place(current.source, id, edge, gap, copy);
      return;
    }
    // Updating the indicator should never rerender the open editors.
    if (mark === marker.current && mark.dataset.tabDrop === position) return;
    clearMarker();
    marker.current = mark;
    mark.dataset.tabDrop = position;
    if (!title) {
      const splits = {
        left: 'Split left',
        right: 'Split right',
        up: 'Split up',
        down: 'Split down',
      } as const;
      mark.dataset.dropHint = ui(
        edge ? splits[edge] : current.source.from === undefined || copy ? 'Open in new tab' : 'Move tab here',
      );
    }
  }
  return {
    workspace: enabled ? { onDragStartCapture: start, onDragEndCapture: end } : {},
    grid: {
      onDragOverCapture: track,
      onDropCapture: track,
      onDragLeaveCapture: (e: DragEvent<HTMLDivElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) clearMarker();
      },
    },
  };
}

export function BibleTabs({
  pane,
  panes,
  docs,
  title,
  actions,
}: {
  pane: Pane;
  panes: BiblePanes;
  docs: BibleDoc[];
  title: (doc: BibleDoc) => string;
  actions: ReturnType<typeof useBibleDocuments>;
}) {
  const ui = useText();
  const strip = useRef<HTMLDivElement>(null);
  const focusAfter = useRef(false);
  const byId = new Map(docs.map((d) => [d.id, d]));
  const open = new Set(pane.tabs.map((t) => t.doc));
  const other = docs.filter((d) => !open.has(d.id));
  const closable = pane.tabs.length > 1 || panes.multiple;
  const selected = pane.tabs.findIndex((t) => t.doc === pane.doc);
  useLayoutEffect(() => {
    const root = strip.current!;
    const reveal = () => {
      const active = root.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!active) return;
      const rect = active.parentElement!.getBoundingClientRect(),
        box = root.getBoundingClientRect();
      if (rect.left < box.left) root.scrollLeft += rect.left - box.left;
      else if (rect.right > box.right) root.scrollLeft += rect.right - box.right;
      if (focusAfter.current) active.focus({ preventScroll: true });
      focusAfter.current = false;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(root);
    return () => observer.disconnect();
  }, [pane.doc, selected, pane.tabs.length, byId.get(pane.doc)?.title]);
  function close(doc: string, focus: boolean) {
    focusAfter.current = focus;
    panes.dismissTab(pane.id, doc);
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const doc = pane.tabs[index].doc;
    actions.context(doc).onKeyDown?.(e);
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    const delta = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    const count = pane.tabs.length;
    if (e.key === 'Delete' && closable) {
      e.preventDefault();
      close(doc, true);
    } else if (delta || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      if (e.altKey && delta) {
        panes.reorder(pane.id, doc, delta < 0 ? Math.max(0, index - 1) : index + 2);
      } else {
        const next = delta ? (index + delta + count) % count : e.key === 'Home' ? 0 : count - 1;
        if (next !== index) {
          focusAfter.current = true;
          panes.openTab(pane.id, pane.tabs[next].doc);
        }
      }
    }
  }
  return (
    <div className="bp-tab-bar">
      <div
        className="bp-tabs"
        role="tablist"
        aria-label={ui('Document tabs')}
        ref={strip}
        onWheel={(e) => {
          if (e.deltaY && !e.deltaX && !e.ctrlKey) e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {pane.tabs.map(({ doc }, index) => {
          const page = byId.get(doc);
          if (!page) return null;
          const name = title(page);
          const active = doc === pane.doc;
          return (
            <div
              className="bp-tab"
              data-bible-tab={doc}
              data-selected={active}
              key={doc}
              draggable
              onAuxClick={(e) => {
                if (e.button === 1 && closable) {
                  e.preventDefault();
                  close(doc, false);
                }
              }}
            >
              <button
                type="button"
                role="tab"
                title={name}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                id={'bp-tab-' + pane.id + '-' + doc}
                aria-controls={active ? 'bp-content-' + pane.id : undefined}
                {...actions.context(doc)}
                onKeyDown={(e) => keys(e, index)}
                onClick={() => panes.openTab(pane.id, doc)}
              >
                <FileText />
                <span>{name}</span>
              </button>
              {pane.tabs.length > 1 && (
                <button
                  type="button"
                  data-close-tab=""
                  title={ui('Close tab')}
                  aria-label={ui('Close tab') + ' · ' + name}
                  tabIndex={active ? 0 : -1}
                  onClick={() => close(doc, active)}
                >
                  <X />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <label className="bp-add-tab" title={ui('Open in new tab')}>
        <Plus />
        <select
          aria-label={ui('Document in pane')}
          aria-description={ui('Open in new tab')}
          value={pane.doc}
          onChange={(e) => {
            if (e.target.value) panes.openTab(pane.id, e.target.value);
            else {
              panes.activate(pane.id);
              actions.newTab();
            }
          }}
        >
          <option value="">{ui('New document')}…</option>
          <optgroup label={ui('Open tabs')}>
            {pane.tabs.map(({ doc }) => {
              const d = byId.get(doc);
              return (
                d && (
                  <option key={doc} value={doc}>
                    {title(d)}
                  </option>
                )
              );
            })}
          </optgroup>
          {!!other.length && (
            <optgroup label={ui('Other documents')}>
              {other.map((d) => (
                <option key={d.id} value={d.id}>
                  {title(d)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
    </div>
  );
}
