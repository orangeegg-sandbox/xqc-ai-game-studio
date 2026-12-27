import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link2, Unlink } from 'lucide-react';
import { componentStylePreview, detachStyles } from '../../projects/screen-layout.mjs';
import { useText } from '../language';
import type { Plan, ScreenLayer, ScreenLayout, Section } from './api';
import type { Workspace } from './workspace';
import { drawScreen, layerNames } from './screenDrawing';
import { Dialog } from './ui';

const properties = {
  color: 'Color',
  fill: 'Fill',
  opacity: 'Opacity (%)',
  radius: 'Radius',
  bold: 'Bold',
  fontSize: 'Font size',
  align: 'Alignment',
  autoFit: 'Fit text',
  fit: 'Image fit',
} as const;

type SampleProps = {
  frame: ScreenLayout;
  layer: ScreenLayer;
  images: Map<string, HTMLImageElement>;
};

// Crop the actual destination renderer, including local text and artwork.
// The source supplies style values only, never images or strings to paint.
function Sample({ frame, layer, images, title }: SampleProps & { title: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext('2d')!;
    context.save();
    context.translate(-layer.x, -layer.y);
    drawScreen(canvas, frame, images);
    context.restore();
  }, [frame, images, layer]);
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <canvas ref={ref} width={layer.width} height={layer.height} aria-label={title} />
    </figure>
  );
}

export default function ComponentStyles({
  w,
  item,
  frame,
  layer,
  images,
  disabled,
  change,
}: SampleProps & {
  w: Workspace;
  item: Section;
  disabled: boolean;
  change: (frame: ScreenLayout) => void;
}) {
  const ui = useText();
  const [reviewed, review] = useState<Plan>();
  const source = w.interfaces.find((s) => s.id === layer.styleLink?.screen);
  const preview = useMemo(
    () => componentStylePreview(frame, layer.id, source, w.policy),
    [frame, layer.id, source, w.policy],
  );
  const changes: { layer: ScreenLayer; keys: (keyof typeof properties)[] }[] = preview?.changes ?? [];
  const count = changes.length;
  const close = () => review(undefined);
  function finish(next: ScreenLayout) {
    if (!disabled && w.editor.latest.current.plan === reviewed && next !== frame) change(next);
    close();
  }
  return (
    <>
      <button
        className="sf-btn sl-style-check"
        disabled={disabled}
        aria-label={ui('Review styles')}
        onClick={() => review(w.plan)}
      >
        <Link2 /> {ui('Review styles')}
        {count > 0 && <b>{count}</b>}
      </button>
      {reviewed && (
        <Dialog title={ui('Review styles')} close={close}>
          {reviewed !== w.plan || disabled ? (
            <p role="alert">{ui('The screen changed. Try again.')}</p>
          ) : (
            <div className="sf-stack sl-style-review">
              {preview && source ? (
                <>
                  <div className="sl-style-pair">
                    <div>
                      <small>{ui('Source component')}</small>
                      <b>
                        {source.title} / {preview.original.name || ui(layerNames[layer.kind])}
                      </b>
                    </div>
                    <div>
                      <small>{ui('Linked copy')}</small>
                      <b>
                        {item.title} / {layer.name || ui(layerNames[layer.kind])}
                      </b>
                    </div>
                  </div>
                  {count ? (
                    <>
                      <div className="sl-style-pair">
                        <Sample frame={frame} layer={layer} images={images} title={ui('Before')} />
                        <Sample frame={preview.frame} layer={layer} images={images} title={ui('After')} />
                      </div>
                      <div>
                        <b>
                          {ui('Affected layers')} · {count}
                        </b>
                        <ul className="sl-style-changes">
                          {changes.map(({ layer: target, keys }) => (
                            <li key={target.id}>
                              <b>{target.name || ui(layerNames[target.kind])}</b>
                              <span>{keys.map((key) => ui(properties[key])).join(' · ')}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <p>
                        {ui(
                          'Only the listed styles change. Text, layout, images, values and destinations stay local.',
                        )}
                      </p>
                    </>
                  ) : (
                    <p>{ui('No style changes to apply.')}</p>
                  )}
                  {preview.skipped > 0 && (
                    <small>
                      {ui('Skipped locked, hidden or unmatched layers')} · {preview.skipped}
                    </small>
                  )}
                </>
              ) : (
                <p>{ui('The original is unavailable. You can keep this copy or detach its styles.')}</p>
              )}
              <div className="sf-line sl-style-actions">
                <button className="sf-btn" onClick={() => finish(detachStyles(frame, layer.id))}>
                  <Unlink /> {ui('Detach styles')}
                </button>
                <button className="sf-btn push" onClick={close}>
                  {ui('Cancel')}
                </button>
                {!!count && preview && (
                  <button className="sf-btn primary" onClick={() => finish(preview.frame)}>
                    {ui('Apply styles')}
                  </button>
                )}
              </div>
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
