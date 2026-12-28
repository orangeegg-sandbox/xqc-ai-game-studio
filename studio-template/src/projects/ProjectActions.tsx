import { useState, type ReactNode } from 'react';
import { Ellipsis, ListMinus, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useLanguage, useText } from '../language';
import type { Recent } from './api';
import { RevealProject } from './ProjectLocation';
import { usePopoverMenu } from './usePopoverMenu';
import { Field } from './ui';

export type DeletePreview = {
  ticket: string;
  name: string;
  path: string;
  files: number;
  bytes: number;
};
export type ProjectAction =
  | { kind: 'rename'; project: Recent }
  | { kind: 'detach'; project: Recent }
  | { kind: 'delete'; project: Recent; preview: DeletePreview };

export function ProjectMenu({
  project: p,
  children,
  busy,
  act,
  fail,
}: {
  project: Recent;
  children: ReactNode;
  busy: boolean;
  act: (kind: ProjectAction['kind'] | 'visibility') => void;
  fail: (error: string) => void;
}) {
  const ui = useText();
  const menu = usePopoverMenu(226);
  const title = ui('Project actions') + ' · ' + p.name;
  function choose(kind: Parameters<typeof act>[0]) {
    menu.close();
    act(kind);
  }
  return (
    <div className="sp-project"
      onContextMenu={event=>{
        if(busy || !menu.trigger.ref.current || menu.panel.ref.current?.contains(event.target as Node)) return;
        event.preventDefault();
        menu.showFor(menu.trigger.ref.current,{x:event.clientX,y:event.clientY});
      }}
      onKeyDown={event=>{
        if(busy || !menu.trigger.ref.current || (event.key!=='ContextMenu' && !(event.shiftKey && event.key==='F10')))return;
        event.preventDefault();
        menu.showFor(menu.trigger.ref.current);
      }}>
      {children}
      <button
        type="button"
        className="ic sp-more"
        {...menu.trigger}
        disabled={busy}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
      >
        <Ellipsis />
      </button>
      <div role="menu" aria-label={title} {...menu.panel} className="sp-menu">
        {!p.issue && (
          <>
            <button type="button" role="menuitem" data-option="" onClick={() => choose('rename')}>
              <Pencil />
              {ui('Rename project')}
            </button>
            <RevealProject id={p.id} closeMenu={menu.close} fail={fail} />
          </>
        )}
        {p.linked ? (
          <button type="button" role="menuitem" data-option="" onClick={() => choose('detach')}>
            <ListMinus />
            {ui('Detach folder')}
          </button>
        ) : (
          <button type="button" role="menuitem" data-option="" onClick={() => choose('visibility')}>
            {p.removed ? <RotateCcw /> : <ListMinus />}
            {ui(p.removed ? 'Restore to list' : 'Remove from list')}
          </button>
        )}
        {!p.issue && !p.linked && (
          <>
            <hr />
            <button
              type="button"
              role="menuitem"
              data-option=""
              className="danger"
              onClick={() => choose('delete')}
            >
              <Trash2 />
              {ui('Delete project and files')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function ProjectActionForm({
  action,
  busy,
  cancel,
  apply,
}: {
  action: ProjectAction;
  busy: boolean;
  cancel: () => void;
  apply: (input: string) => void;
}) {
  const { ui, language } = useLanguage();
  const p = action.project;
  const target = action.kind === 'delete' ? action.preview : undefined;
  const [name, type] = useState(target ? '' : p.name);
  if (action.kind === 'detach')
    return (
      <div className="sf-stack sp-action-form">
        <strong>{p.name}</strong>
        <code dir="auto">{p.path}</code>
        <p>
          {ui('Remove this folder from My projects? All project files, chats and versions stay in place.')}
        </p>
        <div className="sf-line">
          <button type="button" autoFocus className="sf-btn" disabled={busy} onClick={cancel}>
            {ui('Cancel')}
          </button>
          <button type="button" className="sf-btn primary push" disabled={busy} onClick={() => apply(p.name)}>
            {ui('Detach folder')}
          </button>
        </div>
      </div>
    );
  const ready = !busy && (target ? name === target.name : !!name.trim() && name.trim() !== p.name);
  return (
    <form
      className="sf-stack sp-action-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) apply(target ? name : name.trim());
      }}
    >
      {target ? (
        <>
          <div className="sp-delete-summary">
            <strong>{target.name}</strong>
            <small>
              {target.files.toLocaleString(language)} {ui(target.files === 1 ? 'file' : 'files')} ·{' '}
              {target.bytes.toLocaleString(language)} {ui('bytes')}
            </small>
            <code dir="auto">{target.path}</code>
          </div>
          <p>
            {ui(
              'This permanently deletes the entire folder, including chat history, attachments and any files you added. Files outside this folder stay in place.',
            )}
          </p>
          <label className="sf-field">
            <span>{ui('Type the project name to confirm')}</span>
            <input
              aria-label={ui('Type the project name to confirm')}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              value={name}
              maxLength={160}
              disabled={busy}
              onChange={(e) => type(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <Field label={ui('Project name')} value={name} update={type} focus />
          <small>{ui('The folder name and location will stay the same.')}</small>
          <code dir="auto">{p.path}</code>
        </>
      )}
      <div className="sf-line">
        <button className="sf-btn" type="button" disabled={busy} onClick={cancel}>
          {ui('Cancel')}
        </button>
        <button
          className={'sf-btn push ' + (target ? 'sp-delete' : 'primary')}
          type="submit"
          disabled={!ready}
        >
          {target && <Trash2 />}
          {ui(target ? 'Delete permanently' : 'Save changes')}
        </button>
      </div>
    </form>
  );
}
