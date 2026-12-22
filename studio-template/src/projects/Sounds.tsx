import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  ChevronRight,
  Download,
  Ellipsis,
  FileAudio,
  FileUp,
  Footprints,
  Gamepad2,
  MessageSquare,
  Music,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { events, loops, sampleRate, encodeWav } from '../../projects/hotaru-audio.mjs';
import { soundInfo, instruments, starterMix } from '../../projects/sounds.mjs';
import { useText } from '../language';
import { ResizeHandle, usePanelWidth } from '../components/ResizeHandle';
import { Dialog, Field } from './ui';
import { HudStage } from './HudStage';
import { assetChoices } from './api';
import { importAudio, useAudition, useCues } from './sound-preview';
import {
  uid,
  api,
  download,
  message,
  request,
  projectPath,
  type SoundWorkspace,
  type Mix,
  type SoundEvent,
  type Recipe,
  type Project,
} from './api';
import type { Workspace } from './workspace';
import './sounds.css';

const names = {
  chime: 'Chime',
  koto: 'Plucked strings',
  wood: 'Wood block',
  water: 'Flowing water',
  bell: 'Bell',
} as const;
const symbols = {
  Music,
  Ambience: Waves,
  Movement: Footprints,
  Dialogue: MessageSquare,
  Interaction: AudioLines,
};
const initial: SoundWorkspace = { draft: starterMix, favorites: [], takes: [] };
const noop = () => {};
type Props = { local: Workspace; demo: () => void; darkMode: boolean };
function Bars({ pcm }: { pcm?: Float32Array }) {
  const values = useMemo(() => {
    if (!pcm) return [];
    const bars = Array.from({ length: 48 }, (_, i) => {
      let sum = 0;
      const start = Math.floor((i * pcm.length) / 48),
        end = Math.floor(((i + 1) * pcm.length) / 48);
      for (let j = start; j < end; j++) sum += pcm[j] * pcm[j];
      return Math.sqrt(sum / Math.max(1, end - start));
    });
    const peak = Math.max(...bars, 0.0001);
    return bars.map((n) => Math.round(4 + 92 * (n / peak) ** 0.62));
  }, [pcm]);
  return (
    <div className="so-wave" aria-hidden="true">
      {values.map((h, i) => (
        <i key={i} style={{ height: h + '%' }} />
      ))}
    </div>
  );
}
function Slider({
  label,
  value,
  min = 0,
  max = 100,
  unit = '%',
  set,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  set: (v: number) => void;
}) {
  return (
    <label className="so-slider">
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
      />
      <output>
        {value}
        {unit}
      </output>
    </label>
  );
}
export default function Sounds({ local: w, demo, darkMode }: Props) {
  const ui = useText();
  const [box, width] = usePanelWidth(),
    [rail, resize] = useState(310);
  const [query, filter] = useState(''),
    [category, group] = useState(''),
    [place, locate] = useState('');
  const [busy, wait] = useState(false),
    [problem, fail] = useState('');
  const [panel, open] = useState<'options' | 'game' | 'take' | 'filters'>();
  const [revision, snapshot] = useState('');
  const [name, rename] = useState('');
  const file = useRef<HTMLInputElement>(null),
    json = useRef<HTMLInputElement>(null);
  const project = projectPath(w.id),
    conn = w.project.connection;
  const game = conn?.sound && conn.build && conn.hud;
  const key = w.sound,
    bank = w.plan.sounds ?? initial;
  const mix = bank.draft,
    applied = bank.applied ?? starterMix;
  const clips = assetChoices(w.plan, 'wav');
  const recipe = mix.events[key],
    data = soundInfo[key];
  const changed = JSON.stringify(mix) !== JSON.stringify(applied);
  const favorites = bank.favorites,
    takes = bank.takes.filter((t) => t.event === key);
  const { tracks, failure } = useCues(w.id, mix);
  const { muted, mute, playing, stop, audition, backing, back } = useAudition(mix, tracks, fail);
  const compact = width < 1150;
  const edit = (p: Partial<SoundWorkspace>, batch = '') =>
    w.edit((plan) => ({ ...plan, sounds: { ...(plan.sounds ?? initial), ...p } }), batch);
  function patch(next: Recipe, batch = '') {
    edit(
      { draft: { ...mix, events: { ...mix.events, [key]: next } } },
      batch ? 'sound:' + key + ':' + batch : '',
    );
  }
  const set = (prop: 'gain' | 'pitch' | 'delay', value: number) => patch({ ...recipe, [prop]: value }, prop);
  function favorite(id: SoundEvent) {
    edit({ favorites: favorites.includes(id) ? favorites.filter((e) => e !== id) : [...favorites, id] });
  }
  function choose(id: SoundEvent) {
    if (id !== key) stop();
    w.selectSound(id);
    fail('');
  }
  function solo(event: SoundEvent) {
    if (key !== event) w.selectSound(event);
    audition(event);
  }
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        e.code !== 'Space' ||
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        panel ||
        busy ||
        w.chat ||
        document.querySelector('dialog[open]') ||
        (e.target as HTMLElement)?.closest('input,textarea,button,select,[contenteditable=true]')
      )
        return;
      e.preventDefault();
      audition(key);
    }
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [panel, busy, w.chat, audition, key]);
  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    fail('');
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  function action(type: 'export' | 'apply' | 'game') {
    stop();
    open(undefined);
    void perform(async () => {
      const current = await w.editor.flush();
      if (current.plan !== w.plan) throw Error(ui('Reopen the saved project before applying changes.'));
      if (type === 'export') {
        const response = await request(project + '/sounds/export', { revision: current.revision });
        download('sounds.json', await response.blob());
        return;
      }
      if (type === 'game') {
        snapshot(current.revision);
        open('game');
        return;
      }
      const result = await api<Project>(project + '/sounds/apply', {
        revision: current.revision,
        build: conn?.build,
      });
      if (current !== w.editor.latest.current)
        throw Error(ui('The project changed. Keep your draft and reopen the saved copy to check it.'));
      w.editor.replace(result);
    });
  }
  function load(f: File | undefined, pack = false) {
    if (!f) return;
    stop();
    open(undefined);
    void perform(async () => {
      if (pack) {
        if (f.size > 10 * 1024 * 1024) throw Error(ui('Choose a Studio sounds.json file.'));
        let contents;
        try {
          contents = JSON.parse(await f.text());
        } catch {
          throw Error(ui('Choose a Studio sounds.json file.'));
        }
        const draft = await api<Mix>(project + '/sounds/import', contents);
        if (w.plan !== w.editor.latest.current.plan)
          throw Error(ui('Reopen the saved project before applying changes.'));
        edit({ draft });
      } else {
        const { sample } = await importAudio(w.id, f);
        if (w.plan !== w.editor.latest.current.plan)
          throw Error(ui('Reopen the saved project before applying changes.'));
        patch({
          ...recipe,
          instrument: 'sample',
          sample,
          name: f.name.trim().slice(0, 120) || 'Audio',
          tempo: 100,
          pitch: 0,
        });
      }
    });
  }
  function exportWav() {
    const data = tracks[key];
    if (!data) return;
    const offset = Math.round((recipe.delay * sampleRate) / 1000);
    const output = new Float32Array(offset + data.length);
    output.set(data, offset);
    download(key + '.wav', new Blob([encodeWav(output)], { type: 'audio/wav' }));
  }
  const list = events.filter((k) => {
    const x = soundInfo[k];
    return (
      (!category || (category === 'star' ? favorites.includes(k) : x.category === category)) &&
      (!place || x.location === place || x.location === 'All scenes') &&
      (ui(x.title) + ' ' + ui(x.category) + ' ' + ui(x.location) + ' ' + k)
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  const filters = (
    <div className="so-filters">
      <div className="sf-line">
        <Search />
        <input
          type="search"
          aria-label={ui('Search sounds')}
          placeholder={ui('Search sounds…')}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      <h4>{ui('Scenes / Places')}</h4>
      {(['All scenes', 'At the teahouse', 'Crossing the bridge', 'Shrine path'] as const).map((s, i) => (
        <button key={s} aria-pressed={place === (i ? s : '')} onClick={() => locate(i ? s : '')}>
          {ui(s)}
        </button>
      ))}
      <h4>{ui('Categories')}</h4>
      <button aria-pressed={!category} onClick={() => group('')}>
        {ui('All sounds')}
        <span>{events.length}</span>
      </button>
      {(Object.keys(symbols) as (keyof typeof symbols)[]).map((s) => {
        const Icon = symbols[s];
        return (
          <button key={s} aria-pressed={category === s} onClick={() => group(s)}>
            <Icon />
            {ui(s)}
            <span>{events.filter((k) => soundInfo[k].category === s).length}</span>
          </button>
        );
      })}
      <button aria-pressed={category === 'star'} onClick={() => group('star')}>
        <Star />
        {ui('Shortlist')}
        <span>{favorites.length}</span>
      </button>
    </div>
  );
  const showRecipe = (r: Recipe) => (r.instrument === 'sample' ? r.name : ui(names[r.instrument]));
  const effect = tracks[key];
  return (
    <div ref={box} className="workbench so-root">
      <input
        type="file"
        hidden
        accept="audio/*"
        ref={file}
        aria-label={ui('Audio file')}
        onChange={(e) => {
          load(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        type="file"
        hidden
        accept="application/json,.json"
        ref={json}
        aria-label={ui('Mix file')}
        onChange={(e) => {
          load(e.target.files?.[0], true);
          e.target.value = '';
        }}
      />
      <div className="so-work" inert={busy}>
        {!compact && (
          <aside className="so-rail">
            <h3>{ui('Sounds')}</h3>
            {filters}
          </aside>
        )}
        <div className="so-main">
          <div className="so-top sf-line">
            {compact && (
              <button
                className="ic"
                aria-label={ui('Filter sounds')}
                title={ui('Filter sounds')}
                onClick={() => open('filters')}
              >
                <SlidersHorizontal />
              </button>
            )}
            <Waves />
            <h2>{ui('Sounds Lab')}</h2>
            <small>
              {list.length} / {events.length}
            </small>
            <button
              className="ic push"
              aria-label={muted ? ui('Unmute') : ui('Mute')}
              title={muted ? ui('Unmute') : ui('Mute')}
              onClick={() => mute(!muted)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <Slider
              label={ui('Master')}
              value={mix.master}
              set={(master) => edit({ draft: { ...mix, master } }, 'sound:master')}
            />
            <button className="ic" aria-label={ui('Sound options')} onClick={() => open('options')}>
              <Ellipsis />
            </button>
          </div>
          <div className="so-deck">
            {list.map((k) => {
              const item = soundInfo[k],
                value = mix.events[k],
                samples = tracks[k],
                star = favorites.includes(k),
                Icon = symbols[item.category];
              return (
                <article
                  key={k}
                  data-cue={k}
                  data-selected={k === key}
                  data-playing={k === playing}
                  onClick={() => choose(k)}
                >
                  <div className="sf-line">
                    <button className="so-title" aria-pressed={k === key} onClick={() => choose(k)}>
                      <Icon />
                      <b>{ui(item.title)}</b>
                    </button>
                    <button
                      aria-pressed={star}
                      className="ic push so-star"
                      aria-label={ui('Shortlist') + ' · ' + ui(item.title)}
                      onClick={(e) => {
                        e.stopPropagation();
                        favorite(k);
                      }}
                    >
                      <Star fill={star ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <small>{ui(item.location)}</small>
                  <button
                    type="button"
                    className="so-signal"
                    aria-label={(playing === k ? ui('Stop') : ui('Audition')) + ' · ' + ui(item.title)}
                    onClick={(e) => {
                      e.stopPropagation();
                      solo(k);
                    }}
                    disabled={!samples}
                  >
                    {playing === k ? <Square /> : <Play />}
                    <Bars pcm={samples} />
                  </button>
                  <div className="sf-line">
                    <small className="so-name">{showRecipe(value)}</small>
                    {loops(k) && <span className="so-tag">{ui('Loop')}</span>}
                    <small className="push">
                      {samples ? (samples.length / sampleRate).toFixed(2) + ' s' : '…'} · {value.gain}%
                    </small>
                  </div>
                </article>
              );
            })}
            {!list.length && (
              <button
                className="sf-btn"
                onClick={() => {
                  filter('');
                  locate('');
                  group('');
                }}
              >
                {ui('Clear filters')}
              </button>
            )}
          </div>
        </div>
        {!compact && (
          <ResizeHandle
            side="left"
            width={rail}
            minWidth={270}
            maxWidth={390}
            onResize={resize}
            darkMode={darkMode}
            ariaLabel={ui('Resize sound panel')}
          />
        )}
        <aside className="so-right" style={{ width: compact ? 260 : rail }}>
          <div className="so-heading sf-line">
            <AudioLines />
            <h3>{ui(data.title)}</h3>
            <button
              className="ic push"
              title={ui('Reset sound')}
              aria-label={ui('Reset sound')}
              onClick={() => patch(starterMix.events[key])}
            >
              <RotateCcw />
            </button>
          </div>
          <div className="so-edit">
            <section>
              <div className="sf-line">
                <label className="sf-field">
                  {ui('Sound source')}
                  <select
                    value={recipe.instrument}
                    onChange={(e) => {
                      const clip = clips.find((c) => c.key === e.target.value);
                      if (clip) {
                        patch({
                          instrument: 'sample',
                          name: clip.name.slice(0, 120),
                          sample: clip.key,
                          gain: recipe.gain,
                          tempo: 100,
                          pitch: 0,
                          delay: recipe.delay,
                        });
                        return;
                      }
                      const chosen = e.target.value as (typeof instruments)[number];
                      patch({
                        instrument: chosen,
                        pitch: recipe.pitch,
                        gain: recipe.gain,
                        tempo: recipe.tempo,
                        delay: recipe.delay,
                      });
                    }}
                  >
                    {recipe.instrument === 'sample' && <option value="sample">{recipe.name}</option>}
                    {clips.length > 0 && (
                      <optgroup label={ui('Asset library')}>
                        {clips.map((v, i) => (
                          <option key={v.key + i} value={v.key}>
                            {v.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {instruments.map((value) => (
                      <option key={value} value={value}>
                        {ui(names[value])}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="sf-btn"
                  onClick={() => file.current?.click()}
                  aria-label={ui('Import clip')}
                  title={ui('Import clip')}
                >
                  <FileAudio />
                  {ui('Import')}
                </button>
              </div>
              <Slider label={ui('Volume')} value={recipe.gain} set={(v) => set('gain', v)} />
              <Slider
                label={ui('Pitch')}
                min={-12}
                max={12}
                unit={ui(' st')}
                value={recipe.pitch}
                set={(v) => set('pitch', v)}
              />
              {recipe.instrument !== 'sample' && (
                <Slider
                  label={ui('Tempo')}
                  min={50}
                  max={160}
                  value={recipe.tempo}
                  set={(tempo) => patch({ ...recipe, tempo }, 'tempo')}
                />
              )}
              <Slider
                label={ui('Delay')}
                max={600}
                value={recipe.delay}
                unit=" ms"
                set={(v) => set('delay', v)}
              />
              <div className="sf-line">
                <button className="sf-btn" onClick={() => solo(key)} disabled={!effect}>
                  {playing === key ? <Square /> : <Play />}
                  {playing === key ? ui('Stop') : ui('Audition')}
                </button>
                <button className="sf-btn push" onClick={exportWav} disabled={!effect}>
                  <Download />
                  WAV
                </button>
              </div>
              {key !== 'music' && (
                <label className="sf-line">
                  <input type="checkbox" checked={backing} onChange={(e) => back(e.target.checked)} />
                  {ui('Play over music')}
                </label>
              )}
            </section>
            <section>
              <div className="sf-line">
                <b>{ui('Takes')}</b>
                <button
                  className="chat-link push"
                  disabled={bank.takes.length >= 96}
                  onClick={() => {
                    rename(ui('Take') + ' ' + (takes.length + 1));
                    open('take');
                  }}
                >
                  <Plus />
                  {ui('Save take')}
                </button>
              </div>
              <button className="so-take" onClick={() => patch(applied.events[key])}>
                <span>{ui('In game')}</span>
                <small>{showRecipe(applied.events[key])}</small>
                <ChevronRight />
              </button>
              {takes.map((v) => (
                <div key={v.id} className="sf-line">
                  <button
                    className="so-take"
                    aria-pressed={JSON.stringify(v.recipe) === JSON.stringify(recipe)}
                    onClick={() => patch(v.recipe)}
                  >
                    <span>{v.name}</span>
                    <small>
                      {showRecipe(v.recipe)} · {v.recipe.gain}%
                    </small>
                  </button>
                  <button
                    className="ic"
                    aria-label={ui('Delete take') + ' · ' + v.name}
                    onClick={() => edit({ takes: bank.takes.filter((t) => t !== v) })}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </section>
          </div>
          <div className="so-apply">
            {(failure || problem) && (
              <p className="problem" role="alert">
                {failure || problem}
              </p>
            )}
            {game ? (
              <>
                <small>{busy ? ui('Working…') : changed ? ui('Draft changes') : ui('Matches game')}</small>
                <div className="sf-line">
                  <button className="sf-btn" onClick={() => action('game')}>
                    <Gamepad2 />
                    {ui('Test mix')}
                  </button>
                  <button
                    className="sf-btn primary"
                    disabled={!changed || !!failure}
                    onClick={() => action('apply')}
                  >
                    <Check />
                    {ui('Apply mix')}
                  </button>
                </div>
              </>
            ) : (
              <button className="sf-btn" onClick={() => action('export')}>
                <Download />
                {ui('Export mix')}
              </button>
            )}
          </div>
        </aside>
      </div>
      {panel === 'filters' && (
        <Dialog title={ui('Filter sounds')} close={() => open(undefined)}>
          {filters}
          <button className="sf-btn primary" onClick={() => open(undefined)}>
            {ui('Done')}
          </button>
        </Dialog>
      )}
      {panel === 'options' && (
        <Dialog title={ui('Sound options')} close={() => open(undefined)}>
          <div className="sf-stack gu-options">
            <button className="sf-btn" onClick={() => action('export')}>
              <Download />
              {ui('Export mix')}
            </button>
            <button className="sf-btn" onClick={() => json.current?.click()}>
              <FileUp />
              {ui('Import mix')}
            </button>
            <button
              className="sf-btn"
              disabled={!changed}
              onClick={() => {
                edit({ draft: applied });
                open(undefined);
              }}
            >
              <RotateCcw />
              {ui('Discard draft')}
            </button>
            <button
              className="sf-btn"
              disabled={!bank.previous}
              onClick={() => {
                edit({ draft: bank.previous! });
                open(undefined);
              }}
            >
              <RotateCcw />
              {ui('Load previous as draft')}
            </button>
            <button
              className="sf-btn"
              onClick={() => {
                open(undefined);
                w.startTask({ title: ui(data.title), note: '', target: { kind: 'sound', id: key } });
              }}
            >
              <Plus />
              {ui('Create task')}
            </button>
            <button className="sf-btn" onClick={demo}>
              {ui('Sounds demo')}
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'take' && (
        <Dialog title={ui('Save take')} close={() => open(undefined)}>
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              edit({ takes: [...bank.takes, { id: uid(), name: name.trim(), event: key, recipe }] });
              open(undefined);
            }}
          >
            <Field label={ui('Take name')} value={name} update={rename} max={80} focus />
            <button className="sf-btn primary" disabled={!name.trim()}>
              {ui('Save take')}
            </button>
          </form>
        </Dialog>
      )}
      {panel === 'game' && game && (
        <Dialog title={ui('Test mix')} close={() => open(undefined)} wide>
          <div className="sf-stack">
            <div className="chat-stage">
              <HudStage
                project={w.id}
                build={conn!.build!}
                layout={w.plan.hud?.applied ?? game}
                screen={key === 'light' ? 'crossing' : key === 'wish' ? 'shrine' : 'arrival'}
                audition={revision}
                width={1280}
                play
                guides={false}
                editable={false}
                selected=""
                report={noop}
                select={noop}
                move={noop}
                name={(s) => s}
                stop={() => open(undefined)}
              />
            </div>
            <small>{ui('Press M inside the game to hear this draft. Press E to interact.')}</small>
          </div>
        </Dialog>
      )}
    </div>
  );
}
