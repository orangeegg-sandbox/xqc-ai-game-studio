import { useState, useEffect, useRef, useId, type KeyboardEvent } from 'react';

// Native popovers dismiss on Esc and outside clicks and stay clear of the
// independently scrolling surfaces in Studio.
export function usePopoverMenu(width: number, side: 'left' | 'right' = 'right', maxHeight = 495) {
  const id = useId(),
    anchor = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [open, toggle] = useState(false);
  const pointer = useRef<DOMRect | null>(null);
  function position() {
    if (!anchor.current || !panel.current) return;
    const window = anchor.current.ownerDocument.defaultView!;
    const box = pointer.current ?? anchor.current.getBoundingClientRect();
    const area = anchor.current.closest('.chat-input')?.getBoundingClientRect() ?? box;
    const w = Math.min(window.innerWidth - 16, width);
    const above =
      box.top > (pointer.current ? window.innerHeight / 2 : Math.min(245, window.innerHeight / 2));
    const left = pointer.current || side === 'left' ? area.left : area.right - w;
    const offset = above ? box.top : window.innerHeight - box.bottom;
    Object.assign(panel.current.style, {
      width: w + 'px',
      left: Math.max(8, Math.min(left, window.innerWidth - w - 8)) + 'px',
      bottom: above ? window.innerHeight - box.top + 7 + 'px' : 'auto',
      top: above ? 'auto' : box.bottom + 7 + 'px',
      maxHeight: Math.min(maxHeight, offset - 16) + 'px',
    });
  }
  // Document rows share one menu across the full editor, dock and map.
  function showFor(button: HTMLButtonElement, point?: { x: number; y: number }) {
    anchor.current = button;
    pointer.current = point ? new DOMRect(point.x, point.y) : null;
    position();
    panel.current?.showPopover();
    // A context menu can receive an arrow key before the queued toggle event.
    panel.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
      ?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const observer = new ResizeObserver(position);
    if (anchor.current) {
      observer.observe(anchor.current);
      const input = anchor.current.closest('.chat-input');
      if (input) observer.observe(input);
    }
    const container = anchor.current?.closest('.sf-dialog-body');
    const host = panel.current?.ownerDocument.defaultView ?? window;
    container?.addEventListener('scroll', position);
    host.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      container?.removeEventListener('scroll', position);
      host.removeEventListener('resize', position);
    };
  }, [open]);
  const close = () => {
    panel.current?.hidePopover();
    anchor.current?.focus();
  };
  function key(e: KeyboardEvent<HTMLDivElement>) {
    e.stopPropagation();
    const choices = Array.from(
      panel.current?.querySelectorAll<HTMLButtonElement>('[data-option]:not(:disabled)') ?? [],
    );
    if (!choices.length) return;
    const document = e.currentTarget.ownerDocument;
    const active = choices.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') {
      e.preventDefault();
      choices[0].click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    if (document.activeElement?.tagName==='INPUT' && (e.key==='Home'||e.key==='End'))return;
    e.preventDefault();
    const index =
      e.key==='Home' ? 0 : e.key==='End' ? choices.length-1 :
      e.key === 'ArrowUp' ? (active < 1 ? choices.length - 1 : active - 1) : (active + 1) % choices.length;
    choices[index].focus();
  }
  return {
    open,
    close,
    showFor,
    trigger: { ref: anchor, popoverTarget: id, 'aria-expanded': open, onClick: () => { pointer.current=null;position(); } },
    panel: {
      id,
      ref: panel,
      popover: 'auto' as const,
      onKeyDown: key,
      onToggle: () => {
        const el = panel.current,
          active = !!el?.matches(':popover-open');
        toggle(active);
        if (active && el) {
          position();
          if (el.contains(el.ownerDocument.activeElement)) return;
          (
            el.querySelector<HTMLInputElement>('input') ??
            el.querySelector<HTMLButtonElement>('[data-option][aria-pressed=true]') ??
            el.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
          )?.focus({ preventScroll: true });
        }
      },
    },
  };
}
