import { useState } from 'react';
import { ArrowLeft, CornerDownLeft, RotateCcw, Search, X } from 'lucide-react';
import { useText } from '../language';
import { Dialog } from './ui';
import {
  allowedChord,
  chord,
  defaults,
  keyboardTitle,
  shortcutNames,
  shortcuts,
  setShortcuts,
  useShortcuts,
  type Shortcut,
} from './shortcuts';
import './keyboard.css';

export default function KeyboardSettings({ close, back }: { close: () => void; back: () => void }) {
  const ui = useText();
  const current = useShortcuts();
  const [next, set] = useState(current);
  const [listening, record] = useState<Shortcut>();
  const [error, fail] = useState('');
  const [query, find] = useState('');
  const cancel = () => {
    record(undefined);
    fail('');
  };
  const setKey = (id: Shortcut, key: string) => {
    const other = key && shortcuts.find((k) => k !== id && key === next[k]);
    if (other) return fail(ui('Already assigned to') + ' ' + ui(shortcutNames[other]));
    set({ ...next, [id]: key });
    cancel();
  };
  const matches = shortcuts.filter((k) =>
    [shortcutNames[k], ui(shortcutNames[k]), next[k]]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <Dialog title={ui('Keyboard shortcuts')} close={listening ? cancel : close}>
      <div className="kb-root">
        <div className="sf-line">
          <button className="ic" aria-label={ui('Back')} onClick={back}>
            <ArrowLeft />
          </button>
          <label className="sf-search">
            <Search />
            <input
              type="search"
              aria-label={ui('Search shortcuts')}
              placeholder={ui('Search shortcuts')}
              value={query}
              onChange={(e) => {
                cancel();
                find(e.target.value);
              }}
            />
          </label>
          <button
            className="sf-btn"
            type="button"
            onClick={() => {
              cancel();
              set(defaults);
            }}
          >
            <RotateCcw />
            {ui('Reset all')}
          </button>
        </div>
        <small>
          {ui(
            'Choose an action and press a shortcut. Use Ctrl or Cmd with Alt or Shift and a letter. Esc cancels.',
          )}
        </small>
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <div className="kb-list">
          {!matches.length && <p>{ui('No matches')}</p>}
          {matches.map((k) => {
            const action = ui(shortcutNames[k]);
            const key = next[k];
            return (
              <div className="kb-row" key={k}>
                <span>{action}</span>
                <button
                  className="sf-btn kb-key"
                  aria-label={ui('Change shortcut') + ' · ' + action}
                  aria-pressed={listening === k}
                  type="button"
                  onClick={() => {
                    fail('');
                    record(listening === k ? undefined : k);
                  }}
                  onBlur={() => {
                    if (listening === k) cancel();
                  }}
                  onKeyDown={(e) => {
                    if (listening !== k || e.key === 'Tab') return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.key === 'Escape') return cancel();
                    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
                    if (!e.ctrlKey && !e.metaKey && (e.key === 'Backspace' || e.key === 'Delete'))
                      return setKey(k, '');
                    const candidate = chord(e.nativeEvent);
                    if (!allowedChord(candidate))
                      return fail(ui('Choose another combination. This one is reserved or unsupported.'));
                    setKey(k, candidate);
                  }}
                >
                  {listening === k ? (
                    <>
                      <CornerDownLeft />
                      {ui('Press keys…')}
                    </>
                  ) : (
                    <kbd>{key ? keyboardTitle(key) : ui('Unassigned')}</kbd>
                  )}
                </button>
                <button
                  type="button"
                  disabled={!key}
                  className="ic"
                  title={ui('Remove shortcut')}
                  aria-label={ui('Remove shortcut') + ' · ' + action}
                  onClick={() => setKey(k, '')}
                >
                  <X />
                </button>
              </div>
            );
          })}
        </div>
        <div className="sf-line">
          <button className="sf-btn" onClick={close}>
            {ui('Cancel')}
          </button>
          <button
            className="sf-btn primary push"
            disabled={!!listening}
            onClick={() => {
              try {
                setShortcuts(next);
                close();
              } catch {
                fail(ui('Could not save shortcuts on this device.'));
              }
            }}
          >
            {ui('Save shortcuts')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
