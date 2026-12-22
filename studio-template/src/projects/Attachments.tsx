import { textNow, useText } from '../language';
import { useLayoutEffect, useState } from 'react';
import { Images, X } from 'lucide-react';
import { comparisonNotes } from '../../projects/selection.mjs';
import { message, projectPath, request, type Project, type Mark, type Version } from './api';
import type { AttachmentSelection } from './Review';

export type Prepared = { kind: 'left' | 'right'; version: string; label: string; data: string };
function drawMark(g: CanvasRenderingContext2D, m: Mark) {
  const { width: w, height: h } = g.canvas;
  const x = m.x * w,
    y = m.y * h;
  const r = Math.max(9, Math.min(w, h) * 0.026);
  const rx = m.rx * w,
    ry = m.ry * h;
  const outline = (path: () => void) => {
    g.beginPath();
    path();
    g.strokeStyle = '#fff';
    g.lineWidth = Math.max(2, r * 0.35);
    g.stroke();
    g.strokeStyle = '#df3e24';
    g.lineWidth = Math.max(1, r * 0.21);
    g.stroke();
  };
  if (m.shape === 'circle' && rx && ry) outline(() => g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
  const px = Math.min(w - r - 2, Math.max(r + 2, x + rx * 0.7)),
    py = Math.min(h - r - 2, Math.max(r + 2, y - ry * 0.7));
  g.beginPath();
  g.arc(px, py, r, 0, Math.PI * 2);
  g.fillStyle = '#cd341e';
  g.fill();
  g.lineWidth = Math.max(1, r * 0.12);
  g.strokeStyle = 'white';
  g.stroke();
  g.fillStyle = 'white';
  g.font = 'bold ' + r * 1.09 + 'px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(m.number), px, py, r * 1.7);
}
async function render(
  project: string,
  version: Version,
  kind: Prepared['kind'],
  marks: Mark[],
  signal: AbortSignal,
): Promise<Prepared> {
  const res = await request(projectPath(project) + '/images/' + version.blob, undefined, signal);
  const bitmap = await createImageBitmap(await res.blob());
  try {
    signal.throwIfAborted();
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const g = canvas.getContext('2d')!;
    g.drawImage(bitmap, 0, 0);
    for (const mark of marks) if (mark.version === version.id) drawMark(g, mark);
    const data = await new Promise<string>((resolve, reject) =>
      canvas.toBlob((blob) => {
        if (!blob || blob.size > 8 * 1024 * 1024) {
          reject(new Error(textNow('The annotated image is too large. Choose a smaller image.')));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(textNow('Could not load the annotated image.')));
        reader.readAsDataURL(blob);
      }, 'image/png'),
    );
    return { kind, version: version.id, label: (kind === 'left' ? 'A' : 'B') + ' · ' + version.label, data };
  } finally {
    bitmap.close();
  }
}

type Props = {
  project: Project;
  selection: AttachmentSelection;
  clear: () => void;
  changed: (data: Prepared[] | null) => void;
  inspect: () => void;
  textual: boolean;
};
export function Attachments({ project, selection, clear, changed, inspect, textual }: Props) {
  const ui = useText();
  const review = project.plan.reviews.find((r) => r.id === selection.review);
  const marks: Mark[] = comparisonNotes(review, selection);
  const [problem, fail] = useState('');
  const sides = (['left', 'right'] as const).filter((kind) => !!selection[kind]);
  const valid =
    review &&
    sides.every((kind) => review.versions.some((v) => v.id === selection[kind])) &&
    (!selection.mark || review.notes.some((m) => m.id === selection.mark));
  // Text edits don't change the numbered pixels. Recompose only when a
  // frame, coordinate, shape or membership changes.
  const layout = JSON.stringify(
    marks.map(({ version, number, shape, x, y, rx, ry }) => [version, number, shape, x, y, rx, ry]),
  );
  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    changed(null);
    fail('');
    if (valid && review && !textual) {
      Promise.all(
        sides.map((kind) =>
          render(
            project.id,
            review.versions.find((v) => v.id === selection[kind])!,
            kind,
            marks,
            signal,
          ),
        ),
      )
        .then((ready) => {
          if (!signal.aborted) changed(ready);
        })
        .catch((e) => {
          if (!signal.aborted) fail(message(e));
        });
    }
    return () => controller.abort();
  }, [project.id, selection, review?.versions, valid, layout, changed, textual]);
  return (
    <div className="compare-chip">
      <button
        type="button"
        className="compare-summary"
        onClick={inspect}
        title={ui('Review this comparison')}
      >
        <Images />
        <span>
          {textual
            ? ui('Text only')
            : sides.length === 2
              ? ui('A + B comparison')
              : sides[0] === 'left'
                ? ui('Reference A')
                : ui('Game frame B')}
          {marks.length > 0 && ' · ' + marks.length + (marks.length === 1 ? ui(' mark') : ui(' marks'))}
        </span>
      </button>
      <button type="button" className="ic" aria-label={ui('Remove attachment')} onClick={clear}>
        <X />
      </button>
      {(!valid || problem) && (
        <p role="alert" className="problem">
          {problem || ui('The comparison changed. Select the frames again.')}
        </p>
      )}
    </div>
  );
}
