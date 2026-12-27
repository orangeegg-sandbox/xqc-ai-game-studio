import { useMemo, useState } from 'react';
import { Component, ShieldCheck, AlertTriangle, Monitor, Scan } from 'lucide-react';
import { useText } from '../language';
import {
  branchOf,
  clamp,
  inside,
  layerTree,
  minFrame,
  maxFrame,
  resizeScreen,
  sharedComponent,
} from '../../projects/screen-layout.mjs';
import type { ScreenLayer, ScreenLayout, Section } from './api';
import type { Workspace } from './workspace';
import { Dialog } from './ui';
import { layerNames, type Check } from './screenDrawing';

type Insets = NonNullable<ScreenLayout['insets']>;
export type PreviewOptions = {
  size?: { width: number; height: number; custom?: boolean };
  insets?: Insets;
  guides: boolean;
};

const previews = [
  ['Landscape', 1280, 720],
  ['Full HD', 1920, 1080],
  ['Ultrawide', 1680, 720],
  ['Tablet', 1024, 768],
  ['Square', 1080, 1080],
  ['Portrait', 720, 1280],
  ['Phone', 390, 844],
] as const;
const even = (n: number) => ({ left: n, top: n, right: n, bottom: n });
const presets = {
  none: even(0),
  tv: even(5),
  title: even(10),
  phone: { top: 6, bottom: 4, left: 0, right: 0 },
};
const safeNames = {
  none: 'None',
  tv: 'Action safe · 5%',
  title: 'Title safe · 10%',
  phone: 'Phone · 6% / 4%',
} as const;
const presetKeys = Object.keys(presets) as (keyof typeof presets)[];
const edges = ['top', 'right', 'bottom', 'left'] as const;
function preset(value: Insets) {
  return presetKeys.find((key) => edges.every((side) => presets[key][side] === value[side]));
}

export function NumberField({
  label,
  value,
  min,
  max,
  mixed = false,
  set,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  mixed?: boolean;
  set: (n: number) => void;
}) {
  const [draft, edit] = useState<string>();
  const [initial, remember] = useState(value);
  return (
    <label>
      {label}
      <input
        type="number"
        aria-label={label}
        value={draft ?? (mixed ? '' : value)}
        placeholder={mixed ? '—' : undefined}
        min={min}
        max={max}
        onChange={(e) => {
          if (draft === undefined) remember(value);
          edit(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') {
            e.stopPropagation();
            edit(undefined);
          }
        }}
        onBlur={() => {
          if (initial === value && draft && Number.isFinite(+draft)) {
            const n = clamp(+draft, min, max);
            if (n !== value || mixed) set(n);
          }
          edit(undefined);
        }}
      />
    </label>
  );
}

export function PreviewControls({
  frame,
  options,
  change,
}: {
  frame: ScreenLayout;
  options: PreviewOptions;
  change: (v: PreviewOptions) => void;
}) {
  const ui = useText(),
    { size, insets } = options;
  const dimensions = size ?? frame;
  return (
    <>
      <label className="sl-device" title={ui('Preview size')}>
        <Monitor aria-hidden="true" />
        <select
          aria-label={ui('Preview size')}
          value={!size ? 'original' : size.custom ? 'custom' : size.width + '×' + size.height}
          onChange={(e) => {
            const key = e.target.value;
            const [width, height] = key.split('×').map(Number);
            change({
              ...options,
              size:
                key === 'original'
                  ? undefined
                  : key === 'custom'
                    ? { width: dimensions.width, height: dimensions.height, custom: true }
                    : { width, height },
            });
          }}
        >
          <option value="original">
            {ui('Design size')} · {frame.width}×{frame.height}
          </option>
          {previews.map(([title, w, h]) => (
            <option key={title} value={w + '×' + h}>
              {ui(title)} · {w}×{h}
            </option>
          ))}
          <option value="custom">{ui('Custom')}</option>
        </select>
      </label>
      {size?.custom && (
        <div className="sl-custom-size">
          <NumberField
            label={ui('Width')}
            value={size.width}
            min={minFrame}
            max={maxFrame}
            set={(width) => change({ ...options, size: { ...size, width } })}
          />
          <NumberField
            label={ui('Height')}
            value={size.height}
            min={minFrame}
            max={maxFrame}
            set={(height) => change({ ...options, size: { ...size, height } })}
          />
        </div>
      )}
      <select
        className="sl-safe-selection"
        title={ui('Preview safe area')}
        aria-label={ui('Preview safe area')}
        value={insets ? preset(insets) : 'original'}
        onChange={(e) => {
          const key = e.target.value as keyof typeof presets;
          change({ ...options, insets: presets[key], guides: true });
        }}
      >
        <option value="original">{ui('Design safe area')}</option>
        {presetKeys.map((k) => (
          <option key={k} value={k}>
            {ui(safeNames[k])}
          </option>
        ))}
      </select>
    </>
  );
}

