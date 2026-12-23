import { useEffect, useRef, useState, type DragEvent, type ClipboardEvent } from 'react';
import { FileText, FileImage, X, Plus } from 'lucide-react';
import {
  acceptChatFiles,
  fileKind,
  maxChatFiles,
  maxChatImages,
  maxChatImageBytes,
  maxChatTextBytes,
  safeDocument,
} from '../../projects/chat-files.mjs';
import { message, normalisePicture, projectPath, request } from './api';
import { textNow, useText } from '../language';
import { Dialog } from './ui';

export type FileMeta = { name: string; kind: 'image' | 'text'; size: number; blob: string };
export type Upload = FileMeta & { data: string };
const labelSize = (n: number) =>
  n < 1024 ? n + ' B' : n < 1024 * 1024 ? Math.ceil(n / 1024) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';

async function prepareFile(file: File): Promise<Upload> {
  const kind = fileKind(file.name);
  if (!kind) throw Error(textNow('Choose a PNG, JPG, WebP or UTF-8 document.'));
  if (kind === 'text' && file.size > maxChatTextBytes)
    throw Error(textNow('Attach at most 96 KB of text per message.'));
  const data = kind === 'image' ? await normalisePicture(file) : file;
  if (kind === 'text') {
    let text = '';
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(await data.arrayBuffer());
    } catch {}
    if (!safeDocument(text)) throw Error(textNow('Choose a non-empty UTF-8 text file.'));
  }
  if (data.size > 8 * 1024 * 1024) throw Error(textNow('Choose a smaller image.'));
  const blob = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', await data.arrayBuffer())),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(Error(textNow('Unable to read this file.')));
    r.readAsDataURL(data);
  });
  return { name: file.name, kind, blob, size: data.size, data: base64 };
}

