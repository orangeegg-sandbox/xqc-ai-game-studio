import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { useText } from '../language';

export function HelpChoice({
  label,
  hint,
  checked,
  change,
}: {
  label: string;
  hint: string;
  checked: boolean;
  change: (checked: boolean) => void;
}) {
  const ui = useText();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const [open, show] = useState(false);
  const pinned = useRef(false);
  function hide() {
    pinned.current = false;
    show(false);
  }
  useLayoutEffect(() => {
    if (!open) return;
    const element = tip.current!;
    // The dialog scrolls. The browser popover layer keeps the hint unclipped.
    element.showPopover();
    function place() {
      const box = button.current!.getBoundingClientRect();
      const { width, height } = element.getBoundingClientRect();
      element.style.left =
        Math.max(8, Math.min(innerWidth - width - 8, box.left + box.width / 2 - width / 2)) + 'px';
      element.style.top = (box.top > height + 12 ? box.top - height - 6 : box.bottom + 6) + 'px';
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (element.matches(':popover-open')) element.hidePopover();
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hide();
      }
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [open]);
  return (
    <div
      className="sf-line help-choice"
      onKeyDown={(e) => {
        if (e.key === '?') {
          e.preventDefault();
          button.current?.focus();
          show(true);
        }
      }}
    >
      <label className="sf-line">
        <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
        {label}
      </label>
      <span
        className="choice-tip"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') show(true);
        }}
        onPointerLeave={() => {
          if (!pinned.current && document.activeElement !== button.current) hide();
        }}
      >
        <button
          ref={button}
          type="button"
          aria-label={ui('About this option') + ' · ' + label}
          aria-expanded={open}
          aria-describedby={id}
          onBlur={hide}
          onFocus={() => show(true)}
          onClick={() => {
            if (pinned.current) hide();
            else {
              pinned.current = true;
              show(true);
            }
          }}
        >
          <CircleHelp />
        </button>
        <span id={id} ref={tip} role="tooltip" popover="manual">
          {hint}
        </span>
      </span>
    </div>
  );
}
