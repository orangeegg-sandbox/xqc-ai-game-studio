import { useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Columns2, Ellipsis, FileText, FolderInput, Link2, Rows2, Trash2 } from 'lucide-react';
import { linkSelection } from './WorkspaceReferences';
import type { Direction } from './paneLayout';
import { documentRemoval } from '../../projects/bible-documents.mjs';
import { useText } from '../language';
import type { Plan } from './api';
import { Dialog } from './ui';
import { usePopoverMenu } from './usePopoverMenu';
import type { Workspace } from './workspace';

type Entry = { id: string; title: string; sections: readonly unknown[] };
type PageLabel = Pick<Entry, 'id' | 'title'>;
type Pending = {
  doc: Entry;
  plan?: Plan;
  removal?: ReturnType<typeof documentRemoval>;
  keep: boolean;
};

export function useBibleDocuments(
  docs: Entry[],
  local: Workspace | undefined,
  open: (id: string) => void,
  removed: (id: string, keep: boolean) => void,
  hasBacklinks: (id: string) => boolean,
  move: (id: string) => void,
  split?: (axis: Direction, id: string) => void,
  canSplit = false,
) {
  const ui = useText();
  const menu = usePopoverMenu(204);
  const [selected, select] = useState('');
  const [pending, review] = useState<Pending>();
  const doc = docs.find((d) => d.id === selected);
  const homeId = docs[0].id;
  const home = selected === homeId;
  const label = (item: PageLabel) => ui('Document actions') + ' · ' + item.title;

  function context(id: string) {
    if (!split && id === homeId) return {};
    return {
      'aria-keyshortcuts': 'Shift+F10',
      onContextMenu(e: MouseEvent<HTMLButtonElement>) {
        e.preventDefault();
        e.stopPropagation();
        select(id);
        menu.showFor(e.currentTarget, { x: e.clientX, y: e.clientY });
      },
      onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
        if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return;
        e.preventDefault();
        select(id);
        menu.showFor(e.currentTarget);
      },
    };
  }

  function more(item: PageLabel) {
    if (!split && item.id === homeId) return null;
    return (
      <button
        type="button"
        className="bm-doc-more"
        {...context(item.id)}
        aria-label={label(item)}
        title={label(item)}
        aria-haspopup="menu"
        aria-expanded={menu.open && selected === item.id}
        aria-controls={menu.panel.id}
        onClick={(event) => {
          if (menu.open && selected === item.id) return menu.close();
          select(item.id);
          menu.showFor(event.currentTarget);
        }}
      >
        <Ellipsis />
      </button>
    );
  }

  function ask() {
    if (!doc || home) return;
    menu.close();
    const plan = local?.editor.latest.current.plan;
    const removal = plan && documentRemoval(plan, doc.id);
    if (plan && !removal) return;
    review({ doc, plan, removal, keep: !!removal?.linked });
  }
  const cancel = () => review(undefined);
  function confirm() {
    if (!pending || !doc || pending.doc.id !== doc.id) return;
    if (local) {
      const plan = local.editor.latest.current.plan;
      const next = pending.removal?.apply(plan, pending.keep);
      if (!next || next === plan) return;
      local.change(next);
      if (local.editor.latest.current.plan.documents?.some((d) => d.id === doc.id)) return;
    }
    removed(doc.id, pending.keep);
    cancel();
  }
  const stale = pending && (pending.plan !== local?.plan || !doc);
  const controls = (
    <>
      <div role="menu" aria-label={ui('Document actions')} {...menu.panel} className="workbench sp-menu">
        <button
          type="button"
          role="menuitem"
          data-option=""
          onClick={() => {
            menu.close();
            if (doc) open(doc.id);
          }}
        >
          <FileText /> {ui('Open document')}
        </button>
        {split &&
          (['right', 'down'] as const).map((axis) => (
            <button
              type="button"
              key={axis}
              role="menuitem"
              data-option=""
              disabled={!canSplit}
              onClick={() => {
                menu.close();
                if (doc) split(axis, doc.id);
              }}
            >
              {axis === 'right' ? <Columns2 /> : <Rows2 />}
              {ui(axis === 'right' ? 'Open to the right' : 'Open below')}
            </button>
          ))}
        {local && (
          <button
            type="button"
            role="menuitem"
            data-option=""
            onClick={() => {
              menu.close();
              if (doc) linkSelection({ kind: 'document', id: doc.id });
            }}
          >
            <Link2 /> {ui('Link reference')}
          </button>
        )}
        {!home && (
          <>
            <button
              type="button"
              role="menuitem"
              data-option=""
              onClick={() => {
                menu.close();
                if (doc) move(doc.id);
              }}
            >
              <FolderInput /> {ui('Move document')}
            </button>
            <hr />
            <button type="button" role="menuitem" data-option="" className="danger" onClick={ask}>
              <Trash2 /> {ui('Delete document')}
            </button>
          </>
        )}
      </div>
      {pending && (
        <Dialog title={ui('Delete this document?')} close={cancel}>
          <div className="sf-stack sp-action-form">
            <div className="sp-delete-summary">
              <strong>{pending.doc.title}</strong>
              <span>
                {ui('Sections in this document')} · {pending.doc.sections.length}
              </span>
            </div>
            {stale ? (
              <p role="alert">{ui('The project changed. Reopen the menu to review this document again.')}</p>
            ) : pending.removal?.linked ? (
              <p>
                {ui(
                  'Some sections are in use. All sections will move to Overview & Core Loop with their links and privacy settings intact.',
                )}
              </p>
            ) : (
              pending.doc.sections.length > 0 && (
                <>
                  {!pending.keep && <p>{ui('Deleting this document also deletes its sections.')}</p>}
                  {local && (
                    <label className="sf-line">
                      <input
                        type="checkbox"
                        checked={pending.keep}
                        onChange={(e) => review({ ...pending, keep: e.target.checked })}
                      />
                      {ui('Keep sections in Overview & Core Loop')}
                    </label>
                  )}
                </>
              )
            )}
            {hasBacklinks(pending.doc.id) && (
              <p>{ui('Other documents link here. Their wiki links will remain as text.')}</p>
            )}
            {local && <small>{ui('Undo with Ctrl+Z in this session.')}</small>}
            <div className="sf-line wrap">
              <button type="button" className="sf-btn push" onClick={cancel}>
                {ui('Cancel')}
              </button>
              <button type="button" className="sf-btn sp-delete" disabled={stale} onClick={confirm}>
                {pending.keep ? ui('Move sections and delete document') : ui('Delete document')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
  // Tree buttons only need the home page ID, label language and the state
  // of the shared popover. Its open/close callbacks use stable element refs.
  const buttons = useMemo(
    () => ({ context, more }),
    [homeId, !!split, menu.open, menu.panel.id, selected, ui],
  );
  return { ...buttons, controls, split: canSplit ? split : undefined };
}
