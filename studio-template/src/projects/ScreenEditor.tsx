import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Download,
  Component,
  Link2,
  Gauge,
  Image as Photo,
  LayoutPanelTop,
  RectangleHorizontal,
  Scan,
  Square,
  Type,
} from 'lucide-react';
import {
  emptyScreen,
  layerLimit,
  resizeScreen,
  layerTree,
  copyLayers,
  removeLayer,
  changeLayer,
} from '../../projects/screen-layout.mjs';
import { useText } from '../language';
import type { Workspace } from './workspace';
import {
  api,
  assetChoices,
  download,
  message,
  projectPath,
  uid,
  type ScreenLayout,
  type ScreenLayer,
  type Section,
  type Version,
} from './api';
import { Dialog, ImageInput, Picture } from './ui';
import { newReview } from './Review';
import { layerNames, makeLayer, screenPng, screenChecks } from './screenDrawing';
import {
  Components,
  GuideSwitch,
  PreviewControls,
  ScreenChecks,
  type PreviewOptions,
} from './ScreenResponsive';
import { LayerTools, ScreenInspector } from './ScreenInspector';
import ComponentStyles from './ComponentStyles';
import ScreenStage, { useScreenArt } from './ScreenStage';

const icons = { text: Type, button: RectangleHorizontal, meter: Gauge, panel: Square, image: Photo };
const tools = Object.keys(icons) as ScreenLayer['kind'][];

