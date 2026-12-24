import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { assignTag, deleteTag, setTag, tagKey, tagName, tagsOf } from '../../projects/tags.mjs';
import { useText } from '../language';
import type { Workspace } from './workspace';
import { uid, type Plan } from './api';
import { Dialog } from './ui';
import './design-tags.css';

type DesignTag = NonNullable<Plan['tags']>[number];
const colors = [
  '#dc2626',
  '#ea580c',
  '#d69e14',
  '#168860',
  '#0891b2',
  '#2563eb',
  '#8655d9',
  '#db2777',
  '#64748b',
];
const style = (color: string) => ({ '--tag-color': color }) as CSSProperties;

export function TagPills({ plan, id, max = 2 }: { plan: Plan; id: string; max?: number }) {
  const tags = tagsOf(plan, id) as DesignTag[];
  if (!tags.length) return null;
  return (
    <span className="dt-pills" aria-hidden="true" title={tags.map((t) => t.name).join(' · ')}>
      {tags.slice(0, max).map((t) => (
        <span className="dt-pill" style={style(t.color)} key={t.id}>
          <i />
          {t.name}
        </span>
      ))}
      {tags.length > max && <small>+{tags.length - max}</small>}
    </span>
  );
}

export function TagFilter({
  plan,
  value,
  change,
}: {
  plan: Plan;
  value: string;
  change: (id: string) => void;
}) {
  const ui = useText();
  if (!plan.tags?.length) return null;
  return (
    <label className="dt-filter">
      <Tag aria-hidden="true" />
      <select aria-label={ui('Filter by tag')} value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{ui('All tags')}</option>
        {plan.tags.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TagButton({
  w,
  targets,
  label,
  inline = false,
}: {
  w: Workspace;
  targets: string[];
  label: string;
  inline?: boolean;
}) {
  const ui = useText();
  const [open, show] = useState(false);
  const [editing, edit] = useState('');
  const [name, rename] = useState('');
  const [color, paint] = useState(colors[0]);
  const [error, fail] = useState('');
  const tags = w.plan.tags ?? [];
  const matching = tags.filter((t) => tagKey(t.name).includes(tagKey(name)));
  const exists = tags.some((t) => tagKey(t.name) === tagKey(name) && t.id !== editing);
  const reset = () => {
    edit('');
    rename('');
    paint(colors[0]);
    fail('');
  };
  const close = () => {
    show(false);
    reset();
  };
  const ids = targets.filter((id) => w.plan.tagged?.[id]?.length);
  const update = (action: (p: Plan) => Plan) => {
    try {
      w.edit(action);
      reset();
    } catch {
      fail(ui('Check the tag name and the limit of 16 tags per item or 100 per project.'));
    }
  };
  const valid = tagName.safeParse(name).success && !exists;
  return (
    <>
      <button type="button" className="dt-button" aria-label={label} title={label} onClick={() => show(true)}>
        {inline ? (
          <>
            <Plus />
            {ui('Add tag')}
          </>
        ) : (
          <Tag />
        )}
        {!inline && targets.length === 1 && ids.length > 0 && (
          <TagPills plan={w.plan} id={targets[0]} max={1} />
        )}
        {targets.length > 1 && !!ids.length && <span>{ids.length}</span>}
      </button>
      {open &&
        createPortal(
          <Dialog title={label} close={close}>
            <div className="sf-stack dt-panel">
              <form
                className="sf-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!valid) return;
                  const id = editing || uid();
                  update((p) => {
                    const next = setTag(p, { id, name: name.trim(), color });
                    return editing ? next : assignTag(next, targets, id, true);
                  });
                }}
              >
                <div className="sf-line">
                  <input
                    aria-label={ui('Tag name')}
                    autoFocus
                    placeholder={ui('Find or create a tag')}
                    maxLength={40}
                    value={name}
                    onChange={(e) => {
                      rename(e.target.value);
                      fail('');
                    }}
                  />
                  <button type="submit" className="sf-btn primary" disabled={!valid}>
                    {editing ? <Check /> : <Plus />}
                    {editing ? ui('Save changes') : ui('Create and apply')}
                  </button>
                </div>
                <div className="sf-line wrap dt-colors">
                  {colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      style={style(c)}
                      aria-pressed={color === c}
                      title={c}
                      aria-label={c}
                      onClick={() => paint(c)}
                    >
                      {color === c && <Check />}
                    </button>
                  ))}
                  <input
                    type="color"
                    aria-label={ui('Custom tag color')}
                    value={color}
                    onChange={(e) => paint(e.target.value)}
                  />
                  {editing && (
                    <button type="button" className="sf-btn push" onClick={reset}>
                      {ui('Cancel')}
                    </button>
                  )}
                </div>
              </form>
              {error && (
                <p className="problem" role="alert">
                  {error}
                </p>
              )}
              {exists && editing && <small>{ui('Tag names must be unique.')}</small>}
              {!editing && !!matching.length && (
                <div className="dt-list">
                  {matching.map((t) => {
                    const all = targets.every((id) => w.plan.tagged?.[id]?.includes(t.id));
                    const some = targets.some((id) => w.plan.tagged?.[id]?.includes(t.id));
                    return (
                      <div key={t.id} className="sf-line">
                        <button
                          type="button"
                          className="dt-pick"
                          role="checkbox"
                          aria-checked={all || (some ? 'mixed' : false)}
                          onClick={() => update((p) => assignTag(p, targets, t.id, !all))}
                        >
                          <span className="dt-pill" style={style(t.color)}>
                            <i />
                            {t.name}
                          </span>
                          {all ? <Check /> : some ? '−' : null}
                        </button>
                        <button
                          className="ic"
                          type="button"
                          aria-label={ui('Edit tag') + ' · ' + t.name}
                          title={ui('Edit tag')}
                          onClick={() => {
                            edit(t.id);
                            paint(t.color);
                            rename(t.name);
                          }}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="ic danger"
                          type="button"
                          aria-label={ui('Delete tag') + ' · ' + t.name}
                          title={ui('Delete tag')}
                          onClick={() => {
                            if (
                              confirm(t.name + '\n' + ui('Remove this tag from every item in this project?'))
                            )
                              update((p) => deleteTag(p, t.id));
                          }}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <small>{ui('Use # followed by a tag name in search or project chat.')}</small>
              <button type="button" className="sf-btn push" onClick={close}>
                {ui('Done')}
              </button>
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
