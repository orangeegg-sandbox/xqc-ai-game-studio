import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const widePanel = '(min-width: 830px)';

export function chatFocusKey(event: KeyboardEvent) {
  return (
    event.ctrlKey &&
    event.altKey &&
    !event.shiftKey &&
    !event.metaKey &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    event.key.toLowerCase() === 'i'
  );
}

// The thread and its editor never move to another window or React root. Reflow
// only the surrounding layout so a live turn, selection and undo stack survive.
export function useChatPanel({
  open,
  maximized,
  showChat,
  guest,
}: {
  open: boolean;
  maximized: boolean;
  showChat: (view: 'dock' | 'panel') => void;
  guest: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [atBottom, stick] = useState(true);
  const [wide, setWide] = useState(() => window.matchMedia(widePanel).matches);
  const [collapsed, collapse] = useState(false);
  const sidebar = maximized && !guest && wide && !collapsed;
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
  }, [open, maximized, sidebar]);

  useEffect(() => {
    if (!open) return;
    const log = list.current;
    const observer = new ResizeObserver(() => {
      if (log && following.current && log.clientHeight) log.scrollTop = log.scrollHeight;
      trackPosition();
    });
    if (log) observer.observe(log);
    const media = window.matchMedia(widePanel);
    const resize = () => {
      rememberPosition();
      setWide(media.matches);
    };
    setWide(media.matches);
    media.addEventListener('change', resize);
    return () => {
      media.removeEventListener('change', resize);
      observer.disconnect();
    };
  }, [open]);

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
      nextFrame = requestAnimationFrame(() => {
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
      cancelAnimationFrame(nextFrame);
      observer.disconnect();
    };
  }, [open, maximized]);

  useEffect(() => {
    if (!open) return;
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const modifier = event.ctrlKey || event.metaKey;
      const focusKey = chatFocusKey(event);
      const sizeKey = modifier && event.shiftKey && !event.altKey && event.key === 'Enter';
      const escape = maximized && event.key === 'Escape';
      if (!focusKey && !sizeKey && !escape) return;
      if (document.querySelector('dialog[open], :popover-open, [aria-modal=true]')) return;
      const el = event.target;
      if (!focusKey && el instanceof HTMLElement && !frame.current?.contains(el) && el !== document.body)
        return;
      if (escape && el instanceof HTMLInputElement && el.type === 'search' && el.value) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (focusKey) focus();
      else toggle();
    }
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, maximized, showChat]);

  return {
    frame,
    toggle,
    sidebar,
    toggleSidebar,
    canToggleSidebar: maximized && !guest && wide,
    list,
    following,
    atBottom,
    scrollDown,
    trackPosition,
  };
}
