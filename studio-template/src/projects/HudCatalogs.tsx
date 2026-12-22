import { useState } from 'react';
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
import { Dialog, Field } from './ui';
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
export function LabelIcon({
  icon,
  change,
}: {
  icon?: Caption['icon'];
  change: (icon?: Caption['icon']) => void;
}) {
  const ui = useText();
  return (
    <label className="sf-field">
      {ui('Game asset')}
      <select
        value={icon ?? 'none'}
        onChange={(e) => change(e.target.value === 'none' ? undefined : (e.target.value as Caption['icon']))}
      >
        {Object.entries(iconsForLabels).map(([key, name]) => (
          <option value={key} key={key}>
            {ui(name)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function NewLayer({
  add,
  close,
  assets,
}: {
  add: (v: Partial<Caption>) => void;
  close: () => void;
  assets: boolean;
}) {
  const ui = useText();
  const [name, rename] = useState(''),
    [text, write] = useState(''),
    [icon, pick] = useState<Caption['icon']>();
  return (
    <Dialog title={ui('New layer')} close={close}>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) add({ text: text.trim(), name: name.trim() || undefined, icon });
        }}
      >
        <Field label={ui('Layer name')} value={name} update={rename} focus hint={ui('Optional')} max={60} />
        <Field label={ui('Text')} value={text} update={write} rows={2} max={72} />
        {assets && <LabelIcon icon={icon} change={pick} />}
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
