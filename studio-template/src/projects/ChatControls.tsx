import { usePopoverMenu } from './usePopoverMenu';
import {
  Check,
  ClipboardList,
  MessageCircle,
  ShieldCheck,
  Zap,
  Scan,
  BookOpen,
  PencilLine,
  CodeXml,
  ChevronDown,
  Focus,
} from 'lucide-react';
import { useText } from '../language';

export type Mode = 'Ask' | 'Plan' | 'Auto';
export type Access = 'smart' | 'selection' | 'read' | 'edit' | 'game';

export function ProjectAccess({
  access,
  mode,
  local,
  canCode,
  disabled,
  choose,
}: {
  access: Access;
  mode: Mode;
  local: boolean;
  canCode: boolean;
  disabled: boolean;
  choose: (value: Access) => void;
}) {
  const ui = useText(),
    menu = usePopoverMenu(310);
  const options = [
    {
      value: 'smart',
      icon: Scan,
      title: ui('Smart'),
      detail: ui('Use relevant context based on your request and mode.'),
    },
    {
      value: 'selection',
      icon: Focus,
      title: ui('Selection only'),
      detail: ui('Leave out the project index and cross-workspace tools.'),
    },
    {
      value: 'read',
      icon: BookOpen,
      title: ui('Read project'),
      detail: ui('Use shared project records without making changes.'),
    },
    {
      value: 'edit',
      icon: PencilLine,
      title: ui('Edit project'),
      detail:
        mode === 'Auto'
          ? ui('Apply supported changes after checks. Confirm removals.')
          : ui('Review edits to documents, boards, assets and other project records before applying.'),
    },
    {
      value: 'game',
      icon: CodeXml,
      title: ui('Edit game files'),
      detail: local
        ? ui('Choose a coding provider first.')
        : mode === 'Auto'
          ? ui('Allow Auto to write only the game files you approve.')
          : ui('Select game files and review a diff before applying.'),
    },
  ] as const;
  const current = options.find((o) => o.value === access)!;
  const Icon = current.icon;
  return (
    <>
      <button
        type="button"
        className="ct-access"
        data-access={access}
        aria-label={ui('Project access')}
        aria-description={current.title + ' · ' + current.detail}
        title={ui('Project access') + ' · ' + current.detail}
        disabled={disabled}
        {...menu.trigger}
      >
        <Icon />
        <span>{access === 'smart' ? ui('Project access') : current.title}</span>
        <ChevronDown />
      </button>
      <div
        {...menu.panel}
        role="group"
        aria-label={ui('Project access')}
        className="pc-picker ct-modes ct-access-options"
      >
        {options
          .filter((o) => (!local || o.value !== 'selection') && (o.value !== 'game' || canCode))
          .map(({ value, icon: Symbol, title, detail }) => (
            <button
              type="button"
              key={value}
              data-option=""
              aria-label={title}
              aria-pressed={value === access}
              disabled={disabled || (local && value === 'game')}
              onClick={() => {
                choose(value);
                menu.close();
              }}
            >
              <Symbol />
              <span>
                <b>{title}</b>
                <small>{detail}</small>
              </span>
              {access === value && <Check />}
            </button>
          ))}
        <small>
          {ui(
            'For this chat and provider. Human-only items stay private. Generation always needs a separate click.',
          )}
        </small>
      </div>
    </>
  );
}

export function ModePicker({
  mode,
  select,
  disabled,
  askEdit,
}: {
  mode: Mode;
  select: (value: Mode) => void;
  disabled: boolean;
  askEdit: boolean;
}) {
  const ui = useText(),
    menu = usePopoverMenu(273, 'left');
  const choices = [
    {
      key: 'Ask',
      icon: MessageCircle,
      caption: askEdit
        ? ui('Review proposed changes before applying.')
        : ui('Read only. Discuss without making changes.'),
    },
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
        {choices.map(({ key, icon: Icon, caption }) => (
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
