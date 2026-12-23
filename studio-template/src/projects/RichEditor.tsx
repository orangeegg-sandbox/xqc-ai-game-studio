import { useLayoutEffect, useRef, useState } from 'react';
import { Editor, Extension, InputRule, Node, type JSONContent } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { MarkdownManager } from '@tiptap/markdown';
import { Plugin, TextSelection } from '@tiptap/pm/state';
import type { Node as PMNode } from '@tiptap/pm/model';
import { useText } from '../language';
import { Dialog, Field } from './ui';
import { normalizeListMarkers, safeLink } from './Markdown';
import type { MarkdownCommand } from './markdownEditing';
import './rich-editor.css';

const wiki = /^\[\[([^\]\n]+)\]\]/;
const DocumentLink = Node.create({
  name: 'studioDoc',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ value: { default: '' } }),
  renderHTML({ node }) {
    const value = String(node.attrs.value);
    const [target, label] = value.split('|');
    return ['span', { 'data-wiki': target.trim(), class: 'rt-wiki', title: target }, label || target];
  },
  renderText: ({ node }) => '[[' + node.attrs.value + ']]',
  markdownTokenizer: {
    name: 'studioDoc',
    level: 'inline',
    start: (src) => src.indexOf('[['),
    tokenize(src) {
      const match = src.match(wiki);
      if (match) return { type: 'studioDoc', raw: match[0], text: match[1] };
    },
  },
  parseMarkdown: (t, h) => h.createNode('studioDoc', { value: t.text }),
  renderMarkdown: (node) => '[[' + node.attrs?.value + ']]',
  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^\]\n]+)\]\]$/,
        handler: ({ range, commands, match }) => {
          commands.insertContentAt(range, { type: 'studioDoc', attrs: { value: match[1] } });
        },
      }),
    ];
  },
});

// Never load a remote image just because a document was opened or pasted.
// Preserve its original Markdown when the author edits surrounding text.
const ImageReference = Node.create({
  name: 'studioImageReference',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({ raw: { default: '' }, label: { default: '' } }),
  renderHTML: ({ node }) => ['span', { class: 'rt-image-ref' }, String(node.attrs.label || '▧')],
  renderText: ({ node }) => node.attrs.label,
  markdownTokenName: 'image',
  parseMarkdown: (t, h) => h.createNode('studioImageReference', { raw: t.raw, label: t.text }),
  renderMarkdown: (node) => node.attrs?.raw ?? '',
});

const extensions = [
  StarterKit.configure({
    link: {
      openOnClick: false,
      linkOnPaste: false,
      autolink: false,
      isAllowedUri: (url) => !!safeLink(url),
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    },
    dropcursor: false,
    trailingNode: false,
    underline: false,
  }),
  TaskItem.configure({ nested: true }),
  TaskList,
  TableKit,
  DocumentLink,
  ImageReference,
];
const markdown = new MarkdownManager({ extensions, markedOptions: { gfm: true, breaks: true } });
// Keep untrusted markup out of DOMParser and the live contenteditable.
markdown.instance.use({ tokenizer: { html: () => undefined, tag: () => undefined } });

function parse(value: string): JSONContent {
  try {
    const doc = markdown.parse(normalizeListMarkers(value));
    if (doc.content?.length) return doc;
  } catch {
    // Incomplete or unsupported Markdown must still be readable and editable.
  }
  return {
    type: 'doc',
    content: [{ type: 'paragraph', content: value ? [{ type: 'text', text: value }] : [] }],
  };
}

type EditorCommand = MarkdownCommand | 'fence' | 'row' | 'column' | 'remove-row' | 'remove-column';
export type RichControls = {
  run: (command: EditorCommand, argument?: string) => void;
  active: () => string[];
  jump: (index: number) => void;
};
type Props = {
  value: string;
  label: string;
  placeholder: string;
  limit: number;
  change: (value: string) => void;
  ready?: (control?: RichControls) => void;
  selection?: (active: string[]) => void;
  focus?: () => void;
  blur?: () => void;
  enter?: () => void;
  wiki?: (target: string) => void;
  autoFocus?: boolean;
  point?: { x: number; y: number };
};

