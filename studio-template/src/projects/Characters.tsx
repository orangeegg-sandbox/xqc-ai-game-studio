import { useText } from '../language';
import { normaliseImage, type ImageRequest } from './ImageProvider';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Box,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  Grid2X2,
  ImagePlus,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import { api, download, isGuest, message, projectPath, request, uid, type Project } from './api';
import { useImage, Dialog, Picture } from './ui';
import {
  CharacterDraft,
  concept,
  defaults,
  names,
  type Character,
  type Slot,
  type Tools,
  type Version,
} from './CharacterDraft';
import type { Workspace } from './workspace';
import './characters.css';

type Props = { local: Workspace; reference?: string; clearReference: () => void };
type Operation = 'create' | 'remix' | 'tools' | 'preview' | 'pack' | 'reset';
type Work = { edited: boolean; pending: boolean; version?: string };
type Saved = { project: Project; character: string; version: string };

export function Frame({ src, index, slot }: { src?: string; index: number; slot: Slot }) {
  const rows = slot === 'traveler' ? 16 : 1;
  return (
    <span
      className="sc-frame"
      style={{
        backgroundImage: src ? 'url(' + src + ')' : 'none',
        backgroundSize: '800% ' + rows * 100 + '%',
        backgroundPosition:
          ((index % 8) / 7) * 100 +
          '% ' +
          (rows === 1 ? 0 : (Math.floor(index / 8) / (rows - 1)) * 100) +
          '%',
      }}
    />
  );
}
function Portrait({ id, item }: { id: string; item: Character }) {
  const src = useImage(id, item.versions.at(-1)!.atlas);
  return (
    <div className="sc-avatar">
      <Frame src={src} slot={item.slot} index={item.slot === 'traveler' ? 8 : 0} />
    </div>
  );
}
function Concept({
  id,
  slot,
  source,
  art,
  layout,
}: {
  id: string;
  slot: Slot;
  source?: string;
  art: string;
  layout: Version['layout'];
}) {
  const ui = useText();
  const [sheet, toggle] = useState(false);
  const focus = !sheet && source === concept && layout === 'hotaru';
  return (
    <div className="sc-figure">
      <div className="sc-figure-top">
        <span>{sheet || !source ? ui('Source art') : ui('Concept art')}</span>
        {source && (
          <button className="sc-text" type="button" onClick={() => toggle(!sheet)}>
            <ArrowLeftRight />
            {sheet ? ui('View concept') : ui('View artwork')}
          </button>
        )}
      </div>
      <div className={'sc-concept ' + (focus ? 'closeup ' + slot : '')} data-view="concept">
        {focus ? (
          <div>
            <Picture id={id} blob={source} alt={ui('Character in concept')} />
          </div>
        ) : (
          <Picture
            id={id}
            blob={sheet || !source ? art : source}
            alt={sheet ? ui('Source poses') : ui('Character reference')}
          />
        )}
      </div>
    </div>
  );
}
function Animation({ id, item, v, source }: { id: string; item: Character; v: Version; source?: string }) {
  const ui = useText();
  const atlas = useImage(id, v.atlas);
  const [moving, move] = useState(item.slot === 'traveler');
  const [lantern, light] = useState(false);
  const [dir, face] = useState(0);
  const [playing, play] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [cell, setCell] = useState(0);
  const traveler = item.slot === 'traveler';
  const offset = traveler ? 8 * (dir + (moving ? 4 : 0) + (lantern ? 8 : 0)) : 0;
  const index = offset + cell;
  useEffect(() => {
    if (!playing || !atlas) return;
    const t = window.setTimeout(() => setCell((i) => (i + 1) % 8), v.times[index]);
    return () => window.clearTimeout(t);
  }, [playing, atlas, index, v.times]);
  function inspect(index: number) {
    play(false);
    setCell((index + 8) % 8);
  }
  return (
    <>
      <div className="sc-pair">
        <Concept id={id} slot={item.slot} source={source} layout={v.layout} art={v.art} />
        <div className="sc-figure">
          <div className="sc-figure-top">
            <span>{ui('Animation preview')}</span>
            <span>
              64 × 64 · {v.layers.length} {v.layers.length === 1 ? ui('layer') : ui('layers')}
            </span>
          </div>
          <div className="sc-stage sc-checks" aria-label={ui('Character animation')} data-current={index}>
            {atlas ? (
              <Frame src={atlas} index={index} slot={item.slot} />
            ) : (
              <small>{atlas === '' ? ui('Cannot load sprite sheet') : ui('Loading…')}</small>
            )}
          </div>
        </div>
      </div>
      <div className="sc-anim">
        <div className="sf-line spread sc-toolbar">
          <div className="sf-line">
            <button className="ic" aria-label={ui('Previous frame')} onClick={() => inspect(cell - 1)}>
              <ChevronLeft />
            </button>
            <button
              className="sf-btn primary"
              onClick={() => play(!playing)}
              aria-label={playing ? ui('Pause animation') : ui('Play animation')}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button className="ic" aria-label={ui('Next frame')} onClick={() => inspect(cell + 1)}>
              <ChevronRight />
            </button>
            <span className="sc-counter">
              {cell + 1} / 8 · {v.times[index]} ms
            </span>
          </div>
          {traveler && (
            <div className="sf-line sc-poses">
              <div className="sc-tabs">
                <button
                  aria-pressed={!moving}
                  onClick={() => {
                    move(false);
                    setCell(0);
                  }}
                >
                  {ui('Idle')}
                </button>
                <button
                  aria-pressed={moving}
                  onClick={() => {
                    move(true);
                    setCell(0);
                  }}
                >
                  {ui('Walk')}
                </button>
              </div>
              <button className="sf-btn" aria-pressed={lantern} onClick={() => light(!lantern)}>
                {ui('Lantern')}
              </button>
              <select aria-label={ui('Direction')} value={dir} onChange={(e) => face(Number(e.target.value))}>
                {[ui('Right →'), ui('Front ↓'), ui('Left ←'), ui('Back ↑')].map((label, i) => (
                  <option value={i} key={i}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="sc-strip" aria-label={ui('Animation timeline')}>
          {v.times.slice(offset, offset + 8).map((ms, i) => (
            <button
              key={i}
              type="button"
              title={'Frame ' + (i + 1) + ' · ' + ms + ' ms'}
              aria-label={ui('Frame {n}').replace('{n}', String(i + 1))}
              aria-pressed={i === cell}
              onClick={() => inspect(i)}
            >
              <Frame src={atlas} slot={item.slot} index={offset + i} />
              <span>{i + 1}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export default function Characters({ local: w, reference, clearReference }: Props) {
  const ui = useText();
  const editor = w.editor,
    p = w.plan;
  const chars = p.sprites?.characters ?? [];
  const starterArt = !!w.project.connection?.external;
  const starters = (['traveler', 'keeper'] as const).filter(
    (slot) => !chars.some((c) => c.slot === slot && c.versions.some((ver) => ver.layout === 'hotaru')),
  );
  const { character: choice, version: picked } = w.actorView;
  const [initial, template] = useState<Slot>('traveler');
  const [mode, display] = useState<Operation | undefined>(() => (reference ? 'create' : undefined));
  const [tools, toolInfo] = useState<Tools>();
  const [busy, wait] = useState('');
  const [error, fail] = useState('');
  const [notice, hint] = useState('');
  const [work, mark] = useState<Work>();
  const [refresh, update] = useState(0);
  const [frame, preview] = useState('');
  const [route, view] = useState('');
  const abort = useRef<AbortController | null>(null);
  const opened = useRef(true);
  const guard = useRef(false);
  const current = useRef(editor);
  current.current = editor;
  const actor = chars.find((c) => c.id === choice) ?? chars[0];
  const v = actor?.versions.find((s) => s.id === picked) ?? actor?.versions.at(-1);
  const index = actor?.versions.findIndex((s) => s.id === v?.id) ?? 0;
  const syncIndex = actor?.versions.findIndex((s) => s.id === work?.version) ?? -1;
  const artReviews = p.reviews.filter((r) => !r.hudScreen);
  const review = artReviews.find((r) => r.id === (route || w.reviewId)) ?? artReviews[0];
  const ready = !!(
    w.project.connection?.connected &&
    w.project.connection.external &&
    w.project.connection.actors?.traveler &&
    review
  );
  const active = actor && p.sprites?.equipped[actor.slot];
  const bundled =
    !!actor &&
    v?.layout === 'hotaru' &&
    v.origin === 'local' &&
    w.project.connection?.actors?.[actor.slot] === v.atlas &&
    !active;
  const source =
    v?.reference ??
    (v?.layout === 'hotaru' && p.reviews.some((r) => r.versions.some((q) => q.blob === concept))
      ? concept
      : undefined);
  const root = projectPath(w.id) + '/characters';
  useEffect(() => {
    opened.current = true;
    const controller = new AbortController();
    request(root, undefined, controller.signal)
      .then((r) => r.json())
      .then((t) => {
        if (opened.current) toolInfo(t);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(message(e));
      });
    return () => {
      opened.current = false;
      controller.abort();
      abort.current?.abort();
    };
  }, [root, w.plan.disabledTools?.join('/'), w.pluginsOpen]);
  useEffect(() => {
    mark(undefined);
    if (!v || isGuest) return;
    let stopped = false;
    function check() {
      api<Work>(root + '/' + v!.id + '/status')
        .then((info) => {
          if (!stopped) mark(info);
        })
        .catch((e) => {
          if (!stopped) fail(message(e));
        });
    }
    check();
    window.addEventListener('focus', check);
    return () => {
      stopped = true;
      window.removeEventListener('focus', check);
    };
  }, [root, v?.id, refresh]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => hint(''), 4800);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(
    () => () => {
      if (frame) URL.revokeObjectURL(frame);
    },
    [frame],
  );
  function dialog(next?: Operation) {
    if (guard.current) return;
    display(next);
    fail('');
    hint('');
    preview('');
    if (!next) clearReference();
  }
  function choose(c: string, key = '') {
    w.setActorView({ character: c, version: key });
    hint('');
    fail('');
  }
  async function perform<T>(label: string, run: (signal: AbortSignal) => Promise<T>) {
    if (guard.current) return;
    guard.current = true;
    wait(label);
    fail('');
    hint('');
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      return await run(ctrl.signal);
    } catch (e) {
      if (opened.current) fail(ctrl.signal.aborted ? ui('Stopped. No automatic retries.') : message(e));
    } finally {
      guard.current = false;
      abort.current = null;
      if (opened.current) wait('');
    }
  }
  async function op(action: string, data: object, signal: AbortSignal) {
    const saved = await editor.flush();
    const result = await request(root + '/' + action, { ...data, revision: saved.revision }, signal);
    if (signal.aborted) throw Error(ui('Canceled'));
    if (
      action !== 'art' &&
      (current.current.latest.current.revision !== saved.revision || current.current.dirty)
    )
      throw Error(ui('The project changed. Keep your draft and reopen the saved copy to check it.'));
    return result;
  }
  function build(data: object, sync = false) {
    void perform(
      sync ? ui('Reading the Aseprite working copy…') : ui('Generating animation in Aseprite…'),
      async (signal) => {
        const result: Saved = await (await op(sync ? 'sync' : 'generate', data, signal)).json();
        editor.replace(result.project);
        choose(result.character, result.version);
        display(undefined);
        clearReference();
        hint(
          sync
            ? ui('Changes synced to a new version. The original is still available.')
            : ui('Version saved. Select a frame to inspect it.'),
        );
      },
    );
  }
  function generate(
    slot: Slot,
    prompt: string,
    source: ImageRequest,
    reference?: string,
    direction?: string,
    exception?: boolean,
  ) {
    return perform(source.ticket ? ui('Collect PNG') : ui('Preparing artwork…'), async (signal) => {
      const result = await (
        await op(
          'art',
          { ...source, slot, prompt, reference, direction, exception, requestId: uid(), consent: true },
          signal,
        )
      ).json();
      return normaliseImage(w.id, result, signal);
    });
  }
  function openEditor() {
    void perform(ui('Opening Aseprite…'), async (signal) => {
      await op('edit', { version: v!.id }, signal);
      update((i) => i + 1);
      hint(ui('Save in Aseprite with Ctrl+S, then choose Sync changes.'));
    });
  }
  async function file(kind: string) {
    await perform(ui('Preparing files…'), async (signal) => {
      const plugin = kind === 'plugin';
      const response = await request(
        plugin ? 'aseprite-extension' : root + '/' + v!.id + '/' + kind,
        undefined,
        signal,
      );
      download(
        plugin ? 'Studio-Characters.aseprite-extension' : actor!.slot + '.' + kind,
        await response.blob(),
      );
      hint(ui('Files ready.'));
    });
  }
  function tryOn(apply = false, reset = false) {
    if (!v || !review) return;
    if (!apply) dialog('preview');
    void perform(ui('Rendering this version in the game…'), async (signal) => {
      const result = await op(
        apply ? 'apply' : 'preview',
        { slot: actor.slot, version: reset ? null : v.id, reviewId: review.id },
        signal,
      );
      if (apply) {
        const saved: Project = await result.json();
        editor.replace(saved);
        preview('');
        display(undefined);
        w.openReview(review.id);
      } else preview(URL.createObjectURL(await result.blob()));
    });
  }
  const status = (
    <>
      {busy && (
        <div className="sc-busy" role="status">
          <LoaderCircle className="animate-spin" />
          {busy}
          <button type="button" className="sc-text push" onClick={() => abort.current?.abort()}>
            {ui('Cancel')}
          </button>
        </div>
      )}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="sc-success">
          {notice}
        </p>
      )}
    </>
  );
  const add = (slot: Slot) => {
    template(slot);
    dialog('create');
  };
  return (
    <div className="sc-workspace workbench">
      <header className="sc-head sf-line spread">
        <div className="sf-line">
          <Box />
          <h2>{ui('Character sprites')}</h2>
          <button className="sc-text" onClick={() => w.showAssetLibrary(true)}>
            {ui('Asset library')}
            {p.assets?.length ? ' · ' + p.assets.length : ''}
          </button>
        </div>
        {!isGuest && (
          <div className="sf-line">
            <button className="sc-connector" onClick={() => dialog('tools')} title={ui('Aseprite plugin')}>
              <i className={tools?.available ? 'ok' : ''} />
              Aseprite {tools?.version ?? (tools ? ui('Not connected') : ui('Checking…'))}
              <ChevronDown />
            </button>
            <button disabled={!!busy} className="sf-btn primary" onClick={() => add('traveler')}>
              <Plus />
              {ui('New character')}
            </button>
          </div>
        )}
      </header>
      <div className="sc-inner">
        <aside className="sc-rail">
          <h3>
            {ui('Characters ·')} {chars.length}
          </h3>
          {chars.map((c) => (
            <button
              key={c.id}
              className="sc-item"
              aria-pressed={c === actor}
              disabled={!!busy}
              onClick={() => choose(c.id)}
            >
              <Portrait id={w.id} item={c} />
              <span>
                <strong>{c.name}</strong>
                <small>
                  {ui(
                    starterArt ? names[c.slot] : c.slot === 'traveler' ? 'Four-way walk' : 'Idle animation',
                  )}{' '}
                  · {c.versions.length} {c.versions.length === 1 ? ui('version') : ui('versions')}
                </small>
              </span>
              {p.sprites?.equipped[c.slot] &&
                c.versions.some((r) => r.id === p.sprites?.equipped[c.slot]) && <Check className="good" />}
            </button>
          ))}
          {!chars.length && (
            <p>
              {ui(starterArt ? 'Start with an example, artwork or a concept image.' : 'No characters yet')}
            </p>
          )}
          {starterArt && chars.length > 0 && starters.length > 0 && (
            <div className="sc-start">
              <h3>{ui('Hotaru · Starter art')}</h3>
              {starters.map((slot) => (
                <button key={slot} disabled={!!busy} onClick={() => add(slot)}>
                  <Plus />
                  {defaults[slot]}
                </button>
              ))}
            </div>
          )}
        </aside>
        <div className="sc-main">
          {!mode && status}
          {v && actor ? (
            <div className="sc-content">
              <div className="sf-line spread sc-title">
                <div className="sf-line">
                  <h2>{actor.name}</h2>
                  <select
                    aria-label={ui('Character version')}
                    value={v.id}
                    onChange={(e) => choose(actor.id, e.target.value)}
                    disabled={!!busy}
                  >
                    {actor.versions.map((ver, k) => (
                      <option key={ver.id} value={ver.id}>
                        v{k + 1} ·{' '}
                        {ver.origin === 'timing'
                          ? ui('Animation timing')
                          : ver.origin === 'aseprite'
                            ? 'Aseprite'
                            : ver.origin !== 'local'
                              ? ver.origin === 'gemini'
                                ? 'Gemini'
                                : ver.origin === 'agy'
                                  ? 'AGY'
                                  : 'Codex'
                              : ui('Local')}
                      </option>
                    ))}
                  </select>
                  {active === v.id ? (
                    <span className="good">{ui('In play')}</span>
                  ) : (
                    bundled && <span className="good">{ui('Game default')}</span>
                  )}
                </div>
                <div className="sf-line">
                  {!isGuest && (
                    <button className="sf-btn" onClick={() => dialog('remix')} disabled={!!busy}>
                      <WandSparkles />
                      {ui('New version')}
                    </button>
                  )}
                  <button className="sf-btn" onClick={() => dialog('pack')} disabled={!!busy}>
                    <Download />
                    {ui('Export')}
                  </button>
                </div>
              </div>
              <Animation key={v.id} id={w.id} item={actor} v={v} source={source} />
              <div className="sf-line spread sc-actions">
                <div className="sf-line">
                  <button className="sf-btn" disabled={!!busy || !tools?.available} onClick={openEditor}>
                    <ArrowUpRight />
                    {ui('Edit in Aseprite')}
                  </button>
                  <button
                    className={'sf-btn' + (work?.edited ? ' changed' : '')}
                    title={ui('Save the working copy as a new version')}
                    disabled={!!busy || !tools?.available}
                    onClick={() => build({ version: syncIndex >= 0 ? work!.version : v.id }, true)}
                  >
                    <RefreshCw />
                    {ui('Sync changes')}
                  </button>
                </div>
                {ready && (
                  <div className="sf-line">
                    {active && (
                      <button
                        className="ic"
                        title={ui('Restore default character')}
                        aria-label={ui('Restore default character')}
                        onClick={() => dialog('reset')}
                        disabled={!!busy}
                      >
                        <RotateCcw />
                      </button>
                    )}
                    <button className="sf-btn primary" disabled={!!busy} onClick={() => void tryOn()}>
                      <Camera />
                      {ui('Try in game')}
                    </button>
                  </div>
                )}
              </div>
              {work?.edited && syncIndex >= 0 && (
                <small className="sc-ready" role="status">
                  {work.pending ? ui('Plugin edits in') : ui('Edits detected in')} v{syncIndex + 1}{' '}
                  {ui(' working copy. Select Sync changes to save a new version.')}
                </small>
              )}
            </div>
          ) : !starterArt ? (
            <div className="sc-blank">
              <ImagePlus />
              <h2>{ui(isGuest ? 'No characters yet' : 'Create your first character')}</h2>
              <p>
                {ui(
                  isGuest
                    ? 'Upload artwork in the asset library. The host can create character sprites in Aseprite.'
                    : 'Import artwork, trace a reference or generate an original character.',
                )}
              </p>
              <button type="button" className="sf-btn" onClick={() => w.showAssetLibrary(true)}>
                {ui('Open asset library')}
              </button>
            </div>
          ) : (
            <div className="sc-blank">
              <div className="sc-blank-art">
                <img src="/hotaru-poses.png" alt={ui('Three views of the traveler and the keeper')} />
              </div>
              <h2>{ui('Make your first pixel animation')}</h2>
              <p>{ui('Choose a sample or your own character. Edit every frame in Aseprite.')}</p>
              <div className="sf-line">
                <button className="sf-btn primary" onClick={() => add('traveler')}>
                  <Sparkles />
                  {ui('Create traveler')}
                </button>
                <button className="sf-btn" onClick={() => add('keeper')}>
                  <ImagePlus />
                  {ui('Create keeper')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {mode && (
        <Dialog
          title={
            {
              create: ui('New character'),
              remix: ui('Create a new version'),
              tools: ui('Aseprite plugin'),
              preview: ui('Try in game'),
              reset: ui('Restore default character?'),
              pack: ui('Export character'),
            }[mode]
          }
          wide={mode === 'preview' || mode === 'create' || mode === 'remix'}
          close={() => dialog()}
        >
          <div className="sf-stack">
            {(mode === 'create' || mode === 'remix') && (
              <CharacterDraft
                starterArt={starterArt || (mode === 'remix' && v?.layout === 'hotaru')}
                id={w.id}
                plan={p}
                tools={tools}
                character={mode === 'remix' ? actor : undefined}
                base={mode === 'remix' ? v : undefined}
                initial={mode === 'remix' ? actor.slot : initial}
                reference={reference}
                busy={busy}
                build={build}
                generate={generate}
              />
            )}
            {mode === 'tools' && (
              <>
                <p>
                  {tools?.available
                    ? ui('Connected to local Aseprite ') + tools.version
                    : ui(
                        'Aseprite was not found. Set STUDIO_ASEPRITE to the full application path and restart Studio.',
                      )}
                </p>
                <InfoBlock />
                <button className="sf-btn" disabled={!!busy} onClick={() => void file('plugin')}>
                  <Download />
                  {ui('Download Aseprite extension')}
                </button>
              </>
            )}
            {mode === 'preview' && v && (
              <>
                {frame && <img className="sc-shot" src={frame} alt={ui('In-game character preview')} />}
                <div className="sf-line spread">
                  <b>
                    {actor.name} · v{index + 1}
                  </b>
                  <small>{review?.name}</small>
                </div>
                <p>
                  {ui(
                    'Applying this version adds a frame to Compare for this project. The external game files stay unchanged.',
                  )}
                </p>
                <div className="sf-line">
                  {artReviews.length > 1 && (
                    <select
                      aria-label={ui('Preview scene')}
                      value={review?.id}
                      disabled={!!busy}
                      onChange={(e) => {
                        view(e.target.value);
                        preview('');
                      }}
                    >
                      {artReviews.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {!frame ? (
                    <button className="sf-btn push" disabled={!!busy} onClick={() => void tryOn()}>
                      {ui('Preview')}
                    </button>
                  ) : (
                    <button
                      className="sf-btn primary push"
                      disabled={!!busy}
                      onClick={() => void tryOn(true)}
                    >
                      {ui('Apply and capture')}
                    </button>
                  )}
                </div>
              </>
            )}
            {mode === 'reset' && (
              <>
                <p>
                  {ui('Restore the default ')}
                  {ui(names[actor.slot])}
                  {ui('. All versions and screenshots will be kept.')}
                </p>
                <button disabled={!!busy} className="sf-btn primary" onClick={() => void tryOn(true, true)}>
                  {ui('Restore and capture')}
                </button>
              </>
            )}
            {mode === 'pack' && v && (
              <>
                <p>
                  {actor.name} · v{index + 1}　{v.times.length} {ui('frames,')} {v.layers.length}{' '}
                  {v.layers.length === 1 ? ui('layer') : ui('layers')}
                </p>
                <small>{v.layers.join('　/　')}</small>
                <button disabled={!!busy} className="sf-btn primary" onClick={() => void file('zip')}>
                  <Download />
                  {ui('Download character pack')}
                </button>
                <div className="sf-line sc-export">
                  <button className="sf-btn" disabled={!!busy} onClick={() => void file('aseprite')}>
                    {ui('.aseprite source')}
                  </button>
                  <button className="sf-btn" disabled={!!busy} onClick={() => void file('png')}>
                    <Grid2X2 />
                    {ui('PNG sprite sheet')}
                  </button>
                  <button className="sf-btn" disabled={!!busy} onClick={() => void file('json')}>
                    <FileImage />
                    {ui('JSON frame data')}
                  </button>
                </div>
                <small>
                  {ui(
                    'The pack includes artwork, editable layers, the sprite sheet and animation tags for this version.',
                  )}
                </small>
              </>
            )}
            {status}
          </div>
        </Dialog>
      )}
    </div>
  );
}

function InfoBlock() {
  const ui = useText();
  return (
    <div className="sf-info">
      {ui(
        'Studio can already open and sync working copies. To add menu commands in Aseprite, install the extension in Preferences → Extensions. Save the working copy in Aseprite, then choose Sync changes here.',
      )}
    </div>
  );
}
