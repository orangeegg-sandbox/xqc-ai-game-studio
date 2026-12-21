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
};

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
    <Dialog title="Scene & routes" close={close} wide>
      <div className="sf-stack">
        <div className="sf-fields">
          <Field label="場景名稱" value={s.title} update={(v) => update({ title: v })} />
          <label className="sf-field">
            類別
            <select value={s.kind} onChange={(e) => update({ kind: e.target.value as Scene['kind'] })}>
              {Object.entries(types).map(([id, type]) => (
                <option key={id} value={id}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <Field label="Chapter" value={s.chapter ?? 'Chapter 1'} update={(v) => update({ chapter: v })} />
          <Field label="抵達時取得" value={s.grants} update={(v) => update({ grants: v })} hint="例如 船票" />
          <Field label="玩家行動" rows={2} value={s.action} update={(v) => update({ action: v })} />
          <Field label="預期感受" rows={2} value={s.intent} update={(v) => update({ intent: v })} />
          <Field label="行動結果" rows={2} value={s.outcome} update={(v) => update({ outcome: v })} />
          <div className="sf-line flex-wrap">
            <ImageInput
              id={w.id}
              label={s.image ? '更換圖片' : '加入圖片'}
              done={(v) => update({ image: v })}
            />
            {s.image && (
              <button className="ic danger" aria-label="移除圖片" onClick={() => update({ image: null })}>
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
                  起點
                </>
              ) : (
                '設為起點'
              )}
            </button>
          </div>
        </div>
        <h3>Routes · {outgoing.length}</h3>
        {outgoing.map((l) => (
          <div key={l.id} className="sf-line flex-wrap border-b border-slate-200 dark:border-slate-700 pb-3">
            <b className="w-24 truncate">→ {p.scenes.find((t) => t.id === l.to)?.title || 'Untitled'}</b>
            <Field label="選項文字" value={l.label} update={(label) => route(l, { label })} />
            <Field label="通過所需條件" value={l.requires} update={(requires) => route(l, { requires })} />
            <label className="sf-line">
              <input
                type="checkbox"
                checked={l.both}
                onChange={(e) => route(l, { both: e.target.checked })}
              />
              可返回
            </label>
            <button
              className="ic danger"
              aria-label="刪除連線"
              onClick={() => w.edit((old) => ({ ...old, links: old.links.filter((a) => a.id !== l.id) }))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <div className="sf-line">
          <select aria-label="連到現有項目" value={target} onChange={(e) => pick(e.target.value)}>
            <option value="">Connect to…</option>
            {choices.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title || 'Untitled'}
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
            連接
          </button>
          <button className="sf-btn" onClick={add}>
            <Plus />
            新增並連接
          </button>
        </div>
        <div className="sf-line">
          {reviewed ? (
            <small>已連結審閱。刪除前請先調整關聯。</small>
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
              {confirm ? '確認刪除場景和連線' : '刪除場景'}
            </button>
          )}
          <button className="sf-btn primary push" onClick={close}>
            完成
          </button>
        </div>
      </div>
    </Dialog>
  );
}
