import { useLanguage, useText } from '../language';
import { forgetWorkspace } from './workspaceLocation';
import { discardDrafts, finishDrafts } from './deviceDrafts';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Columns2,
  Flag,
  Map,
  House,
  Calculator,
  Shield,
  FileUp,
  Folder,
  FolderOpen,
  Plus,
  Search,
  Ship,
  Archive,
  Download,
  Link2,
  Redo2,
  History,
  Undo2,
  Flame,
  Orbit,
} from 'lucide-react';
import { api, isGuest, message, projectPath, type Project, type Recent } from './api';
import { ConflictReview } from './Collaboration';
import { Dialog, Field } from './ui';
import { NewProjectForm, OpenProjectForm, ProjectLocation } from './ProjectLocation';
import { MarkdownFiles } from './MarkdownFiles';
import { VersionHistory } from './VersionHistory';
import { ArchiveSummary, inspectArchive, restoreArchive, type IncomingArchive } from './ArchiveSummary';
import { archiveLimit } from '../../projects/archive-limits.mjs';
import { ProjectMenu, ProjectActionForm, type DeletePreview, type ProjectAction } from './ProjectActions';
import { capture, Evidence, openHotaru } from './Engine';
import { ReviewPage } from './Review';
import type { Workspace } from './workspace';

const demoUrl = (game: string) => '/?tab=canvas&notour=1&game=' + game;