// Imported notes often have "Title", a soft line break and body text in
// one paragraph. Heading should affect the current line, not its neighbours.
function heading(editor: Editor) {
  const { state, view } = editor;
  const { $from, $to } = state.selection;
  if (editor.isActive('heading')) return editor.chain().focus().setParagraph().run();
  if ($from.depth === 1 && $from.sameParent($to) && $from.parent.type.name === 'paragraph') {
    const start = $from.start();
    const breaks: number[] = [];
    $from.parent.forEach((n, offset) => {
      if (n.type.name === 'hardBreak') breaks.push(start + offset);
    });
    const before = breaks.filter((n) => n < $from.pos).at(-1);
    const after = breaks.find((n) => n >= $to.pos);
    if (before !== undefined || after !== undefined) {
      const tr = state.tr;
      if (after !== undefined) tr.delete(after, after + 1).split(after);
      if (before !== undefined) tr.delete(before, before + 1).split(before);
      const pos = $from.pos + (before === undefined ? 0 : 1);
      tr.setSelection(TextSelection.create(tr.doc, pos));
      tr.setBlockType(pos, pos, state.schema.nodes.heading, { level: 2 });
      view.dispatch(tr);
      view.focus();
      return true;
    }
  }
  return editor.chain().focus().toggleHeading({ level: 2 }).run();
}

