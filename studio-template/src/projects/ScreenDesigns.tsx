import { useState } from 'react';
import { BookOpen, Columns2, ImagePlus, PanelsTopLeft, Pencil, Pin, Plus, Scan } from 'lucide-react';
import { sectionText } from '../../projects/objects.mjs';
import { linkedImage } from '../../projects/board-data.mjs';
import { sectionImages } from '../../projects/markdown-images.mjs';
import { useText } from '../language';
import type { Workspace } from './workspace';
import { ImageInput, Picture } from './ui';
import { AudienceToggle } from './DesignAccess';
import { uid, type Section } from './api';
import './assets.css';

// A screen without an engine adapter is an ordinary Interface design in the
// Game Bible. Its title, images, permissions and pins have one shared source.
export default function ScreenDesigns({ w, openBible }: { w: Workspace; openBible: (id: string) => void }) {
  const ui = useText();
  const item = w.screenDesign;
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
  return (
    <div className="as-root workbench" data-project-screens="">
      <header className="sf-line">
        <PanelsTopLeft />
        <h2>{ui('Game UI')}</h2>
        {item && (
          <>
            <span className="push" />
            {create}
          </>
        )}
      </header>
      {!item ? (
        <div className="as-blank">
          <PanelsTopLeft />
          <h2>{ui('Design your first screen')}</h2>
          <p>{ui('Start with a screen name and its purpose. You can add reference art later.')}</p>
          {create}
        </div>
      ) : (
        <div className="as-content">
          <aside className="as-browser">
            <h4>
              {ui('Screens')} · {w.interfaces.length}
            </h4>
            {w.interfaces.map((s) => (
              <button
                key={s.id}
                data-human-only={w.policy.hidden.has(s.id)}
                aria-pressed={s.id === item.id}
                onClick={() => w.selectScreenDesign(s.id)}
              >
                <Columns2 />
                <span>
                  <b>{s.title}</b>
                </span>
              </button>
            ))}
          </aside>
          <ScreenDetails key={item.id} w={w} item={item} openBible={openBible} />
        </div>
      )}
    </div>
  );
}
function ScreenDetails({
  w,
  item,
  openBible,
}: {
  w: Workspace;
  item: Section;
  openBible: (id: string) => void;
}) {
  const ui = useText();
  const [selected, select] = useState<string>();
  const images = [
    ...new Set([linkedImage(w.plan, item.id), ...sectionImages(item).map((m) => m.blob)].filter(Boolean)),
  ] as string[];
  const image = images.find((blob) => blob === selected) ?? images[0];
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
    <div className="as-center screen-design" data-human-only={w.policy.hidden.has(item.id)}>
      <div className="sf-line wrap">
        <h2>{item.title}</h2>
        <AudienceToggle w={w} id={item.id} scope="source" compact />
        <button className="pl-link" onClick={() => w.editObject({ mode: 'edit', id: item.id })}>
          <Pencil />
          {ui('Edit properties')}
        </button>
        <button className="sf-btn push" onClick={() => openBible(item.id)}>
          <BookOpen />
          {ui('Game Bible')}
        </button>
      </div>
      {brief && <p className="screen-brief">{brief}</p>}
      <div className="as-preview">
        {image ? (
          <Picture id={w.id} blob={image} alt={item.title} />
        ) : (
          <div className="as-blank">
            <ImagePlus />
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
        <button className="sf-btn push" onClick={() => w.editObject({ mode: 'pin', source: item.id })}>
          <Pin />
          {ui('Pin to Canvas')}
        </button>
        <button className="sf-btn" onClick={() => w.compare('section', item.id, undefined, image)}>
          <Scan />
          {ui('Compare')}
        </button>
      </div>
    </div>
  );
}
