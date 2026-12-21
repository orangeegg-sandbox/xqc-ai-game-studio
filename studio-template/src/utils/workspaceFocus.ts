// The browser's inert attribute blocks focus and pointer events but listeners
// registered directly on window still receive the active drawer's keystrokes.
export function workspaceCovered() {
  return document.querySelector('[data-workspace-view][inert], dialog[open]') !== null;
}
