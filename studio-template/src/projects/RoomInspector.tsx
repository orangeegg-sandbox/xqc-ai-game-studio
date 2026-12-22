import {
  ArrowUpRight,
  ArrowLeft,
  Flag,
  Plus,
  Trash2,
  Link2,
  Copy,
  MessageCircle,
  Expand,
  LocateFixed,
  DoorOpen,
} from 'lucide-react';
import { useState } from 'react';
import { useText } from '../language';
import { types } from './SceneProperties';
import { area, interactable, palettes, tileIn, contains } from '../../projects/world.mjs';
import { type Feature, type Room, type Scene, type Link, uid } from './api';
import {
  NumberField,
  openInsights,
  featureNames,
  paletteNames,
  type DesignProps,
  type Stage,
  type Tile,
} from './Planning';
import { RoomBoard, symbols, colors } from './RoomBoard';
import { worldBriefIds } from '../../projects/brief.mjs';
import { Dialog, Field } from './ui';
type Props = DesignProps & {
  stage: Stage;
  update: (patch: Partial<Room>, batch?: string) => void;
  sceneEdit: (patch: Partial<Scene>, batch?: string) => void;
  properties: () => void;
  move: (id: string, p: Tile) => void;
  add: () => void;
};
export default function RoomInspector({
  w,
  navigate,
  chat,
  stage,
  update,
  sceneEdit,
  properties,
  move,
  add,
}: Props) {
  const { scene, room, exits } = stage,
    ui = useText(),
    editing = w.roomMode === 'room';
  const [deleting, ask] = useState(false);
  const [framing, frame] = useState(false);
  const f = editing ? room.features.find((p) => p.id === w.point) : undefined;
  const exit = editing ? exits.find((e) => e.edge.id === w.point) : undefined;
  const spawn = editing && w.point === 'spawn';
  const pick = spawn ? room.spawn : (f ?? exit);
  const id = pick ? w.point : scene.id;
  const feature = (patch: Partial<Feature>, key?: string) =>
    update({ features: room.features.map((a) => (a.id === f?.id ? { ...a, ...patch } : a)) }, key);
  const route = (patch: Partial<Link>) =>
    w.edit(
      (p) => ({ ...p, links: p.links.map((e) => (e.id === exit?.edge.id ? { ...e, ...patch } : e)) }),
      'route-' + id + Object.keys(patch).join(),
    );

  const related = w.plan.storyboard?.find((e) => e.scene === scene.id);
  const roomRefs = () => worldBriefIds(w.plan, scene.id);
  const minWidth = Math.max(
    6,
    room.spawn.x + 1,
    ...room.features.map((a) => a.x + a.w),
    ...room.doors.map((a) => a.x + 1),
  );
  const minHeight = Math.max(
    5,
    room.spawn.y + 1,
    ...room.features.map((a) => a.y + a.h),
    ...room.doors.map((a) => a.y + 1),
  );
  const Icon = f ? symbols[f.kind] : exit ? DoorOpen : Flag;
  function clone() {
    if (!f) return;
    for (let i = 1; i < room.width * room.height; i++) {
      const n = (f.y * room.width + f.x + i) % (room.width * room.height);
      const pos = tileIn(room, { ...f, x: n % room.width, y: Math.floor(n / room.width) });
      if (
        room.features.some((a) => contains(a, pos)) ||
        exits.some((a) => contains(a, pos)) ||
        contains(room.spawn, pos)
      )
        continue;
      const fresh = { ...f, ...pos, id: uid(), title: (f.title + ' 2').slice(0, 160) };
      update({ features: [...room.features, fresh] });
      w.selectPoint(fresh.id);
      return;
    }
  }
  const status = (
    <div className="pl-actions pl-rule">
      <button className="sf-btn" onClick={() => openInsights(w, 'impact', f?.id ?? scene.id)}>
        <Link2 />
        {ui('Impact')}
      </button>
      <button className="sf-btn" onClick={chat}>
        <MessageCircle />
        {ui('Chat')}
      </button>
      <button
        className="pl-link"
        onClick={() =>
          w.openBrief({
            ids: [
              ...new Set(
                f
                  ? [
                      f.id,
                      ...(f.object ? [f.object] : []),
                      ...(f.asset ? [f.asset] : []),
                      ...(f.rule ? [f.rule] : []),
                    ]
                  : roomRefs(),
              ),
            ],
          })
        }
      >
        {ui('Export brief')}
        <ArrowUpRight />
      </button>
    </div>
  );
  return (
    <aside className="wm-inspector pl-stack" aria-label={ui('Inspector')}>
      {pick ? (
        <>
          <button className="pl-link" onClick={() => w.selectPoint('')}>
            <ArrowLeft />
            {scene.title || ui('Room')}
          </button>
          <div className="sf-line">
            <Icon color={colors[f?.kind ?? (spawn ? 'spawn' : 'exit')]} />
            <h3>{f ? ui(featureNames[f.kind]) : spawn ? ui('Player spawn') : ui('Exit')}</h3>
            {f && (
              <div className="sf-line push">
                <button
                  className="ic"
                  disabled={room.features.length >= 128}
                  title={ui('Duplicate')}
                  aria-label={ui('Duplicate')}
                  onClick={clone}
                >
                  <Copy />
                </button>
                <button
                  className="ic danger"
                  aria-label={ui('Delete object')}
                  title={ui('Delete object')}
                  onClick={() => ask(true)}
                >
                  <Trash2 />
                </button>
              </div>
            )}
          </div>
          {f && !area(f.kind) && (
            <label className="sf-field">
              {ui('Design object')}
              <select
                aria-label={ui('Design object')}
                value={f.object ?? ''}
                onChange={(e) => feature({ object: e.target.value || undefined })}
              >
                <option value="">{ui('Independent placement')}</option>
                {w.plan.sections
                  .filter((s) => s.object)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {f?.object && (
            <button className="pl-link" onClick={() => navigate('bible', f.object)}>
              {f.title}
              <ArrowUpRight />
            </button>
          )}
          {f && !f.object && (
            <Field
              label={ui('Object name')}
              value={f.title}
              update={(title) => feature({ title }, 'title')}
            />
          )}
          <div className="pl-pair" key={id}>
            <NumberField
              label="X"
              value={pick.x}
              max={room.width - (f?.w ?? 1)}
              update={(x) => move(id, { x, y: pick.y })}
            />
            <NumberField
              label="Y"
              value={pick.y}
              max={room.height - (f?.h ?? 1)}
              update={(y) => move(id, { x: pick.x, y })}
            />
          </div>
          {spawn && (
            <>
              <p>{ui('The player enters this room here.')}</p>
              <button
                className="sf-btn"
                onClick={() => update({ spawn: { x: 1, y: Math.floor(room.height / 2) } })}
              >
                <LocateFixed />
                {ui('Reset position')}
              </button>
            </>
          )}
          {f && (
            <>
              {area(f.kind) && (
                <div className="pl-pair">
                  <NumberField
                    label={ui('Width')}
                    value={f.w}
                    min={1}
                    max={room.width - f.x}
                    update={(v) => feature({ w: v })}
                  />
                  <NumberField
                    label={ui('Height')}
                    value={f.h}
                    min={1}
                    max={room.height - f.y}
                    update={(v) => feature({ h: v })}
                  />
                </div>
              )}
              {f.kind === 'camera' && (
                <>
                  <button className="sf-btn" onClick={() => frame(true)}>
                    <Expand />
                    {ui('Preview frame')}
                  </button>
                  {framing && (
                    <Dialog title={ui('Camera frame')} wide close={() => frame(false)}>
                      <div className="sf-stack">
                        <div className="sf-line spread">
                          <b>{f.title}</b>
                          <small>
                            {ui('Room')} · {scene.title} · {f.w} × {f.h}
                          </small>
                        </div>
                        <div className="wm-crop">
                          <RoomBoard w={w} stage={stage} crop={f} clickTile={() => {}} />
                        </div>
                        {f.note && <p>{f.note}</p>}
                        <small>{ui('Top-down framing study. The engine camera is unchanged.')}</small>
                      </div>
                    </Dialog>
                  )}
                </>
              )}
              <Field
                label={ui('Interaction or notes')}
                value={f.note}
                rows={3}
                max={1200}
                update={(note) => feature({ note }, 'note')}
              />
              {interactable(f.kind) && (
                <label className="sf-line">
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => feature({ required: e.target.checked })}
                  />
                  {ui('Required before leaving')}
                </label>
              )}
              <label className="sf-field">
                {ui('Linked rule')}
                <select
                  aria-label={ui('Linked rule')}
                  value={f.rule ?? ''}
                  onChange={(e) => feature({ rule: e.target.value || null })}
                >
                  <option value="">{ui('No link')}</option>
                  {w.plan.rules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.when || ui('Untitled')}
                    </option>
                  ))}
                </select>
              </label>
              {f.rule && (
                <button className="pl-link" onClick={() => navigate('systems', f.rule ?? undefined)}>
                  {ui('Edit rule')}
                  <ArrowUpRight />
                </button>
              )}
              <label className="sf-field">
                {ui('Linked asset')}
                <select
                  disabled={!!f.object}
                  aria-label={ui('Linked asset')}
                  value={f.asset ?? ''}
                  onChange={(e) => feature({ asset: e.target.value || null })}
                >
                  <option value="">{ui('No link')}</option>
                  {w.plan.assets?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="pl-link"
                onClick={() => {
                  w.showAssetLibrary(true);
                  navigate('gallery', f.asset ?? undefined);
                }}
              >
                {ui('Asset library')}
                <ArrowUpRight />
              </button>
              {deleting && (
                <Dialog title={ui('Delete object')} close={() => ask(false)}>
                  <div className="sf-stack">
                    <b>{f.title}</b>
                    <p>{ui('The linked asset and rule will stay in this project.')}</p>
                    <div className="sf-line">
                      <button className="sf-btn" onClick={() => ask(false)}>
                        {ui('Cancel')}
                      </button>
                      <button
                        className="sf-btn primary push"
                        onClick={() => {
                          update({ features: room.features.filter((a) => a.id !== id) });
                          w.selectPoint('');
                          ask(false);
                        }}
                      >
                        {ui('Confirm deletion')}
                      </button>
                    </div>
                  </div>
                </Dialog>
              )}
            </>
          )}
          {exit && (
            <>
              <b>→ {w.plan.scenes.find((s) => s.id === exit.edge.to)?.title}</b>
              <Field label={ui('Choice text')} value={exit.edge.label} update={(label) => route({ label })} />
              <Field
                label={ui('Required to pass')}
                value={exit.edge.requires}
                update={(requires) => route({ requires })}
              />
              <label className="sf-line">
                <input
                  type="checkbox"
                  checked={exit.edge.both}
                  onChange={(e) => route({ both: e.target.checked })}
                />
                {ui('Allow return')}
              </label>
              <button
                className="sf-btn"
                onClick={() => {
                  w.selectScene(exit.edge.to);
                  w.selectPoint('');
                }}
              >
                {ui('Open destination')}
                <ArrowUpRight />
              </button>
            </>
          )}
          {status}
        </>
      ) : (
        <>
          <div className="sf-line">
            <h3>{ui('Room')}</h3>
            {scene.id === w.plan.start ? (
              <span className="pl-chip active push">
                <Flag />
                {ui('Start')}
              </span>
            ) : (
              <button className="pl-link push" onClick={() => w.edit((p) => ({ ...p, start: scene.id }))}>
                {ui('Set as start')}
              </button>
            )}
          </div>
          <Field
            label={ui('Scene name')}
            value={scene.title}
            update={(title) => sceneEdit({ title }, 'name')}
          />
          <div className="pl-pair">
            <label className="sf-field">
              {ui('Type')}
              <select
                value={scene.kind}
                onChange={(e) => sceneEdit({ kind: e.target.value as Scene['kind'] })}
              >
                {(Object.keys(types) as (keyof typeof types)[]).map((k) => (
                  <option key={k} value={k}>
                    {ui(types[k])}
                  </option>
                ))}
              </select>
            </label>
            <label className="sf-field">
              {ui('Terrain')}
              <select
                value={room.palette}
                onChange={(e) => update({ palette: e.target.value as Room['palette'] })}
              >
                {palettes.map((k) => (
                  <option key={k} value={k}>
                    {ui(paletteNames[k])}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!editing && (
            <div className="pl-pair">
              <NumberField label={ui('Map X')} value={room.x} min={-10000} update={(x) => update({ x })} />
              <NumberField label={ui('Map Y')} value={room.y} min={-10000} update={(y) => update({ y })} />
            </div>
          )}
          <div className="pl-pair">
            <NumberField
              label={ui('Width')}
              value={room.width}
              min={minWidth}
              max={64}
              update={(width) => update({ width })}
            />
            <NumberField
              label={ui('Height')}
              value={room.height}
              min={minHeight}
              max={48}
              update={(height) => update({ height })}
            />
          </div>
          <Field
            label={ui('Player action')}
            value={scene.action}
            update={(action) => sceneEdit({ action }, 'action')}
            rows={2}
          />
          <Field
            label={ui('Granted on arrival')}
            value={scene.grants}
            update={(grants) => sceneEdit({ grants }, 'grants')}
          />
          {!editing && (
            <button
              className="sf-btn primary"
              onClick={() => {
                w.selectPoint('');
                w.setRoomMode('room');
              }}
            >
              <Expand />
              {ui('Edit room')}
            </button>
          )}
          <div className="pl-rule">
            <div className="sf-line spread">
              <h3>
                {ui('Exits')} · {exits.length}
              </h3>
              <button className="pl-link" onClick={properties}>
                {ui('Edit routes')}
              </button>
            </div>
            {exits.map((d) => (
              <button
                className="pl-item"
                key={d.edge.id}
                onClick={() => {
                  w.setRoomMode('room');
                  w.selectPoint(d.edge.id);
                }}
              >
                <DoorOpen />
                <span>
                  <b>{w.plan.scenes.find((s) => s.id === d.edge.to)?.title}</b>
                  {d.edge.requires && (
                    <small>
                      {ui('Requires')} · {d.edge.requires}
                    </small>
                  )}
                </span>
              </button>
            ))}
            {scene.kind === 'ending' && exits.length > 0 && <small>{ui('An ending stops the route.')}</small>}
            {!exits.length && scene.kind !== 'ending' && (
              <button className="pl-link" onClick={add}>
                <Plus />
                {ui('Add and link')}
              </button>
            )}
          </div>
          <button className="pl-link" onClick={properties}>
            {ui('Scene & routes')}
            <ArrowUpRight />
          </button>
          <button
            className="pl-link"
            onClick={() => w.decide({ scene: scene.id, section: related?.section })}
          >
            {ui('Record decision')}
          </button>
          {related && (
            <button className="pl-link" onClick={() => navigate('bible', related.section)}>
              {ui('Game Bible')}
              <ArrowUpRight />
            </button>
          )}
          {status}
        </>
      )}
    </aside>
  );
}
