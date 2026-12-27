import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Columns2,
  ImagePlus,
  Images,
  LayoutPanelTop,
  PanelsTopLeft,
  Pencil,
  Pin,
  Play,
  Plus,
  Scan,
} from 'lucide-react';
import { emptyScreen, layerLimit } from '../../projects/screen-layout.mjs';
import { makeLayer } from './screenDrawing';
import ScreenEditor from './ScreenEditor';
import type { PreviewOptions } from './ScreenResponsive';
import { sectionText } from '../../projects/objects.mjs';
import { linkedImage } from '../../projects/board-data.mjs';
import { sectionImages } from '../../projects/markdown-images.mjs';
import { useText } from '../language';
import type { Workspace } from './workspace';
import { ImageInput, Picture } from './ui';
import { AudienceToggle } from './DesignAccess';
import { uid, type Section } from './api';
import './assets.css';
import './screen-layout.css';

// A screen without an engine adapter is an ordinary Interface design in the
// Game Bible. Its title, images, permissions and pins have one shared source.
export default function ScreenDesigns({ w, openBible }: { w: Workspace; openBible: (id: string) => void }) {
  const ui = useText();
  const item = w.screenDesign;
  const [mode, setMode] = useState<{ screen: string; tab: 'Reference' | 'Layout' | 'Preview' }>();
  const view = (tab: 'Reference' | 'Layout' | 'Preview') => item && setMode({ screen: item.id, tab });
  const [previous, trail] = useState<string[]>([]);
  // Device simulation belongs to this browser. Keep it when following
  // linked buttons and never write it into the shared plan.
  const [device, setDevice] = useState<PreviewOptions>({ guides: true });
  const tab = mode && mode.screen === item?.id ? mode.tab : item?.layout ? 'Layout' : 'Reference';
  const [selected, select] = useState<string>();
  function choose(id: string) {
    w.selectScreenDesign(id);
    w.selectScreenLayer('');
    trail([]);
    setMode(undefined);
    select(undefined);
  }
  function jump(key: string, back = false) {
    if (!item) return;
    trail(back ? previous.slice(0, -1) : [...previous.slice(-49), item.id]);
    setMode({ screen: key, tab: 'Preview' });
    w.selectScreenDesign(key);
    select(undefined);
  }
  const create = (
    <button
      type="button"
      className="sf-btn primary"
      disabled={w.plan.sections.length >= 200}
      onClick={() => w.editObject({ mode: 'new', screen: true })}
    >
      <Plus />
      {ui('New screen')}
    </button>
  );
  const list = (
    <div className="sl-screens">
      <h4>
        {ui('Screens')} · {w.interfaces.length}
      </h4>
      {w.interfaces.map((s) => (
        <button
          key={s.id}
          data-human-only={w.policy.hidden.has(s.id)}
          aria-pressed={s.id === item?.id}
          title={s.title}
          onClick={() => choose(s.id)}
        >
          <Columns2 />
          <span>
            <b>{s.title}</b>
          </span>
        </button>
      ))}
    </div>
  );
  const images = item
    ? ([
        ...new Set([linkedImage(w.plan, item.id), ...sectionImages(item).map((m) => m.blob)].filter(Boolean)),
      ] as string[])
    : [];
  const image = images.find((blob) => blob === selected) ?? images[0];
  return (
    <div className="as-root workbench" data-project-screens="">
      {!item ? (
        <div className="as-blank">
          <PanelsTopLeft />
          <h2>{ui('Design your first screen')}</h2>
          <p>{ui('Start with a screen name and its purpose. You can add reference art later.')}</p>
          {create}
        </div>
      ) : (
        <div className="screen-design" data-human-only={w.policy.hidden.has(item.id)}>
          <header className="sf-line sl-head">
            <div className="sf-line sl-title">
              {tab === 'Preview' && previous.length > 0 && (
                <button className="ic" title={ui('Back')} onClick={() => jump(previous.at(-1)!, true)}>
                  <ArrowLeft />
                </button>
              )}
              <PanelsTopLeft />
              <h2 title={item.title}>{item.title}</h2>
              <select aria-label={ui('Screens')} value={item.id} onChange={(e) => choose(e.target.value)}>
                {w.interfaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <AudienceToggle w={w} id={item.id} scope="source" compact />
            </div>
            <div className="sf-line sl-tabs">
              {(
                [
                  ['Reference', Images],
                  ['Layout', LayoutPanelTop],
                  ['Preview', Play],
                ] as const
              ).map(([value, Icon]) => (
                <button
                  key={value}
                  aria-pressed={value === tab}
                  onClick={() => {
                    view(value);
                    trail([]);
                    if (value !== 'Layout') w.selectScreenLayer('');
                  }}
                >
                  <Icon />
                  {ui(value)}
                </button>
              ))}
            </div>
            <div className="sf-line sl-links">
              <button
                className="ic"
                title={ui('Edit properties')}
                onClick={() => w.editObject({ mode: 'edit', id: item.id })}
              >
                <Pencil />
              </button>
              <button
                className="ic"
                title={ui('Pin to Canvas')}
                onClick={() => w.editObject({ mode: 'pin', source: item.id })}
              >
                <Pin />
              </button>
              <button
                className="sf-btn"
                title={ui('Game Bible')}
                aria-label={ui('Game Bible')}
                onClick={() => openBible(item.id)}
              >
                <BookOpen />
                <span>{ui('Game Bible')}</span>
              </button>
              {create}
            </div>
          </header>
          {tab === 'Reference' ? (
            <div className="sl-space">
              <aside className="as-browser">{list}</aside>
              <ScreenDetails
                key={item.id}
                w={w}
                item={item}
                images={images}
                image={image}
                select={select}
                design={() => view('Layout')}
              />
            </div>
          ) : (
            <ScreenEditor
              key={item.id}
              w={w}
              item={item}
              list={list}
              images={images}
              reference={image}
              preview={tab === 'Preview'}
              device={device}
              setDevice={setDevice}
              jump={jump}
              design={() => view('Layout')}
            />
          )}
        </div>
      )}
    </div>
  );
}
function ScreenDetails({
  w,
  item,
  images,
  image,
  select,
  design,
}: {
  w: Workspace;
  item: Section;
  images: string[];
  image?: string;
  select: (blob: string) => void;
  design: () => void;
}) {
  const ui = useText();
  const brief = sectionText(item);
  const upload = (item.media?.length ?? 0) < 100 && (
    <ImageInput
      id={w.id}
      label={ui('Add reference')}
      done={(blob, name) => {
        if (!images.includes(blob))
          w.edit((plan) => ({
            ...plan,
            sections: plan.sections.map((s) =>
              s.id === item.id
                ? { ...s, media: [...(s.media ?? []), { id: uid(), name, blob, size: 'PNG' }] }
                : s,
            ),
          }));
        select(blob);
      }}
    />
  );
  return (
    <div className="as-center sl-reference">
      {brief && <p className="screen-brief">{brief}</p>}
      <div className="as-preview">
        {image ? (
          <Picture id={w.id} blob={image} alt={item.title} />
        ) : (
          <div className="as-blank">
            <ImagePlus />
            <h3>{ui('Add a reference or start with a blank layout.')}</h3>
            {upload}
          </div>
        )}
      </div>
      <div className="sf-line wrap">
        {image && upload}
        {images.length > 1 && (
          <select aria-label={ui('Reference image')} value={image} onChange={(e) => select(e.target.value)}>
            {images.map((blob, i) => (
              <option key={blob} value={blob}>
                {item.media?.find((m) => m.blob === blob)?.name ?? ui('Primary asset') + ' ' + (i + 1)}
              </option>
            ))}
          </select>
        )}
        <span className="push" />
        {image &&
          (item.layout?.layers.length ?? 0) < layerLimit &&
          !item.layout?.layers.some((l) => l.kind === 'image' && l.blob === image) && (
            <button
              className="sf-btn"
              onClick={() => {
                const frame = item.layout ?? emptyScreen();
                const layer = makeLayer(frame, 'image', ui('Background'), image, true);
                w.edit((p) => ({
                  ...p,
                  sections: p.sections.map((s) =>
                    s.id === item.id ? { ...s, layout: { ...frame, layers: [layer, ...frame.layers] } } : s,
                  ),
                }));
                design();
              }}
            >
              {ui('Use as background')}
            </button>
          )}
        <button className="sf-btn" onClick={() => w.compare('section', item.id, undefined, image)}>
          <Scan />
          {ui('Compare')}
        </button>
        <button className="sf-btn primary" onClick={design}>
          <LayoutPanelTop />
          {ui(item.layout ? 'Edit layout' : 'Start layout')}
        </button>
      </div>
    </div>
  );
}