export function ProjectPicker({
  local,
  close,
  startupError,
}: {
  local?: Workspace;
  close: () => void;
  startupError?: string;
}) {
  const { ui, language } = useLanguage();
  const [recent, list] = useState<Recent[]>([]);
  const [query, search] = useState('');
  const [creating, create] = useState(false);
  const [opening, openFolder] = useState(false);
  const [incoming, previewArchive] = useState<IncomingArchive>();
  const [checkingArchive, checking] = useState(false);
  const zh = language === 'zh-Hant';
  const [removed, viewRemoved] = useState(false);
  const [action, selectAction] = useState<ProjectAction>();
  const [undo, offerUndo] = useState<Recent>();
  const [notice, notify] = useState('');
  const [busy, wait] = useState(false);
  const [error, fail] = useState(startupError || '');
  const input = useRef<HTMLInputElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (notice || error) noticeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [notice, error]);
  const refresh = () => api<Recent[]>('projects/all').then(list);
  useEffect(() => {
    void refresh().catch((e) => fail(message(e)));
  }, []);
  async function run(load: () => Promise<string>) {
    if (busy || local?.agentBusy) return;
    wait(true);
    fail('');
    try {
      await local?.editor.flush();
      await finishDrafts();
      location.assign(await load());
    } catch (e) {
      fail(e instanceof SyntaxError ? ui('Select a JSON backup exported by Studio.') : message(e));
      wait(false);
    }
  }
  const projectUrl = (p: Pick<Project, 'id'>, view?: string) => '/?project=' + p.id + (view ? '&view=' + view : '');
  const hiddenCount = recent.filter((p) => p.removed).length;
  const filtered = recent.filter(
    (p) =>
      !!p.removed === removed &&
      (p.name + ' ' + (p.path ?? '')).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function clearMessages() {
    notify('');
    offerUndo(undefined);
    fail('');
  }
  async function manage(operation: () => Promise<void>) {
    if (busy) return;
    wait(true);
    clearMessages();
    try {
      await operation();
    } catch (e) {
      fail(message(e));
      selectAction(undefined);
      await refresh().catch(() => {});
    } finally {
      wait(false);
    }
  }
  function visibility(p: Recent, hide: boolean) {
    void manage(async () => {
      await api(projectPath(p.id) + '/visibility', { removed: hide });
      if (hide) offerUndo(p);
      notify(
        ui(hide ? 'Removed from list. All files were kept.' : 'Restored to My projects.') + ' · ' + p.name,
      );
      await refresh();
    });
  }
  function choose(p: Recent, kind: ProjectAction['kind'] | 'visibility') {
    if (kind === 'visibility') return visibility(p, !p.removed);
    void manage(async () => {
      const live = p.id === local?.id ? await local.editor.flush() : undefined;
      const project = live ? { ...p, name: live.plan.name, revision: live.revision } : p;
      if (kind === 'rename' || kind === 'detach') selectAction({ kind, project });
      else {
        const preview = await api<DeletePreview>(projectPath(p.id) + '/delete-preview', {
          revision: project.revision,
        });
        selectAction({ kind, project, preview });
      }
    });
  }
  function apply(name: string) {
    if (!action) return;
    const p = action.project;
    void manage(async () => {
      if (action.kind === 'rename') {
        if (local?.id === p.id) {
          // Use the open editor's existing save queue and undo stack.
          local.edit((plan) => ({ ...plan, name }));
          await local.editor.flush();
        } else await api(projectPath(p.id) + '/rename', { revision: p.revision, name });
        search('');
        notify(ui('Project renamed') + ' · ' + name);
      } else if (action.kind === 'detach') {
        if (local?.id === p.id) await local.editor.flush();
        await api(projectPath(p.id)+'/detach',{link:p.linked,confirm:true});
        await discardDrafts(p.id).catch(()=>{});
        forgetWorkspace(p.id);
        if(local?.id===p.id) {
          location.replace('/?projects=1');
          return;
        }
        notify(ui('Folder detached. All files were kept.')+' · '+p.name);
      } else {
        if (local?.id === p.id) await local.editor.flush();
        await api(projectPath(p.id) + '/delete', { ticket: action.preview.ticket, name });
        await discardDrafts(p.id).catch(()=>{});
        forgetWorkspace(p.id);
        if (local?.id === p.id) {
          location.replace('/?projects=1');
          return;
        }
        notify(ui('Project deleted') + ' · ' + name);
      }
      selectAction(undefined);
      await refresh();
    });
  }
  const cancelCreation = () => {
    create(false);
    openFolder(false);
    previewArchive(undefined);
    fail('');
  };
  return (
    <Dialog
      title={
        action
          ? ui(action.kind === 'rename' ? 'Rename project' : action.kind==='detach'?'Detach folder':'Delete project and files')
          : incoming || checkingArchive ? (zh ? '匯入專案封存檔' : 'Import project archive')
          : opening ? ui('Open Studio folder') : creating
            ? ui('New project')
            : ui('Projects')
      }
      close={() => {
        if (!busy) action ? selectAction(undefined) : creating || opening || incoming ? cancelCreation() : close();
      }}
    >
      <div ref={noticeRef}>
        {error && (
          <p className="sp-picker-error problem" role="alert">
            {error}
          </p>
        )}
      </div>
      {action ? (
        <ProjectActionForm action={action} busy={busy} apply={apply} cancel={() => selectAction(undefined)} />
      ) : checkingArchive ? (
        <p role="status">{zh ? '正在檢查封存檔…' : 'Checking archive…'}</p>
      ) : incoming ? (
        <div className="sf-stack">
          <ArchiveSummary summary={incoming.summary} restoring/>
          <div className="sf-line wrap">
            <button className="sf-btn" disabled={busy} onClick={cancelCreation}>{ui('Cancel')}</button>
            <button className="sf-btn primary push" disabled={busy || local?.agentBusy}
              onClick={()=>void run(async()=>{
                // An import ticket is consumed even on failure. Let the user
                // choose the file again without showing a stale confirmation.
                try { return projectUrl(await restoreArchive(incoming)); }
                catch (error) { previewArchive(undefined); throw error; }
              })}>
              {busy ? <span role="status">{ui('Preparing…')}</span> : zh ? '建立獨立副本' : 'Create separate copy'}
            </button>
          </div>
        </div>
      ) : opening ? (
        <OpenProjectForm busy={busy} cancel={cancelCreation} clear={clearMessages}
          submit={ticket=>void run(async()=>projectUrl(await api<{id:string}>('locations/open',{ticket,confirm:true})))}/>
      ) : creating ? (
        <NewProjectForm
          busy={busy}
          submit={(name, location) =>
            void run(async () => projectUrl(await api<Project>('projects', { name, location }))+'&start=1')
          }
          cancel={cancelCreation}
        />
      ) : (
        <>
          <div className="sf-line sf-picker-head sp-file-actions">
            <label className="sf-search">
              <Search />
              <input
                placeholder={ui('Search projects…')}
                aria-label={ui('Search projects')}
                value={query}
                onChange={(e) => search(e.target.value)}
                autoFocus
              />
            </label>
            <input
              type="file"
              hidden
              aria-label={ui('Import backup file')}
              ref={input}
              accept="application/json,.json,application/zip,.zip"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f && !isGuest && /\.zip$/i.test(f.name)) {
                  void manage(async () => {
                    checking(true);
                    try { previewArchive(await inspectArchive(f)); }
                    finally { checking(false); }
                  });
                  return;
                }
                if (f)
                  void run(async () => {
                    if (f.size > archiveLimit) throw Error(ui('This backup exceeds 96 MB.'));
                    return projectUrl(await api<Project>('import', JSON.parse(await f.text())));
                  });
              }}
            />
            {!isGuest && <button className="sf-btn" disabled={busy} onClick={() => {
              clearMessages();
              openFolder(true);
            }}>
              <FolderOpen />
              {ui('Open Studio folder')}
            </button>}
            <button className="sf-btn" disabled={busy} onClick={() => input.current?.click()}>
              <FileUp />
              {ui('Import backup')}
            </button>
            <button
              className="sf-btn primary"
              disabled={busy}
              onClick={() => {
                clearMessages();
                create(true);
              }}
            >
              <Plus />
              {ui('New project')}
            </button>
          </div>
          {notice && (
            <div className="sf-line sp-notice" role="status">
              <span>{notice}</span>
              {undo && (
                <button
                  type="button"
                  className="sp-text push"
                  disabled={busy}
                  onClick={() => visibility(undo, false)}
                >
                  {ui('Undo')}
                </button>
              )}
            </div>
          )}
          <div className="sf-picker-list">
            <div className="sf-line spread sp-list-head">
              <h3>{ui(removed ? 'Removed projects' : 'Local projects')}</h3>
              {(removed || hiddenCount > 0) && (
                <button
                  type="button"
                  className="sp-text"
                  disabled={busy}
                  aria-label={ui(removed ? 'Back to projects' : 'Removed projects')}
                  onClick={() => {
                    viewRemoved(!removed);
                    search('');
                    clearMessages();
                  }}
                >
                  {removed ? (
                    <>
                      <ArrowLeft />
                      {ui('Back to projects')}
                    </>
                  ) : (
                    <>
                      {ui('Removed projects')} · {hiddenCount}
                    </>
                  )}
                </button>
              )}
            </div>
            {removed && (
              <small>{ui('These projects are hidden from My projects. Their folders are unchanged.')}</small>
            )}
            {filtered.map((p) => (
              <ProjectMenu key={p.id} project={p} busy={busy} act={(kind) => choose(p, kind)} fail={fail}>
                <button
                  aria-haspopup="menu"
                  aria-keyshortcuts="Shift+F10"
                  title={p.path ?? p.id}
                  aria-label={removed ? ui('Restore to list') + ' · ' + p.name : undefined}
                  aria-current={local?.id === p.id ? 'true' : undefined}
                  disabled={busy || (!removed && p.issue && !p.recoverable)}
                  onClick={() => {
                    if (removed) return visibility(p, false);
                    if (local?.id === p.id && !p.issue) {
                      close();
                      return;
                    }
                    if (!p.issue) void run(async () => projectUrl(p));
                    else if (
                      confirm(
                        ui(
                          'Restore the previous valid revision as a separate copy? The original will be kept.',
                        ),
                      )
                    )
                      void run(async () =>
                        projectUrl(await api<Project>(projectPath(p.id) + '/recover', {})),
                      );
                  }}
                >
                  {p.id === local?.id ? <FolderOpen /> : <Folder />}
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.linked && <b className="sp-link-tag">{ui('Linked folder')} · </b>}
                      {p.unavailable
                        ? ui('Project folder unavailable')
                        : p.issue
                          ? p.recoverable
                            ? ui('Restore previous revision as a copy')
                            : ui('Unsupported or damaged file. The original was kept.')
                          : p.scenes +
                            (p.scenes === 1 ? ui(' scene · ') : ui(' scenes · ')) +
                            p.reviews +
                            (p.reviews === 1 ? ui(' review') : ui(' reviews'))}
                    </small>
                    {p.path && (
                      <small className="sp-path" dir="auto">
                        {p.path}
                      </small>
                    )}
                  </span>
                  {removed ? (
                    <small className="push sp-restore">{ui('Restore to list')}</small>
                  ) : local?.id === p.id ? (
                    <Check className="push good" />
                  ) : (
                    <small className="push">
                      {p.updated ? new Date(p.updated).toLocaleString(language, { hour12: false }) : ''}
                    </small>
                  )}
                </button>
              </ProjectMenu>
            ))}
            {!filtered.length && (
              <p>
                {query
                  ? ui('No matching local projects.')
                  : removed
                    ? ui('No removed projects.')
                    : ui('No local projects yet. Try an example below.')}
              </p>
            )}
            {!removed && (
              <>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  aria-label={ui('Open Hotaru Crossing')}
                  onClick={() =>
                    run(async () => {
                      const p = await openHotaru();
                      return projectUrl(p, 'reviews') + '&review=' + p.plan.reviews[0].id;
                    })
                  }
                >
                  <Columns2 />
                  <span>
                    <strong>{busy ? ui('Preparing…') : ui('Hotaru Crossing · HD-2D RPG')}</strong>
                    <small>{ui('External game · Play and compare with concept art')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const p = await api<Project>('projects', { example: true });
                      try {
                        await capture(p, p.plan.reviews[0]);
                        return projectUrl(p, 'reviews') + '&review=' + p.plan.reviews[0].id;
                      } catch (e) {
                        await refresh();
                        throw Error(ui('Project created. Capture failed.') + message(e));
                      }
                    })
                  }
                  aria-label={ui('Create example and capture')}
                >
                  <Ship />
                  <span>
                    <strong>{busy ? ui('Preparing…') : ui('Create example and capture')}</strong>
                    <small>{ui('Three.js · Ferry Gate · New private copy')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  aria-label={ui('Create world example')}
                  onClick={() =>
                    run(async () => projectUrl(await api<Project>('projects', { example: 'world' }), 'world'))
                  }
                >
                  <Map />
                  <span>
                    <strong>Hotaru · Lantern paths</strong>
                    <small>{ui('World Editor · Six rooms and two endings · New copy')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  aria-label={ui('Create racing example')}
                  onClick={() =>
                    run(async () => projectUrl(await api<Project>('projects', { example: 'sprint' })))
                  }
                >
                  <Flag />
                  <span>
                    <strong>Harbour Sprint</strong>
                    <small>{ui('Time trial · Shared objects and seven boards · New copy')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  aria-label={ui('Create village example')}
                  onClick={() =>
                    run(async () => {
                      const { createVillage } = await import('./village');
                      return projectUrl(await createVillage(language === 'zh-Hant'));
                    })
                  }
                >
                  <House />
                  <span>
                    <strong>{ui('Willowbank Village')}</strong>
                    <small>{ui('Nested boards, sketches and comments · New copy')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  aria-label={ui('Create Lantern Guard example')}
                  onClick={() =>
                    run(async () => projectUrl(await api<Project>('projects', { example: 'guard' })))
                  }
                >
                  <Shield />
                  <span>
                    <strong>Hotaru · Lantern Guard</strong>
                    <small>{ui('Guard timing, private ideas and art direction · New copy')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <button
                  className="sf-ferry-row"
                  disabled={busy}
                  aria-label={ui('Create linked workshop')}
                  onClick={() =>
                    run(async () => projectUrl(await api<Project>('projects', { example: 'workshop' })))
                  }
                >
                  <Calculator />
                  <span>
                    <strong>Hotaru · Linked workshop</strong>
                    <small>{ui('Combat, crafting, palette and budgets · New copy')}</small>
                  </span>
                  <ChevronRight className="push" />
                </button>
                <h3>{ui('Demo projects · temporary')}</h3>
                <div className="sf-line">
                  <button
                    className="sf-btn"
                    disabled={busy}
                    onClick={() => run(async () => demoUrl('last-lantern'))}
                  >
                    <Flame />
                    Last Lantern
                  </button>
                  <button
                    className="sf-btn"
                    disabled={busy}
                    onClick={() => run(async () => demoUrl('space-hoops'))}
                  >
                    <Orbit />
                    Space Hoops
                  </button>
                </div>
              </>
            )}
          </div>
          {!removed && <small>{ui('Imports create separate copies in Studio storage.')} · .studio.json / .studio.zip</small>}
        </>
      )}
    </Dialog>
  );
}

