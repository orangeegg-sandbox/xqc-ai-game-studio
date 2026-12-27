import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CodeXml, Eye, Pencil, Columns2, FileUp, Download } from 'lucide-react';
import { useText } from '../language';
import { CopyText, renderMarkdown, type InlineText } from './Markdown';
import { readBibleImage } from '../../projects/markdown-images.mjs';
import { BiblePicture, clipboardImages, insertSourceImages, type BibleImages } from './BibleImages';
import { download } from './api';
import { sourceKeys, insertMarkdown, type BibleText } from './markdownEditing';
import type { RichControls } from './RichEditor';
import './bible-markdown.css';
const RichEditor = lazy(() => import('./RichEditor'));

export type BibleMode = 'edit' | 'markdown' | 'preview';

export function BibleModes({ mode, change }: { mode: BibleMode | 'map'; change: (mode: BibleMode) => void }) {
  const ui = useText();
  const choices = [
    ['edit', Pencil, ui('Edit'), ui('Edit Document')],
    ['markdown', CodeXml, ui('Markdown'), ui('Markdown')],
    ['preview', Eye, ui('Preview'), ui('Preview')],
  ] as const;
  return (
    <div className="bm-modes" role="group" aria-label={ui('Document mode')}>
      {choices.map(([key, Icon, title, label]) => (
        <button
          type="button"
          key={key}
          aria-label={label}
          title={label}
          aria-pressed={mode === key}
          onClick={() => change(key)}
        >
          <Icon />
          <span>{title}</span>
        </button>
      ))}
    </div>
  );
}

type Props = {
  id: string;
  active?: boolean;
  images: BibleImages;
  title: string;
  mode: BibleMode;
  doc: BibleText;
  onChange: (next: string) => void;
  inline: InlineText;
  ready: (editor?: RichControls) => void;
  selection: (active: string[]) => void;
  wiki: (target: string) => void;
};

const limit = 65536;

export function BibleMarkdown({
  id,
  active,
  images,
  title,
  mode,
  doc,
  onChange,
  inline,
  ready,
  selection,
  wiki,
}: Props) {
  const ui = useText();
  const [split, show] = useState(true);
  const writing = useRef<HTMLDivElement>(null);
  const [mounted, mount] = useState(!!active);
  // On long documents render static blocks first. Once a section is near
  // the viewport, retain its editor and native undo history for this visit.
  useEffect(() => {
    const node = writing.current;
    if (!node || mounted) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          mount(true);
        }
      },
      { rootMargin: '750px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [mounted, mode]);
  const [error, fail] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  function syncScroll() {
    const from = field.current,
      to = preview.current;
    if (!from || !to) return;
    const ratio = from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight);
    to.scrollTop = ratio * (to.scrollHeight - to.clientHeight);
  }
  useLayoutEffect(() => {
    if (mode === 'markdown') syncScroll();
  }, [mode, doc.source, split]);
  function update(text: string) {
    if (text.length > limit) return fail(ui('A section can contain up to 65,536 characters.'));
    fail('');
    onChange(text);
  }
  async function importMarkdown(file: File) {
    const input = field.current;
    if (!input) return;
    const { value, selectionStart, selectionEnd } = input;
    try {
      if (!/\.(md|markdown|txt)$/i.test(file.name) || file.size > limit * 4) throw Error();
      const text = new TextDecoder('utf-8', { fatal: true })
        .decode(await file.arrayBuffer())
        .replace(/\r\n?/g, '\n');
      if (!text || text.includes('\0')) throw Error();
      if (!input.isConnected || input !== field.current) return;
      if (input.value !== value) return fail(ui('The section changed. Select the file again.'));
      if (value.length - (selectionEnd - selectionStart) + text.length > limit)
        return fail(ui('A section can contain up to 65,536 characters.'));
      insertMarkdown(input, selectionStart, selectionEnd, text);
    } catch {
      fail(ui('Choose a non-empty UTF-8 text file.'));
    }
  }
  function rendered() {
    let index = 0;
    function picture(raw: string) {
      const image = readBibleImage(raw);
      if (image) return <BiblePicture url={images.urls[image.blob]} image={image} />;
    }
    return (
      <div className="bm-prose" data-markdown-preview="" ref={preview}>
        {doc.tokens.map((token, i) =>
          token.type === 'space' || token.type === 'def' ? null : (
            <div
              key={i}
              className="bm-block"
              data-block={token.type}
              id={token.type === 'heading' ? id + '-md-' + index++ : undefined}
            >
              {renderMarkdown([token], inline, picture)}
            </div>
          ),
        )}
      </div>
    );
  }
  if (mode === 'edit')
    return (
      <div ref={writing} className="bm-wrapper bm-write">
        {mounted ? (
          <Suspense fallback={rendered()}>
            <div className="bm-prose">
              <RichEditor
                images={images}
                label={ui('Design requirements and acceptance criteria')}
                placeholder={ui('Add design notes…')}
                limit={limit}
                value={doc.source}
                change={onChange}
                ready={ready}
                selection={selection}
                wiki={wiki}
              />
            </div>
          </Suspense>
        ) : (
          rendered()
        )}
      </div>
    );
  if (mode === 'markdown')
    return (
      <div className="bm-wrapper">
        <div className="bm-source" data-split={split}>
          <div className="bm-writing">
            <div className="bm-label">
              <span>{ui('Markdown source')}</span>
              <button
                type="button"
                aria-pressed={split}
                aria-label={ui('Live preview')}
                title={ui('Live preview')}
                onClick={() => show(!split)}
              >
                <Columns2 />
                {ui('Live preview')}
              </button>
              <input
                hidden
                type="file"
                ref={filePicker}
                aria-label={ui('Markdown file')}
                accept=".md,.markdown,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void importMarkdown(file);
                }}
              />
              <button
                aria-label={ui('Insert Markdown file')}
                title={ui('Insert Markdown file')}
                type="button"
                onClick={() => filePicker.current?.click()}
              >
                <FileUp />
              </button>
              <button
                aria-label={ui('Download Markdown')}
                title={ui('Download Markdown')}
                type="button"
                onClick={() =>
                  download(title + '.md', new Blob([doc.source], { type: 'text/markdown;charset=utf-8' }))
                }
              >
                <Download />
              </button>
              <CopyText text={doc.source} label={ui('Copy Markdown')} />
            </div>
            <textarea
              ref={field}
              data-markdown-source="section"
              aria-label={ui('Markdown source')}
              aria-description={ui('Tab to indent, Shift+Tab to outdent, Esc to leave the editor.')}
              rows={1}
              value={doc.source}
              placeholder={ui('Add design notes…')}
              spellCheck={false}
              maxLength={limit}
              onChange={(e) => update(e.target.value)}
              onScroll={syncScroll}
              onKeyDown={sourceKeys}
              onPaste={(e) => {
                const el = e.currentTarget;
                const files = clipboardImages(e.clipboardData);
                if (files.length) {
                  e.preventDefault();
                  e.stopPropagation();
                  insertSourceImages(images, el, files);
                  return;
                }
                if (
                  doc.source.length -
                    (el.selectionEnd - el.selectionStart) +
                    e.clipboardData.getData('text/plain').length >
                  limit
                ) {
                  e.preventDefault();
                  fail(ui('A section can contain up to 65,536 characters.'));
                }
              }}
            />
          </div>
          {split && rendered()}
        </div>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
      </div>
    );
  return <div className="bm-wrapper">{rendered()}</div>;
}
