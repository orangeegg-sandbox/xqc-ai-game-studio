import { useText } from '../language';
import React, { useEffect, useRef, useState } from 'react';

// Measure the available workspace, which can shrink without a window
// resize when the user docks a document, the review queue, or Studio chat.
export function usePanelWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, measure] = useState(window.innerWidth);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// Widths are preferences. Constrain the rendered panel and the divider to
// the same available space, leaving the preference intact across resizes.
export const dividerWidth = 7;
export function panelRange(preferred: number, minimum: number, available: number) {
  const maxWidth = Math.max(0, Math.floor(available));
  const minWidth = Math.min(minimum, maxWidth);
  const width = Math.max(minWidth, Math.min(maxWidth, Math.round(preferred)));
  return { width, minWidth, maxWidth };
}

// Each divider can use the remaining space beside the other panel. On a
// smaller screen keep both minimums before restoring the preferred sizes.
type Panel = { width: number; min: number };
export function sidePanels(space: number, centerMin: number, left?: Panel, right?: Panel) {
  const inner = Math.floor(space) - (left ? dividerWidth : 0) - (right ? dividerWidth : 0);
  const room = Math.max(0, inner - centerMin);
  const end = panelRange(right?.width ?? 0, right?.min ?? 0, room - (left?.min ?? 0));
  const start = panelRange(left?.width ?? 0, left?.min ?? 0, room - end.width);
  return {
    left: start,
    right: { ...end, maxWidth: room - start.width },
    center: inner - start.width - end.width,
  };
}

interface HorizontalResizeHandleProps {
  orientation?: 'horizontal';
  /** 'right' means dragging right increases width (for left sidebars); 'left' means dragging left increases width (for right panels/drawers). */
  side: 'left' | 'right';
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  onReset?: () => void;
  darkMode?: boolean;
  ariaLabel?: string;
}

interface VerticalResizeHandleProps {
  orientation: 'vertical';
  /** 'bottom' means dragging down increases top panel size; 'top' means dragging up increases bottom panel size. */
  edge: 'top' | 'bottom';
  height: number;
  minHeight: number;
  maxHeight: number;
  /** Optional multiplier converting screen px delta into value units (e.g. `() => 100 / containerHeight` for percentages). */
  scalePxToValue?: () => number;
  onResize: (nextHeight: number) => void;
  darkMode?: boolean;
  ariaLabel?: string;
}

export type ResizeHandleProps = HorizontalResizeHandleProps | VerticalResizeHandleProps;

