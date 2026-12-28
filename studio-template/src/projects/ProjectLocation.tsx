import { useEffect, useRef, useState } from 'react';
import { FolderOpen, FolderSearch, LoaderCircle, RotateCcw } from 'lucide-react';
import { useText } from '../language';
import { api, message, projectPath, request } from './api';
import { CopyText } from './Markdown';
import { Field } from './ui';

type Destination = { parent: string; folder: string };
type Defaults = { base: string; separator: string; browse: boolean };

export function useFolderPicker(choose: (path: string) => void, purpose?: 'studio' | 'engine') {
  const [defaults, setDefaults] = useState<Defaults>();
  const [error, fail] = useState('');
  const [picker, picking] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const stop = () => requestRef.current?.abort();
  useEffect(() => {
    const ctrl = new AbortController();
    void request('locations', undefined, ctrl.signal)
      .then((r) => r.json())
      .then(setDefaults)
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e));
      });
    return () => {
      ctrl.abort();
      stop();
    };
  }, []);
  async function browse() {
    picking(true);
    fail('');
    const ctrl = new AbortController();
    requestRef.current = ctrl;
    try {
      const response = await request('locations/browse', { purpose }, ctrl.signal);
      const result: { parent: string | null } = await response.json();
      if (result.parent && !ctrl.signal.aborted) choose(result.parent);
    } catch (e) {
      if (!ctrl.signal.aborted) fail(message(e));
    } finally {
      requestRef.current = null;
      picking(false);
    }
  }
  return { defaults, error, fail, picker, stop, browse };
}

type Preview = {
  ticket: string;
  name: string;
  path: string;
  sections: number;
  boards: number;
  chats: number;
  versions: number;
};

export function OpenProjectForm({
  busy,
  cancel,
  clear,
  submit,
}: {
  busy: boolean;
  cancel: () => void;
  clear: () => void;
  submit: (ticket: string) => void;
}) {
  const ui = useText();
  const [path, select] = useState('');
  const [preview, show] = useState<Preview>();
  const [checking, check] = useState(false);
  const { defaults, error, fail, picker, stop, browse } = useFolderPicker(select, 'studio');
  const disabled = busy || checking || picker;
  async function review() {
    if (!path.trim() || disabled) return;
    clear();
    fail('');
    check(true);
    try {
      show(await api<Preview>('locations/review', { path: path.trim() }));
    } catch (e) {
      fail(message(e));
    } finally {
      check(false);
    }
  }
  return (
    <form
      className="sf-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        if (!preview) void review();
        else {
          submit(preview.ticket);
          show(undefined);
        }
      }}
    >
      {preview ? (
        <>
          <div className="sp-destination">
            <strong>{preview.name}</strong>
            <span className="sp-folder-path" dir="auto">
              {preview.path}
            </span>
            <div className="sp-folder-count">
              {(
                [
                  ['Game Bible', preview.sections],
                  ['Canvas', preview.boards],
                  ['Chat history', preview.chats],
                  ['Version history', preview.versions],
                ] as const
              ).map(([label, count]) => (
                <span key={label}>
                  {ui(label)}
                  <strong>{count}</strong>
                </span>
              ))}
            </div>
          </div>
          <p>
            {ui(
              'Open this trusted project in place? Edits save directly to this folder. Close it in any other Studio window first.',
            )}
          </p>
          <small>
            {ui(
              'Past chats are read-only. Provider permissions and game connections stay separate. Choose Sync now to start Markdown sync.',
            )}
          </small>
        </>
      ) : (
        <>
          <div className="sf-field">
            <label htmlFor="sp-open-path">{ui('Project folder')}</label>
            <div className="sf-line">
              <input
                id="sp-open-path"
                autoFocus
                maxLength={4096}
                autoComplete="off"
                spellCheck={false}
                placeholder={ui('Folder containing project.json')}
                value={path}
                disabled={disabled}
                onChange={(e) => {
                  select(e.target.value);
                  fail('');
                  clear();
                }}
              />
              {defaults?.browse && (
                <button
                  className="sf-btn"
                  type="button"
                  disabled={busy || checking}
                  onClick={picker ? stop : browse}
                >
                  {picker ? <LoaderCircle className="animate-spin" /> : <FolderSearch />}
                  {ui(picker ? 'Cancel picker' : 'Browse')}
                </button>
              )}
            </div>
          </div>
          <small>
            {ui(
              'Choose an external Studio project created with a custom location. For a single backup file use Import backup.',
            )}
          </small>
        </>
      )}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      <div className="sf-line">
        <button
          type="button"
          className="sf-btn"
          disabled={disabled}
          onClick={() => (preview ? show(undefined) : cancel)}
        >
          {ui(preview ? 'Back' : 'Cancel')}
        </button>
        <button className="sf-btn primary push" disabled={disabled || !path.trim()} type="submit">
          <FolderOpen />
          {ui(preview ? 'Link and open' : checking ? 'Checking…' : 'Review folder')}
        </button>
      </div>
    </form>
  );
}