export function Overview({
  openPlanning,
  local: w,
  close,
  openProjects,
}: {
  local: Workspace;
  close: () => void;
  openProjects: () => void;
  openPlanning: (mode: 'world' | 'intelligence') => void;
}) {
  const {ui, language} = useLanguage();
  const p = w.plan;
  const [history, setHistory]=useState(false);
  if(!isGuest && history) return <VersionHistory w={w} close={close} back={()=>setHistory(false)}/>;
  const rows = [
    ['name', ui('Game name'), 0],
    ['pitch', ui('One-line pitch'), 2],
    ['audience', ui('Target audience'), 2],
    ['core', ui('Core loop'), 2],
    ['question', ui('What should the first playtest verify?'), 2],
    ['platform', ui('Platform'), 0],
    ['budget', ui('Schedule and budget'), 0],
    ['scope', ui('Out of scope'), 2],
  ] as const;
  return (
    <Dialog title={ui('Project overview')} close={close} wide>
      <div className="sf-line sf-project-tools" role="group" aria-label={language === 'zh-Hant' ? '企劃工具' : 'Project tools'}>
        {!isGuest && (
          <>
            <button className="sf-btn" onClick={openProjects}>
              <FolderOpen />
              {ui('My projects')}
            </button>
            <button
              className="sf-btn"
              onClick={() => {
                close();
                w.engine.connect();
              }}
            >
              <Link2 />
              {w.engine.name ?? ui('Connections')}
            </button>
          </>
        )}
        <button
          className="sf-btn"
          onClick={() => {
            close();
            w.openReview();
          }}
        >
          <Columns2 />
          {ui('Visual Review')}
        </button>
        <button className="sf-btn" onClick={() => openPlanning('world')}>
          {ui('World Editor')}
        </button>
        <button className="sf-btn" onClick={() => openPlanning('intelligence')}>
          {ui('Project Intelligence')}
        </button>
      </div>
      <div className="sf-line sf-project-tools" role="group" aria-label={language === 'zh-Hant' ? '檔案及版本' : 'Files and history'}>
        <MarkdownFiles w={w} />
        {!isGuest && <button className="sf-btn" onClick={()=>setHistory(true)}><History/>{ui('Version history')}</button>}
        {!isGuest && <button className="sf-btn" onClick={()=>{ close(); w.showArchive(true); }}>
          <Archive/>{language === 'zh-Hant' ? '專案封存檔' : 'Project archive'}
        </button>}
        <button
          className="sf-btn"
          title={language === 'zh-Hant' ? '只匯出目前設計與媒體' : 'Export current design and media only'}
          onClick={() => void w.editor.exportDraft().catch((e) => w.notify(message(e)))}
        >
          <Download />
          {ui('Export backup')}
        </button>
      </div>
      {!isGuest && <ProjectLocation id={w.id} />}
      <div className="sf-fields">
        <label className="sf-field">
          {ui('Progression checks')}
          <select
            aria-label={ui('Progression checks')}
            value={p.checks?.progression ?? 'auto'}
            onChange={(e) =>
              w.edit((t) => ({
                ...t,
                checks: {
                  rooms: t.checks?.rooms ?? 'auto',
                  progression: e.target.value as NonNullable<typeof p.checks>['progression'],
                },
              }))
            }
          >
            <option value="auto">{ui('Detect from project')}</option>
            <option value="story">{ui('Goal and ending')}</option>
            <option value="open">{ui('Open-ended routes')}</option>
            <option value="none">{ui('No progression checks')}</option>
          </select>
        </label>
        <label className="sf-field">
          {ui('Room checks')}
          <select
            aria-label={ui('Room checks')}
            value={p.checks?.rooms ?? 'auto'}
            onChange={(e) =>
              w.edit((t) => ({
                ...t,
                checks: {
                  progression: t.checks?.progression ?? 'auto',
                  rooms: e.target.value as NonNullable<typeof p.checks>['rooms'],
                },
              }))
            }
          >
            <option value="auto">{ui('Detect from project')}</option>
            <option value="on">{ui('On')}</option>
            <option value="off">{ui('Off')}</option>
          </select>
        </label>
      </div>
      <div className="sf-fields">
        {rows.map(([k, label, n]) => (
          <Field
            key={k}
            label={label}
            value={p[k]}
            rows={n}
            update={(value) => w.change({ ...p, [k]: value }, k)}
          />
        ))}
      </div>
      <div className="sf-line">
        <button
          className="ic"
          aria-label={ui('Undo')}
          onClick={() => w.editor.step(true)}
          disabled={!w.editor.canUndo}
        >
          <Undo2 />
        </button>
        <button
          className="ic"
          aria-label={ui('Redo')}
          onClick={() => w.editor.step(false)}
          disabled={!w.editor.canRedo}
        >
          <Redo2 />
        </button>
        <small>{w.editor.error || w.notice || (w.editor.dirty ? ui('Saving…') : ui('Saved'))}</small>
        <button
          className="sf-btn"
          type="button"
          onClick={() => {
            close();
            w.deliveryPanel(true);
          }}
        >
          {ui('Engine files')}
        </button>
        <button className="sf-btn primary push" onClick={close}>
          {ui('Done')}
        </button>
      </div>
    </Dialog>
  );
}