// The library can contain thousands of versions. Decode thumbnails only for
// the current page and never start any work for a closed picker.
function ScreenImages({
  w,
  item,
  images,
  choose,
  close,
}: {
  w: Workspace;
  item: Section;
  images: string[];
  choose: (blob: string, name: string) => void;
  close: () => void;
}) {
  const ui = useText();
  const [query, search] = useState('');
  const [page, go] = useState(0);
  const options = [
    ...new Map(
      [
        ...images.map((key, i) => ({
          key,
          name: item.media?.find((m) => m.blob === key)?.name ?? ui('Reference') + ' ' + (i + 1),
        })),
        ...assetChoices(w.plan, 'png'),
      ].map((v) => [v.key, v]),
    ).values(),
  ];
  const filtered = options.filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase()));
  const count = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / count));
  const current = Math.min(page, pages - 1);
  return (
    <Dialog title={ui('Choose an image')} close={close}>
      <div className="sf-stack">
        <div className="sf-line">
          {options.length > count && (
            <input
              type="search"
              aria-label={ui('Search assets')}
              placeholder={ui('Search assets...')}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
          )}
          <ImageInput id={w.id} label={ui('Upload image')} done={choose} />
        </div>
        {query && !filtered.length && <small>{ui('No matches')}</small>}
        {!!filtered.length && (
          <div className="sl-images">
            {filtered.slice(current * count, (current + 1) * count).map((o) => (
              <button key={o.key} onClick={() => choose(o.key, o.name)} title={o.name}>
                <Picture id={w.id} blob={o.key} alt="" />
                <span>{o.name}</span>
              </button>
            ))}
          </div>
        )}
        {pages > 1 && (
          <div className="sf-line spread">
            <button className="sf-btn" disabled={!current} onClick={() => go(current - 1)}>
              {ui('Previous page')}
            </button>
            <small>
              {current + 1} / {pages}
            </small>
            <button className="sf-btn" disabled={current + 1 === pages} onClick={() => go(current + 1)}>
              {ui('Next page')}
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

export default function ScreenEditor({
  w,
  item,
  images,
  reference,
  list,
  preview,
  device,
  setDevice,
  jump,
  design,
}: {
  w: Workspace;
  item: Section;
  images: string[];
  reference?: string;
  list: ReactNode;
  preview: boolean;
  device: PreviewOptions;
  setDevice: (v: PreviewOptions) => void;
  jump: (target: string) => void;
  design: () => void;
}) {
  const ui = useText();
  const frame: ScreenLayout = useMemo(() => item.layout ?? emptyScreen(), [item.layout]);
  const layers = frame.layers;
  const { display, issues } = useMemo(() => {
    const constrained = new Set<string>();
    const size = device.size ?? frame;
    const display: ScreenLayout =
      preview && (device.size || device.insets)
        ? resizeScreen(frame, size.width, size.height, device.insets ?? frame.insets, constrained)
        : frame;
    return { display, issues: screenChecks(display, constrained) };
  }, [frame, preview, device.size, device.insets]);
  const showGuides = !!display.insets && Object.values(display.insets).some(Boolean);
  const tree = layerTree(frame, true) as {
    layer: ScreenLayer;
    depth: number;
    locked: boolean;
    hidden: boolean;
  }[];
  const { screenLayer: current, selectScreenLayer: select } = w;
  const [picker, pick] = useState<'add' | 'replace'>();
  const [library, showLibrary] = useState(false);
  const [busy, wait] = useState(false);
  const [problem, fail] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = useScreenArt(w.id, frame);
  const selected = tree.find((v) => v.layer.id === current);
  const active = selected?.layer;
  const full = layers.length >= layerLimit;

  function change(layout: ScreenLayout, batch?: string) {
    fail('');
    w.edit(
      (p) => {
        const next = p.sections.find((s) => s.id === item.id);
        if (!next || next.layout !== item.layout || next.object?.kind !== 'interface') {
          fail(ui('The screen changed. Try again.'));
          return p;
        }
        return { ...p, sections: p.sections.map((s) => (s === next ? { ...s, layout } : s)) };
      },
      batch && item.id + ':' + batch,
    );
  }
  function update(l: ScreenLayer, patch: Partial<ScreenLayer>, batch?: string) {
    change(changeLayer(frame, l, patch), batch && l.id + ':' + batch);
  }
  function insert(layer: ScreenLayer) {
    if (full) return;
    change({ ...frame, layers: [...layers, layer] });
    select(layer.id);
  }
  function remove() {
    if (!active || active.locked || selected?.locked) return;
    change(removeLayer(frame, active.id));
    select('');
  }
  function duplicate() {
    if (!active || active.locked || selected?.locked || full) return;
    const copied = copyLayers(frame, active.id, frame);
    if (!copied) return fail(ui('Layer limit reached'));
    change(copied.frame);
    select(copied.root);
  }
  function reorder(by: number) {
    if (!active || active.locked || selected?.locked) return;
    const siblings = layers.filter((l) => l.parent === active.parent);
    const adjacent = siblings[siblings.indexOf(active) + by];
    if (!adjacent) return;
    const index = layers.indexOf(active);
    const next = layers.slice();
    next[index] = adjacent;
    next[layers.indexOf(adjacent)] = active;
    change({ ...frame, layers: next });
  }
  function image(blob: string, name: string) {
    if (picker === 'add') insert(makeLayer(frame, 'image', name, blob));
    else if (active?.kind === 'image' && !active.locked && !selected?.locked) update(active, { blob });
    pick(undefined);
  }

  async function exportFrame(compare: boolean) {
    const node = canvas.current;
    if (!node || !art.ready || busy) return;
    wait(true);
    fail('');
    try {
      const png = await screenPng(node);
      const sizeSuffix = preview && device.size ? ' · ' + display.width + '×' + display.height : '';
      if (!compare) return download(item.title + sizeSuffix + '.png', png);
      const { blob } = await api<{ blob: string }>(projectPath(w.id) + '/images', png);
      if (canvas.current !== node) return;
      const plan = w.editor.latest.current.plan;
      if (plan !== w.plan) throw Error(ui('The screen changed. Try again.'));
      // Only reuse a dedicated review for this interface. Never modify a
      // shared scene review or replace an approved reference or annotation.
      const prior = plan.reviews.find(
        (r) =>
          !r.hudScreen &&
          !r.scenes.length &&
          r.sections.length === 1 &&
          r.sections[0] === item.id &&
          (!reference || r.versions.some((v) => v.id === r.target && v.blob === reference)),
      );
      const review = prior ?? newReview({ section: item.id, reference }, plan);
      const existing = review.versions.find(
        (v) =>
          v.blob === blob &&
          v.layoutInputs?.length === art.keys.length &&
          v.layoutInputs.every((key) => art.keys.includes(key)),
      );
      if ((!prior && plan.reviews.length >= 500) || (!existing && review.versions.length >= 300))
        throw Error(ui('Review limit reached. Export a PNG instead.'));
      const version: Version = existing ?? {
        id: uid(),
        side: 'B',
        blob,
        source: 'manual',
        captureId: null,
        created: Date.now(),
        layoutInputs: art.keys,
        label:
          ui('Layout preview') +
          ' · ' +
          (1 + review.versions.filter((v) => v.layoutInputs).length) +
          sizeSuffix,
      };
      if (!existing || review.active !== existing.id) {
        const next = {
          ...review,
          active: version.id,
          versions: existing ? review.versions : [...review.versions, version],
        };
        w.change({
          ...plan,
          reviews: prior ? plan.reviews.map((r) => (r === prior ? next : r)) : [...plan.reviews, next],
        });
      }
      w.openReview(review.id);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="sl-space" data-mode={preview ? 'preview' : 'edit'}>
      {!preview && (
        <aside className="as-browser">
          {list}
          <h4>
            {ui('Layers')} · {layers.length}
          </h4>
          <div className="sl-layers">
            {tree.map(({ layer: l, depth, hidden, locked }) => {
              const Icon = icons[l.kind];
              const label = l.name || ui(layerNames[l.kind]);
              return (
                <div
                  key={l.id}
                  className="sf-line"
                  style={{ paddingLeft: Math.min(depth, 4) * 14 }}
                  data-child={depth > 0}
                  data-hidden={hidden}
                  data-active={l.id === active?.id}
                >
                  <button title={label} aria-pressed={l.id === active?.id} onClick={() => select(l.id)}>
                    {l.component ? (
                      <Component className="sl-master" />
                    ) : l.styleLink ? (
                      <Link2 className="sl-master" />
                    ) : (
                      <Icon />
                    )}
                    <span>
                      <b>{label}</b>
                    </span>
                  </button>
                  {!locked && <LayerTools l={l} update={(patch) => update(l, patch)} />}
                </div>
              );
            })}
          </div>
        </aside>
      )}
      <section className="sl-canvas">
        <div className="sf-line sl-tools">
          {!preview &&
            tools.map((kind) => {
              const Icon = icons[kind];
              const name = ui(layerNames[kind]);
              return (
                <button
                  className="sf-btn"
                  key={kind}
                  disabled={full}
                  title={name}
                  aria-label={name}
                  onClick={() => (kind === 'image' ? pick('add') : insert(makeLayer(frame, kind, name)))}
                >
                  <Icon />
                  <span>{name}</span>
                </button>
              );
            })}
          {preview ? (
            <PreviewControls frame={frame} options={device} change={setDevice} />
          ) : (
            <button
              className="sf-btn"
              title={ui('Components')}
              aria-label={ui('Components')}
              onClick={() => showLibrary(true)}
            >
              <Component />
              <span>{ui('Components')}</span>
            </button>
          )}
          {showGuides && <GuideSwitch options={device} change={setDevice} />}
          <span className="push" />
          <button
            className="sf-btn"
            disabled={!art.ready || busy || !layers.length}
            title={ui('Export PNG')}
            aria-label={ui('Export PNG')}
            onClick={() => void exportFrame(false)}
          >
            <Download />
            PNG
          </button>
          <button
            className="sf-btn"
            disabled={!art.ready || busy || !layers.length}
            onClick={() => void exportFrame(true)}
          >
            <Scan />
            {ui('Compare draft')}
          </button>
        </div>
        {problem && (
          <small role="alert" className="sf-error">
            {problem}
          </small>
        )}
        <div className="sl-bed canvas-dot-grid">
          <ScreenStage
            frame={display}
            guides={device.guides}
            art={art}
            canvas={canvas}
            preview={preview}
            jump={jump}
            selected={active?.id}
            select={select}
            duplicate={duplicate}
            remove={remove}
            move={(before, next, batch) => {
              const now = layers.find((l) => l.id === before.id);
              if (!now || now.locked || selected?.locked || JSON.stringify(before) !== JSON.stringify(now))
                return fail(ui('The screen changed. Try again.'));
              if (
                before.x === next.x &&
                before.y === next.y &&
                before.width === next.width &&
                before.height === next.height
              )
                return;
              update(now, next, batch);
            }}
          />
          {!layers.length && (
            <div className="sl-empty">
              <LayoutPanelTop />
              {preview ? (
                <button className="sf-btn" onClick={design}>
                  {ui('Start layout')}
                </button>
              ) : (
                <span>{ui('Choose a tool above to add your first layer.')}</span>
              )}
            </div>
          )}
        </div>
        <div className="sf-line sl-foot">
          <button disabled={preview} onClick={() => select('')} title={ui('Screen settings')}>
            {display.width} × {display.height}
          </button>
          {!preview && (
            <>
              <select
                aria-label={ui('Layers')}
                value={active?.id ?? ''}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">{ui('Screen')}</option>
                {tree.map(({ layer: l, depth }) => (
                  <option key={l.id} value={l.id}>
                    {'　'.repeat(Math.min(depth, 4))}
                    {l.name || ui(layerNames[l.kind])}
                  </option>
                ))}
              </select>
              <small>
                {full
                  ? ui('Layer limit reached')
                  : active
                    ? ui('Arrow keys move · Shift moves 10 px')
                    : ui('Drag to move · Use the corner to resize')}
              </small>
            </>
          )}
          {preview && <small>{ui('Click a linked button to open another screen.')}</small>}
          <ScreenChecks
            issues={issues}
            select={(id) => {
              design();
              select(id);
            }}
          />
        </div>
      </section>
      {!preview && (
        <ScreenInspector
          key={active?.id}
          frame={frame}
          selected={active}
          task={() =>
            active &&
            w.startTask({
              title: item.title + ' · ' + (active.name || ui(layerNames[active.kind])),
              note: '',
              target: { kind: 'section', id: item.id, layer: active.id },
            })
          }
          change={change}
          styles={
            active?.styleLink && (
              <ComponentStyles
                w={w}
                item={item}
                frame={frame}
                layer={active}
                disabled={!!(active.locked || active.hidden || selected?.locked || selected?.hidden)}
                images={art.decoded}
                change={change}
              />
            )
          }
          clear={() => select('')}
          screens={w.interfaces.filter((s) => s.id !== item.id)}
          update={(patch, batch) => active && update(active, patch, batch)}
          duplicate={duplicate}
          remove={remove}
          reorder={reorder}
          imagePicker={
            <button className="sf-btn" onClick={() => pick('replace')}>
              <Photo />
              {ui('Replace image')}
            </button>
          }
        />
      )}
      {picker && (
        <ScreenImages w={w} item={item} images={images} choose={image} close={() => pick(undefined)} />
      )}
      {library && (
        <Components
          w={w}
          available={layerLimit - layers.length}
          close={() => showLibrary(false)}
          insert={(source, layer, linkStyles) => {
            if (w.editor.latest.current.plan !== w.plan) {
              showLibrary(false);
              return fail(ui('The screen changed. Try again.'));
            }
            const copied = copyLayers(source.layout, layer.id, frame, {
              originScreen: source.id,
              screen: item.id,
              linkStyles,
            });
            if (!copied) return fail(ui('The screen changed. Try again.'));
            change(copied.frame);
            select(copied.root);
            showLibrary(false);
          }}
        />
      )}
    </div>
  );
}
