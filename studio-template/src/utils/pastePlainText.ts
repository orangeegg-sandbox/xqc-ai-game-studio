import type { ClipboardEvent } from 'react';

export function pastePlainText(event: ClipboardEvent<HTMLElement>) {
  // Cancel the browser's rich insertion before it can touch the live editor.
  event.preventDefault();
  const text = event.clipboardData?.getData('text/plain');
  if (!text) return;

  const editor = event.currentTarget;
  const doc = editor.ownerDocument;
  const selection = doc.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;

  // Native text insertion retains the undo history and current toolbar formatting.
  if (doc.execCommand?.('insertText', false, text)) return;

  const node = doc.createTextNode(text);
  range.deleteContents();
  range.insertNode(node);
  selection.collapse(node, node.length);
  editor.dispatchEvent(new Event('input', { bubbles: true }));
}
