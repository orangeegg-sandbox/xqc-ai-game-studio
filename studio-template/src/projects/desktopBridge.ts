export type Shell = EventTarget & { postMessage: (value: string) => void };
export const desktopVersion = document.documentElement.dataset.studioDesktop;
export const desktop = desktopVersion
  ? (window as Window & { chrome?: { webview?: Shell } }).chrome?.webview
  : undefined;

// Only the native host can ask this window to prepare for closing. Waiting
// for blur first commits rich-text changes still inside the focused editor.
let save: (() => Promise<boolean>) | undefined;
export function saveOnClose(flush: () => Promise<boolean>) {
  if (!desktop) return;
  save = flush;
  return () => {
    if (save === flush) save = undefined;
  };
}

desktop?.addEventListener('message', async (e) => {
  if ((e as MessageEvent).data !== 'studio:save') return;
  try {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    desktop.postMessage(!save || (await save()) ? 'studio:saved' : 'studio:unsaved');
  } catch {
    desktop.postMessage('studio:unsaved');
  }
});