export const ResizeHandle: React.FC<ResizeHandleProps> = (props) => {
  const ui = useText();
  const { darkMode = false, ariaLabel = 'Resize panel' } = props;
  const startCoordRef = useRef(0);
  const startValueRef = useRef(0);
  const activeCleanupRef = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    return () => {
      activeCleanupRef.current?.();
    };
  }, []);

  if (props.orientation === 'vertical') {
    const { edge, height, minHeight, maxHeight, scalePxToValue, onResize } = props;

    const handleMouseDown = (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      activeCleanupRef.current?.();
      startCoordRef.current = e.clientY;
      startValueRef.current = height;
      const factor = scalePxToValue ? scalePxToValue() : 1;
      setDragging(true);
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: MouseEvent) => {
        const dy = ev.clientY - startCoordRef.current;
        const delta = (edge === 'bottom' ? dy : -dy) * factor;
        const next = Math.max(minHeight, Math.min(maxHeight, startValueRef.current + delta));
        onResize(scalePxToValue ? Number(next.toFixed(1)) : Math.round(next));
      };

      const onUp = () => {
        setDragging(false);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        activeCleanupRef.current = null;
      };

      activeCleanupRef.current = onUp;
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      const step = scalePxToValue ? 3 : 16;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const delta = (edge === 'bottom' ? dir : -dir) * step;
        const next = Math.max(minHeight, Math.min(maxHeight, height + delta));
        onResize(scalePxToValue ? Number(next.toFixed(1)) : Math.round(next));
      }
    };

    return (
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="horizontal"
        aria-label={ariaLabel}
        aria-valuenow={Math.round(height)}
        aria-valuemin={minHeight}
        aria-valuemax={maxHeight}
        onMouseDown={handleMouseDown}
        onKeyDown={handleKeyDown}
        title={ui('Drag up or down to resize panels')}
        className={`h-[8px] w-full shrink-0 cursor-row-resize relative group flex items-center justify-center transition-colors select-none z-20 ${
          dragging
            ? darkMode
              ? 'bg-indigo-500/35'
              : 'bg-indigo-400/25'
            : darkMode
              ? 'hover:bg-indigo-500/25'
              : 'hover:bg-indigo-400/20'
        }`}
      >
        <div
          className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-px transition-colors ${
            dragging
              ? darkMode
                ? 'bg-indigo-400'
                : 'bg-indigo-500'
              : darkMode
                ? 'bg-slate-800 group-hover:bg-indigo-400/80'
                : 'bg-[#e5e7eb] group-hover:bg-indigo-400/80'
          }`}
        />
        <div
          className={`relative h-[3px] w-12 rounded-full transition-all ${
            dragging
              ? darkMode
                ? 'bg-indigo-300 w-16 opacity-100'
                : 'bg-indigo-500 w-16 opacity-100'
              : darkMode
                ? 'bg-slate-500/75 opacity-70 group-hover:opacity-100 group-hover:bg-indigo-300 group-hover:w-14'
                : 'bg-slate-400/75 opacity-65 group-hover:opacity-100 group-hover:bg-indigo-500 group-hover:w-14'
          }`}
        />
      </div>
    );
  }

  const { side, width, minWidth, maxWidth, onResize, onReset } = props;
  const direction = side === 'right' ? 1 : -1;
  const limit = (value: number) => Math.max(minWidth, Math.min(maxWidth, Math.round(value)));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const handle = e.currentTarget;
    const host = handle.ownerDocument.defaultView;
    if (!host) return;
    e.preventDefault();
    e.stopPropagation();
    activeCleanupRef.current?.();
    const { pointerId, clientX } = e;
    const style = handle.ownerDocument.body.style;
    const { cursor, userSelect } = style;
    handle.setPointerCapture(pointerId);
    style.cursor = 'col-resize';
    style.userSelect = 'none';
    setDragging(true);

    let next = width, applied = width, frame = 0;
    const apply = () => {
      frame = 0;
      if (next === applied) return;
      applied = next;
      onResize(next);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      next = limit(width + direction * (ev.clientX - clientX));
      if (!frame) frame = host.requestAnimationFrame(apply);
    };
    const finish = () => {
      host.cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      handle.removeEventListener('lostpointercapture', end);
      host.removeEventListener('blur', finish);
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      style.cursor = cursor;
      style.userSelect = userSelect;
      activeCleanupRef.current = null;
      setDragging(false);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      finish();
      apply();
    };
    activeCleanupRef.current = finish;
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('lostpointercapture', end);
    host.addEventListener('blur', finish);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const step = (e.shiftKey ? 1 : 16) * direction;
    let next: number;
    switch (e.key) {
      case 'ArrowLeft': next = width - step; break;
      case 'ArrowRight': next = width + step; break;
      case 'Home': next = minWidth; break;
      case 'End': next = maxWidth; break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
    onResize(limit(next));
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuenow={Math.round(width)}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      onKeyDown={handleKeyDown}
      style={{ width: dividerWidth, touchAction: 'none' }}
      title={ui(onReset ? 'Drag to resize. Double-click to reset.' : 'Drag left or right to resize panel')}
      className={`shrink-0 cursor-col-resize relative group flex items-center justify-center transition-colors select-none z-20 ${
        dragging
          ? darkMode
            ? 'bg-indigo-500/35'
            : 'bg-indigo-400/25'
          : darkMode
            ? 'hover:bg-indigo-500/25'
            : 'hover:bg-indigo-400/20'
      }`}
    >
      <div
        className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${
          dragging
            ? darkMode
              ? 'bg-indigo-400'
              : 'bg-indigo-500'
            : darkMode
              ? 'bg-slate-800 group-hover:bg-indigo-400/80'
              : 'bg-[#e5e7eb] group-hover:bg-indigo-400/80'
        }`}
      />
      <div
        className={`relative w-[3px] h-10 rounded-full transition-all ${
          dragging
            ? darkMode
              ? 'bg-indigo-300 h-14 opacity-100'
              : 'bg-indigo-500 h-14 opacity-100'
            : darkMode
              ? 'bg-slate-500/75 opacity-65 group-hover:opacity-100 group-hover:bg-indigo-300 group-hover:h-12'
              : 'bg-slate-400/75 opacity-60 group-hover:opacity-100 group-hover:bg-indigo-500 group-hover:h-12'
        }`}
      />
    </div>
  );
};