export function GuideSwitch({
  options,
  change,
}: {
  options: PreviewOptions;
  change: (v: PreviewOptions) => void;
}) {
  const ui = useText();
  return (
    <button
      className="ic sl-guide-switch"
      aria-label={ui('Safe area guide')}
      title={ui('Safe area guide')}
      aria-pressed={options.guides}
      onClick={() => change({ ...options, guides: !options.guides })}
    >
      <Scan />
    </button>
  );
}

export function SafeAreaControls({
  frame,
  change,
}: {
  frame: ScreenLayout;
  change: (next: ScreenLayout, batch?: string) => void;
}) {
  const ui = useText();
  const value = frame.insets ?? presets.none;
  const current = preset(value) ?? 'custom';
  const names = {
    left: 'Left inset (%)',
    right: 'Right inset (%)',
    top: 'Top inset (%)',
    bottom: 'Bottom inset (%)',
  } as const;
  const set = (insets: Insets) => change(resizeScreen(frame, frame.width, frame.height, insets), 'insets');
  return (
    <>
      <label>
        {ui('Safe area')}
        <select
          aria-label={ui('Safe area')}
          value={current}
          onChange={(e) => set(presets[e.target.value as keyof typeof presets])}
        >
          {current === 'custom' && <option value="custom">{ui('Custom')}</option>}
          {presetKeys.map((k) => (
            <option key={k} value={k}>
              {ui(safeNames[k])}
            </option>
          ))}
        </select>
      </label>
      <details className="sl-advanced">
        <summary>{ui('Custom insets')}</summary>
        <div className="sl-fields">
          {edges.map((k) => (
            <NumberField
              key={k}
              label={ui(names[k])}
              min={0}
              max={25}
              value={value[k]}
              set={(n) => set({ ...value, [k]: n })}
            />
          ))}
        </div>
      </details>
      <small>
        {ui('Safe area guides stay out of images. Pin important layers inside the guides in Constraints.')}
      </small>
    </>
  );
}

export function LayerConstraints({
  frame,
  layer,
  update,
  change,
}: {
  frame: ScreenLayout;
  layer: ScreenLayer;
  update: (changes: Partial<ScreenLayer>) => void;
  change: (next: ScreenLayout) => void;
}) {
  const ui = useText();
  const own = branchOf(frame, layer.id) as ScreenLayer[];
  const panels = frame.layers.filter((l) => l.kind === 'panel' && !own.includes(l));
  const all = layerTree(frame) as { layer: ScreenLayer; locked: boolean; hidden: boolean }[];
  const contains =
    layer.kind === 'panel'
      ? frame.layers.filter(
          (l) => l !== layer && !l.locked && !l.hidden && l.parent === layer.parent && inside(l, layer),
        )
      : [];
  const children = frame.layers.filter((l) => l.parent === layer.id && !l.locked && !l.hidden);
  return (
    <>
      <details className="sl-advanced sl-constraints">
        <summary>{ui('Constraints')}</summary>
        <div className="sl-fields">
          {(['horizontal', 'vertical'] as const).map((key) => {
            const row = key === 'horizontal';
            const title = ui(row ? 'Horizontal' : 'Vertical');
            return (
              <label key={key}>
                {title}
                <select
                  aria-label={title}
                  value={layer[key] ?? 'scale'}
                  onChange={(e) => update({ [key]: e.target.value })}
                >
                  <option value="scale">{ui('Scale')}</option>
                  <option value="start">{ui(row ? 'Left' : 'Top')}</option>
                  <option value="center">{ui('Center')}</option>
                  <option value="end">{ui(row ? 'Right' : 'Bottom')}</option>
                  <option value="stretch">{ui('Stretch')}</option>
                </select>
              </label>
            );
          })}
        </div>
        {!layer.parent && (
          <label className="sl-bold">
            <input
              type="checkbox"
              checked={!!layer.safe}
              onChange={(e) => update({ safe: e.target.checked })}
            />
            {ui('Keep inside safe area')}
          </label>
        )}
        {!!panels.length && (
          <label>
            {ui('Container')}
            <select
              aria-label={ui('Container')}
              value={layer.parent ?? ''}
              onChange={(e) => update({ parent: e.target.value || undefined, safe: undefined })}
            >
              <option value="">{ui('Screen')}</option>
              {panels.map((p) => {
                const node = all.find((l) => l.layer.id === p.id);
                return (
                  <option
                    key={p.id}
                    value={p.id}
                    disabled={p.locked || p.hidden || node?.locked || node?.hidden}
                  >
                    {p.name || ui('Panel')}
                  </option>
                );
              })}
            </select>
          </label>
        )}
        {layer.kind === 'panel' && (
          <>
            {(!children.length || !!contains.length) && (
              <button
                className="sf-btn"
                type="button"
                disabled={!contains.length}
                onClick={() =>
                  change({
                    ...frame,
                    layers: frame.layers.map((l) =>
                      contains.includes(l) ? { ...l, parent: layer.id, safe: undefined } : l,
                    ),
                  })
                }
              >
                {ui('Group inside')} · {contains.length}
              </button>
            )}
            {!!children.length && (
              <button
                className="sf-btn"
                type="button"
                onClick={() =>
                  change({
                    ...frame,
                    layers: frame.layers.map((l) =>
                      children.includes(l) ? { ...l, parent: layer.parent } : l,
                    ),
                  })
                }
              >
                {ui('Release children')} · {children.length}
              </button>
            )}
            <small>
              {ui('Move or resize the panel to carry its children. Deleting the panel keeps them in place.')}
            </small>
          </>
        )}
        <small>{ui('Edges pin a layer. Stretch keeps both margins. Scale follows the container.')}</small>
      </details>
      <label className="sl-bold">
        <input
          type="checkbox"
          checked={!!layer.component}
          onChange={(e) => update({ component: e.target.checked })}
        />
        {ui('Reusable component')}
      </label>
    </>
  );
}

