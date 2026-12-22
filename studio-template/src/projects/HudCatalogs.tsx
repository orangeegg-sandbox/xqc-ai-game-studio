import { useState, useRef, useEffect } from 'react';
import {
  Check,
  CircleHelp,
  Flag,
  FolderPlus,
  Gamepad2,
  MapPin,
  MessageCircle,
  Moon,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Waypoints,
} from 'lucide-react';
import { useText } from '../language';
import { type GameLayout, type HudScreen, type Plan, uid } from './api';
import { screenInfo, screens, type Caption } from './hud-layout';
import { projectImages } from './HudReference';
import { request, projectPath, message } from './api';
import { Dialog, Field, Picture, ImageInput } from './ui';
import type { Workspace } from './workspace';
const icons = {
  title: Moon,
  arrival: MapPin,
  crossing: Waypoints,
  shrine: Flag,
  keeper: MessageCircle,
  lit: MessageCircle,
  wish: MessageCircle,
  pause: CircleHelp,
  ending: Sparkles,
};
type Catalog = NonNullable<NonNullable<Plan['hud']>['catalogs']>[number];
const defaults = Array.from(new Set(screens.map((s) => screenInfo[s].area)));
type Props = { w: Workspace; draft: GameLayout; choose: (screen: HudScreen) => void };
export function HudCatalogs({ w, draft, choose }: Props) {
  const ui = useText();
  const catalogs = w.plan.hud?.catalogs ?? [];
  const [editing, edit] = useState<Catalog>();
  const existing = catalogs.find((c) => c.id === editing?.id);
  const grouped = catalogs.flatMap((c) => c.screens);
  const valid =
    !!editing?.name.trim() &&
    !catalogs.some((c) => c !== existing && c.name.toLowerCase() === editing.name.trim().toLowerCase());
  function save(next?: Catalog) {
    const rows = catalogs.flatMap((c) => {
      if (c.id === editing?.id) return next ? [next] : [];
      return next ? [{ ...c, screens: c.screens.filter((s) => !next.screens.includes(s)) }] : [c];
    });
    if (!existing && next) rows.push(next);
    w.edit((plan) => ({ ...plan, hud: { draft, ...plan.hud, catalogs: rows } }));
    edit(undefined);
  }
  function row(s: HudScreen) {
    const Icon = icons[s];
    return (
      <button
        type="button"
        key={s}
        className="gu-row"
        aria-pressed={w.hudScreen === s}
        onClick={() => choose(s)}
        data-hud-screen={s}
      >
        <Icon />
        <span>{ui(screenInfo[s].name)}</span>
        {w.hudScreen === s && <i />}
      </button>
    );
  }
  return (
    <>
      <button
        className="gu-add-row"
        disabled={catalogs.length >= 32}
        onClick={() => edit({ id: uid(), name: '', screens: [w.hudScreen] })}
      >
        <FolderPlus />
        {ui('New catalog')}
      </button>
      {catalogs.map((c) => (
        <div key={c.id} className="gu-catalog">
          <div className="sf-line">
            <h4 title={c.name}>{c.name}</h4>
            <button
              title={ui('Edit catalog')}
              className="ic push"
              aria-label={ui('Edit catalog') + ' · ' + c.name}
              onClick={() => edit(c)}
            >
              <Pencil />
            </button>
          </div>
          {c.screens.map(row)}
          {!c.screens.length && (
            <button className="gu-add-row" onClick={() => edit(c)}>
              <Plus />
              {ui('Add screens')}
            </button>
          )}
        </div>
      ))}
      {defaults.map((area) => {
        const members = screens.filter((s) => screenInfo[s].area === area && !grouped.includes(s));
        return members.length ? (
          <div key={area}>
            <h4>{ui(area)}</h4>
            {members.map(row)}
          </div>
        ) : null;
      })}
      {editing && (
        <Dialog title={existing ? ui('Edit catalog') : ui('New catalog')} close={() => edit(undefined)}>
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) save({ ...editing, name: editing.name.trim() });
            }}
          >
            <Field
              label={ui('Catalog name')}
              focus
              max={60}
              value={editing.name}
              update={(name) => edit({ ...editing, name })}
            />
            {editing.name.trim() && !valid && <small role="alert">{ui('Choose a different name.')}</small>}
            <small>
              {ui('Select the screens to move here. Unchecked screens return to their original group.')}
            </small>
            <div className="gu-members">
              {screens.map((s) => (
                <label key={s} className="sf-line">
                  <input
                    type="checkbox"
                    checked={editing.screens.includes(s)}
                    onChange={(e) =>
                      edit({
                        ...editing,
                        screens: e.target.checked
                          ? [...editing.screens, s]
                          : editing.screens.filter((k) => k !== s),
                      })
                    }
                  />
                  {ui(screenInfo[s].name)}
                </label>
              ))}
            </div>
            <div className="sf-line">
              {existing && (
                <button type="button" className="sf-btn danger" onClick={() => save()}>
                  <Trash2 />
                  {ui('Delete catalog')}
                </button>
              )}
              <button type="submit" className="sf-btn primary push" disabled={!valid}>
                <Check />
                {existing ? ui('Save catalog') : ui('Create catalog')}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
const iconsForLabels = {
  none: 'Text only',
  traveler: 'Traveler',
  keeper: 'Keeper',
  lantern: 'Lantern',
} as const;
type Art = Pick<Caption, 'icon' | 'iconOnly'>;
function EmbeddedIcon({ rgba }: { rgba: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pixels = Uint8ClampedArray.from(atob(rgba), (c) => c.charCodeAt(0));
    canvas.current?.getContext('2d')?.putImageData(new ImageData(pixels, 48, 48), 0, 0);
  }, [rgba]);
  return <canvas ref={canvas} width={48} height={48} className="gu-icon-sample" />;
}
export function LabelIcon({
  local,
  art,
  change,
}: {
  local: Workspace;
  art: Art;
  change: (props: Art) => void;
}) {
  const ui = useText();
  const [picker, open] = useState(false);
  const [busy, wait] = useState(false),
    [problem, fail] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const icon = art.icon;
  async function choose(blob: string) {
    if (controller.current) return;
    const task = new AbortController();
    controller.current = task;
    wait(true);
    fail('');
    try {
      const res = await request(projectPath(local.id) + '/images/' + blob, undefined, task.signal);
      const bitmap = await createImageBitmap(await res.blob());
      try {
        task.signal.throwIfAborted();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 48;
        const g = canvas.getContext('2d')!;
        const scale = 48 / Math.max(bitmap.width, bitmap.height);
        const width = Math.max(1, Math.round(bitmap.width * scale)),
          height = Math.max(1, Math.round(bitmap.height * scale));
        g.imageSmoothingEnabled = scale < 1;
        g.imageSmoothingQuality = 'high';
        g.drawImage(bitmap, Math.floor((48 - width) / 2), Math.floor((48 - height) / 2), width, height);
        const pixels = g.getImageData(0, 0, 48, 48).data;
        if (!pixels.some((v, i) => i % 4 === 3 && v > 0))
          throw Error(ui('Choose an image with visible pixels.'));
        change({ icon: { rgba: btoa(String.fromCharCode(...pixels)) } });
        open(false);
      } finally {
        bitmap.close();
      }
    } catch (e) {
      if (!task.signal.aborted) fail(message(e));
    } finally {
      controller.current = null;
      wait(false);
    }
  }
  return (
    <>
      <div className="gu-icon-source sf-line">
        {typeof icon === 'object' && <EmbeddedIcon rgba={icon.rgba} />}
        <label className="sf-field">
          {ui('Game asset')}
          <select
            aria-label={ui('Game asset')}
            value={typeof icon === 'object' ? 'custom' : (icon ?? 'none')}
            onChange={(e) => {
              if (e.target.value === 'custom') {
                open(true);
                return;
              }
              change({
                icon: e.target.value === 'none' ? undefined : (e.target.value as Caption['icon']),
                iconOnly: e.target.value === 'none' ? undefined : art.iconOnly,
              });
            }}
          >
            {Object.entries(iconsForLabels).map(([key, name]) => (
              <option key={key} value={key}>
                {ui(name)}
              </option>
            ))}
            <option value="custom">{ui('Project image…')}</option>
          </select>
        </label>
        {typeof icon === 'object' && (
          <button type="button" className="chat-link" onClick={() => open(true)}>
            {ui('Change')}
          </button>
        )}
      </div>
      {icon && (
        <label className="sf-line">
          <input
            type="checkbox"
            checked={!!art.iconOnly}
            onChange={(e) => change({ iconOnly: e.target.checked })}
          />
          {ui('Icon only')}
        </label>
      )}
      {picker && (
        <Dialog
          title={ui('Choose an icon')}
          close={() => {
            controller.current?.abort();
            open(false);
            fail('');
          }}
        >
          <div className="sf-stack">
            <div className="sf-line">
              <ImageInput id={local.id} label={ui('Upload image')} done={(blob) => void choose(blob)} />
              <small>{ui('Saved as a 48 × 48 icon in ui.json.')}</small>
            </div>
            <div className="gu-icon-choices">
              {projectImages(local.plan).map((row) => (
                <button type="button" key={row.blob} disabled={busy} onClick={() => void choose(row.blob)}>
                  <Picture id={local.id} blob={row.blob} alt="" />
                  <span>{row.name}</span>
                </button>
              ))}
            </div>
            {!!problem && (
              <p className="problem" role="alert">
                {problem}
              </p>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
export function NewLayer({
  local,
  add,
  close,
  assets,
}: {
  local: Workspace;
  add: (v: Partial<Caption>) => void;
  close: () => void;
  assets: boolean;
}) {
  const ui = useText();
  const [name, rename] = useState(''),
    [text, write] = useState(''),
    [art, pick] = useState<Art>({});
  return (
    <Dialog title={ui('New layer')} close={close}>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim())
            add({
              text: text.trim(),
              name: name.trim() || undefined,
              ...art,
              ...(art.iconOnly ? { style: 'plain' } : {}),
            });
        }}
      >
        <Field label={ui('Layer name')} value={name} update={rename} focus hint={ui('Optional')} max={60} />
        <Field
          label={art.iconOnly ? ui('Alt text') : ui('Text')}
          value={text}
          update={write}
          rows={2}
          max={72}
        />
        {assets && (
          <LabelIcon local={local} art={art} change={(props) => pick((old) => ({ ...old, ...props }))} />
        )}
        <div className="sf-line">
          <Gamepad2 />
          <small>{ui('This screen')}</small>
          <button className="sf-btn primary push" disabled={!text.trim()}>
            <Plus />
            {ui('Create layer')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
