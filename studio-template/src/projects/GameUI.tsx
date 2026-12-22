import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  Check,
  Download,
  Ellipsis,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Gamepad2,
  LayoutGrid,
  Layers,
  Maximize2,
  Minimize2,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scan,
  Square,
  Type,
  Undo2,
} from 'lucide-react';
import { layoutLimit, filled, hudDesign, hudWidths } from '../../projects/hud.mjs';
import { ResizeHandle, usePanelWidth } from '../components/ResizeHandle';
import { useText } from '../language';
import {
  download,
  message,
  projectPath,
  request,
  uid,
  type GameLayout,
  type HudScreen,
  type Project,
} from './api';
import { referenceOf } from '../../projects/hud-screens.mjs';
import { HudReference } from './HudReference';
import { HudCatalogs, NewLayer } from './HudCatalogs';
import { HudInspector } from './HudInspector';
import { HudStage, type Metrics } from './HudStage';
import {
  moveLayer,
  patchLayer,
  screenInfo,
  screens,
  widgetNames,
  type Widget,
  type Caption,
} from './hud-layout';
import { Dialog } from './ui';
import type { Workspace } from './workspace';
import './game-ui.css';

type Props = { local: Workspace; darkMode: boolean; demo: () => void };
type Problem = { screen: HudScreen; width: number; kind: string };
const layoutFile = (design: GameLayout) =>
  download('ui.json', new Blob([JSON.stringify(design, null, 2) + '\n'], { type: 'application/json' }));

