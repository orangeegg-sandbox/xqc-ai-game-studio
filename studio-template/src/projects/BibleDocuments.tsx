import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  Columns2,
  Ellipsis,
  FileText,
  FolderInput,
  Link2,
  Pencil,
  Rows2,
  SquarePlus,
  Trash2,
} from 'lucide-react';
import { linkSelection } from './WorkspaceReferences';
import type { Direction } from './paneLayout';
import { documentRemoval, duplicateDocumentTitle } from '../../projects/bible-documents.mjs';
import { useText } from '../language';
import type { Plan } from './api';
import { Dialog } from './ui';
import { usePopoverMenu } from './usePopoverMenu';
import type { Workspace } from './workspace';

type Entry = { id: string; title: string; slug: string; sections: readonly unknown[] };
type PageLabel = Pick<Entry, 'id' | 'title'>;
type Pending = {
  doc: Entry;
  plan?: Plan;
  removal?: ReturnType<typeof documentRemoval>;
  keep: boolean;
};

function DocumentNameDialog({
  docs,
  id,
  submit,
  close,
}: {
  docs: Entry[];
  id?: string;
  submit: (title: string) => void;
  close: () => void;
}) {
  const ui = useText();
  const field = useRef<HTMLInputElement>(null);
  const doc = docs.find((d) => d.id === id);
  const [original] = useState(doc?.title ?? '');
  const [value, set] = useState(original);
  const [error, fail] = useState('');
  const name = value.trim();
  const stale = id !== undefined && doc?.title !== original;
  const problem = stale
    ? ui('The project changed. Reopen the menu to review this document again.')
    : name && duplicateDocumentTitle(docs, name, id)
      ? ui('Choose a unique document title.')
      : error;
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  return (
    <Dialog title={ui(id ? 'Rename document' : 'New document')} close={close}>
      <form
        className="sf-stack sp-action-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name || problem || name === original) return;
          try {
            submit(name);
            close();
          } catch (e) {
            const message = (e as Error).message;
            fail(
              message === 'A linked section would be too long. Choose a shorter name.'
                ? ui(message)
                : message,
            );
          }
        }}
      >
        <label className="sf-field">
          {ui('Document name')}
          <input
            ref={field}
            maxLength={160}
            required
            value={value}
            aria-invalid={!!problem}
            onChange={(e) => {
              set(e.target.value);
              fail('');
            }}
          />
        </label>
        {problem && <small role="alert">{problem}</small>}
        <div className="sf-line">
          <button type="button" className="sf-btn push" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary" disabled={!name || !!problem || name === original}>
            {ui(id ? 'Rename' : 'Create')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type DocumentCommands = {
  open: (id: string) => void;
  removed: (id: string, keep: boolean) => void;
  hasBacklinks: (id: string) => boolean;
  move: (id: string) => void;
  rename: (id: string, title: string) => void;
  split?: (axis: Direction, id: string) => void;
  canSplit: boolean;
  openTab?: (id: string) => void;
  createTab: (title: string) => void;
};

export function useBibleDocuments(docs: Entry[], local: Workspace | undefined, commands: DocumentCommands) {
  const { open, removed, hasBacklinks, move, rename, split, canSplit, openTab } = commands;
  const ui = useText();
  const menu = usePopoverMenu(204);
  const [selected, select] = useState('');
  const [pending, review] = useState<Pending>();
  const [naming, nameDocument] = useState<{ id?: string }>();
  const doc = docs.find((d) => d.id === selected);
  const homeId = docs[0].id;
  const home = selected === homeId;
  const label = (item: PageLabel) => ui('Document actions') + ' · ' + item.title;

  function context(id: string) {
    if (!split && id === homeId) return {};
    return {
      'aria-keyshortcuts': id === homeId ? 'Shift+F10' : 'Shift+F10 F2',
      onContextMenu(e: MouseEvent<HTMLButtonElement>) {
        e.preventDefault();
        e.stopPropagation();
        select(id);
        menu.showFor(e.currentTarget, { x: e.clientX, y: e.clientY });
      },
      onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
        if (e.key === 'F2' && id !== homeId && !e.nativeEvent.isComposing) {
          e.preventDefault();
          nameDocument({ id });
          return;
        }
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
        {openTab && (
          <button
            type="button"
            role="menuitem"
            data-option=""
            onClick={() => {
              menu.close();
              if (doc) openTab(doc.id);
            }}
          >
            <SquarePlus /> {ui('Open in new tab')}
          </button>
        )}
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
                if (doc) nameDocument({ id: doc.id });
              }}
            >
              <Pencil /> {ui('Rename document')}
              <kbd aria-hidden="true" className="ml-auto text-[11px] opacity-70">
                F2
              </kbd>
            </button>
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
      {naming && (
        <DocumentNameDialog
          docs={docs}
          id={naming.id}
          submit={(title) => (naming.id ? rename(naming.id, title) : commands.createTab(title))}
          close={() => nameDocument(undefined)}
        />
      )}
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
  return {
    ...buttons,
    controls,
    split: canSplit ? split : undefined,
    openTab,
    newTab: () => nameDocument({}),
  };
}
