import { useState } from 'react';
import { ArrowUpRight, BookOpen, Layers, Link2, Plus, Search } from 'lucide-react';
import { useText } from '../language';
import { uid, type Board, type Plan } from './api';
import { Dialog, Field, useImage } from './ui';
import type { Workspace } from './workspace';
import './board-links.css';

type Props = {
  local: Workspace;
  from: 'board' | 'section';
  id: string;
  open: (id: string, writing?: boolean) => void;
};

function BoardThumb({ project, board }: { project: string; board: Board }) {
  const picture =
    board.cards.find((c) => c.picked && c.image && !c.crossed) ??
    board.cards.find((c) => c.image && !c.crossed);
  const url = useImage(project, picture?.image);
  return url ? <img src={url} alt="" draggable={false} /> : <Layers />;
}

// The board owns the IDs. Both views resolve names from the current plan,
// including after a rename, an undo or a backup import.
export function BoardLinks({ local, from, id, open }: Props) {
  const ui = useText();
  const [editing, edit] = useState(false);
  const { boards, sections } = local.plan;
  const isBoard = from === 'board';
  const board = boards.find((b) => b.id === id);
  const section = sections.find((s) => s.id === id);
  const targets = isBoard ? sections : boards;
  const linked = isBoard
    ? (board?.sections ?? [])
    : boards.filter((b) => b.sections?.includes(id)).map((b) => b.id);
  const sources = board && new Set(board.cards.map((c) => c.reference));
  const automatic = isBoard
    ? sections.filter((s) => sources?.has(s.id)).map((s) => s.id)
    : boards.filter((b) => b.cards.some((c) => c.reference === id)).map((b) => b.id);
  const combined = [...new Set([...linked, ...automatic])];
  const first = targets.find((item) => item.id === combined[0]);
  function show(key: string, writing = false) {
    const card = !isBoard && boards.find((b) => b.id === key)?.cards.find((c) => c.reference === id);
    open(card ? card.id : key, writing);
  }
  const name = first?.title || (isBoard ? ui('Untitled section') : ui('Untitled board'));
  const scope = isBoard ? 'Game Bible' : ui('Canvas');
  const manage = isBoard ? ui('Manage section links') : ui('Manage board links');
  const add = isBoard ? ui('Link to Game Bible') : ui('Link a board');
  return (
    <div className={'workbench reference-tags from-' + from}>
      {first && (
        <button
          className="reference-tag"
          type="button"
          onClick={() => show(first.id)}
          title={scope + ' · ' + name}
          aria-label={scope + ' · ' + name}
        >
          {isBoard ? (
            <BookOpen />
          ) : (
            <BoardThumb project={local.id} board={boards.find((b) => b.id === first.id)!} />
          )}
          <span className="reference-scope">{scope}</span>
          <strong>{name}</strong>
          <ArrowUpRight />
        </button>
      )}
      <button
        className="reference-edit"
        type="button"
        onClick={() => edit(true)}
        title={first ? manage : add}
        aria-label={first ? manage : add}
      >
        {combined.length > 1 && <span>+{combined.length - 1}</span>}
        <Link2 />
        {!first && add}
      </button>
      {editing && (
        <LinkPicker
          local={local}
          from={from}
          id={id}
          open={show}
          linked={linked}
          automatic={automatic}
          title={board?.title ?? section?.title ?? ''}
          close={() => edit(false)}
        />
      )}
    </div>
  );
}

