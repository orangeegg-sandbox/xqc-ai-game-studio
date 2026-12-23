import type { Editor } from '@tiptap/core';
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state';
import { closeHistory } from '@tiptap/pm/history';
import { liftListItem, sinkListItem } from '@tiptap/pm/schema-list';
import { Fragment, type Node as PMNode, type NodeRange } from '@tiptap/pm/model';

const list = (node: PMNode) => ['bulletList', 'orderedList', 'taskList'].includes(node.type.name);

// ProseMirror's sinkListItem only moves siblings within a single list.
// An ordered list immediately after a bullet is a separate block. Move its
// selected items under that bullet, retaining marks, subtrees and selection.
function nestFirstItems(state: EditorState, range: NodeRange) {
  const { $from, anchor, head } = state.selection;
  const before = $from.before(range.depth);
  const previous = state.doc.resolve(before).nodeBefore;
  if (!previous || !list(previous) || !previous.lastChild) return;

  const parent = previous.lastChild;
  const items = range.parent.content.cut(0, range.end - range.start);
  const append = parent.lastChild?.type === range.parent.type;
  // Step inside the preceding list and its last item. If that item already
  // has this kind of sublist, step inside it too to continue its numbering.
  const target = before - (append ? 3 : 2);
  const content = append ? items : range.parent.copy(items);
  const tr = state.tr;
  if (range.endIndex === range.parent.childCount) tr.delete(before, $from.after(range.depth));
  else tr.delete(range.start, range.end);
  tr.insert(target, content);
  const delta = target + (append ? 0 : 1) - range.start;
  return tr.setSelection(TextSelection.create(tr.doc, anchor + delta, head + delta));
}

// Lifting into a different kind of list with liftListItem would adopt the
// parent's marker. Keep a numbered group numbered when it leaves a bullet.
function liftMixedItems(state: EditorState, range: NodeRange) {
  const { $from, anchor, head } = state.selection;
  const { depth, parent, start, end, startIndex, endIndex } = range;
  if (depth < 3) return;
  const outer = $from.node(depth - 2);
  if (
    !list(outer) ||
    outer.type === parent.type ||
    $from.indexAfter(depth - 1) !== $from.node(depth - 1).childCount
  )
    return;
  const base = $from.start(depth);
  let items = parent.content.cut(start - base, end - base);
  // As in ProseMirror's liftListItem, any following siblings become children
  // of the last lifted item, so the document's reading order stays intact.
  if (endIndex < parent.childCount) {
    const last = items.lastChild!;
    const rest = parent.copy(parent.content.cut(end - base));
    items = items.replaceChild(items.childCount - 1, last.copy(last.content.append(Fragment.from(rest))));
  }
  const tr = state.tr;
  if (startIndex) tr.delete(start, $from.end(depth));
  else tr.delete($from.before(depth), $from.after(depth));
  const itemEnd = tr.mapping.map($from.after(depth - 1));
  if ($from.indexAfter(depth - 2) < outer.childCount) tr.split(itemEnd);
  const after = itemEnd + 1;
  if (tr.doc.resolve(after).nodeAfter?.type === parent.type) tr.insert(after + 1, items);
  else tr.insert(after, parent.copy(items));
  const delta = after + 1 - start;
  return tr.setSelection(TextSelection.create(tr.doc, anchor + delta, head + delta));
}

// Use a visible-width em space for a prose indent. Four ordinary spaces at
// the start of a line would turn the paragraph into a Markdown code block.
function indentText(state: EditorState, outdent: boolean) {
  const { from, to } = state.selection;
  const tr = state.tr;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return;
    if (node.type.spec.code) return false;
    let start = pos + 1;
    const line = (end: number) => {
      if (start <= to && end >= from) {
        const at = tr.mapping.map(start);
        if (!outdent) tr.insert(at, state.schema.text('\u2003'));
        else {
          const prefix = state.doc.resolve(start).nodeAfter?.text?.match(/^(?:\u2003|\t| {1,2})/);
          if (prefix) tr.delete(at, at + prefix[0].length);
        }
      }
      start = end + 1;
    };
    node.forEach((child, offset) => {
      if (child.type.name === 'hardBreak') line(pos + 1 + offset);
    });
    line(pos + 1 + node.content.size);
    return false;
  });
  return tr;
}

export function indentEditor(editor: Editor, outdent: boolean) {
  // Keep native cell navigation and the code block's own indentation.
  if (editor.isActive('table') || editor.isActive('codeBlock')) return false;
  const { state, view } = editor;
  // Even rapid consecutive Tab presses should undo one level at a time.
  const apply = (tr: Transaction) => {
    if (tr.docChanged) view.dispatch(closeHistory(tr).scrollIntoView());
  };
  const { $from, $to } = state.selection;
  const range = $from.blockRange($to, list);
  if (range) {
    const item = range.parent.firstChild!.type;
    if (outdent) {
      const tr = indentText(state, true);
      const lifted = tr.docChanged ? tr : liftMixedItems(state, range);
      if (lifted) apply(lifted);
      else liftListItem(item)(state, apply);
    } else if (range.startIndex > 0) {
      sinkListItem(item)(state, apply);
    } else {
      // Without a previous item, indent the text without adding a blank parent.
      apply(nestFirstItems(state, range) ?? indentText(state, false));
    }
  } else {
    apply(indentText(state, outdent));
  }
  return true;
}