export function NewProjectForm({
  busy,
  submit,
  cancel,
}: {
  busy: boolean;
  submit: (name: string, location?: Destination) => void;
  cancel: () => void;
}) {
  const ui = useText();
  const [name, rename] = useState('');
  const [parent, choose] = useState('');
  const [folder, setFolder] = useState<string>();
  const { defaults, error, fail, picker, stop, browse } = useFolderPicker(choose);
  const here = parent.trim();
  const child =
    folder ??
    name
      .trim()
      .replace(/[<>:"/\\|?*]/g, '-')
      .replace(/[. ]+$/, '');
  const disabled = busy || picker;
  const canCreate = !disabled && !!name.trim() && (!here || !!child.trim());
  return (
    <form
      className="sf-stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (canCreate) submit(name.trim(), here ? { parent: here, folder: child } : undefined);
      }}
    >
      <Field label={ui('Project name')} value={name} update={rename} focus />
      <div className="sf-field">
        <label htmlFor="sp-parent">{ui('Save in')}</label>
        <div className="sf-line">
          <input
            id="sp-parent"
            maxLength={4096}
            spellCheck={false}
            autoComplete="off"
            value={parent}
            disabled={disabled}
            placeholder={defaults?.base ?? ui('Default location')}
            onChange={(e) => choose(e.target.value)}
          />
          {defaults?.browse && (
            <button className="sf-btn" type="button" disabled={busy} onClick={picker ? stop : browse}>
              {picker ? <LoaderCircle className="animate-spin" /> : <FolderSearch />}
              {ui(picker ? 'Cancel picker' : 'Browse')}
            </button>
          )}
          {here && (
            <button
              type="button"
              className="ic"
              title={ui('Use default location')}
              aria-label={ui('Use default location')}
              disabled={disabled}
              onClick={() => {
                choose('');
                setFolder(undefined);
                fail('');
              }}
            >
              <RotateCcw />
            </button>
          )}
        </div>
      </div>
      {here ? (
        <>
          <Field label={ui('Folder name')} value={child} update={setFolder} />
          <div className="sp-destination">
            <small>{ui('Create a new folder')}</small>
            <span dir="auto">
              {here.replace(/[\\/]+$/, '')}
              {defaults?.separator ?? '/'}
              {child}
            </span>
            <small>
              {ui('Choose a private location. This folder includes chat history and attachments.')}
            </small>
          </div>
        </>
      ) : (
        <small>{ui('Leave blank for Studio storage, or choose a parent folder for this project.')}</small>
      )}
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      <div className="sf-line">
        <button type="button" className="sf-btn" disabled={disabled} onClick={cancel}>
          {ui('Cancel')}
        </button>
        <button className="sf-btn primary push" disabled={!canCreate}>
          <FolderOpen />
          {ui('Create project')}
        </button>
      </div>
    </form>
  );
}

export function RevealProject({
  id,
  closeMenu,
  fail,
}: {
  id: string;
  closeMenu?: () => void;
  fail: (text: string) => void;
}) {
  const ui = useText();
  const [busy, wait] = useState(false);
  const title = ui('Open in File Explorer');
  return (
    <button
      type="button"
      className={closeMenu ? undefined : 'sf-btn'}
      role={closeMenu ? 'menuitem' : undefined}
      data-option={closeMenu ? '' : undefined}
      disabled={busy}
      title={title}
      aria-label={title}
      onClick={async () => {
        closeMenu?.();
        fail('');
        wait(true);
        try {
          await api(projectPath(id) + '/open-folder', {});
        } catch (e) {
          fail(message(e));
        } finally {
          wait(false);
        }
      }}
    >
      {busy ? <LoaderCircle className="animate-spin" /> : <FolderOpen />}
      {title}
    </button>
  );
}

export function ProjectLocation({ id }: { id: string }) {
  const ui = useText();
  const [path, setPath] = useState('');
  const [error, fail] = useState('');
  useEffect(() => {
    let active = true;
    api<{ path: string }>(projectPath(id) + '/location')
      .then((result) => {
        if (active) setPath(result.path);
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="sp-destination">
      <div className="sf-line">
        <b>{ui('Project folder')}</b>
        <span className="push" />
        {path && <CopyText text={path} label={ui('Copy project path')} />}
        <RevealProject id={id} fail={fail} />
      </div>
      {path && <span dir="auto">{path}</span>}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
