import { useText } from '../language';
import { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { uid, type Link, type Scene } from './api';
import { Dialog, Field, ImageInput } from './ui';
import type { Workspace } from './workspace';

export const types = {
  story: 'Story',
  choice: 'Choice',
  combat: 'Combat',
  explore: 'Explore',
  rest: 'Rest',
  ending: 'Ending',
} as const;

export function SceneProperties({
  local: w,
  scene: s,
  close,
  add,
}: {
  local: Workspace;
  scene: Scene;
  close: () => void;
  add: () => void;
}) {
  const ui = useText();
  const p = w.plan;
  const [target, pick] = useState('');
  const [confirm, ask] = useState(false);
  const outgoing = p.links.filter((l) => l.from === s.id);
  const choices = p.scenes.filter((t) => t.id !== s.id && !outgoing.some((l) => l.to === t.id));
  const update = (patch: Partial<Scene>) =>
    w.edit(
      (prev) => ({ ...prev, scenes: prev.scenes.map((v) => (v.id === s.id ? { ...v, ...patch } : v)) }),
      s.id + Object.keys(patch).join(),
    );
  const route = (l: Link, patch: Partial<Link>) =>
    w.edit(
      (prev) => ({ ...prev, links: prev.links.map((v) => (v.id === l.id ? { ...v, ...patch } : v)) }),
      l.id + Object.keys(patch).join(),
    );
  const reviewed = p.reviews.some((r) => r.scenes.includes(s.id));
  return (
    <Dialog title={ui('Scene & routes')} close={close} wide>
      <div className="sf-stack">
        <div className="sf-line">
          <button
            type="button"
            className="chat-link"
            onClick={() => {
              close();
              w.openBrief({ ids: [s.id] });
            }}
          >
            {ui('Export brief')}
          </button>
          {p.storyboard
            ?.filter((row) => row.scene === s.id)
            .map((row) => (
              <button
                className="chat-link"
                key={row.scene}
                onClick={() => {
                  close();
                  w.openBrief({
                    ids: [
                      s.id,
                      row.section,
                      row.card,
                      ...(p.assets?.filter((a) => a.scenes.includes(s.id)).map((a) => a.id) ?? []),
                    ],
                  });
                }}
              >
                {ui('Scene with design and assets')}
              </button>
            ))}
        </div>
        <div className="sf-fields">
          <Field label={ui('Scene name')} value={s.title} update={(v) => update({ title: v })} />
          <label className="sf-field">
            {ui('Type')}
            <select value={s.kind} onChange={(e) => update({ kind: e.target.value as Scene['kind'] })}>
              {Object.entries(types).map(([id, type]) => (
                <option key={id} value={id}>
                  {ui(type)}
                </option>
              ))}
            </select>
          </label>
          <Field
            label={ui('Chapter')}
            value={s.chapter ?? 'Chapter 1'}
            update={(v) => update({ chapter: v })}
          />
          <Field
            label={ui('Granted on arrival')}
            value={s.grants}
            update={(v) => update({ grants: v })}
            hint={ui('e.g. Ticket')}
          />
          <Field
            label={ui('Player action')}
            rows={2}
            value={s.action}
            update={(v) => update({ action: v })}
          />
          <Field
            label={ui('Intended feeling')}
            rows={2}
            value={s.intent}
            update={(v) => update({ intent: v })}
          />
          <Field label={ui('Outcome')} rows={2} value={s.outcome} update={(v) => update({ outcome: v })} />
          <div className="sf-line flex-wrap">
            <ImageInput
              id={w.id}
              label={s.image ? ui('Replace image') : ui('Add image')}
              done={(v) => update({ image: v })}
            />
            {s.image && (
              <button
                className="ic danger"
                aria-label={ui('Remove image')}
                onClick={() => update({ image: null })}
              >
                <Trash2 />
              </button>
            )}
            <button
              type="button"
              className="sf-btn"
              disabled={p.start === s.id}
              onClick={() => w.edit((old) => ({ ...old, start: s.id }))}
            >
              {p.start === s.id ? (
                <>
                  <Check />
                  {ui('Start')}
                </>
              ) : (
                ui('Set as start')
              )}
            </button>
          </div>
        </div>
        <h3>
          {ui('Routes ·')} {outgoing.length}
        </h3>
        {outgoing.map((l) => (
          <div key={l.id} className="sf-line flex-wrap border-b border-slate-200 dark:border-slate-700 pb-3">
            <b className="w-24 truncate">→ {p.scenes.find((t) => t.id === l.to)?.title || ui('Untitled')}</b>
            <Field label={ui('Choice text')} value={l.label} update={(label) => route(l, { label })} />
            <Field
              label={ui('Required to pass')}
              value={l.requires}
              update={(requires) => route(l, { requires })}
            />
            <label className="sf-line">
              <input
                type="checkbox"
                checked={l.both}
                onChange={(e) => route(l, { both: e.target.checked })}
              />
              {ui('Allow return')}
            </label>
            <button
              className="ic danger"
              aria-label={ui('Delete connection')}
              onClick={() => w.edit((old) => ({ ...old, links: old.links.filter((a) => a.id !== l.id) }))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <div className="sf-line">
          <select
            aria-label={ui('Link to existing scene')}
            value={target}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">{ui('Connect to…')}</option>
            {choices.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title || ui('Untitled')}
              </option>
            ))}
          </select>
          <button
            className="sf-btn"
            disabled={!choices.some((c) => c.id === target)}
            onClick={() => {
              w.edit((old) => ({
                ...old,
                links: [
                  ...old.links,
                  { id: uid(), from: s.id, to: target, label: '', requires: '', both: false },
                ],
              }));
              pick('');
            }}
          >
            {ui('Link scene')}
          </button>
          <button className="sf-btn" onClick={add}>
            <Plus />
            {ui('Add and link')}
          </button>
        </div>
        <div className="sf-line">
          {reviewed ? (
            <small>{ui('This scene is linked to a review. Update its links before deleting it.')}</small>
          ) : (
            <button
              className="sf-btn danger"
              onClick={() => {
                if (!confirm) {
                  ask(true);
                  return;
                }
                w.edit((old) => {
                  const scenes = old.scenes.filter((n) => n.id !== s.id);
                  return {
                    ...old,
                    scenes,
                    start: old.start === s.id ? (scenes[0]?.id ?? null) : old.start,
                    links: old.links.filter((l) => l.from !== s.id && l.to !== s.id),
                  };
                });
                w.selectScene(null);
                close();
              }}
            >
              {confirm ? ui('Confirm scene and connection deletion') : ui('Delete scene')}
            </button>
          )}
          <button className="sf-btn primary push" onClick={close}>
            {ui('Done')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
