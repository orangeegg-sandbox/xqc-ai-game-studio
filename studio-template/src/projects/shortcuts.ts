import { useSyncExternalStore } from 'react';
import type { Label } from '../language';

export const shortcutNames = {
  search: 'Search Studio',
  actions: 'Command palette',
  focus: 'Focus chat',
  maximize: 'Maximize chat',
  detach: 'Open Chat in a separate window',
  settings: 'Studio settings',
  keyboard: 'Keyboard shortcuts',
  projects: 'My projects',
  drafts: 'Local drafts',
  archive: 'Project archive',
  skills: 'Skills & rules',
  guide: 'Get started',
  bible: 'Game Bible',
  canvas: 'Canvas',
  gallery: 'Assets',
  'ui-hud': 'Game UI',
  'anim-mocap': 'Animations',
  sounds: 'Sounds',
  kanban: 'Tasks',
  intelligence: 'Project Intelligence',
  compare: 'Compare',
} satisfies Record<string, Label>;
export type Shortcut = keyof typeof shortcutNames;
export const shortcuts = Object.keys(shortcutNames) as Shortcut[];
export type Bindings = Partial<Record<Shortcut, string>>;
export const defaults: Bindings = {
  search: 'Ctrl+K',
  actions: 'Ctrl+Shift+P',
  focus: 'Ctrl+Alt+I',
  maximize: 'Ctrl+Shift+Enter',
  settings: 'Ctrl+,',
};
const storageKey = 'studio:keys:1';
const changed = 'studio:shortcuts';

export function chord(e: KeyboardEvent) {
  if (
    e.isComposing ||
    e.keyCode === 229 ||
    e.getModifierState('AltGraph') ||
    !(e.ctrlKey || e.metaKey) ||
    (e.ctrlKey && e.metaKey)
  )
    return '';
  const key = e.code.startsWith('Key')
    ? e.code.slice(3)
    : e.code.startsWith('Digit')
      ? e.code.slice(5)
      : e.key.length === 1
        ? e.key.toUpperCase()
        : e.key;
  if (!/^(?:[A-Z0-9,]|Enter)$/.test(key)) return '';
  return ['Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+');
}

// Keep editor and operating system combinations working. Capture never
// changes an existing binding to make room for a different command.
export function allowedChord(value: string) {
  if (!/^Ctrl\+(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9,]|Enter)$/.test(value)) return false;
  if (['Ctrl+K', 'Ctrl+,', 'Ctrl+Shift+Enter'].includes(value)) return true;
  if (!value.includes('Alt+') && !value.includes('Shift+')) return false;
  return !/^Ctrl\+Shift\+(?:[ACIJNQRTUVWXYZ]|[1-9])$/.test(value) && !value.endsWith('+Enter');
}

function read() {
  const bindings = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    for (const key of shortcuts)
      if (saved?.[key] === '' || (typeof saved?.[key] === 'string' && allowedChord(saved[key]))) {
        bindings[key] = saved[key];
      }
    const keys = Object.values(bindings).filter(Boolean);
    if (new Set(keys).size !== keys.length) return defaults;
  } catch {
    return defaults;
  }
  return bindings;
}
let current = read();
function subscribe(notify: () => void) {
  const listener = (e: StorageEvent) => {
    if (e.key === storageKey) {
      current = read();
      notify();
    }
  };
  window.addEventListener('storage', listener);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(changed, notify);
  };
}
export function useShortcuts() {
  return useSyncExternalStore(subscribe, () => current);
}
export function setShortcuts(next: Bindings) {
  localStorage.setItem(storageKey, JSON.stringify(next));
  current = next;
  window.dispatchEvent(new Event(changed));
}
export const ariaKeys = (key?: string) =>
  key ? key.replace(/^Ctrl/, 'Control') + ' ' + key.replace(/^Ctrl/, 'Meta') : undefined;
export const keyboardTitle = (key?: string) =>
  key?.replace(/^Ctrl/, /Mac|iPhone|iPad/.test(navigator.platform) ? 'Cmd' : 'Ctrl') ?? '';
export function matchShortcut(e: KeyboardEvent) {
  const press = chord(e);
  if (press) return shortcuts.find((k) => current[k] === press);
}