function LinkPicker({
  local,
  from,
  id,
  open,
  linked,
  automatic,
  title,
  close,
}: Props & { linked: string[]; automatic: string[]; title: string; close: () => void }) {
  const ui = useText();
  const [picked, pick] = useState(linked);
  const [query, search] = useState('');
  const [creating, create] = useState(false);
  const [name, rename] = useState(title);
  const isBoard = from === 'board';
  const { plan } = local;
  const label = isBoard ? ui('Game Bible sections') : ui('Canvas boards');
  const targetTitle = isBoard ? ui('Section name') : ui('Board name');
  const targets = isBoard
    ? plan.sections.map((s) => ({
        id: s.id,
        title: s.title || ui('Untitled section'),
        detail: plan.documents?.find((d) => d.id === s.document)?.title ?? ui('Overview & Core Loop'),
      }))
    : plan.boards.map((b) => ({ id: b.id, title: b.title || ui('Untitled board'), detail: '' }));
  const visible = targets
    .filter((s) => (s.title + ' ' + s.detail).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(linked.includes(b.id)) - Number(linked.includes(a.id)));
  const dirty = picked.length !== linked.length || picked.some((key) => !linked.includes(key));
  function jump(key: string) {
    close();
    open(key);
  }
  function save() {
    if (!dirty) {
      close();
      return;
    }
    local.edit((p) => ({
      ...p,
      boards: p.boards.map((b) => {
        if (isBoard) return b.id === id ? { ...b, sections: picked } : b;
        const current = b.sections ?? [];
        if (picked.includes(b.id) === current.includes(id)) return b;
        return { ...b, sections: picked.includes(b.id) ? [...current, id] : current.filter((s) => s !== id) };
      }),
    }));
    close();
  }
  function make() {
    const key = uid();
    if (!name.trim()) return;
    local.edit((p: Plan) =>
      isBoard
        ? {
            ...p,
            sections: [...p.sections, { id: key, title: name.trim(), text: '' }],
            boards: p.boards.map((b) => (b.id === id ? { ...b, sections: [...(b.sections ?? []), key] } : b)),
          }
        : {
            ...p,
            boards: [...p.boards, { id: key, title: name.trim(), cards: [], edges: [], sections: [id] }],
          },
    );
    close();
    open(key, isBoard);
  }
  return (
    <Dialog title={label} close={close}>
      {creating ? (
        <form
          className="sf-stack"
          onSubmit={(e) => {
            e.preventDefault();
            make();
          }}
        >
          <Field focus label={targetTitle} value={name} update={rename} />
          <div className="sf-line">
            <button type="button" className="sf-btn" onClick={() => create(false)}>
              {ui('Cancel')}
            </button>
            <button className="sf-btn primary push" disabled={!name.trim()}>
              {ui('Create and link')}
            </button>
          </div>
        </form>
      ) : (
        <div className="sf-stack reference-picker">
          <strong>{title}</strong>
          {targets.length > 5 && (
            <label className="sf-search">
              <Search />
              <input
                type="search"
                value={query}
                aria-label={label}
                onChange={(e) => search(e.target.value)}
                placeholder={isBoard ? ui('Find a section…') : ui('Find a board…')}
              />
            </label>
          )}
          <div className="reference-list">
            {visible.map((s) => (
              <div key={s.id} className="sf-line">
                <label>
                  <input
                    type="checkbox"
                    checked={automatic.includes(s.id) || picked.includes(s.id)}
                    disabled={automatic.includes(s.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...picked, s.id] : picked.filter((v) => v !== s.id))
                    }
                  />
                  <span>
                    {automatic.includes(s.id) ? (
                      <small>{ui('Linked by a card')}</small>
                    ) : (
                      s.detail && <small>{s.detail}</small>
                    )}
                    {s.title}
                  </span>
                </label>
                <button
                  type="button"
                  className="ic"
                  disabled={dirty}
                  onClick={() => jump(s.id)}
                  title={isBoard ? ui('Open section') : ui('Open board')}
                  aria-label={(isBoard ? ui('Open section') : ui('Open board')) + ' · ' + s.title}
                >
                  <ArrowUpRight />
                </button>
              </div>
            ))}
            {!visible.length && <p>{targets.length ? ui('No matches') : ui('No sections yet')}</p>}
          </div>
          <div className="sf-line spread">
            <button
              type="button"
              className="sf-btn"
              disabled={dirty || (isBoard ? plan.sections.length >= 200 : plan.boards.length >= 60)}
              onClick={() => create(true)}
            >
              <Plus />
              {isBoard ? ui('New linked section') : ui('New linked board')}
            </button>
            <button type="button" className="sf-btn primary" onClick={save}>
              {dirty ? ui('Save links') : ui('Done')}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
