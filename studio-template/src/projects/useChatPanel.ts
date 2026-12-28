import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { matchShortcut } from './shortcuts';
import { dividerWidth, panelRange } from '../components/ResizeHandle';
import { usePanelPreference } from './workspaceLocation';

// A detached panel keeps its React root. All focus, layout and shortcut
// checks must use the window currently hosting the editor.
export function useChatPanel({
  open,
  maximized,
  showChat,
  guest,
  project,
  thread,
  host,
}: {
  open: boolean;
  maximized: boolean;
  showChat: (view: 'dock' | 'panel') => void;
  guest: boolean;
  project: string;
  thread: string;
  host: Window;
}) {
  const document = host.document;
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [atBottom, stick] = useState(true);
  const [width, setWidth] = useState(host.innerWidth);
  const wide = width >= 830;
  const [collapsed, collapse] = useState(false);
  const sidebar = maximized && !guest && wide && !collapsed;
  const [preferred, resizeRail, resetRail] = usePanelPreference(project, 'history',
    Math.max(236, Math.min(294, width * 0.2)));
  const rail = panelRange(preferred, 212, width - dividerWidth - 376);
  const anchor = useRef<{ node: HTMLElement; offset: number } | null>(null);

  function scrollDown() {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
    following.current = true;
    stick(true);
  }
  function trackPosition() {
    const log = list.current;
    if (!log?.clientHeight) return;
    following.current = log.scrollHeight - log.scrollTop - log.clientHeight < 58;
    stick(following.current);
  }

  function rememberPosition() {
    const log = list.current;
    anchor.current = null;
    if (!log || following.current) return;
    const top = log.getBoundingClientRect().top;
    const row = Array.from(log.querySelectorAll<HTMLElement>('[data-turn]')).find(
      (el) => el.getBoundingClientRect().bottom > top,
    );
    if (!row) return;
    const node =
      Array.from(
        row.querySelectorAll<HTMLElement>(
          '.ct-question, .ct-byline, .ct-rich :is(p, li, h1, h2, h3, pre, tr), .ct-actions',
        ),
      ).find((el) => el.getBoundingClientRect().bottom > top) ?? row;
    anchor.current = { node, offset: node.getBoundingClientRect().top - top };
  }
  function toggle() {
    rememberPosition();
    showChat(maximized ? 'dock' : 'panel');
  }
  function toggleSidebar() {
    rememberPosition();
    collapse(!collapsed);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const log = list.current;
    const prior = anchor.current;
    anchor.current = null;
    if (!log) return;
    if (prior && log.contains(prior.node)) {
      log.scrollTop +=
        prior.node.getBoundingClientRect().top - log.getBoundingClientRect().top - prior.offset;
    } else if (following.current) log.scrollTop = log.scrollHeight;
  }, [open, maximized, sidebar, rail.width]);

  useEffect(() => {
    if (!open) return;
    const log = list.current;
    const observer = new ResizeObserver(() => {
      if (log && following.current && log.clientHeight) log.scrollTop = log.scrollHeight;
      trackPosition();
    });
    if (log) observer.observe(log);
    const resize = () => {
      rememberPosition();
      setWidth(host.innerWidth);
    };
    setWidth(host.innerWidth);
    host.addEventListener('resize', resize);
    return () => {
      host.removeEventListener('resize', resize);
      observer.disconnect();
    };
  }, [open,host]);

  function focus() {
    const root = frame.current;
    if (!root || document.querySelector('dialog[open]')) return;
    const input = root.querySelector<HTMLElement>('.ct-draft textarea, .ct-draft [role=textbox]');
    if (input && !input.matches(':disabled, [aria-disabled=true]')) {
      input.focus({ preventScroll: true });
    } else {
      const next =
        root.querySelector<HTMLElement>('.chat-compose > button') ??
        root.querySelector<HTMLElement>('[data-chat-size]');
      next?.focus({ preventScroll: true });
    }
  }

  useLayoutEffect(() => {
    const root = frame.current;
    if (!root || !open) return;
    // Wait for the final editor DOM, including Strict Mode's mount replay.
    // A user who chose another field during loading keeps that focus.
    const previous = document.activeElement;
    let nextFrame: number;
    function schedule() {
      nextFrame = host.requestAnimationFrame(() => {
        if (document.activeElement === previous || document.activeElement === document.body) focus();
      });
    }
    const observer = new MutationObserver(() => {
      if (root.querySelector('.ct-loading')) return;
      observer.disconnect();
      schedule();
    });
    if (root.querySelector('.ct-loading')) observer.observe(root, { childList: true, subtree: true });
    else schedule();
    return () => {
      host.cancelAnimationFrame(nextFrame);
      observer.disconnect();
    };
  }, [open, maximized, thread, host]);

  useEffect(() => {
    if (!open) return;
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const press=matchShortcut(event);
      const focusKey = press==='focus';
      const sizeKey = press==='maximize';
      const escape = maximized && event.key === 'Escape';
      if (!focusKey && !sizeKey && !escape) return;
      if (document.querySelector('dialog[open], :popover-open, [aria-modal=true]')) return;
      const el = event.target;
      if (!focusKey && el && !frame.current?.contains(el as Node) && el !== document.body)
        return;
      if (escape && (el as HTMLInputElement)?.type === 'search' && (el as HTMLInputElement).value) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (focusKey) focus();
      else toggle();
    }
    host.addEventListener('keydown', key, true);
    return () => host.removeEventListener('keydown', key, true);
  }, [open, maximized, showChat, host]);

  return {
    frame,
    toggle,
    sidebar,
    rail,
    resizeRail,
    resetRail,
    toggleSidebar,
    canToggleSidebar: maximized && !guest && wide,
    list,
    following,
    atBottom,
    scrollDown,
    trackPosition,
  };
}