export default function GameUI({ local: w, demo, darkMode }: Props) {
  const ui = useText();
  const [container, space] = usePanelWidth();
  const [rail, setRail] = useState(206);
  const [right, setRight] = useState(284);
  const [collapsed, collapse] = useState(false);
  const [tab, showTab] = useState<'screens' | 'layers'>('screens');
  const chosen = w.hudLayer,
    select = w.setHudLayer;
  const [width, setWidth] = useState(
    () => w.plan.reviews.find((r) => r.hudScreen === w.hudScreen)?.hudWidth ?? 1280,
  );
  const [guides, guide] = useState(false);
  const [picking, pick] = useState(true);
  const [focus, expand] = useState(false);
  const [play, test] = useState(false);
  const original = w.inGame,
    showOriginal = w.showInGame;
  const [measured, measure] = useState<Metrics>();
  const [more, menu] = useState(false);
  const [busy, wait] = useState<'apply' | 'compare' | 'png' | 'live'>();
  const [modal, manage] = useState<'catalogs' | 'new'>();
  const [wipe, split] = useState(false);
  const [problem, fail] = useState('');
  const [issue, block] = useState<Problem>();
  const upload = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const inspector = useRef<HTMLElement>(null);
  const view = w.hudScreen;
  const saved = w.plan.hud;
  const conn = w.project.connection;
  const source = conn?.hud;
  const active = saved?.applied ?? source;
  const draft = saved?.draft ?? active;
  const layout = original ? active : draft;
  const stageOnly = focus || play;
  const small = space < 1110;
  const sideOpen = !stageOnly && !collapsed && !small;
  const editable = !original && !play && !busy;
  const screenName = (name: HudScreen) => ui(screenInfo[name].name);
  const review = w.plan.reviews.find((r) => r.hudScreen === view);
  const reference = referenceOf(review);
  const revealing = !!reference && wipe && !play;
  const stop = () => test(false);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!focus && !play) return;
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || (e.target as HTMLElement)?.closest('dialog')) return;
      if (play) test(false);
      else expand(false);
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [focus, play]);
  useEffect(() => {
    inspector.current?.scrollTo(0, 0);
  }, [chosen, view]);
  if (!source || !conn?.connected || !conn.build || !active || !draft || !layout) {
    return (
      <div ref={container} className="workbench gu-empty">
        <Gamepad2 />
        <h2>{ui('Game UI')}</h2>
        <p>{ui('Reconnect Hotaru Crossing or open its UI edition to preview this layout.')}</p>
        <div className="sf-line">
          {draft && (
            <button className="sf-btn" onClick={() => layoutFile(draft)}>
              {ui('Download ui.json')}
            </button>
          )}
          {conn?.external && (
            <button className="sf-btn primary" onClick={w.engine.connect}>
              {ui('Project connections')}
            </button>
          )}
          <button className="sf-btn" onClick={demo}>
            {ui('Open demo screens')}
          </button>
        </div>
      </div>
    );
  }
  const build = conn.build;
  const changed = JSON.stringify(active) !== JSON.stringify(draft);
  const layerIds: string[] = [
    ...screenInfo[view].layers,
    ...layout.labels.filter((l) => l.screen === view).map((l) => l.id),
  ];
  const selected = layerIds.includes(chosen) ? chosen : layerIds[0];
  const name = (id: string) =>
    Object.hasOwn(widgetNames, id)
      ? ui(widgetNames[id as Widget])
      : layout.labels.find((l) => l.id === id)?.name ||
        layout.labels.find((l) => l.id === id)?.text ||
        ui('Text label');
  const current = measured?.screen === view && measured.width === width ? measured : undefined;
  const conflict = current?.issues[0];
  const blank = !filled(draft);
  const lock = !current || !!busy || !!conflict || blank;
  const change = (next: GameLayout, batch = '') => {
    if (!editable) return;
    fail('');
    block(undefined);
    w.edit((p) => ({ ...p, hud: { ...p.hud, draft: next } }), batch ? 'hud:' + batch : '');
  };
  function switchTo(next: HudScreen) {
    w.attach(undefined);
    split(false);
    w.setHudScreen(next);
    select('');
    fail('');
    block(undefined);
  }
  function addLabel(values: Partial<Caption> = {}) {
    if (!draft || draft.labels.length >= 24) return;
    const next: Caption = {
      id: uid(),
      screen: view,
      text: ui('New label'),
      scale: 100,
      x: 50,
      y: view === 'pause' || view === 'ending' ? 7 : 40,
      style: 'plate',
      ...values,
    };
    while (draft.labels.some((l) => l.screen === view && l.x === next.x && l.y === next.y)) {
      next.y = (next.y + 13) % 100;
    }
    change({ ...draft, labels: [...draft.labels, next] });
    manage(undefined);
    split(false);
    select(next.id);
    pick(true);
    if (focus) expand(false);
    showTab('layers');
  }
  function load(next: GameLayout) {
    menu(false);
    showOriginal(false);
    select('');
    block(undefined);
    fail('');
    w.edit((p) => ({ ...p, hud: { ...p.hud, draft: next } }));
  }
  async function importFile(file?: File) {
    if (!file) return;
    const snapshot = w.editor.latest.current.plan;
    try {
      if (file.size > layoutLimit) throw Error();
      const incoming = hudDesign.parse(JSON.parse(await file.text()));
      if (!conn?.hudIcons && incoming.labels.some((l) => l.hidden || l.icon)) throw Error();
      if (w.editor.latest.current.plan !== snapshot) throw Error();
      load(incoming);
    } catch {
      menu(false);
      fail(ui('This layout file is invalid. Your draft was kept.'));
    }
  }
  async function render(kind: 'apply' | 'compare' | 'png' | 'live') {
    if (abort.current || (!editable && kind !== 'live') || !current) return;
    const control = new AbortController();
    abort.current = control;
    menu(false);
    wait(kind);
    fail('');
    block(undefined);
    try {
      const snapshot = await w.editor.flush();
      if (snapshot.plan !== w.plan) throw Error(ui('Reopen the saved project before applying changes.'));
      const response = await request(
        projectPath(w.id) + '/hud/' + kind,
        {
          revision: snapshot.revision,
          screen: view,
          width,
          build,
          against: reference && kind !== 'png' ? 'reference' : undefined,
        },
        control.signal,
      );
      if (kind === 'png') {
        const png = await response.blob();
        control.signal.throwIfAborted();
        download('hotaru-' + view + '.png', png);
      } else {
        const result = (await response.json()) as { project: Project; review: string };
        control.signal.throwIfAborted();
        if (snapshot !== w.editor.latest.current)
          throw Error(ui('Reopen the saved project before applying changes.'));
        w.editor.replace(result.project);
        w.attach(undefined);
        w.showChat(false);
        w.openReview(result.review);
      }
    } catch (e) {
      const error = message(e);
      const match = /^HUD:([a-z]+):(\d+):(overflow|overlap|missing)$/.exec(error);
      if (match && screens.includes(match[1] as HudScreen))
        block({ screen: match[1] as HudScreen, width: Number(match[2]), kind: match[3] });
      else fail(control.signal.aborted ? ui('Check the current project before retrying.') : error);
    } finally {
      abort.current = null;
      wait(undefined);
    }
  }
  const newLayer = (
    <button
      className="gu-add-row"
      disabled={!editable || draft.labels.length >= 24}
      onClick={() => manage('new')}
    >
      <Plus />
      {ui('New layer')}
    </button>
  );
  const catalogs = (
    <HudCatalogs
      w={w}
      draft={draft}
      choose={(s) => {
        switchTo(s);
        manage(undefined);
      }}
    />
  );
  const list = (
    <aside className="gu-rail" style={{ width: rail }} aria-label={ui('UI screens')}>
      <div className="gu-rail-head">
        <div className="gu-segments">
          <button aria-pressed={tab === 'screens'} onClick={() => showTab('screens')}>
            <LayoutGrid />
            {ui('Screens')}
          </button>
          <button aria-pressed={tab === 'layers'} onClick={() => showTab('layers')}>
            <Layers />
            {ui('Layers')}
          </button>
        </div>
        <button
          className="ic"
          title={ui('Hide screen list')}
          aria-label={ui('Hide screen list')}
          onClick={() => collapse(true)}
        >
          <PanelLeftClose />
        </button>
      </div>
      <div className="gu-scroll">
        {tab === 'screens' ? (
          catalogs
        ) : (
          <>
            {newLayer}
            <h4>{screenName(view)}</h4>
            {layerIds.map((id) => {
              const custom = layout.labels.find((l) => l.id === id);
              const canHide = id === 'hint' || id === 'objective' || (custom && conn.hudIcons);
              const hidden = id === 'hint' || id === 'objective' ? layout.widgets[id].hidden : custom?.hidden;
              const Icon = Object.hasOwn(widgetNames, id) ? Layers : Type;
              return (
                <div className="gu-row-wrap" key={id}>
                  <button
                    className="gu-row"
                    aria-pressed={selected === id}
                    data-hud-layer={id}
                    onClick={() => {
                      split(false);
                      select(id);
                      pick(true);
                    }}
                  >
                    <Icon />
                    <span>{name(id)}</span>
                  </button>
                  {canHide && (
                    <button
                      type="button"
                      className="ic"
                      aria-pressed={!hidden}
                      disabled={!editable}
                      aria-label={ui('Show layer') + ' · ' + name(id)}
                      onClick={() => change(patchLayer(layout, id, view, { hidden: !hidden }))}
                    >
                      {hidden ? <EyeOff /> : <Eye />}
                    </button>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
      <button className="gu-demo" onClick={demo}>
        <ExternalLink />
        {ui('Open demo screens')}
      </button>
    </aside>
  );

  return (
    <div ref={container} className="gu-root workbench" data-compact={small}>
      <div className="gu-layout" inert={!!busy}>
        {sideOpen && (
          <>
            {list}
            <ResizeHandle
              side="right"
              width={rail}
              minWidth={188}
              maxWidth={280}
              darkMode={darkMode}
              onResize={setRail}
              ariaLabel={ui('Resize screens sidebar')}
            />
          </>
        )}
        <div className="gu-middle">
          <div className="gu-head">
            <div className="gu-title">
              {!sideOpen && !small && !stageOnly && (
                <button
                  className="ic"
                  aria-label={ui('Show screen list')}
                  title={ui('Show screen list')}
                  onClick={() => collapse(false)}
                >
                  <PanelLeftOpen />
                </button>
              )}
              {!play && small && !stageOnly && (
                <button
                  className="ic"
                  title={ui('Manage screens')}
                  aria-label={ui('Manage screens')}
                  onClick={() => manage('catalogs')}
                >
                  <PanelLeftOpen />
                </button>
              )}
              {!play && (
                <select
                  className="gu-screen"
                  aria-label={ui('Choose screen')}
                  value={view}
                  onChange={(e) => switchTo(e.target.value as HudScreen)}
                >
                  {screens.map((s) => (
                    <option key={s} value={s}>
                      {screenName(s)}
                    </option>
                  ))}
                </select>
              )}
              {play && (
                <>
                  <Gamepad2 />
                  <b>{ui('UI preview')}</b>
                </>
              )}
            </div>
            {!play && (
              <>
                <div className="gu-segments">
                  {reference && (
                    <button
                      aria-label={ui('Reveal reference')}
                      title={ui('Reveal reference')}
                      aria-pressed={revealing}
                      onClick={() => split(!wipe)}
                    >
                      <ArrowLeftRight />
                    </button>
                  )}
                  <button aria-pressed={!original} onClick={() => showOriginal(false)}>
                    {ui('Draft')}
                  </button>
                  <button
                    aria-pressed={original}
                    title={ui('Show applied layout')}
                    onClick={() => showOriginal(true)}
                  >
                    {ui('In game')}
                  </button>
                </div>
                <select
                  aria-label={ui('Preview resolution')}
                  className="gu-resolution"
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                >
                  {hudWidths.map((w) => (
                    <option key={w} value={w}>
                      {w} × {(w * 9) / 16}
                    </option>
                  ))}
                </select>
              </>
            )}
            <div className="gu-quick">
              {!play && (
                <>
                  <button
                    className="ic"
                    title={ui('Undo')}
                    aria-label={ui('Undo')}
                    disabled={!editable || !w.editor.canUndo}
                    onClick={() => w.editor.step(true)}
                  >
                    <Undo2 />
                  </button>
                  <button
                    className="ic"
                    title={ui('Redo')}
                    aria-label={ui('Redo')}
                    disabled={!editable || !w.editor.canRedo}
                    onClick={() => w.editor.step(false)}
                  >
                    <Redo2 />
                  </button>
                </>
              )}
              {!play && (
                <button
                  className="ic"
                  title={focus ? ui('Exit focus') : ui('Focus view')}
                  aria-pressed={focus}
                  aria-label={focus ? ui('Exit focus') : ui('Focus view')}
                  onClick={() => expand(!focus)}
                >
                  {focus ? <Minimize2 /> : <Maximize2 />}
                </button>
              )}
            </div>
          </div>
          <div className="gu-centre">
            <div className="gu-mat">
              <HudStage
                project={w.id}
                build={build}
                layout={layout}
                screen={view}
                selected={selected}
                play={play}
                guides={guides}
                width={width}
                editable={picking && !original && !play && !revealing}
                reference={revealing ? reference.blob : undefined}
                name={name}
                select={select}
                stop={stop}
                report={measure}
                move={(id, x, y) => change(moveLayer(layout, id, view, x, y))}
              />
            </div>
            <div className="gu-tools" role="toolbar" aria-label={ui('UI actions')}>
              {!play && (
                <>
                  <button
                    disabled={original}
                    aria-pressed={!original && picking && !revealing}
                    onClick={() => {
                      pick(revealing || !picking);
                      split(false);
                    }}
                    title={ui('Drag a layer or use arrow keys')}
                  >
                    <MousePointer2 />
                    {original ? ui('View only') : ui('Pick')}
                  </button>
                  <button onClick={() => addLabel()} disabled={!editable || draft.labels.length >= 24}>
                    <Type />
                    {ui('Add text')}
                  </button>
                  {reference && (
                    <button
                      disabled={!current || (!original && blank)}
                      onClick={() => void render(original ? 'live' : 'compare')}
                    >
                      <ArrowLeftRight />
                      {ui('Compare & mark')}
                    </button>
                  )}
                  <button aria-pressed={guides} onClick={() => guide(!guides)}>
                    <Scan />
                    {ui('Guides')}
                  </button>
                  <i />
                </>
              )}
              <button className="gu-test" disabled={!play && !current} onClick={() => test(!play)}>
                {play ? <Square /> : <Play />}
                {play ? ui('Stop test') : ui('Test here')}
              </button>
            </div>
          </div>
          <footer className="gu-status">
            {play ? (
              <span>{ui('Click the game to use its controls.')}</span>
            ) : problem ? (
              <span role="alert">
                <AlertTriangle />
                {problem}
              </span>
            ) : issue ? (
              <button
                type="button"
                onClick={() => {
                  switchTo(issue.screen);
                  setWidth(issue.width);
                }}
              >
                <AlertTriangle />
                {screenName(issue.screen)} · {issue.width} ·{' '}
                {issue.kind === 'overlap' ? ui('Panels overlap') : ui('Outside the screen')} ·{' '}
                {ui('Open affected screen')}
              </button>
            ) : conflict ? (
              <span role="alert">
                <AlertTriangle />
                {conflict.kind === 'overlap' ? ui('Panels overlap') : ui('Outside the screen')} ·{' '}
                {conflict.ids.map(name).join(' / ')}
              </span>
            ) : blank ? (
              <span role="alert">
                <AlertTriangle />
                {ui('Text is missing')}
              </span>
            ) : (
              <span>
                {current && <Check />}
                {current ? (changed ? ui('Draft changes') : ui('Matches game')) : ui('Checking layout…')}
              </span>
            )}
            {editable && changed && current && !blank && !reference ? (
              <button
                type="button"
                title={ui('Compare the draft against the game without applying it')}
                onClick={() => void render('compare')}
              >
                <ArrowLeftRight />
                {ui('Compare draft')}
              </button>
            ) : !play && review ? (
              <button type="button" onClick={() => w.openReview(review.id)}>
                <ArrowLeftRight />
                {ui('Open UI review')}
              </button>
            ) : (
              !play &&
              current &&
              !conflict &&
              !problem &&
              !issue && <small>{ui('Move with arrows. Hold Shift for larger steps.')}</small>
            )}
          </footer>
        </div>
        {!stageOnly && (
          <>
            {!small && (
              <ResizeHandle
                side="left"
                width={right}
                minWidth={262}
                maxWidth={355}
                onResize={setRight}
                darkMode={darkMode}
                ariaLabel={ui('Resize UI direction panel')}
              />
            )}
            <div className="gu-right" style={{ width: small ? 252 : right }}>
              <div className="gu-apply">
                <button
                  className="sf-btn primary"
                  title={ui('Validate all screens and use this layout for the next playtest')}
                  disabled={!changed || lock || !editable}
                  onClick={() => void render('apply')}
                >
                  <Check />
                  {ui('Apply & compare')}
                </button>
                <button
                  className="sf-btn"
                  type="button"
                  aria-label={ui('More UI actions')}
                  title={ui('More UI actions')}
                  onClick={() => menu(true)}
                >
                  <Ellipsis />
                </button>
              </div>
              <aside ref={inspector} className="gu-inspector" aria-label={ui('Screen properties')}>
                <HudReference
                  key={view}
                  w={w}
                  review={review}
                  width={width}
                  study={(v, r) => {
                    split(false);
                    showOriginal(false);
                    w.attach({ review: r.id, left: v.id });
                    w.showChat(true);
                  }}
                />
                <div className="gu-pick-layer">
                  <Layers />
                  <select
                    value={selected}
                    aria-label={ui('Selected layer')}
                    onChange={(e) => {
                      select(e.target.value);
                      pick(true);
                    }}
                  >
                    {layerIds.map((key) => (
                      <option key={key} value={key}>
                        {name(key)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="ic"
                    aria-label={ui('Add layer')}
                    title={ui('New layer')}
                    disabled={!editable || draft.labels.length >= 24}
                    onClick={() => manage('new')}
                  >
                    <Plus />
                  </button>
                </div>
                <fieldset disabled={!editable}>
                  <HudInspector
                    design={layout}
                    local={w}
                    assets={!!conn.hudIcons}
                    defaults={source}
                    screen={view}
                    selected={selected}
                    change={change}
                    select={select}
                  />
                </fieldset>
              </aside>
            </div>
          </>
        )}
      </div>
      <input
        ref={upload}
        type="file"
        hidden
        accept=".json,application/json"
        aria-label={ui('Interface file')}
        onChange={(e) => {
          void importFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {modal === 'new' && (
        <NewLayer local={w} assets={!!conn.hudIcons} add={addLabel} close={() => manage(undefined)} />
      )}
      {modal === 'catalogs' && (
        <Dialog title={ui('Manage screens')} close={() => manage(undefined)}>
          <div className="gu-compact-list">{catalogs}</div>
        </Dialog>
      )}
      {more && (
        <Dialog title={ui('Game UI options')} close={() => menu(false)}>
          <div className="gu-options sf-stack">
            <button
              className="sf-btn"
              onClick={() => {
                menu(false);
                w.startTask({
                  title: screenName(view) + ' · ' + name(selected),
                  note: '',
                  target: { kind: 'hud', screen: view, layer: selected },
                });
              }}
            >
              <Plus />
              {ui('Create task')}
            </button>
            {review && (
              <button className="sf-btn" onClick={() => w.openReview(review.id)}>
                <ArrowLeftRight />
                {ui('Open UI review')}
              </button>
            )}
            <button
              className="sf-btn"
              disabled={original || !current || blank}
              onClick={() => void render('png')}
            >
              <Camera />
              {ui('Export screen PNG')}
            </button>
            <button
              className="sf-btn"
              onClick={() => {
                layoutFile(layout);
                menu(false);
              }}
            >
              <Download />
              {ui('Download ui.json')}
            </button>
            <button className="sf-btn" onClick={() => upload.current?.click()}>
              <FileUp />
              {ui('Import ui.json')}
            </button>
            <hr />
            <button className="sf-btn" disabled={!changed} onClick={() => load(active)}>
              <Undo2 />
              {ui('Discard draft')}
            </button>
            <button
              className="sf-btn"
              disabled={!saved?.previous}
              onClick={() => saved?.previous && load(saved.previous)}
            >
              <RotateCcw />
              {ui('Load previous as draft')}
            </button>
            <button className="sf-btn" onClick={() => load(source)}>
              <RotateCcw />
              {ui('Use game defaults')}
            </button>
            {!sideOpen && (
              <button className="sf-btn" onClick={demo}>
                <ExternalLink />
                {ui('Open demo screens')}
              </button>
            )}
          </div>
        </Dialog>
      )}
      {busy && (
        <Dialog title={ui('Game UI')} close={() => abort.current?.abort()}>
          <div className="sf-line">
            <span role="status">
              {busy === 'apply' ? ui('Checking all screens…') : ui('Capturing screen…')}
            </span>
            <button className="sf-btn push" onClick={() => abort.current?.abort()}>
              {ui('Cancel')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