function controls(editor: Editor, editLink: (href: string) => void): RichControls {
  return {
    active: () =>
      [
        'heading',
        'bold',
        'italic',
        'bulletList',
        'orderedList',
        'taskList',
        'blockquote',
        'code',
        'codeBlock',
        'link',
        'table',
      ].filter((key) => editor.isActive(key)),
    jump(index) {
      const heading = editor.view.dom.querySelectorAll('h1,h2,h3,h4,h5,h6')[index];
      heading?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    run(command, arg) {
      const chain = editor.chain().focus();
      switch (command) {
        case 'heading':
          heading(editor);
          break;
        case 'bold':
          chain.toggleBold().run();
          break;
        case 'italic':
          chain.toggleItalic().run();
          break;
        case 'bullet':
          chain.toggleBulletList().run();
          break;
        case 'ordered':
          chain.toggleOrderedList().run();
          break;
        case 'quote':
          chain.toggleBlockquote().run();
          break;
        case 'task':
          chain.toggleTaskList().run();
          break;
        case 'code':
          chain.toggleCode().run();
          break;
        case 'fence':
          chain.toggleCodeBlock().run();
          break;
        case 'table':
          chain.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run();
          break;
        case 'row':
          chain.addRowAfter().run();
          break;
        case 'column':
          chain.addColumnAfter().run();
          break;
        case 'remove-row':
          chain.deleteRow().run();
          break;
        case 'remove-column':
          chain.deleteColumn().run();
          break;
        case 'link': {
          if (arg === undefined) editLink(editor.getAttributes('link').href || '');
          else if (!arg) chain.extendMarkRange('link').unsetLink().run();
          else if (safeLink(arg)) {
            if (editor.state.selection.empty && !editor.isActive('link'))
              chain
                .insertContent({ type: 'text', text: arg, marks: [{ type: 'link', attrs: { href: arg } }] })
                .run();
            else chain.extendMarkRange('link').setLink({ href: arg }).run();
          }
          break;
        }
        case 'wiki':
          chain.insertContent({ type: 'studioDoc', attrs: { value: arg } }).run();
          break;
      }
    },
  };
}

export default function RichEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const current = useRef(props);
  current.current = props;
  const last = useRef(props.value);
  const [error, fail] = useState(false);
  const [link, editLink] = useState<string>();
  const ui = useText();

  useLayoutEffect(() => {
    const original = current.current;
    const sources = new WeakMap<PMNode, string>();
    let exactPaste: string | undefined;
    function source(node: PMNode) {
      const found = sources.get(node);
      if (found !== undefined) return found;
      const text = exactPaste ?? markdown.serialize(node.toJSON());
      sources.set(node, text);
      return text;
    }
    const limit = Extension.create({
      name: 'studioTextLimit',
      addProseMirrorPlugins: () => [
        new Plugin({
          filterTransaction(transaction) {
            if (!transaction.docChanged) return true;
            const allowed = source(transaction.doc).length <= current.current.limit;
            fail(!allowed);
            return allowed;
          },
        }),
      ],
    });
    const instance = new Editor({
      element: host.current!,
      extensions: [...extensions, limit],
      content: parse(original.value),
      injectCSS: false,
      enablePasteRules: false,
      editorProps: {
        attributes: {
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': original.label,
          'data-placeholder': original.placeholder,
          spellcheck: 'false',
        },
        handleDOMEvents: {
          paste(view, event) {
            event.preventDefault();
            event.stopPropagation();
            const text = (
              event.clipboardData?.getData('text/markdown') ||
              event.clipboardData?.getData('text/plain') ||
              ''
            ).replace(/\r\n?/g, '\n');
            if (!text) return true;
            if (text.length > current.current.limit) {
              fail(true);
              return true;
            }
            const { state } = view;
            if (state.selection.$from.parent.type.spec.code) {
              view.dispatch(state.tr.insertText(text));
              return true;
            }
            const doc = parse(text);
            const all = state.selection.from <= 1 && state.selection.to >= state.doc.content.size - 1;
            if (instance.isEmpty || all) {
              exactPaste = text;
              try {
                instance.commands.setContent(doc);
              } finally {
                exactPaste = undefined;
              }
            } else {
              const nodes = doc.content ?? [];
              instance.commands.insertContent(
                nodes.length === 1 && nodes[0].type === 'paragraph' ? (nodes[0].content ?? []) : nodes,
              );
            }
            return true;
          },
          drop(_, event) {
            event.preventDefault();
            return true;
          },
        },
        handleKeyDown(_, event) {
          if (event.isComposing) return false;
          if (current.current.ready && event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            editLink(instance.getAttributes('link').href || '');
            return true;
          }
          if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
            const { $from, empty } = instance.state.selection;
            const line = $from.parent;
            if (
              empty &&
              $from.depth === 1 &&
              line.type.name === 'paragraph' &&
              $from.parentOffset === line.content.size &&
              /^(?:\d{1,9}[.)]|[-*+])$/.test(line.textContent)
            ) {
              event.preventDefault();
              const chain = instance.chain().deleteRange({ from: $from.start(), to: $from.end() });
              if (line.textContent.length === 1) chain.toggleBulletList().run();
              else
                chain
                  .toggleOrderedList()
                  .updateAttributes('orderedList', { start: parseInt(line.textContent, 10) })
                  .run();
              return true;
            }
          }
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && current.current.enter) {
            event.preventDefault();
            current.current.enter();
            return true;
          }
          return false;
        },
        handleClick(_, __, event) {
          const el = event.target as HTMLElement;
          const target = el.closest<HTMLElement>('[data-wiki]')?.dataset.wiki;
          if (target && current.current.wiki) {
            current.current.wiki(target);
            return true;
          }
          const anchor = el.closest('a');
          if (anchor) {
            event.preventDefault();
            if ((event.ctrlKey || event.metaKey) && safeLink(anchor.getAttribute('href') ?? ''))
              window.open(anchor.href, '_blank', 'noopener,noreferrer');
            return true;
          }
          return false;
        },
      },
      onFocus() {
        current.current.focus?.();
        current.current.selection?.(actions.active());
      },
      onBlur() {
        current.current.blur?.();
      },
      onSelectionUpdate({ editor: view }) {
        if (view.isFocused) current.current.selection?.(actions.active());
      },
      onUpdate({ editor: view }) {
        const value = source(view.state.doc);
        if (last.current !== value) {
          last.current = value;
          current.current.change(value);
        }
        current.current.selection?.(actions.active());
      },
    });
    const actions = controls(instance, editLink);
    editor.current = instance;
    last.current = original.value;
    sources.set(instance.state.doc, original.value);
    original.ready?.(actions);
    if (original.point) {
      const pos = instance.view.posAtCoords({ left: original.point.x, top: original.point.y });
      if (pos)
        instance.view.dispatch(
          instance.state.tr.setSelection(TextSelection.near(instance.state.doc.resolve(pos.pos))),
        );
    }
    if (original.autoFocus || original.point) instance.view.focus();
    return () => {
      original.ready?.(undefined);
      editor.current = null;
      instance.destroy();
    };
  }, []);
  useLayoutEffect(() => {
    const view = editor.current;
    if (!view) return;
    view.view.dom.setAttribute('aria-label', props.label);
    view.view.dom.dataset.placeholder = props.placeholder;
    if (last.current === props.value) return;
    last.current = props.value;
    view.commands.setContent(parse(props.value), { emitUpdate: false });
  }, [props.value, props.label, props.placeholder]);

  return (
    <div className="rt-box">
      <div ref={host} />
      {link !== undefined && (
        <Dialog title={ui('Insert link')} close={() => editLink(undefined)}>
          <form
            className="sf-stack"
            onSubmit={(event) => {
              event.preventDefault();
              if (!safeLink(link)) return;
              if (editor.current) controls(editor.current, editLink).run('link', link);
              editLink(undefined);
            }}
          >
            <Field focus label={ui('Link URL')} value={link} update={editLink} max={2048} hint="https://" />
            <div className="sf-line">
              {editor.current?.isActive('link') && (
                <button
                  type="button"
                  className="sf-btn"
                  onClick={() => {
                    if (editor.current) controls(editor.current, editLink).run('link', '');
                    editLink(undefined);
                  }}
                >
                  {ui('Remove link')}
                </button>
              )}
              <button disabled={!safeLink(link)} className="sf-btn primary push">
                {ui('Save link')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {error && (
        <p role="alert" className="rt-error">
          {ui('Text is too long for this field.')}
        </p>
      )}
    </div>
  );
}
