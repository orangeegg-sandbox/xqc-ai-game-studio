import { useEffect, useRef, useState } from 'react';
import { FolderOpen, FolderSearch, LoaderCircle, RotateCcw } from 'lucide-react';
import { useText } from '../language';
import { api, message, projectPath, request } from './api';
import { CopyText } from './ChatReply';
import { Field } from './ui';

type Destination = { parent: string; folder: string };
type Defaults = { base: string; separator: string; browse: boolean };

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
  const [defaults, setDefaults] = useState<Defaults>();
  const [error, fail] = useState('');
  const [picker, picking] = useState(false);
  const pickerRequest = useRef<AbortController | null>(null);
  const here = parent.trim();
  const child =
    folder ??
    name
      .trim()
      .replace(/[<>:"/\\|?*]/g, '-')
      .replace(/[. ]+$/, '');
  const disabled = busy || picker;
  useEffect(() => {
    api<Defaults>('locations')
      .then(setDefaults)
      .catch((e) => fail(message(e)));
    return () => pickerRequest.current?.abort();
  }, []);
  async function browse() {
    picking(true);
    fail('');
    const ctrl = new AbortController();
    pickerRequest.current = ctrl;
    try {
      const response = await request('locations/browse', {}, ctrl.signal);
      const result: { parent: string | null } = await response.json();
      if (result.parent && !ctrl.signal.aborted) choose(result.parent);
    } catch (e) {
      if (!ctrl.signal.aborted) fail(message(e));
    } finally {
      pickerRequest.current = null;
      picking(false);
    }
  }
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
            <button
              className="sf-btn"
              type="button"
              disabled={busy}
              onClick={picker ? () => pickerRequest.current?.abort() : browse}
            >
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