export function SaveIssue({ local: w }: { local: Workspace }) {
  const ui = useText();
  const { editor, notice, notify } = w;
  const { error, flush } = editor;
  if (editor.review) return <ConflictReview editor={editor} />;
  if (editor.undoWarning)
    return (
      <div className="workbench">
        <div className="sf-error sf-line" role="alert">
          {ui('A teammate changed this item. Undo was skipped to preserve their work.')}
          <button onClick={editor.clearWarning}>{ui('Close')}</button>
        </div>
      </div>
    );
  if (!notice && !error) return <MarkdownFiles w={w} alert />;
  return (
    <div className="workbench">
      <div className="sf-error sf-line" role="alert">
        {error || notice}
        {error ? (
          <>
            <button
              onClick={() =>
                flush()
                  .then(() => notify(''))
                  .catch(() => {})
              }
            >
              {ui('Retry save')}
            </button>
            <button onClick={() => editor.exportDraft().catch((e) => notify(message(e)))}>
              {ui('Export draft')}
            </button>
            <button
              onClick={() => {
                if (confirm(ui('Discard unsaved changes and reopen the saved version?'))) location.reload();
              }}
            >
              {ui('Reopen')}
            </button>
          </>
        ) : (
          <button onClick={() => notify('')}>{ui('Close')}</button>
        )}
      </div>
    </div>
  );
}

