import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Lock, Trash2, Unlock } from 'lucide-react';
import {
  boundsFor,
  minFrame,
  maxFrame,
  minLayer,
  resizeScreen,
  layerLimit,
  branchOf,
  layerTree,
} from '../../projects/screen-layout.mjs';
import { useText } from '../language';
import type { ScreenLayout, ScreenLayer, Section } from './api';
import { labelMetrics, layerNames } from './screenDrawing';
import { NumberField, LayerConstraints, SafeAreaControls } from './ScreenResponsive';

function Swatch({ label, value, set }: { label: string; value: string; set: (color: string) => void }) {
  return (
    <label>
      {label}
      <span className="sl-color">
        <input type="color" aria-label={label} value={value} onChange={(e) => set(e.target.value)} />
        {value.toUpperCase()}
      </span>
    </label>
  );
}

export function LayerTools({
  l,
  update,
}: {
  l: ScreenLayer;
  update: (changes: Partial<ScreenLayer>) => void;
}) {
  const ui = useText();
  return (
    <>
      <button
        className="ic"
        title={ui(l.hidden ? 'Show layer' : 'Hide layer')}
        aria-label={ui(l.hidden ? 'Show layer' : 'Hide layer')}
        onClick={() => update({ hidden: !l.hidden })}
      >
        {l.hidden ? <EyeOff /> : <Eye />}
      </button>
      <button
        className="ic"
        title={ui(l.locked ? 'Unlock layer' : 'Lock layer')}
        aria-label={ui(l.locked ? 'Unlock layer' : 'Lock layer')}
        onClick={() => update({ locked: !l.locked })}
      >
        {l.locked ? <Lock /> : <Unlock />}
      </button>
    </>
  );
}

