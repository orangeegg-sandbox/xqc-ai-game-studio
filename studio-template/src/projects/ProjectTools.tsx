import { useLanguage, useText } from '../language';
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
  Download,
  Link2,
  Redo2,
  Undo2,
  Flame,
  Orbit,
} from 'lucide-react';
import { api, message, projectPath, type Project, type Recent } from './api';
import { Dialog, Field } from './ui';
import { NewProjectForm, ProjectLocation, RevealProject } from './ProjectLocation';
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
  const [busy, wait] = useState(false);
  const [error, fail] = useState(startupError || '');
  const input = useRef<HTMLInputElement>(null);
  const refresh = () =>
    api<Recent[]>('projects')
      .then(list)
      .catch((e) => fail(message(e)));
  useEffect(() => {
    void refresh();
  }, []);
  async function run(load: () => Promise<string>) {
    if (busy || local?.agentBusy) return;
    wait(true);
    fail('');
    try {
      await local?.editor.flush();
      location.assign(await load());
    } catch (e) {
      fail(e instanceof SyntaxError ? ui('Select a JSON backup exported by Studio.') : message(e));
      wait(false);
    }
  }
  const projectUrl = (p: Pick<Project, 'id'>, view = 'canvas') => '/?project=' + p.id + '&view=' + view;
  const filtered = recent.filter((p) =>
    (p.name + ' ' + (p.path ?? '')).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const cancelCreation = () => {
    create(false);
    fail('');
  };
  return (
    <Dialog
      title={creating ? ui('New project') : ui('Projects')}
      close={() => {
        if (!busy) creating ? cancelCreation() : close();
      }}
    >
      {creating ? (
        <NewProjectForm
          busy={busy}
          submit={(name, location) =>
            void run(async () => projectUrl(await api<Project>('projects', { name, location })))
          }
          cancel={cancelCreation}
        />
      ) : (
        <>
          <div className="sf-line sf-picker-head">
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
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f)
                  void run(async () => {
                    if (f.size > 96 * 1024 * 1024) throw Error(ui('This backup exceeds 96 MB.'));
                    return projectUrl(await api<Project>('import', JSON.parse(await f.text())));
                  });
              }}
            />
            <button className="sf-btn" disabled={busy} onClick={() => input.current?.click()}>
              <FileUp />
              {ui('Import backup')}
            </button>
            <button
              className="sf-btn primary"
              disabled={busy}
              onClick={() => {
                fail('');
                create(true);
              }}
            >
              <Plus />
              {ui('New project')}
            </button>
          </div>
          <div className="sf-picker-list">
            <h3>{ui('Local projects')}</h3>
            {filtered.map((p) => (
              <div className="sp-project" key={p.id}>
                <button
                  title={p.path ?? p.id}
                  aria-current={local?.id === p.id ? 'true' : undefined}
                  disabled={busy || (p.issue && !p.recoverable)}
                  onClick={() => {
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
                  {local?.id === p.id ? (
                    <Check className="push good" />
                  ) : (
                    <small className="push">
                      {p.updated ? new Date(p.updated).toLocaleString(language, { hour12: false }) : ''}
                    </small>
                  )}
                </button>
                {!p.issue && <RevealProject compact id={p.id} fail={fail} />}
              </div>
            ))}
            {!filtered.length && (
              <p>
                {query
                  ? ui('No matching local projects.')
                  : ui('No local projects yet. Try an example below.')}
              </p>
            )}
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
          </div>
          <small>{ui('Imports create separate copies in Studio storage.')}</small>
        </>
      )}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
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
  const ui = useText();
  const p = w.plan;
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
      <div className="sf-line sf-project-tools">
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
          {w.engine.enabled ? 'Three.js' : ui('Connections')}
        </button>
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
        <button
          className="sf-btn push"
          onClick={() => void w.editor.exportDraft().catch((e) => w.notify(message(e)))}
        >
          <Download />
          {ui('Export backup')}
        </button>
      </div>
      <div className="sf-line">
        <button className="sf-btn" onClick={() => openPlanning('world')}>
          {ui('World Editor')}
        </button>
        <button className="sf-btn" onClick={() => openPlanning('intelligence')}>
          {ui('Project Intelligence')}
        </button>
      </div>
      <ProjectLocation id={w.id} />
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
  if (!notice && !error) return null;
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
  openHud: () => void;
  back: () => void;
  jump: (type: 'section' | 'scene', id: string) => void;
  attach: () => void;
}) {
  const ui = useText();
  return (
    <div className="workbench review-workspace">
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