export function useChatFiles(key: string, blocked: boolean, privacy: string) {
  const ui = useText();
  const [drafts, set] = useState<Record<string, Upload[]>>({});
  const [error, fail] = useState(''),
    [loading, wait] = useState(false),
    [dragging, drag] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const active = useRef(false);
  const files = drafts[key] ?? [];
  useEffect(() => {
    set({});
    revision.current++;
  }, [privacy]);
  useEffect(() => {
    fail('');
    drag(false);
    active.current = false;
    wait(false);
    revision.current++;
    return () => {
      revision.current++;
    };
  }, [key, blocked, privacy]);
  function change(next: Upload[]) {
    set((prev) => ({ ...prev, [key]: next }));
    fail('');
  }
  async function add(list: File[]) {
    if (blocked || !list.length || active.current) return;
    const rev = revision.current;
    active.current = true;
    wait(true);
    fail('');
    try {
      if (files.length + list.length > maxChatFiles) throw Error(ui('Attach up to eight files at once.'));
      const added = [...files];
      for (const file of list) {
        const item = await prepareFile(file);
        if (revision.current !== rev) return;
        if (added.some((f) => f.blob === item.blob)) throw Error(ui('This file is already attached.'));
        added.push(item);
        const images = added.filter((f) => f.kind === 'image');
        if (images.length > maxChatImages) throw Error(ui('Choose up to four images per message.'));
        if (images.reduce((n, f) => n + f.size, 0) > maxChatImageBytes)
          throw Error(ui('Choose fewer or smaller reference images.'));
        if (added.filter((f) => f.kind === 'text').reduce((n, f) => n + f.size, 0) > maxChatTextBytes)
          throw Error(ui('Attach at most 96 KB of text per message.'));
      }
      change(added);
    } catch (e) {
      if (rev === revision.current) fail(message(e));
    } finally {
      if (rev === revision.current) {
        wait(false);
        active.current = false;
      }
    }
  }
  const handlers = {
    onDragOver(e: DragEvent) {
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
        drag(!blocked);
      }
    },
    onDragLeave(e: DragEvent) {
      if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) drag(false);
    },
    onDrop(e: DragEvent) {
      if (!e.dataTransfer.types.includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      drag(false);
      void add(Array.from(e.dataTransfer.files));
    },
    onPaste(e: ClipboardEvent) {
      if (!e.clipboardData.files.length) return;
      e.preventDefault();
      e.stopPropagation();
      void add(Array.from(e.clipboardData.files));
    },
  };
  const button = (
    <>
      <input
        aria-label={ui('Chat files')}
        type="file"
        accept={acceptChatFiles}
        multiple
        hidden
        ref={picker}
        disabled={blocked || loading}
        onChange={(e) => {
          void add(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <button
        type="button"
        className="ic ct-add"
        disabled={blocked || loading}
        title={ui('Attach images, notes or code')}
        aria-label={ui('Attach files')}
        onClick={() => picker.current?.click()}
      >
        <Plus />
      </button>
    </>
  );
  return {
    files,
    loading,
    error,
    dragging,
    handlers,
    button,
    clear: () => change([]),
    remove: (index: number) => change(files.filter((_, i) => i !== index)),
    dismiss: () => fail(''),
  };
}

function FileChip({ item, path, remove }: { item: FileMeta | Upload; path?: string; remove?: () => void }) {
  const ui = useText();
  const image = item.kind === 'image';
  const draft = 'data' in item ? item.data : undefined;
  const [open, show] = useState(false),
    [inView, view] = useState(false),
    [url, setUrl] = useState(''),
    [text, setText] = useState(''),
    [error, fail] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current || !path || !image) return;
    const observer = new IntersectionObserver((events) => view(events.some((e) => e.isIntersecting)), {
      rootMargin: '180px',
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [path, image]);
  const needsFile = !!path && (open || (image && inView));
  useEffect(() => {
    if (!needsFile || !path) return;
    const stop = new AbortController();
    let resource = '';
    fail('');
    request(path, undefined, stop.signal)
      .then(async (r) => {
        if (image) {
          const data = await r.blob();
          if (!stop.signal.aborted) {
            resource = URL.createObjectURL(data);
            setUrl(resource);
          }
        } else {
          const data = await r.text();
          if (!stop.signal.aborted) setText(data);
        }
      })
      .catch((e) => {
        if (!stop.signal.aborted) fail(message(e));
      });
    return () => {
      stop.abort();
      if (resource) URL.revokeObjectURL(resource);
      setUrl('');
      setText('');
    };
  }, [path, needsFile, image]);
  const src = image && draft ? 'data:image/png;base64,' + draft : url;
  return (
    <div className={'ct-file ' + (image ? 'is-picture' : 'is-document')} ref={ref}>
      <button
        type="button"
        title={item.name + ' · ' + labelSize(item.size)}
        aria-label={ui('Preview') + ' · ' + item.name}
        onClick={() => show(true)}
      >
        {image ? (
          src ? (
            <img alt={item.name} src={src} />
          ) : (
            <FileImage />
          )
        ) : (
          <>
            <FileText />
            <span>
              <b>{item.name}</b>
              <small>{labelSize(item.size)}</small>
            </span>
          </>
        )}
      </button>
      {remove && (
        <button
          type="button"
          className="ct-file-remove"
          aria-label={ui('Remove attachment') + ' · ' + item.name}
          onClick={remove}
        >
          <X />
        </button>
      )}
      {open && (
        <Dialog title={item.name} close={() => show(false)} wide>
          {error ? (
            <p role="alert">{error}</p>
          ) : image ? (
            src ? (
              <img className="ct-file-preview" src={src} alt={item.name} />
            ) : (
              ui('Loading…')
            )
          ) : (
            <pre className="ct-text-preview">
              {draft
                ? new TextDecoder().decode(Uint8Array.from(atob(draft), (c) => c.charCodeAt(0)))
                : text || ui('Loading…')}
            </pre>
          )}
        </Dialog>
      )}
    </div>
  );
}

export function ChatFiles({
  items,
  project,
  job,
  remove,
}: {
  items: (FileMeta | Upload)[];
  project?: string;
  job?: string;
  remove?: (index: number) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="ct-files">
      {items.map((item, index) => (
        <FileChip
          key={item.blob}
          item={item}
          path={job && project ? projectPath(project) + '/agent/' + job + '/attachments/' + index : undefined}
          remove={remove ? () => remove(index) : undefined}
        />
      ))}
    </div>
  );
}
