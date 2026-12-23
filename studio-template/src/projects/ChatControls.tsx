import { useState, useEffect, useRef, useId, type KeyboardEvent } from 'react';
import { Check, ClipboardList, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import { useText } from '../language';

export type Mode = 'Ask' | 'Plan' | 'Auto';

// Native popovers dismiss on Esc and outside clicks and stay clear of the
// independently scrolling timeline and composer.
export function useChatMenu(width: number, side: 'left' | 'right' = 'right') {
  const id = useId(),
    anchor = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [open, toggle] = useState(false);
  function position() {
    if (!anchor.current || !panel.current) return;
    const box = anchor.current.getBoundingClientRect();
    const area = anchor.current.closest('.chat-input')?.getBoundingClientRect() ?? box;
    const w = Math.min(window.innerWidth - 16, width);
    const above = box.top > Math.min(245, window.innerHeight / 2);
    const offset = above ? box.top : window.innerHeight - box.bottom;
    Object.assign(panel.current.style, {
      width: w + 'px',
      left:
        Math.max(8, Math.min(side === 'left' ? area.left : area.right - w, window.innerWidth - w - 8)) + 'px',
      bottom: above ? window.innerHeight - box.top + 7 + 'px' : 'auto',
      top: above ? 'auto' : box.bottom + 7 + 'px',
      maxHeight: Math.min(495, offset - 16) + 'px',
    });
  }
  useEffect(() => {
    if (!open) return;
    const observer = new ResizeObserver(position);
    if (anchor.current) {
      observer.observe(anchor.current);
      const input = anchor.current.closest('.chat-input');
      if (input) observer.observe(input);
    }
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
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
    const active = choices.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') {
      e.preventDefault();
      choices[0].click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const index =
      e.key === 'ArrowUp' ? (active < 1 ? choices.length - 1 : active - 1) : (active + 1) % choices.length;
    choices[index].focus();
  }
  return {
    open,
    close,
    trigger: { ref: anchor, popoverTarget: id, 'aria-expanded': open, onClick: position },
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
          (
            el.querySelector<HTMLInputElement>('input') ??
            el.querySelector<HTMLButtonElement>('[data-option][aria-pressed=true]')
          )?.focus({ preventScroll: true });
        }
      },
    },
  };
}
export function ModePicker({
  mode,
  select,
  disabled,
  local,
}: {
  mode: Mode;
  select: (value: Mode) => void;
  disabled: boolean;
  local: boolean;
}) {
  const ui = useText(),
    menu = useChatMenu(273, 'left');
  const choices = [
    { key: 'Ask', icon: MessageCircle, caption: ui('Read only. Discuss without making changes.') },
    { key: 'Plan', icon: ClipboardList, caption: ui('Review proposed changes before applying.') },
    { key: 'Auto', icon: Zap, caption: ui('Apply supported changes after checks. Confirm removals.') },
  ] as const;
  return (
    <>
      <button
        type="button"
        className="ct-mode"
        disabled={disabled}
        aria-label={ui('Approval mode')}
        {...menu.trigger}
        title={ui('Approval mode') + ' · ' + mode}
      >
        <ShieldCheck />
        <span>{mode}</span>
      </button>
      <div {...menu.panel} role="group" aria-label={ui('Approval mode')} className="pc-picker ct-modes">
        {choices
          .filter((item) => !local || item.key !== 'Ask')
          .map(({ key, icon: Icon, caption }) => (
            <button
              key={key}
              type="button"
              data-option=""
              aria-label={key}
              aria-pressed={mode === key}
              onClick={() => {
                select(key);
                menu.close();
              }}
            >
              <Icon />
              <span>
                <b>{key}</b>
                <small>{caption}</small>
              </span>
              {mode === key && <Check />}
            </button>
          ))}
      </div>
    </>
  );
}
