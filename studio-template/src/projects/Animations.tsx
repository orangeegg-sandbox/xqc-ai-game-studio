import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  Gamepad2,
  Layers,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
} from 'lucide-react';
import { tagNames } from '../../projects/sprite-sheet.mjs';
import { useText } from '../language';
import { dividerWidth, panelRange, ResizeHandle, usePanelWidth } from '../components/ResizeHandle';
import { usePanelPreference } from './workspaceLocation';
import { Frame } from './Characters';
import { type Character, type Version } from './CharacterDraft';
import { HudStage } from './HudStage';
import { useImage } from './ui';
import { message, request, projectPath, download, type Project } from './api';
import { currentActor, type Workspace } from './workspace';
import './animations.css';

type Props = { local: Workspace; assets: () => void; darkMode: boolean };
const directions = ['East', 'South', 'West', 'North'] as const;
const actions = ['Idle', 'Walk', 'Carry · Idle', 'Carry · Walk'] as const;
const composeTime = (ms: number) => Math.min(2000, Math.max(40, Math.round(ms)));
const total = (times: number[]) => times.reduce((a, b) => a + b, 0);
function frameAt(times: number[], elapsed: number) {
  let at = elapsed % total(times);
  for (let f = 0; f < times.length; f++) {
    if (at < times[f]) return f;
    at -= times[f];
  }
  return 0;
}
function Duration({ time, update }: { time: number; update: (ms: number) => void }) {
  const ui = useText();
  const [input, fill] = useState<string>();
  return (
    <label className="an-time">
      <input
        type="number"
        min={40}
        max={2000}
        step={1}
        value={input ?? time}
        aria-label={ui('Frame duration')}
        onChange={(e) => fill(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') fill(undefined);
        }}
        onBlur={() => {
          if (input && Number.isFinite(Number(input))) update(composeTime(Number(input)));
          fill(undefined);
        }}
      />
      ms
    </label>
  );
}
const noop = () => {};
function GameSprites({ w }: { w: Workspace }) {
  const ui = useText();
  const [busy, wait] = useState(false),
    [problem, fail] = useState('');
  if (
    !w.project.connection?.actors?.traveler ||
    ['traveler', 'keeper'].every((slot) => w.plan.sprites?.characters.some((c) => c.slot === slot))
  )
    return null;
  async function install() {
    wait(true);
    fail('');
    try {
      const saved = await w.editor.flush();
      if (saved.plan !== w.plan) throw Error(ui('Reopen the saved project before applying changes.'));
      const response = await request(projectPath(w.id) + '/characters/bundle', { revision: saved.revision });
      const next = await response.json();
      if (saved !== w.editor.latest.current)
        throw Error(ui('The project changed. Keep your draft and reopen the saved copy to check it.'));
      w.editor.replace(next);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div>
      <button type="button" className="sf-btn" disabled={busy} onClick={() => void install()}>
        <Film />
        {busy ? ui('Working…') : ui('Load game sprites')}
      </button>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
export default function Animations(props: Props) {
  const { actor, version } = currentActor(props.local);
  const ui = useText();
  if (!actor || !version)
    return (
      <div className="workbench gu-empty">
        <Film />
        <h2>{ui('Sprite animation')}</h2>
        <p>
          {props.local.project.connection?.actors?.traveler
            ? ui('Load the two game characters and all 17 clips, or create your own in Assets.')
            : ui('Choose a character in Assets to edit its clips here.')}
        </p>
        <div className="sf-line">
          <GameSprites w={props.local} />
          {!props.local.usesSoundMix && (
            <button className="sf-btn" onClick={() => props.local.showClips(true)}>{ui('Sprite clips')}</button>
          )}
          <button className="sf-btn primary" onClick={props.assets}>
            {ui('Open Assets')}
          </button>
        </div>
      </div>
    );
  return <Timeline {...props} actor={actor} version={version} key={version.id} />;
}
function Timeline({
  local: w,
  actor,
  version: v,
  darkMode,
  assets,
}: Props & { actor: Character; version: Version }) {
  const ui = useText();
  const [container, space] = usePanelWidth();
  const [rail, setRail, resetRail] = usePanelPreference(w.id, 'timeline', 285);
  const inspector = panelRange(rail, 256, space - 620 - dividerWidth);
  const [mode, setMode] = useState<'sprite' | 'game' | 'compare'>('sprite');
  const [ghost, onion] = useState(false),
    [rate, speed] = useState(1);
  const [playing, play] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [busy, wait] = useState(false),
    [problem, fail] = useState('');
  const stop = useRef<AbortController | null>(null);
  const [zoom, magnify] = useState(false);
  const { slot } = actor,
    traveler = slot === 'traveler';
  const tags = tagNames(slot);
  const { from, to } = w.motion,
    clip = traveler ? w.motion.clip : 0,
    row = clip * 8;
  const [frame, seek] = useState(from),
    [original, baseline] = useState(from);
  const anchor = useRef(from);
  const src = useImage(w.id, v.atlas);
  const times = w.plan.timings?.find((t) => t.version === v.id)?.times ?? v.times;
  const dirty = times.some((n, i) => n !== v.times[i]);
  const part = useMemo(() => times.slice(row, row + 8), [times, row]);
  const saved = useMemo(() => v.times.slice(row, row + 8), [v.times, row]);
  const equipped = w.plan.sprites!.equipped[slot] === v.id;
  const conn = w.project.connection,
    layout = w.plan.hud?.applied ?? conn?.hud;
  const game = !!(conn?.connected && conn.build && conn.hudIcons && layout);
  const scene = w.plan.reviews.find((r) => !r.hudScreen && r.route === 'arrival');
  const active = times[row + from];
  const actorSelect = (id: string, version = '') => {
    w.setMotion({ clip: 0, from: 0, to: 0 });
    w.setActorView({ character: id, version });
  };
  const base = projectPath(w.id) + '/characters';
  const pose = useMemo(() => ({ slot, row: clip, frame }), [slot, clip, frame]);

  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!playing || !src) return;
    // Measure elapsed time on one clock so dropped frames and non-uniform
    // durations don't drift when the two takes are played side by side.
    let handle = 0;
    const start = performance.now(),
      offset = total(part.slice(0, from)),
      prior = total(saved.slice(0, from));
    function tick(now: number) {
      const dt = Math.max(0, now - start) * rate;
      seek(frameAt(part, offset + dt));
      baseline(frameAt(saved, prior + dt));
      handle = requestAnimationFrame(tick);
    }
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [playing, part, saved, rate, src, from]);

  function choose(index: number, extend = false) {
    const next = (index + 8) % 8;
    play(false);
    seek(next);
    baseline(next);
    if (!extend) anchor.current = next;
    w.setMotion({ clip, from: Math.min(next, anchor.current), to: Math.max(next, anchor.current) });
  }
  function switchClip(key: number) {
    anchor.current = 0;
    seek(0);
    baseline(0);
    w.setMotion({ clip: key, from: 0, to: 0 });
  }
  function update(next: number[], batch = '') {
    w.edit((p) => {
      const drafts = (p.timings ?? []).filter((t) => t.version !== v.id);
      if (next.some((t, i) => v.times[i] !== t)) drafts.push({ version: v.id, times: next });
      return { ...p, timings: drafts };
    }, batch);
  }
  function duration(ms: number, all = false) {
    play(false);
    seek(from);
    baseline(from);
    update(
      times.map((n, i) => (i >= row + (all ? 0 : from) && i <= row + (all ? 7 : to) ? composeTime(ms) : n)),
      all ? '' : 'timing:' + v.id + ':' + clip + ':' + from + ':' + to,
    );
  }
  function reset() {
    update(times.map((t, i) => (i >= row && i < row + 8 ? v.times[i] : t)));
  }
  async function perform(action: 'timing' | 'apply' | 'zip') {
    if (stop.current) return;
    const control = new AbortController();
    stop.current = control;
    wait(true);
    fail('');
    play(false);
    try {
      const snapshot = await w.editor.flush();
      if (snapshot.plan !== w.plan) throw Error(ui('Reopen the saved project before applying changes.'));
      if (action === 'zip') {
        const response = await request(base + '/' + v.id + '/zip', undefined, control.signal);
        const blob = await response.blob();
        control.signal.throwIfAborted();
        download(actor.name + '-v' + (actor.versions.indexOf(v) + 1) + '.zip', blob);
        return;
      }
      const response = await request(
        base + '/' + action,
        {
          revision: snapshot.revision,
          version: v.id,
          ...(action === 'apply' ? { slot, reviewId: scene?.id } : {}),
        },
        control.signal,
      );
      const result = await response.json();
      control.signal.throwIfAborted();
      if (w.editor.latest.current !== snapshot)
        throw Error(ui('The project changed. Keep your draft and reopen the saved copy to check it.'));
      if (action === 'timing') {
        w.editor.replace(result.project as Project);
        w.setActorView({ character: actor.id, version: result.version });
      } else {
        w.editor.replace(result as Project);
        w.showChat(false);
        w.openReview(scene!.id);
      }
    } catch (e) {
      if (!control.signal.aborted) fail(message(e));
    } finally {
      stop.current = null;
      wait(false);
    }
  }
  function take(label: string, index: number, showGhost = false) {
    return (
      <div className="an-take" data-cell={index}>
        <span className="an-shadow" />
        {showGhost && (
          <div className="an-ghost">
            <Frame src={src} index={row + ((index + 7) % 8)} slot={slot} />
          </div>
        )}
        <Frame src={src} index={row + index} slot={slot} />
        <span className="an-badge">
          {label} · {index + 1}/8
        </span>
      </div>
    );
  }
  const small = space < 1030;
  return (
    <div ref={container} className="workbench an-root">
      <div className="an-work" inert={busy}>
        <div className="an-main">
          <div className="an-top sf-line">
            <div className="gu-segments sf-line">
              <button aria-pressed={mode === 'sprite'} onClick={() => setMode('sprite')}>
                <Film />
                {ui('Sprite')}
              </button>
              <button aria-pressed={mode === 'game'} disabled={!game} onClick={() => setMode('game')}>
                <Gamepad2 />
                {ui('In scene')}
              </button>
              <button aria-pressed={mode === 'compare'} onClick={() => setMode('compare')}>
                <ArrowLeftRight />
                {ui('Compare timing')}
              </button>
            </div>
            <div className="gu-segments sf-line push">
              {[0.25, 0.5, 1, 2].map((s) => (
                <button key={s} aria-pressed={s === rate} onClick={() => speed(s)}>
                  {s}×
                </button>
              ))}
            </div>
          </div>
          <div className="an-stage" data-mode={mode}>
            {mode === 'game' && game ? (
              <div
                className="an-world"
                data-magnify={zoom}
                data-location={slot === 'keeper' ? 'keeper' : clip >= 8 ? 'bridge' : 'house'}
              >
                <HudStage
                  project={w.id}
                  build={conn!.build!}
                  version={v.id}
                  pose={pose}
                  layout={layout!}
                  screen={clip >= 8 ? 'crossing' : 'arrival'}
                  width={1280}
                  selected=""
                  editable={false}
                  guides={false}
                  play={false}
                  name={(id) => id}
                  move={noop}
                  stop={noop}
                  select={noop}
                  report={noop}
                />
              </div>
            ) : (
              <>
                {mode === 'compare' && take(ui('Saved'), original)}
                {take(ui('Draft'), frame, ghost)}
              </>
            )}
            <div className="an-over sf-line">
              <span>{tags[clip]}</span>
              {mode === 'game' ? (
                <button aria-pressed={zoom} onClick={() => magnify(!zoom)}>
                  {ui('Close-up')}
                </button>
              ) : (
                <button aria-pressed={ghost} onClick={() => onion(!ghost)}>
                  <Layers />
                  {ui('Onion skin')}
                </button>
              )}
            </div>
          </div>
          <div className="an-timeline">
            <div className="sf-line">
              <button className="sf-btn" aria-label={ui('Previous frame')} onClick={() => choose(frame - 1)}>
                <ChevronLeft />
              </button>
              <button
                className="sf-btn primary"
                aria-label={playing ? ui('Pause animation') : ui('Play animation')}
                onClick={() => {
                  if (playing) choose(frame);
                  else play(true);
                }}
              >
                {playing ? <Pause /> : <Play />}
                {playing ? ui('Pause') : ui('Play')}
              </button>
              <button className="sf-btn" aria-label={ui('Next frame')} onClick={() => choose(frame + 1)}>
                <ChevronRight />
              </button>
              <b>{frame + 1} / 8</b>
              <span>· {total(part)} ms</span>
              <button
                className="ic push"
                aria-label={ui('Undo')}
                disabled={!w.editor.canUndo}
                onClick={() => w.editor.step(true)}
              >
                <Undo2 />
              </button>
              <button
                className="ic"
                aria-label={ui('Redo')}
                disabled={!w.editor.canRedo}
                onClick={() => w.editor.step(false)}
              >
                <Redo2 />
              </button>
              <button className="sf-btn" disabled={saved.every((ms, i) => part[i] === ms)} onClick={reset}>
                <RotateCcw />
                {ui('Reset clip')}
              </button>
            </div>
            <div className="an-strip" aria-label={ui('Animation frames')}>
              {part.map((ms, i) => (
                <button
                  key={i}
                  aria-label={ui('Frame') + ' ' + (i + 1) + ' · ' + ms + ' ms'}
                  aria-pressed={i >= from && i <= to}
                  data-now={i === frame}
                  data-changed={ms !== saved[i]}
                  onClick={(e) => choose(i, e.shiftKey)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      choose(i + (e.key === 'ArrowLeft' ? -1 : 1), e.shiftKey);
                      (
                        e.currentTarget.parentElement!.children[
                          (i + (e.key === 'ArrowLeft' ? 7 : 1)) % 8
                        ] as HTMLElement
                      ).focus();
                    }
                  }}
                >
                  <Frame src={src} index={row + i} slot={slot} />
                  <span>{ms} ms</span>
                </button>
              ))}
            </div>
            <div className="an-duration" aria-hidden="true">
              {part.map((ms, i) => (
                <i data-current={frame === i} style={{ flex: ms }} key={i} />
              ))}
            </div>
            <div className="an-edit sf-line">
              <b>
                {ui('Frame')} {from + 1}
                {to !== from ? ' – ' + (to + 1) : ''}
              </b>
              <input
                aria-label={ui('Adjust duration')}
                type="range"
                min={40}
                max={2000}
                step={5}
                value={active}
                onChange={(e) => duration(Number(e.target.value))}
              />
              <Duration key={clip + '-' + from + '-' + to} time={active} update={duration} />
              <button className="sf-btn" onClick={() => duration(active, true)}>
                {ui('Set all 8')}
              </button>
            </div>
            <small>{ui('Shift-click frames to edit a range.')}</small>
          </div>
        </div>
        {!small && (
          <ResizeHandle
            side="left"
            {...inspector}
            onResize={setRail}
            onReset={resetRail}
            darkMode={darkMode}
            ariaLabel={ui('Resize animation panel')}
          />
        )}
        <aside className="an-side" style={{ width: small ? 242 : inspector.width }}>
          <div className="an-header sf-line">
            <Film />
            <h2>{ui('Sprite animation')}</h2>
            {!w.usesSoundMix && <button className="chat-link push" onClick={() => w.showClips(true)}>{ui('Sprite clips')}</button>}
          </div>
          <div className="an-list">
            <GameSprites w={w} />
            <div className="sf-line">
              <select
                aria-label={ui('Character')}
                value={actor.id}
                onChange={(e) => actorSelect(e.target.value)}
              >
                {w.plan.sprites!.characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label={ui('Character version')}
                value={v.id}
                onChange={(e) => actorSelect(actor.id, e.target.value)}
              >
                {actor.versions.map((x, i) => (
                  <option key={x.id} value={x.id}>
                    v{i + 1}
                    {w.plan.sprites!.equipped[slot] === x.id ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </div>
            <h3>
              {ui('Clips')} · {tags.length}
            </h3>
            {traveler && (
              <div className="gu-segments sf-line an-directions">
                {directions.map((d, i) => (
                  <button
                    key={d}
                    aria-pressed={clip % 4 === i}
                    onClick={() => switchClip(clip - (clip % 4) + i)}
                  >
                    {ui(d)}
                  </button>
                ))}
              </div>
            )}
            {(traveler ? actions : actions.slice(0, 1)).map((label, index) => {
              const key = index * 4 + (clip % 4);
              const frames = times.slice(key * 8, key * 8 + 8);
              return (
                <button
                  key={label}
                  className="an-clip"
                  aria-pressed={clip === key}
                  onClick={() => switchClip(key)}
                >
                  <Frame src={src} index={key * 8} slot={slot} />
                  <span>
                    {ui(label)}
                    <small>{total(frames)} ms</small>
                  </span>
                  {frames.some((n, i) => n !== v.times[key * 8 + i]) && <i />}
                </button>
              );
            })}
            <button className="chat-link" onClick={assets}>
              {ui('Open in Assets')} <ExternalLink />
            </button>
            <button
              className="chat-link push"
              onClick={() =>
                w.startTask({
                  title: actor.name + ' · ' + tags[clip],
                  note: ui('Frame') + ' ' + (from + 1) + '–' + (to + 1),
                  target: { kind: 'animation', id: v.id, clip, from, to },
                })
              }
            >
              {ui('Create task')}
            </button>
          </div>
          <div className="an-save">
            {problem && (
              <p role="alert" className="problem">
                {problem}
              </p>
            )}
            <div className="sf-line">
              <small>
                {busy ? ui('Working…') : dirty ? ui('Draft changes') : equipped ? ui('In play') : ui('Saved')}
              </small>
              <button
                className="sf-btn push"
                disabled={dirty}
                aria-label={ui('Export animation ZIP')}
                title={ui('Export animation ZIP')}
                onClick={() => void perform('zip')}
              >
                <Download />
                ZIP
              </button>
            </div>
            <button
              className="sf-btn primary"
              disabled={dirty ? actor.versions.length >= 48 : equipped || !scene || !conn?.actors}
              onClick={() => void perform(dirty ? 'timing' : 'apply')}
            >
              {dirty ? <Save /> : <Check />}
              {dirty ? ui('Save as new version') : ui('Apply & compare')}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
