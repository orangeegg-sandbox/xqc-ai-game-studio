import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { message, projectPath, request, type Project, type Mark, type Review, type Version } from './api';
import type { AttachmentSelection } from './Review';
import { Dialog } from './ui';

export type AttachmentType = 'marked' | 'detail' | 'left' | 'right';
export type Prepared = { kind: AttachmentType; version: string; label: string; data: string };
const labels = { marked: '標註圖', detail: '局部放大', left: '左圖原圖', right: '右圖原圖' };
async function render(
  project: string,
  version: Version,
  kind: AttachmentType,
  mark?: Mark,
): Promise<Prepared> {
  const response = await request(projectPath(project) + '/images/' + version.blob);
  const file = await response.blob();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const w = bitmap.width,
      h = bitmap.height;
    const g = canvas.getContext('2d')!;
    if (mark && kind === 'detail') {
      const width = Math.min(w, Math.max(220, w * 0.2, mark.rx * w * 3));
      const height = Math.min(h, Math.max(160, h * 0.2, mark.ry * h * 3));
      canvas.width = Math.round(Math.min(width * 2, 1024));
      canvas.height = Math.round((canvas.width * height) / width);
      g.drawImage(
        bitmap,
        Math.min(w - width, Math.max(0, mark.x * w - width / 2)),
        Math.min(h - height, Math.max(0, mark.y * h - height / 2)),
        width,
        height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    } else {
      canvas.width = w;
      canvas.height = h;
      g.drawImage(bitmap, 0, 0);
      if (mark && kind === 'marked') {
        const x = mark.x * w,
          y = mark.y * h;
        const r = Math.max(9, Math.min(w, h) * 0.022);
        const rx = mark.rx * w || r * 1.3,
          ry = mark.ry * h || r * 1.3;
        g.beginPath();
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        g.strokeStyle = '#fff';
        g.lineWidth = r * 0.35;
        g.stroke();
        g.strokeStyle = '#db412e';
        g.lineWidth = r * 0.21;
        g.stroke();
        const dx = Math.min(w - r, Math.max(r, x + rx * 0.7)),
          dy = Math.min(h - r, Math.max(r, y - ry * 0.7));
        g.beginPath();
        g.arc(dx, dy, r, 0, Math.PI * 2);
        g.fillStyle = '#cd3a24';
        g.fill();
        g.fillStyle = 'white';
        g.font = 'bold ' + r + 'px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(mark.number), dx, dy);
      }
    }
    return {
      kind,
      version: version.id,
      label: labels[kind] + ' · ' + version.label,
      data: canvas.toDataURL('image/png'),
    };
  } finally {
    bitmap.close();
  }
}

export function selectedContext(review: Review, selection: AttachmentSelection, mark?: Mark) {
  const rows: { kind: AttachmentType; version: Version }[] = [];
  for (const kind of ['marked', 'detail', 'left', 'right'] as const) {
    const key = kind === 'left' ? selection.left : kind === 'right' ? selection.right : mark?.version;
    const v = review.versions.find((v) => v.id === key);
    if (v) rows.push({ kind, version: v });
  }
  return rows;
}

type Props = {
  project: Project;
  selection: AttachmentSelection;
  clear: () => void;
  changed?: (data: Prepared[] | null) => void;
};
export function Attachments({ project, selection, clear, changed }: Props) {
  const review = project.plan.reviews.find((r) => r.id === selection.review);
  const mark = review?.notes.find((n) => n.id === selection.mark);
  const [checked, pick] = useState<AttachmentType[]>(
    selection.mark ? ['marked', 'detail'] : ['left', 'right'],
  );
  const [images, set] = useState<Prepared[]>([]);
  const [problem, fail] = useState(''),
    [preview, view] = useState<Prepared>();
  const rows = useMemo(
    () => (review ? selectedContext(review, selection, mark) : []),
    [review, selection, mark],
  );
  const valid = !!review && (!selection.mark || !!mark);
  useEffect(() => {
    let stale = false;
    changed?.(null);
    set([]);
    fail('');
    if (valid) {
      Promise.all(
        rows.filter((x) => checked.includes(x.kind)).map((x) => render(project.id, x.version, x.kind, mark)),
      )
        .then((ready) => {
          if (!stale) {
            set(ready);
            changed?.(ready);
          }
        })
        .catch((e) => {
          if (!stale) fail(message(e));
        });
    }
    return () => {
      stale = true;
    };
  }, [rows, checked, project.id, mark, valid, changed]);
  return (
    <div className="rv-attachments">
      <div className="sf-line spread">
        <b>{review?.name || '審閱已移除'}</b>
        <button className="ic" aria-label="移除對話附件" onClick={clear}>
          <X />
        </button>
      </div>
      {!valid && <p className="problem">找不到原本的記號。請重新選擇。</p>}
      {mark && (
        <p className="rv-note-ref">
          <b>#{mark.number} </b>
          {mark.comment || '位置批註'}
        </p>
      )}
      <div className="sf-line rv-tags">
        {rows.map(({ kind }) => (
          <label key={kind}>
            <input
              type="checkbox"
              checked={checked.includes(kind)}
              onChange={() =>
                pick((current) =>
                  current.includes(kind) ? current.filter((k) => k !== kind) : [...current, kind],
                )
              }
            />{' '}
            {labels[kind]}
          </label>
        ))}
      </div>
      {!!images.length && (
        <div className="rv-previews">
          {images.map((image) => (
            <button key={image.kind} onClick={() => view(image)} title={image.label}>
              <img alt={image.label} src={image.data} />
              <small>{labels[image.kind]}</small>
            </button>
          ))}
        </div>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      {preview && (
        <Dialog title={preview.label} wide close={() => view(undefined)}>
          <img src={preview.data} alt={preview.label} />
        </Dialog>
      )}
    </div>
  );
}
