import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useText } from '../language';

// The second window is an empty local document. Keep one React tree,
// authenticated stream and composer. Never reopen a project or copy a token.
export function useChatWindow(title: string, dock: () => void) {
  const ui = useText();
  const [popup, set] = useState<Window>();
  const [blocked, warn] = useState(false);
  const onDock = useRef(dock);
  onDock.current = dock;
  function detach() {
    if (popup && !popup.closed) {
      popup.focus();
      return true;
    }
    let child: Window | null = null;
    try {
      child = window.open('', '_blank', 'popup,width=860,height=790');
      if (!child || child.closed) return warn(true);
      child.document.title = title + ' · ' + ui('Chat');
      child.opener = null;
      warn(false);
      set(child);
      return true;
    } catch {
      child?.close();
      warn(true);
    }
  }
  function restore() {
    set(undefined);
    dock();
    window.focus();
  }
  useEffect(() => {
    if (!popup) return;
    const closed = () => {
      set(undefined);
      onDock.current();
    };
    const stop = () => popup.close();
    popup.addEventListener('pagehide', closed, { once: true });
    window.addEventListener('pagehide', stop);
    return () => {
      popup.removeEventListener('pagehide', closed);
      window.removeEventListener('pagehide', stop);
      // Move the live node back to its original document before disposal.
      popup.close();
    };
  }, [popup]);
  useEffect(() => {
    if (popup && !popup.closed) popup.document.title = title + ' · ' + ui('Chat');
  }, [popup, title, ui]);
  return { popup, detach, restore, blocked, dismiss: () => warn(false) };
}

export function ChatSurface({
  popup,
  visible,
  width,
  children,
}: {
  popup?: Window;
  visible: boolean;
  width: number;
  children: ReactNode;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [container] = useState(() => {
    const el = document.createElement('div');
    el.className = 'workbench project-chat';
    el.id = 'studio-chat';
    return el;
  });
  useLayoutEffect(() => {
    container.style.width = width + 'px';
    container.hidden = !visible;
  }, [container, visible, width]);
  useLayoutEffect(() => {
    const home = slot.current!;
    const doc = popup && !popup.closed ? popup.document : undefined;
    const holder = doc?.body ?? home;
    const log = container.querySelector('.chat-log');
    const offset = log?.scrollTop ?? 0;
    const input = container.querySelector('textarea');
    const selection = input && ([input.selectionStart, input.selectionEnd] as const);
    let observer: MutationObserver | undefined;
    if (doc) {
      const styles = new Map<Element, Node>();
      const update = () => {
        doc.documentElement.className = document.documentElement.className;
        doc.documentElement.lang = document.documentElement.lang;
        doc.documentElement.dataset.reading = document.documentElement.dataset.reading;
        doc.documentElement.style.cssText = document.documentElement.style.cssText;
        for (const [src, copy] of styles)
          if (!src.isConnected) {
            copy.parentNode?.removeChild(copy);
            styles.delete(src);
          }
        for (const src of document.head.querySelectorAll('style,link[rel="stylesheet"]')) {
          if (styles.has(src)) continue;
          const copy = src.cloneNode(true) as HTMLElement;
          if (src instanceof HTMLLinkElement) copy.setAttribute('href', src.href);
          doc.head.appendChild(copy);
          styles.set(src, copy);
        }
      };
      update();
      observer = new MutationObserver(update);
      observer.observe(document.head, { childList: true });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'lang', 'style', 'data-reading'],
      });
    }
    holder.appendChild(container);
    container
      .querySelectorAll('.ct-draft [role=textbox]')
      .forEach((el) => el.dispatchEvent(new Event('studio-window')));
    if (log) log.scrollTop = offset;
    if (input && selection) input.setSelectionRange(...selection);
    return () => {
      observer?.disconnect();
    };
  }, [container, popup]);
  return (
    <div ref={slot} style={{ display: 'contents' }}>
      {createPortal(children, container)}
    </div>
  );
}
