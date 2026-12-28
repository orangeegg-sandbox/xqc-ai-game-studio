import { useLayoutEffect, useState, type MouseEvent, type KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { usePopoverMenu } from './usePopoverMenu';

type Action = { label: string; run: () => void; icon?: LucideIcon; danger?: boolean; disabled?: boolean };
type Source = { id: string; button: HTMLButtonElement; point?: { x: number; y: number } };

// One menu per list. Resolve its target against the current design so a
// collaborator removing a row also removes that row's available actions.
export function useItemMenu<T extends { id: string }>(
  label: string,
  items: readonly T[],
  actions: (item: T) => Action[],
) {
  const menu = usePopoverMenu(224, 'left');
  const [source, set] = useState<Source>();
  const row = source && items.find((item) => item.id === source.id);
  useLayoutEffect(() => {
    if (!source) return;
    if (!row || !source.button.isConnected) {
      menu.panel.ref.current?.hidePopover();
      set(undefined);
      return;
    }
    menu.showFor(source.button, source.point);
  }, [source, !!row]);
  function trigger(id: string, key?: (event: KeyboardEvent<HTMLButtonElement>) => void) {
    return {
      'aria-keyshortcuts': 'Shift+F10',
      'aria-haspopup': 'menu' as const,
      'aria-controls': menu.panel.id,
      'aria-expanded': menu.open && source?.id === id,
      onContextMenu(e: MouseEvent<HTMLButtonElement>) {
        e.preventDefault();
        e.stopPropagation();
        set({ id, button: e.currentTarget, point: { x: e.clientX, y: e.clientY } });
      },
      onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
        if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return key?.(e);
        e.preventDefault();
        e.stopPropagation();
        set({ id, button: e.currentTarget });
      },
    };
  }
  return {
    trigger,
    panel: (
      <div className="workbench sp-menu" role="menu" aria-label={label} {...menu.panel}>
        {row &&
          actions(row).map(({ label, run, icon: Icon, disabled, danger }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              data-option=""
              disabled={disabled}
              className={danger ? 'danger' : ''}
              onClick={() => {
                menu.close();
                run();
              }}
            >
              {Icon && <Icon />}
              {label}
            </button>
          ))}
      </div>
    ),
  };
}
