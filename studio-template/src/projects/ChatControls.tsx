import { usePopoverMenu } from './usePopoverMenu';
import { Check, ClipboardList, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import { useText } from '../language';

export type Mode = 'Ask' | 'Plan' | 'Auto';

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
    menu = usePopoverMenu(273, 'left');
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