export function ScreenInspector({
  frame,
  selected: l,
  task,
  screens,
  change,
  update,
  reorder,
  duplicate,
  remove,
  imagePicker,
  styles,
  clear,
}: {
  frame: ScreenLayout;
  selected?: ScreenLayer;
  task: () => void;
  screens: Section[];
  change: (frame: ScreenLayout, batch?: string) => void;
  update: (changes: Partial<ScreenLayer>, batch?: string) => void;
  reorder: (by: number) => void;
  duplicate: () => void;
  remove: () => void;
  imagePicker: ReactNode;
  styles?: ReactNode;
  clear: () => void;
}) {
  const ui = useText();
  if (!l) {
    const aspect = frame.width + '×' + frame.height;
    const sizes = [
      '1280×720',
      '1920×1080',
      '1680×720',
      '1024×768',
      '720×1280',
      '1080×1920',
      '390×844',
      '1080×1080',
    ];
    return (
      <aside className="sl-inspector">
        <b>{ui('Screen settings')}</b>
        <label>
          {ui('Frame size')}
          <select
            aria-label={ui('Frame size')}
            value={aspect}
            onChange={(e) => {
              const [width, height] = e.target.value.split('×').map(Number);
              change(resizeScreen(frame, width, height));
            }}
          >
            {!sizes.includes(aspect) && (
              <option value={aspect}>
                {ui('Custom')} · {aspect}
              </option>
            )}
            {sizes.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <div className="sl-fields">
          <NumberField
            label={ui('Width')}
            value={frame.width}
            min={minFrame}
            max={maxFrame}
            set={(n) => change(resizeScreen(frame, n, frame.height))}
          />
          <NumberField
            label={ui('Height')}
            value={frame.height}
            min={minFrame}
            max={maxFrame}
            set={(n) => change(resizeScreen(frame, frame.width, n))}
          />
        </div>
        <Swatch
          label={ui('Background')}
          value={frame.background}
          set={(background) => change({ ...frame, background }, 'background')}
        />
        <small>{ui('Frame edits resize the saved design. Use Preview to test other sizes.')}</small>
        <SafeAreaControls frame={frame} change={change} />
      </aside>
    );
  }
  const siblings = frame.layers.filter((row) => row.parent === l.parent);
  const idx = siblings.indexOf(l);
  const parent = boundsFor(frame, l);
  const inherited = layerTree(frame).find(({ layer }: { layer: ScreenLayer }) => layer.id === l.id);
  const metrics = 'text' in l ? labelMetrics(l) : undefined;
  return (
    <aside className="sl-inspector">
      <div className="sf-line">
        <button className="pl-link" onClick={clear}>
          {ui('Screen')}
        </button>
        <span> / </span>
        <b>{ui(layerNames[l.kind])}</b>
        <span className="push" />
        {!inherited?.locked && <LayerTools l={l} update={update} />}
      </div>
      {(inherited?.locked || inherited?.hidden) && (
        <small>
          {ui(
            inherited.locked
              ? 'Unlock the parent panel to edit this layer.'
              : 'This layer is hidden by its panel.',
          )}
        </small>
      )}
      {styles}
      <fieldset disabled={l.locked || inherited?.locked}>
        <label>
          {ui('Layer name')}
          <input
            aria-label={ui('Layer name')}
            value={l.name}
            maxLength={100}
            onChange={(e) => update({ name: e.target.value }, 'name')}
          />
        </label>
        <div className="sl-fields">
          <NumberField
            label="X"
            min={parent.x}
            max={parent.x + parent.width - l.width}
            value={l.x}
            set={(x) => update({ x })}
          />
          <NumberField
            label="Y"
            min={parent.y}
            max={parent.y + parent.height - l.height}
            value={l.y}
            set={(y) => update({ y })}
          />
          <NumberField
            label={ui('Width')}
            min={minLayer}
            max={parent.x + parent.width - l.x}
            value={l.width}
            set={(width) => update({ width })}
          />
          <NumberField
            label={ui('Height')}
            min={minLayer}
            max={parent.y + parent.height - l.y}
            value={l.height}
            set={(height) => update({ height })}
          />
        </div>
        <LayerConstraints frame={frame} layer={l} update={update} change={change} />
        {'text' in l && (
          <>
            <label>
              {ui('Display text')}
              <textarea
                aria-label={ui('Display text')}
                rows={2}
                maxLength={500}
                value={l.text}
                onChange={(e) => update({ text: e.target.value }, 'text')}
              />
            </label>
            <div className="sl-fields">
              <NumberField
                label={ui('Font size')}
                min={8}
                max={200}
                value={l.fontSize}
                set={(fontSize) => update({ fontSize })}
              />
              <label>
                {ui('Alignment')}
                <select
                  aria-label={ui('Alignment')}
                  value={l.align}
                  onChange={(e) => update({ align: e.target.value as typeof l.align })}
                >
                  <option value="left">{ui('Left')}</option>
                  <option value="center">{ui('Center')}</option>
                  <option value="right">{ui('Right')}</option>
                </select>
              </label>
            </div>
            <div className="sf-line sl-type-tools">
              <label className="sl-bold">
                <input
                  type="checkbox"
                  checked={l.bold}
                  onChange={(e) => update({ bold: e.target.checked })}
                />
                {ui('Bold')}
              </label>
              <label className="sl-bold">
                <input
                  type="checkbox"
                  checked={!!l.autoFit}
                  onChange={(e) => update({ autoFit: e.target.checked })}
                />
                {ui('Fit text')}
              </label>
            </div>
            {metrics?.overflow ? (
              <small className="sl-overflow" role="status">
                {ui('Text is clipped')}
              </small>
            ) : (
              metrics &&
              metrics.size < l.fontSize && (
                <small>
                  {ui('Rendered size')} · {metrics.size} px
                </small>
              )
            )}
          </>
        )}
        {l.kind === 'meter' && (
          <NumberField
            label={ui('Value (%)')}
            min={0}
            max={100}
            value={l.value}
            set={(value) => update({ value })}
          />
        )}
        {l.kind === 'button' && (
          <label>
            {ui('Open screen')}
            <select
              aria-label={ui('Open screen')}
              value={l.target ?? ''}
              onChange={(e) => update({ target: e.target.value || null })}
            >
              <option value="">{ui('None')}</option>
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {l.kind === 'image' && (
          <>
            <label>
              {ui('Image fit')}
              <select
                aria-label={ui('Image fit')}
                value={l.fit}
                onChange={(e) => update({ fit: e.target.value as 'contain' | 'cover' })}
              >
                <option value="contain">{ui('Contain')}</option>
                <option value="cover">{ui('Cover')}</option>
              </select>
            </label>
            {imagePicker}
          </>
        )}
        <div className="sl-fields">
          {'fill' in l && (
            <Swatch label={ui('Fill')} value={l.fill} set={(fill) => update({ fill }, 'fill')} />
          )}
          {'color' in l && (
            <Swatch label={ui('Color')} value={l.color} set={(color) => update({ color }, 'color')} />
          )}
          <NumberField
            label={ui('Opacity (%)')}
            value={l.opacity}
            min={0}
            max={100}
            set={(opacity) => update({ opacity })}
          />
          {'radius' in l && (
            <NumberField
              label={ui('Radius')}
              value={l.radius}
              min={0}
              max={120}
              set={(radius) => update({ radius })}
            />
          )}
        </div>
        <div className="sf-line sl-actions">
          <button
            className="ic"
            title={ui('Move forward')}
            disabled={idx === siblings.length - 1}
            onClick={() => reorder(1)}
          >
            <ArrowUp />
          </button>
          <button className="ic" title={ui('Move backward')} disabled={idx === 0} onClick={() => reorder(-1)}>
            <ArrowDown />
          </button>
          <button
            className="ic"
            title={ui('Duplicate layer')}
            disabled={frame.layers.length + branchOf(frame, l.id).length > layerLimit}
            onClick={duplicate}
          >
            <Copy />
          </button>
          <button className="ic" title={ui('Delete layer')} onClick={remove}>
            <Trash2 />
          </button>
        </div>
      </fieldset>
      {l.locked && <small>{ui('Unlock this layer to make changes.')}</small>}
      <button className="sf-btn" onClick={task}>
        {ui('Create task')}
      </button>
    </aside>
  );
}