export function Components({
  w,
  available,
  insert,
  close,
}: {
  w: Workspace;
  available: number;
  insert: (source: Section, layer: ScreenLayer, linkStyles: boolean) => void;
  close: () => void;
}) {
  const ui = useText();
  const [query, filter] = useState('');
  const [limit, show] = useState(24);
  const [linkStyles, link] = useState(false);
  const components = useMemo(
    () =>
      w.interfaces
        .filter((s) => s.layout && !w.policy.hidden.has(s.id))
        .flatMap((s) => {
          const tree = layerTree(s.layout) as { layer: ScreenLayer }[];
          return tree.flatMap(({ layer }) => {
            const group = layer.component && sharedComponent(s, layer.id, w.policy);
            return group ? [{ layer, screen: s, count: group.layers.length }] : [];
          });
        }),
    [w.interfaces, w.policy],
  );
  const filtered = components.filter(({ layer, screen }) =>
    (screen.title + ' ' + layer.name).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Dialog title={ui('Components')} close={close}>
      <div className="sf-stack sl-components">
        <p>
          {ui(
            'Mark a layer or panel as a reusable component. Each insertion makes an editable copy with its own children.',
          )}
        </p>
        {!!components.length && (
          <label className="sl-link-option">
            <input type="checkbox" checked={linkStyles} onChange={(e) => link(e.target.checked)} />
            {ui('Link styles for manual updates')}
          </label>
        )}
        {components.length > 6 && (
          <input
            type="search"
            aria-label={ui('Search components')}
            placeholder={ui('Search components')}
            value={query}
            onChange={(e) => {
              filter(e.target.value);
              show(24);
            }}
          />
        )}
        {filtered.slice(0, limit).map(({ screen, layer, count }) => (
          <button
            key={screen.id + layer.id}
            className="sf-line"
            disabled={count > available}
            onClick={() => insert(screen, layer, linkStyles)}
          >
            <Component />
            <span>
              <b>{layer.name || ui(layerNames[layer.kind])}</b>
              <small>
                {screen.title} · {ui('Layers')} {count}
              </small>
            </span>
            <small className="push">
              {ui(
                count > available ? 'Layer limit reached' : linkStyles ? 'Insert linked copy' : 'Insert copy',
              )}
            </small>
          </button>
        ))}
        {filtered.length > limit && (
          <button className="sf-btn" onClick={() => show(limit + 24)}>
            {ui('Show more')} · {filtered.length - limit}
          </button>
        )}
        {!filtered.length && <small>{ui(query ? 'No matches' : 'No shared components yet.')}</small>}
        <small>
          {ui(
            'Only visible, shared layers are listed. Marking a source screen Human only also protects screens using its copies.',
          )}
        </small>
      </div>
    </Dialog>
  );
}

export function ScreenChecks({ issues, select }: { issues: Check[]; select: (id: string) => void }) {
  const ui = useText();
  const [open, show] = useState(false);
  return (
    <>
      <button
        type="button"
        className="sf-line sl-checks"
        data-warning={!!issues.length}
        title={ui('Layout checks')}
        aria-label={ui('Layout checks')}
        onClick={() => show(true)}
      >
        {issues.length ? <AlertTriangle /> : <ShieldCheck />}
        <span>{ui('Checks')}</span> {issues.length}
      </button>
      {open && (
        <Dialog title={ui('Layout checks')} close={() => show(false)}>
          <div className="sf-stack sl-components">
            <p>
              {ui(
                issues.length
                  ? 'Select an issue to edit the layer at the design size.'
                  : 'No clipping, unsafe controls or covered buttons detected at this size.',
              )}
            </p>
            {issues.map((issue) => (
              <button
                key={issue.id + issue.issue}
                className="sf-line"
                onClick={() => {
                  show(false);
                  select(issue.id);
                }}
              >
                <AlertTriangle />
                <span>
                  <b>{issue.name}</b>
                  <small>{ui(issue.issue)}</small>
                </span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}
