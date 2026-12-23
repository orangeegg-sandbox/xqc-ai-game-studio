import { lazy, memo, Suspense, useRef, type MouseEvent } from 'react';
import { markdownTokens, renderMarkdown } from './Markdown';
import './canvas-text.css';

const RichEditor = lazy(() => import('./RichEditor'));

export const CanvasText = memo(function CanvasText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  return (
    <div className={'cx-prose ' + className} data-card-markdown="" dir="auto">
      {renderMarkdown(markdownTokens(text))}
    </div>
  );
});

export function CanvasWriter({
  text,
  label,
  placeholder,
  active,
  select,
  update,
  blur,
  send,
  autoFocus,
}: {
  text: string;
  label: string;
  placeholder: string;
  active: boolean;
  select: () => void;
  update: (text: string) => void;
  blur?: () => void;
  send?: () => void;
  autoFocus?: boolean;
}) {
  // The full editor only lives on the selected card. The rest of a large
  // board can be read and panned without creating hundreds of editor views.
  const point = useRef<{ x: number; y: number } | undefined>(undefined);
  const display = text.trim() ? <CanvasText text={text} /> : <span className="cx-prompt">{placeholder}</span>;
  function pick(e: MouseEvent<HTMLDivElement>) {
    if (e.shiftKey && !active) return;
    e.stopPropagation();
    if (active || (e.target as HTMLElement).closest('button,a')) return;
    // The static preview is replaced on this same event. Native mousedown
    // focus on the outgoing node would immediately blur the new editor.
    e.preventDefault();
    point.current = { x: e.clientX, y: e.clientY };
    select();
  }
  return (
    <div
      className="cx-writer"
      onMouseDown={pick}
      onClick={(e) => {
        if (!e.shiftKey) e.stopPropagation();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {active ? (
        <Suspense fallback={display}>
          <div className="cx-prose">
            <RichEditor
              value={text}
              label={label}
              placeholder={placeholder}
              limit={8192}
              change={update}
              point={point.current}
              autoFocus={autoFocus}
              enter={send}
              blur={() => {
                point.current = undefined;
                blur?.();
              }}
            />
          </div>
        </Suspense>
      ) : (
        <div
          tabIndex={0}
          aria-label={label}
          role="button"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              const b = e.currentTarget.getBoundingClientRect();
              point.current = { x: b.left + 4, y: b.top + 5 };
              select();
            }
          }}
        >
          {display}
        </div>
      )}
    </div>
  );
}
