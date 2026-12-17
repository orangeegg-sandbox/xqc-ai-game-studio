import React, { useRef } from 'react';

interface ResizeHandleProps {
  /** 'right' means dragging right increases width (for left sidebars); 'left' means dragging left increases width (for right panels/drawers). */
  side: 'left' | 'right';
  width: number;
  minWidth: number;
  maxWidth: number;
  onResize: (nextWidth: number) => void;
  darkMode?: boolean;
  ariaLabel?: string;
}

export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  side,
  width,
  minWidth,
  maxWidth,
  onResize,
  darkMode = false,
  ariaLabel = 'Resize panel',
}) => {
  const startXRef = useRef(0);
  const startWRef = useRef(width);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startXRef.current = e.clientX;
    startWRef.current = width;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startXRef.current;
      const delta = side === 'right' ? dx : -dx;
      const next = Math.max(minWidth, Math.min(maxWidth, Math.round(startWRef.current + delta)));
      onResize(next);
    };

    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      aria-valuenow={width}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      onMouseDown={handleMouseDown}
      title="Drag to resize panel"
      className={`w-1.5 shrink-0 cursor-col-resize relative group transition-colors select-none ${
        darkMode ? 'hover:bg-indigo-500/40' : 'hover:bg-indigo-400/35'
      }`}
    >
      <div
        className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] rounded-full transition-opacity opacity-0 group-hover:opacity-100 ${
          darkMode ? 'bg-indigo-400' : 'bg-indigo-500'
        }`}
      />
    </div>
  );
};
