import { useText } from '../language';
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import { Compass, ImagePlus, X } from 'lucide-react';
import { request, projectPath, upload, message } from './api';

export function Brand() {
  return (
    <span className="sf-brand">
      <Compass /> Studio
    </span>
  );
}
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ui = useText();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'workbench sf-dialog' + (wide ? ' wide' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="sf-line spread">
        <h2>{title}</h2>
        <button type="button" className="ic" aria-label={ui('Close')} onClick={close}>
          <X />
        </button>
      </div>
      <div className="sf-dialog-body">{children}</div>
    </dialog>
  );
}
export function Field({
  label,
  value,
  update,
  hint = '',
  max,
  rows = 0,
  focus = false,
}: {
  label: string;
  value: string;
  update: (value: string) => void;
  hint?: string;
  max?: number;
  rows?: number;
  focus?: boolean;
}) {
  const props = { value, placeholder: hint, maxLength: max ?? (rows ? 8192 : 160), autoFocus: focus };
  return (
    <label className="sf-field">
      {label}
      {rows ? (
        <textarea {...props} rows={rows} onChange={(e) => update(e.target.value)} />
      ) : (
        <input {...props} onChange={(e) => update(e.target.value)} />
      )}
    </label>
  );
}
export function useImage(project: string, blob?: string | null) {
  const [image, set] = useState<{ key: string; url: string }>();
  const key = projectPath(project) + '/images/' + blob;
  useEffect(() => {
    if (!blob) return;
    let dead = false,
      url = '';
    request(key)
      .then((r) => r.blob())
      .then((b) => {
        if (dead) return;
        url = URL.createObjectURL(b);
        set({ key, url });
      })
      .catch(() => {
        if (!dead) set({ key, url: '' });
      });
    return () => {
      dead = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, blob]);
  return image?.key === key ? image.url : undefined;
}

// The original tabs need object URLs for lightboxes and inline previews.
// Keep these URLs inside the mounted view. Only media IDs enter the plan.
export function useImageUrls(project: string | undefined, images: (string | null | undefined)[]) {
  const keys = Array.from(new Set(images.filter(Boolean)))
    .sort()
    .join(',');
  const [urls, update] = useState<Record<string, string>>({});
  const current = useRef(new Map<string, string>());
  useEffect(() => {
    const entries = current.current;
    return () => {
      entries.forEach((url) => URL.revokeObjectURL(url));
      entries.clear();
    };
  }, [project]);
  useEffect(() => {
    if (!project) return;
    const wanted = new Set(keys.split(',').filter(Boolean));
    const entries = current.current;
    const stop = new AbortController();
    entries.forEach((url, key) => {
      if (!wanted.has(key)) {
        URL.revokeObjectURL(url);
        entries.delete(key);
      }
    });
    update(Object.fromEntries(entries));
    for (const key of wanted) {
      if (entries.has(key)) continue;
      request(projectPath(project) + '/images/' + key, undefined, stop.signal)
        .then((r) => r.blob())
        .then((b) => {
          if (stop.signal.aborted) return;
          entries.set(key, URL.createObjectURL(b));
          update(Object.fromEntries(entries));
        })
        .catch(() => {
          if (!stop.signal.aborted) update((old) => ({ ...old, [key]: '' }));
        });
    }
    return () => stop.abort();
  }, [keys, project]);
  return urls;
}
export function Picture({
  id,
  blob,
  alt,
  style,
}: {
  id: string;
  blob: string;
  alt: string;
  style?: CSSProperties;
}) {
  const ui = useText();
  const url = useImage(id, blob);
  if (!url)
    return <span className="sf-missing">{url === '' ? ui('Cannot read image') : ui('Loading…')}</span>;
  return <img draggable={false} src={url} alt={alt} style={style} />;
}
export function ImageInput({
  id,
  label,
  done,
}: {
  id: string;
  label: string;
  done: (image: string, file: string) => void;
}) {
  const ui = useText();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState(''),
    [busy, setBusy] = useState(false);
  const onResult = useRef(done);
  onResult.current = done;
  return (
    <>
      <input
        type="file"
        ref={input}
        hidden
        accept="image/png,image/jpeg,image/webp"
        aria-label={label + ui(' file')}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setProblem('');
          try {
            const { blob } = await upload(id, f);
            if (input.current) onResult.current(blob, f.name.slice(0, 150));
          } catch (e) {
            setProblem(message(e));
          } finally {
            setBusy(false);
          }
        }}
      />
      <button className="sf-btn" type="button" disabled={busy} onClick={() => input.current?.click()}>
        <ImagePlus />
        {busy ? ui('Working…') : label}
      </button>
      {problem && (
        <small className="problem" role="alert">
          {problem}
        </small>
      )}
    </>
  );
}

export function Info({ children }: { children: ReactNode }) {
  return <div className="sf-info">{children}</div>;
}
