import { Box, X, ArrowUpRight, Clock, Palette } from 'lucide-react';
import { useText } from '../language';
import { CanvasText } from './CanvasText';
import { pinnedText } from './markdownEditing';
import type { Card } from './api';
import type { Workspace } from './workspace';
import { useImage } from './ui';
import { linkedImage, sourceName } from './Objects';
import { objectInfo } from '../../projects/objects.mjs';

type Props = {
  w: Workspace;
  source: string;
  image?: string;
  preview?: string;
  timing?: Card['timing'];
  note: string;
  select: () => void;
  update: (body: string) => void;
  remove: () => void;
  open: (kind: string, id: string) => void;
};
export function ObjectCard({ w, source, image, preview, timing, note, select, update, remove, open }: Props) {
  const ui = useText();
  const src = objectInfo(w.plan, source);
  const url = useImage(w.id, image ?? (!preview ? linkedImage(w.plan, source) : undefined));
  if (!src) return null;
  const records = src.object?.properties ?? [];
  const media = preview || url;
  return (
    <>
      <div className="sf-line cx-card-top">
        {w.plan.artDirection === source ? (
          <span className="sf-line da-tag">
            <Palette />
            <b>{ui('Art direction')}</b>
          </span>
        ) : (
          <>
            <Box />
            <b>{ui(sourceName(src))}</b>
          </>
        )}
        {timing && (
          <small className="sf-line">
            <Clock />
            {timing.start} ms
          </small>
        )}
        <button
          className="ic push"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            remove();
          }}
          aria-label={ui('Remove from board')}
          title={ui('Remove from board')}
        >
          <X />
        </button>
      </div>
      {media && <img className="cx-cover" draggable={false} src={media} alt={src.title} />}
      <button
        className="cx-card-title"
        title={ui('Open source')}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          open(src.kind, source);
        }}
      >
        {src.title || ui('Untitled')}
        <ArrowUpRight />
      </button>
      <CanvasText
        text={pinnedText(
          w.plan.sections.find((s) => s.id === source),
          src.body,
        )}
      />
      {records.length > 0 && (
        <dl className="cx-properties">
          {records.slice(0, 4).map((row: { name: string; value: string }) => (
            <div key={row.name}>
              <dt>{row.name}</dt>
              <dd>
                {w.plan.artDirection === source && /^#[0-9a-f]{6}$/i.test(row.value) && (
                  <i className="da-swatch" aria-hidden="true" style={{ backgroundColor: row.value }} />
                )}
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <input
        type="text"
        className="cx-caption"
        value={note}
        maxLength={8192}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onFocus={select}
        aria-label={ui('Board annotation')}
        placeholder={ui('Add a board note…')}
        onChange={(e) => update(e.target.value)}
      />
    </>
  );
}