export function LocalReview({
  local: w,
  character,
  openHud,
  back,
  jump,
  attach,
}: {
  local: Workspace;
  character: (blob: string) => void;
  openHud: (screen?: string) => void;
  back: () => void;
  jump: (type: 'section' | 'scene', id: string) => void;
  attach: () => void;
}) {
  const ui = useText();
  return (
    <div className="workbench review-workspace" inert={w.chatPanel}>
      <div className="sf-line rv-nav">
        <button className="sf-btn" aria-label={ui('Back to workspace')} onClick={back}>
          <ArrowLeft />
          {ui('Back')}
        </button>
        <Columns2 />
        <b>{ui('Visual Review')}</b>
        <span>/</span>
        <span className="truncate">{w.plan.name}</span>
        <div className="sf-line push">
          <button
            className="ic"
            aria-label={ui('Undo')}
            title={ui('Undo')}
            disabled={!w.editor.canUndo}
            onClick={() => w.editor.step(true)}
          >
            <Undo2 />
          </button>
          <button
            className="ic"
            aria-label={ui('Redo')}
            title={ui('Redo')}
            disabled={!w.editor.canRedo}
            onClick={() => w.editor.step(false)}
          >
            <Redo2 />
          </button>
        </div>
      </div>
      <ReviewPage
        {...w}
        character={character}
        external={w.project.connection?.external}
        setReviewId={w.selectReview}
        create={w.createReview}
        captureControls={(r) => (
          <>
            {!w.usesHudEditor &&
              !r.hudScreen &&
              r.sections.length === 1 &&
              !r.scenes.length &&
              w.interfaces.some((s) => s.id === r.sections[0] && s.layout) && (
                <button className="sf-btn" onClick={() => openHud(r.sections[0])}>
                  {ui('Edit layout')}
                </button>
              )}
            {r.hudScreen && w.usesHudEditor && (
              <button
                className="sf-btn"
                onClick={() => {
                  w.setHudScreen(r.hudScreen!);
                  openHud();
                }}
              >
                {ui('Edit UI')}
              </button>
            )}
            {w.engine.controls(r)}
          </>
        )}
        details={(version) => <Evidence project={w.project} version={version} />}
        jump={jump}
        attach={(item) => {
          w.attach(item);
          attach();
        }}
      />
    </div>
  );
}
