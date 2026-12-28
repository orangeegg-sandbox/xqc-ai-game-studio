import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ReferenceButton, linkSelection } from './WorkspaceReferences';
import { useItemMenu } from './ItemMenu';
import {
  Box,
  Check,
  ChevronRight,
  Download,
  FileOutput,
  Image as ImageIcon,
  Import,
  Layers,
  LoaderCircle,
  Music,
  PackageOpen,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useText } from '../language';
import { gameAssetPath } from '../../projects/design.mjs';
import {registerCandidate,type CandidateResult as Result} from './assetCandidates';
import {isGuest} from './api';
import { enabled } from '../../projects/connectors.mjs';
import { AudienceToggle, DirectionButton, useArtPrompt } from './DesignAccess';
import { briefText } from '../../projects/brief.mjs';
import { useLanguage } from '../language';
import {
  uid,
  request,
  projectPath,
  download,
  message,
  upload,
  type DesignAsset,
  type AssetVersion,
} from './api';
import { importAudio, saveSamples, useAudition, useCues } from './sound-preview';
import { events, checkWave, sampleRate } from '../../projects/hotaru-audio.mjs';
import { Waveform } from './Waveform';
import { soundInfo, starterMix } from '../../projects/sounds.mjs';
import type { SoundEvent } from './api';
import { useProviders, imageChoice, type ImageProvider } from './ProviderState';
import { ImageSelect, normaliseImage } from './ImageProvider';
import { Dialog, Field, ImageInput, Picture } from './ui';
import { projectImages } from './HudReference';
import type { Workspace } from './workspace';
import './assets.css';
const AssetBatch=lazy(()=>import('./AssetBatch'));
const Model = lazy(() =>
  import('../components/InteractiveGlbStage').then((m) => ({ default: m.InteractiveGlbStage })),
);
const kinds = { image: 'Image', model: '3D model', sprite: 'Sprite', audio: 'Audio' } as const;
const icons = { image: ImageIcon, model: Box, sprite: Layers, audio: Music };
type Kind = DesignAsset['kind'];
type Tools = { agy: boolean; codex: boolean; blender: boolean; gemini: string | null };

type Ticket = { ticket: string; folder: string };
type Props = { w: Workspace; darkMode: boolean; audioOnly?: boolean };
const soundPresets = {
  music: 'String loop',
  river: 'Flowing water',
  step: 'Wood block',
  talk: 'Chime',
  light: 'Bell',
  wish: 'Plucked strings',
  close: 'Soft click',
} as const;

function SoundCandidate({
  w,
  busy,
  close,
  add,
}: {
  w: Workspace;
  busy: boolean;
  close: () => void;
  add: (sound: Float32Array, name: string) => void;
}) {
  const ui = useText();
  const mix = w.plan.sounds?.draft ?? starterMix;
  const cueName = (event: SoundEvent) => ui(w.usesSoundMix ? soundInfo[event].title : soundPresets[event]);
  const [key, change] = useState<SoundEvent>('light');
  const [error, fail] = useState('');
  const { tracks, failure } = useCues(w.id, mix);
  const { playing, stop, audition } = useAudition(mix, tracks, fail);
  const track = tracks[key];
  return (
    <Dialog title={ui('Sounds Lab')} close={close}>
      <div className="sf-stack">
        <label className="sf-field">
          {ui(w.usesSoundMix ? 'Sound from draft' : 'Sound preset')}
          <select
            aria-label={ui(w.usesSoundMix ? 'Sound from draft' : 'Sound preset')}
            value={key}
            onChange={(e) => {
              stop();
              change(e.target.value as SoundEvent);
            }}
          >
            {events.map((event) => (
              <option key={event} value={event}>
                {cueName(event)}
                {w.usesSoundMix ? ' · ' + mix.events[event].instrument : ''}
              </option>
            ))}
          </select>
        </label>
        {w.usesSoundMix && (
          <small>{ui('Save a WAV copy of the selected cue. Changes to the mix stay in Sounds.')}</small>
        )}
        {(failure || error) && (
          <p role="alert" className="problem">
            {failure || error}
          </p>
        )}
        <div className="sf-line">
          <button className="sf-btn" onClick={() => audition(key)} disabled={!track}>
            {playing ? ui('Stop') : ui('Preview')}
          </button>
          <button
            className="sf-btn primary push"
            disabled={busy || !track}
            onClick={() => {
              if (track) add(track, cueName(key));
            }}
          >
            {ui('Save audio candidate')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function NewAsset({ w, close, audioOnly }: { w: Workspace; close: () => void; audioOnly: boolean }) {
  const ui = useText();
  const [kind, choose] = useState<Kind>(audioOnly ? 'audio' : 'image'),
    [name, rename] = useState(''),
    [brief, write] = useState(''),
    [scene, link] = useState('');
  return (
    <Dialog title={ui(audioOnly ? 'New sound' : 'New asset')} close={close}>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const id = uid();
          const section = w.plan.storyboard?.find((r) => r.scene === scene)?.section;
          const asset: DesignAsset = {
            id,
            kind,
            name: name.trim(),
            brief,
            versions: [],
            selected: null,
            scenes: scene ? [scene] : [],
            sections: section ? [section] : [],
          };
          w.edit((plan) => ({ ...plan, assets: [asset, ...(plan.assets ?? [])] }));
          if (audioOnly) w.selectAudio(id);
          else w.selectAsset(id);
          close();
        }}
      >
        {!audioOnly && (
          <div className="as-types">
            {(Object.keys(kinds) as Kind[]).map((k) => {
              const Icon = icons[k];
              return (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => choose(k)}>
                  <Icon />
                  {ui(kinds[k])}
                </button>
              );
            })}
          </div>
        )}
        <Field focus label={ui(audioOnly ? 'Sound name' : 'Asset name')} value={name} update={rename} />
        <Field label={ui('Design brief')} value={brief} rows={4} update={write} />
        <label className="sf-field">
          {ui('Scene')}
          <select aria-label={ui('Scene')} value={scene} onChange={(e) => link(e.target.value)}>
            <option value="">{ui('No link')}</option>
            {w.plan.scenes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        <button className="sf-btn primary" disabled={!name.trim()}>
          <Plus />
          {ui(audioOnly ? 'Create sound' : 'Create asset')}
        </button>
      </form>
    </Dialog>
  );
}
export default function AssetLibrary({ w, darkMode, audioOnly = false }: Props) {
  const ui = useText();
  const [adding, add] = useState(false),
    [query, filter] = useState('');
  const settings = useProviders();
  const [batch,openBatch]=useState(false);
  const capabilities = settings.catalog?.tools;
  const tools = capabilities && {
    codex: capabilities.codex && enabled(w.plan, 'codex', 'image'),
    agy: capabilities.agy && enabled(w.plan, 'agy', 'image'),
    gemini: enabled(w.plan, 'gemini') ? capabilities.gemini : null,
    blender: capabilities.blender && enabled(w.plan, 'blender'),
  };
  const assets = w.plan.assets ?? [];
  const list = audioOnly ? assets.filter((a) => a.kind === 'audio') : assets;
  const current = audioOnly ? w.audioAsset : (list.find((a) => a.id === w.asset) ?? list[0]);
  const selectAsset = audioOnly ? w.selectAudio : w.selectAsset;
  const [removing, remove] = useState('');
  const menu=useItemMenu(ui('Asset actions'),list,a=>[
    {label:ui('Open asset'),icon:Box,run:()=>selectAsset(a.id)},
    {label:ui('Link current selection'),icon:Layers,run:()=>linkSelection({kind:'asset',id:a.id})},
    {label:ui('Create task'),icon:Plus,run:()=>w.startTask({title:a.name,note:a.brief,target:{kind:'asset',id:a.id}})},
    {label:ui('Delete asset'),icon:Trash2,danger:true,run:()=>{selectAsset(a.id);remove(a.id)}}
  ]);
  const Icon = audioOnly ? Music : Box;
  const newItem = (
    <button className="sf-btn primary" disabled={assets.length >= 300} onClick={() => add(true)}>
      <Plus />
      {ui(audioOnly ? 'New sound' : 'New asset')}
    </button>
  );
  return (
    <div className="workbench as-root">
      <header className="sf-line">
        <Icon />
        <h2>{ui(audioOnly ? 'Sounds' : 'Asset library')}</h2>
        {audioOnly && <button className="sf-btn" onClick={() => w.showMixer(true)}>{ui('Event mixer')}</button>}
        {!audioOnly && (
          <button className="chat-link" onClick={() => w.showAssetLibrary(false)}>
            {ui('Character sprites')}
          </button>
        )}
        <button className="sf-btn push" onClick={() => w.deliveryPanel(true)}>
          <PackageOpen />
          {ui('Engine files')}
        </button>
        {!audioOnly && !isGuest && list.some(a=>a.kind!=='audio'&&!w.policy.hidden.has(a.id)) &&
          <button className="sf-btn" onClick={()=>openBatch(true)}><Layers/>{ui('Asset batch')}</button>}
        {newItem}
      </header>
      <div className="as-content">
        {list.length > 0 && (
          <aside className="as-browser">
            <label className="sf-line">
              <Search />
              <input
                type="search"
                placeholder={ui(audioOnly ? 'Search sounds…' : 'Search assets…')}
                aria-label={ui(audioOnly ? 'Search sounds' : 'Search assets')}
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            {(Object.keys(kinds) as Kind[]).map((k) => {
              const sub = list.filter(
                (a) =>
                  a.kind === k && (a.name + ' ' + a.brief).toLowerCase().includes(query.trim().toLowerCase()),
              );
              const Icon = icons[k];
              return sub.length ? (
                <div key={k}>
                  <h4>
                    {ui(kinds[k])} · {sub.length}
                  </h4>
                  {sub.map((a) => (
                    <button
                      key={a.id}
                      draggable
                      data-reference-source="asset"
                      data-reference-id={a.id}
                      data-reference-asset={a.id}
                      data-human-only={w.policy.hidden.has(a.id)}
                      aria-pressed={a === current}
                      {...menu.trigger(a.id)}
                      onClick={() => selectAsset(a.id)}
                    >
                      <Icon />
                      <span>
                        <b>{a.name || ui('Untitled')}</b>
                        <small>
                          {a.selected
                            ? ui('Selected for export')
                            : a.versions.length
                              ? ui('In review')
                              : ui('Brief only')}
                        </small>
                      </span>
                      {a === current && <ChevronRight />}
                    </button>
                  ))}
                </div>
              ) : null;
            })}
          </aside>
        )}
        {current ? (
          <AssetEditor w={w} asset={current} darkMode={darkMode} key={current.id} tools={tools}
            removing={removing===current.id} handled={()=>remove('')} />
        ) : (
          <div className="as-blank">
            <Icon />
            <h2>{ui(audioOnly ? 'No sounds yet' : 'Start with an asset brief')}</h2>
            <small>
              {ui(
                audioOnly
                  ? 'Add a sound to import audio or create a local WAV.'
                  : 'Describe an asset now and choose its game file later.',
              )}
            </small>
          </div>
        )}
      </div>
      {menu.panel}
      {batch && <Suspense fallback={null}><AssetBatch w={w} active={current?.id} close={()=>openBatch(false)}/></Suspense>}
      {adding && (
        <NewAsset
          w={w}
          audioOnly={audioOnly}
          close={() => {
            filter('');
            add(false);
          }}
        />
      )}
    </div>
  );
}
const urlOf = (project: string, v: AssetVersion) =>
  projectPath(project) + '/' + { png: 'images', glb: 'models', wav: 'samples' }[v.format] + '/' + v.blob;
function FilePreview({
  project,
  version,
  darkMode,
}: {
  project: string;
  version: AssetVersion;
  darkMode: boolean;
}) {
  const [pcm, setPcm] = useState<Int16Array>();
  const [url, show] = useState(''),
    [problem, fail] = useState('');
  const ui = useText();
  useEffect(() => {
    if (version.format === 'png') return;
    const ctrl = new AbortController();
    let link = '';
    request(urlOf(project, version), undefined, ctrl.signal)
      .then((r) => r.blob())
      .then(async (blob) => {
        if (version.format === 'wav') {
          const bytes = await blob.arrayBuffer();
          if (!checkWave(new Uint8Array(bytes))) throw Error(ui('Invalid audio file.'));
          if (!ctrl.signal.aborted) setPcm(new Int16Array(bytes, 44));
        }
        if (!ctrl.signal.aborted) {
          link = URL.createObjectURL(blob);
          show(link);
        }
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) fail(message(e));
      });
    return () => {
      ctrl.abort();
      if (link) URL.revokeObjectURL(link);
    };
  }, [project, version]);
  if (version.format === 'png') return <Picture id={project} blob={version.blob} alt={version.name} />;
  if (problem) return <p className="problem">{problem}</p>;
  if (!url) return <small>{ui('Loading…')}</small>;
  if (version.format === 'wav')
    return (
      <div className="as-audio">
        <div className="sf-line spread">
          <b>{version.name}</b>
          <small>
            {pcm && (pcm.length / sampleRate).toFixed(2) + ' s · ' + sampleRate / 1000 + ' kHz · WAV'}
          </small>
        </div>
        <Waveform pcm={pcm} />
        <audio aria-label={version.name} controls preload="metadata" src={url} />
      </div>
    );
  return (
    <Suspense fallback={<LoaderCircle className="animate-spin" />}>
      <Model glbPath={url} darkMode={darkMode} />
    </Suspense>
  );
}
function AssetEditor({
  w,
  asset: a,
  removing,
  handled,
  tools,
  darkMode,
}: {
  w: Workspace;
  asset: DesignAsset;
  removing:boolean;
  handled:()=>void;
  tools?: Tools;
  darkMode: boolean;
}) {
  const { ui, language } = useLanguage();
  const models = a.kind === 'model',
    audio = a.kind === 'audio',
    image = !models && !audio;
  const [picked, select] = useState(a.versions.at(-1)?.id ?? '');
  const newest = a.versions.at(-1)?.id;
  // The editor can remain open while Chat adds a local candidate. Show it
  // immediately without changing the version selected for engine export.
  useEffect(() => select(newest ?? ''), [newest]);
  const version = a.versions.find((v) => v.id === picked) ?? a.versions.at(-1);
  const [panel, open] = useState<
    'audio' | 'build' | 'handoff' | 'remove' | 'reference' | 'source' | 'compare'
  >();
  const [busy, wait] = useState(false),
    [issue, fail] = useState(''),
    [status, tell] = useState('');
  const input = useRef<HTMLInputElement>(null),
    work = useRef<AbortController | null>(null);
  const [shape, setShape] = useState('lantern'),
    [palette, setPalette] = useState('cedar'),
    [height, size] = useState(1.7);
  const providers = useProviders();
  const [override, choose] = useState<ImageProvider>();
  const provider =
    image && !providers.localOnly
      ? (override ?? imageChoice(providers.prefs.image, tools, w.plan))
      : 'manual';
  const importFirst = models
    ? providers.prefs.model3d === 'manual' || !tools?.blender
    : audio
      ? providers.prefs.audio === 'manual'
      : provider === 'manual';
  const [prompt, write] = useState(''),
    [include, attach] = useState(false);
  const direction = useArtPrompt(w.plan, prompt, !audio, {
    label: a.kind + ' ' + a.name, scope: [w.id, w.project.revision, a.id, provider].join('/'), change: write,
  });
  const [useGuidePhoto, chooseGuidePhoto] = useState(false);
  const hidden = w.policy.hidden.has(a.id);
  const hasReference = !!a.reference && !w.policy.media.has(a.reference);
  const guidePhoto = useGuidePhoto ? direction.active?.blob : undefined;
  const picture = guidePhoto ?? (include && hasReference ? a.reference : undefined);
  const tooLong = direction.text.length > 8192;
  const canShare = !busy && !hidden && !tooLong && !!prompt.trim() && !direction.choice.blocked;
  const key = 'studio-asset-session:' + w.id + ':' + a.id;
  const [ticket, session] = useState<Ticket | undefined>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? undefined;
    } catch {
      return undefined;
    }
  });
  const path = projectPath(w.id);
  const format = models ? 'glb' : audio ? 'wav' : 'png';
  const linked = w.plan.scenes.filter((s) => a.scenes.includes(s.id));
  const full = a.versions.length >= 48;
  function edit(patch: Partial<DesignAsset>, batch = '') {
    w.edit(
      (plan) => ({
        ...plan,
        assets: plan.assets?.map((row) => (row.id === a.id ? { ...row, ...patch } : row)),
      }),
      batch ? 'asset:' + a.id + batch : '',
    );
  }
  function change(panel?: Parameters<typeof open>[0]) {
    if (work.current) return;
    fail('');
    tell('');
    open(panel);
    if (panel === 'handoff') {
      const text = briefText({
        purpose: models ? 'model' : audio ? 'notes' : 'image',
        language,
        goal: '',
        criteria: '',
        engine: w.plan.delivery,
        selected: [{ title: a.name, body: a.brief, kind: 'asset' }],
        passage: '',
      });
      write(a.generationPrompt ?? text.slice(0, 8192));
      direction.reset();
      chooseGuidePhoto(false);
      attach(hasReference && !a.generationPrompt);
      choose(undefined);
    }
  }
  useEffect(() => {
    if (w.reviewAsset !== a.id) return;
    w.reviewAssetPrompt(undefined);
    if (!hidden && a.generationPrompt) change('handoff');
  }, [w.reviewAsset, a.id]);
  useEffect(()=>{
    if(!removing)return;
    handled();
    change('remove');
  },[removing]);
  function candidate(
    result: Result,
    origin: AssetVersion['source'],
    name: string,
    instructions = '',
    reference?: string,
  ) {
    const {version,added}=registerCandidate(w,a,result,origin,name,instructions,reference);
    select(version.id);
    open(undefined);
    tell(ui(added?'Candidate saved.':'Existing version selected.'));
  }
  async function perform(fn: (signal: AbortSignal) => Promise<void>) {
    if (work.current) return;
    const task = new AbortController();
    work.current = task;
    wait(true);
    tell('');
    fail('');
    try {
      await fn(task.signal);
    } catch (e) {
      if (!task.signal.aborted) fail(message(e));
    } finally {
      work.current = null;
      wait(false);
    }
  }
  useEffect(() => () => work.current?.abort(), []);
  async function service(action: string, payload: object, signal: AbortSignal) {
    const saved = await w.editor.flush();
    if (saved.plan !== w.plan) throw Error(ui('Reopen the saved project before applying changes.'));
    return request(path + '/assets/' + action, { ...payload, asset: a.id, revision: saved.revision }, signal);
  }
  function importFile(file?: File) {
    if (!file) return;
    void perform(async (signal) => {
      let blob;
      if (models) {
        if (file.size > 16 * 1024 * 1024) throw Error(ui('Select a GLB up to 16 MB.'));
        const data = await request(path + '/models', new Blob([file], { type: 'model/gltf-binary' }), signal);
        blob = (await data.json()).blob;
      } else if (audio) blob = (await importAudio(w.id, file)).sample;
      else blob = (await upload(w.id, file, a.kind === 'sprite')).blob;
      signal.throwIfAborted();
      candidate(
        { blob },
        'manual',
        file.name,
        panel === 'handoff' ? direction.text : '',
        panel === 'handoff' ? picture : undefined,
      );
    });
  }
  function operate(action: 'build' | 'generate' | 'edit' | 'collect' | 'handoff') {
    void perform(async (signal) => {
      const brief = {
        prompt,
        exception: direction.choice.exception,
        includeImage: !!picture && !guidePhoto,
        direction: direction.active?.id,
        directionImage: !!guidePhoto,
      };
      const payload = {
        build: { model: { shape, palette, height } },
        generate: { ...brief, provider, consent: true, requestId: uid() },
        handoff: brief,
        edit: { version: version?.id },
        collect: { ticket: ticket?.ticket },
      }[action];
      if (action === 'generate' || action === 'handoff') direction.choice.reset();
      const response = await service(action, payload, signal);
      if (action === 'handoff') {
        download(a.name + '-brief.zip', await response.blob());
        return;
      }
      const result = await response.json();
      signal.throwIfAborted();
      if (result.encoded) {
        result.blob = (await normaliseImage(w.id, result, signal)).blob;
        signal.throwIfAborted();
      }
      if (result.ticket) {
        session(result);
        open(undefined);
        try {
          sessionStorage.setItem(key, JSON.stringify(result));
        } catch {}
        return;
      }
      const origin = action === 'build' || action === 'edit' ? 'blender' : provider;
      candidate(
        result,
        origin,
        action === 'build' ? shape + ' · ' + height + ' m' : a.name,
        action === 'build' ? JSON.stringify({ shape, palette, height }) : direction.text,
        action === 'generate' ? picture : undefined,
      );
    });
  }
  function storyArt() {
    if (!version || version.format !== 'png') return;
    const links = w.plan.storyboard?.filter((l) => a.scenes.includes(l.scene)) ?? [];
    w.edit((p) => ({
      ...p,
      scenes: p.scenes.map((s) => (a.scenes.includes(s.id) ? { ...s, image: version.blob } : s)),
      boards: p.boards.map((b) => ({
        ...b,
        cards: b.cards.map((c) =>
          links.some((l) => l.card === c.id) ? { ...c, image: version.blob, kind: 'image_ref' as const } : c,
        ),
      })),
    }));
    tell(ui('Artwork linked. Undo to restore the previous images.'));
  }
  const validHeight = Number.isFinite(height) && height >= 0.25 && height <= 16;
  const unavailable =
    provider === 'gemini'
      ? !tools?.gemini
      : provider === 'codex'
        ? !tools?.codex
        : provider === 'agy'
          ? !tools?.agy
          : false;
  const warning = issue && (
    <p className="problem" role="alert">
      {issue}
    </p>
  );
  const messages = (
    <>
      {busy && (
        <div className="sf-line">
          <LoaderCircle className="animate-spin" />
          {ui('Working…')}
          <button
            className="chat-link push"
            onClick={() => {
              work.current?.abort();
              open(undefined);
            }}
          >
            {ui('Cancel')}
          </button>
        </div>
      )}
      {warning}
      {status && <small role="status">{status}</small>}
    </>
  );
  const Icon = icons[a.kind];
  return (
    <>
      <div className="as-center" data-human-only={hidden}>
        <div className="sf-line">
          <b>{a.name}</b>
          {version && (
            <select
              className="push"
              aria-label={ui('Candidate version')}
              value={version.id}
              onChange={(e) => select(e.target.value)}
            >
              {a.versions.map((v, i) => (
                <option key={v.id} value={v.id}>
                  v{i + 1} · {v.source} {v.id === a.selected ? '✓' : ''}
                </option>
              ))}
            </select>
          )}
          {image && a.reference && version && (
            <button className="sf-btn" onClick={() => change('compare')}>
              {ui('Compare')}
            </button>
          )}
        </div>
        <div className="as-preview">
          {version ? (
            <FilePreview project={w.id} version={version} key={version.id} darkMode={darkMode} />
          ) : (
            <div className="as-blank">
              <Icon />
              <b>{ui('No candidates yet')}</b>
              <span>{ui('Add a file or prepare a generation prompt.')}</span>
            </div>
          )}
        </div>
        <div className="sf-line as-actions">
          <input
            type="file"
            hidden
            ref={input}
            aria-label={ui('Candidate file')}
            accept={models ? '.glb' : audio ? 'audio/*' : 'image/png,image/jpeg,image/webp'}
            onChange={(e) => {
              importFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            className={'sf-btn' + (importFirst ? ' primary' : '')}
            disabled={busy || full}
            onClick={() => input.current?.click()}
          >
            <Import />
            {ui('Import')} {models ? 'GLB' : audio ? ui('Audio') : ui('Image')}
          </button>
          <button
            className={'sf-btn' + (image && !importFirst && !hidden ? ' primary' : '')}
            disabled={busy || hidden}
            title={hidden ? ui('Human only') : undefined}
            onClick={() => change('handoff')}
          >
            <FileOutput />
            {ui('Prompt & handoff')}
          </button>
          {audio && (
            <button
              className={'sf-btn' + (!importFirst ? ' primary' : '')}
              disabled={busy || full}
              onClick={() => change('audio')}
            >
              <Music />
              {ui('Sounds Lab')}
            </button>
          )}
          {models && (
            <button
              className={'sf-btn' + (!importFirst ? ' primary' : '')}
              disabled={busy || !tools?.blender || full}
              onClick={() => change('build')}
            >
              <Box />
              {ui('Build in Blender')}
            </button>
          )}
          {version && models && (
            <button className="sf-btn" disabled={!tools?.blender || busy} onClick={() => operate('edit')}>
              {ui('Edit in Blender')}
            </button>
          )}
          {version && (
            <button
              className="sf-btn push"
              onClick={() =>
                void perform(async (signal) =>
                  download(
                    a.name + '.' + format,
                    await (await request(urlOf(w.id, version), undefined, signal)).blob(),
                  ),
                )
              }
            >
              <Download />
              {format.toUpperCase()}
            </button>
          )}
        </div>
        {ticket && (
          <div className="as-ticket">
            <small>{ticket.folder}</small>
            <button className="sf-btn" disabled={busy || full} onClick={() => operate('collect')}>
              {models ? ui('Collect GLB') : ui('Collect PNG')}
            </button>
          </div>
        )}
        {!panel && messages}
      </div>
      <aside className="as-detail" data-human-only={hidden} data-reference-asset={a.id}>
        <div className="sf-line">
          <Icon />
          <b>{ui(kinds[a.kind])}</b>
          <ReferenceButton plan={w.plan} kind="asset" id={a.id} title={a.name || ui('Untitled')} />
          <button
            className="ic push"
            aria-label={ui('Undo')}
            disabled={!w.editor.canUndo || busy}
            onClick={() => w.editor.step(true)}
          >
            <RotateCcw />
          </button>
          <button
            className="ic"
            aria-label={ui('Delete asset')}
            disabled={busy}
            onClick={() => change('remove')}
          >
            <Trash2 />
          </button>
        </div>
        <Field
          label={ui(audio ? 'Sound name' : 'Asset name')}
          value={a.name}
          update={(name) => edit({ name }, 'name')}
        />
        <Field
          label={ui('Design brief')}
          value={a.brief}
          rows={4}
          update={(brief) => edit({ brief }, 'brief')}
        />
        <div className="da-asset-line">
          {!audio && <DirectionButton w={w} />}
          <AudienceToggle w={w} scope="asset" id={a.id} compact />
        </div>
        <button className="as-reference" onClick={() => change('reference')}>
          {a.reference ? <Picture id={w.id} blob={a.reference} alt="" /> : <ImageIcon />}
          {a.reference ? ui('Change reference') : ui('Add reference')}
        </button>
        <details>
          <summary>
            {ui('Linked to')} · {a.scenes.length + a.sections.length}
          </summary>
          {(['scenes', 'sections'] as const).map((k) => (
            <div key={k}>
              <h4>{k === 'scenes' ? ui('Canvas · Flow') : ui('Game Bible')}</h4>
              {w.plan[k].map((row) => (
                <label className="sf-line" key={row.id}>
                  <input
                    type="checkbox"
                    checked={a[k].includes(row.id)}
                    onChange={(e) =>
                      edit({ [k]: e.target.checked ? [...a[k], row.id] : a[k].filter((id) => id !== row.id) })
                    }
                  />
                  {row.title}
                </label>
              ))}
            </div>
          ))}
        </details>
        {version && (
          <>
            <small>
              {version.name} · {version.blob.slice(0, 9)}
            </small>
            <Field
              label={ui('Source and licence')}
              max={500}
              value={version.credit}
              update={(credit) =>
                edit(
                  { versions: a.versions.map((v) => (v === version ? { ...v, credit } : v)) },
                  'credit:' + version.id,
                )
              }
            />
            {!!version.prompt && (
              <details>
                <summary>{ui('Saved prompt')}</summary>
                <p>{version.prompt}</p>
              </details>
            )}
            <button
              className={'sf-btn ' + (a.selected === version.id ? '' : 'primary')}
              disabled={busy}
              aria-pressed={version.id === a.selected}
              onClick={() =>
                edit({
                  selected: version.id === a.selected ? null : version.id,
                  fileStem: a.fileStem || a.name || 'asset',
                })
              }
            >
              <Check />
              {a.selected === version.id ? ui('Selected for export') : ui('Select for export')}
            </button>
            {version.id === a.selected && (
              <button type="button" className="as-export-path" onClick={() => w.deliveryPanel(true)}>
                <small>{ui('Target game file')}</small>
                <code>{gameAssetPath(a, w.plan.delivery) ?? ui('Choose a target engine')}</code>
              </button>
            )}
            {image && linked.length > 0 && (
              <button className="sf-btn" onClick={storyArt}>
                {ui('Use in storyboard')} · {linked.length}
              </button>
            )}
          </>
        )}
        <button className="chat-link" onClick={() => w.editObject({ mode: 'pin', source: a.id })}>
          {ui('Add to Canvas')}
        </button>
        {w.plan.sections
          .filter((s) => s.object?.asset === a.id)
          .map((s) => (
            <button className="chat-link" key={s.id} onClick={() => w.editObject({ mode: 'edit', id: s.id })}>
              <Box />
              {s.title}
            </button>
          ))}
        <button
          className="chat-link"
          onClick={() => w.startTask({ title: a.name, note: a.brief, target: { kind: 'asset', id: a.id } })}
        >
          <Plus />
          {ui('Create task')}
        </button>
        <button
          className="chat-link"
          onClick={() => w.openBrief({ ids: [a.id], purpose: models ? 'model' : image ? 'image' : 'notes' })}
        >
          {ui('Export brief')}
        </button>
      </aside>
      {panel === 'remove' && (
        <Dialog title={ui('Delete asset')} close={() => change()}>
          <div className="sf-stack">
            <p>
              {a.name} · {a.versions.length} {ui('versions')}
            </p>
            <p>{ui('Exported game files will remain in place.')}</p>
            {w.plan.sections.some((s) => s.object?.asset === a.id) && (
              <p>
                {ui('These objects will lose their asset link')} ·{' '}
                {w.plan.sections
                  .filter((s) => s.object?.asset === a.id)
                  .map((s) => s.title)
                  .join(', ')}
              </p>
            )}
            <button
              className="sf-btn danger"
              onClick={() => w.edit((p) => ({ ...p, assets: p.assets?.filter((row) => row.id !== a.id) }))}
            >
              {ui('Delete asset')}
            </button>
          </div>
        </Dialog>
      )}
      {panel === 'reference' && (
        <Dialog title={ui('Reference')} close={() => change()}>
          <div className="sf-stack">
            <div className="sf-line">
              <ImageInput
                id={w.id}
                label={ui('Upload image')}
                done={(reference) => {
                  edit({ reference });
                  change();
                }}
              />
              {a.reference && (
                <button
                  className="chat-link"
                  onClick={() => {
                    edit({ reference: undefined });
                    change();
                  }}
                >
                  {ui('Unlink reference')}
                </button>
              )}
            </div>
            <div className="gu-icon-choices">
              {projectImages(w.plan).map((r) => (
                <button
                  key={r.blob}
                  onClick={() => {
                    edit({ reference: r.blob });
                    change();
                  }}
                >
                  <Picture id={w.id} blob={r.blob} alt="" />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          </div>
        </Dialog>
      )}
      {panel === 'compare' && version && a.reference && (
        <Dialog title={ui('Compare')} close={() => change()} wide>
          <div className="compare-previews">
            <Picture id={w.id} blob={a.reference} alt={ui('Reference')} />
            <Picture id={w.id} blob={version.blob} alt={version.name} />
          </div>
        </Dialog>
      )}
      {panel === 'audio' && (
        <SoundCandidate
          w={w}
          busy={busy}
          close={() => change()}
          add={(data, name) =>
            void perform(async (signal) => {
              const { sample } = await saveSamples(w.id, data);
              signal.throwIfAborted();
              candidate({ blob: sample }, 'local', name);
            })
          }
        />
      )}
      {panel === 'build' && (
        <Dialog title={ui('Build in Blender')} close={() => change()}>
          <div className="sf-stack">
            <label className="sf-field">
              {ui('Model template')}
              <select
                aria-label={ui('Model template')}
                value={shape}
                onChange={(e) => {
                  setShape(e.target.value);
                  size(['gate', 'altar'].includes(e.target.value) ? 4 : e.target.value === 'chest' ? 1 : 1.7);
                }}
              >
                <option value="lantern">{ui('Stone lantern')}</option>
                <option value="gate">{ui('Shrine gate')}</option>
                <option value="altar">{ui('Temple altar')}</option>
                <option value="chest">{ui('Treasure chest')}</option>
              </select>
            </label>
            <label className="sf-field">
              {ui('Material palette')}
              <select
                aria-label={ui('Material palette')}
                value={palette}
                onChange={(e) => setPalette(e.target.value)}
              >
                <option value="cedar">{ui('Cedar')}</option>
                <option value="indigo">{ui('Indigo')}</option>
                <option value="vermilion">{ui('Vermilion')}</option>
              </select>
            </label>
            <label className="sf-field">
              {ui('Height in metres')}
              <input
                type="number"
                value={height || ''}
                min={0.25}
                step={0.05}
                max={16}
                onChange={(e) => size(Number(e.target.value))}
              />
            </label>
            <button
              className="sf-btn primary"
              disabled={busy || !validHeight}
              onClick={() => operate('build')}
            >
              {ui('Create GLB locally')}
            </button>
            {messages}
          </div>
        </Dialog>
      )}
      {panel === 'handoff' && (
        <Dialog title={ui('Prompt & handoff')} close={() => change()} wide>
          <div className="sf-stack">
            <b>
              {ui('Asset')} · {a.name}
            </b>
            {image &&
              (providers.localOnly ? (
                <small>{ui('The host allows Local planner only.')}</small>
              ) : (
                <ImageSelect value={provider} onChange={choose} tools={tools} disabled={busy} />
              ))}
            <Field label={ui('Generation prompt')} rows={6} max={8192} value={prompt} update={write} />
            {direction.control}
            {tooLong && (
              <small className="problem">{ui('Shorten the prompt or disable the art direction.')}</small>
            )}
            {direction.active?.blob ? (
              <div className="da-picture-choice">
                <label className="sf-field">
                  {ui('Reference image')}
                  <select
                    aria-label={ui('Reference image')}
                    value={guidePhoto ? 'guide' : picture ? 'asset' : 'none'}
                    onChange={(e) => {
                      attach(e.target.value === 'asset');
                      chooseGuidePhoto(e.target.value === 'guide');
                    }}
                  >
                    <option value="none">{ui('Text prompt only')}</option>
                    {hasReference && <option value="asset">{ui('Asset reference')}</option>}
                    <option value="guide">{ui('Art direction image')}</option>
                  </select>
                </label>
                {picture && <Picture id={w.id} blob={picture} alt={ui('Reference image')} />}
              </div>
            ) : (
              hasReference && (
                <label className="sf-line">
                  <input type="checkbox" checked={include} onChange={(e) => attach(e.target.checked)} />
                  {ui('Include reference image')}
                </label>
              )
            )}
            {a.reference && !hasReference && <small>{ui('Human-only image excluded')}</small>}
            {(direction.active || direction.hasRules) && !direction.choice.blocked && (
              <details className="da-exact" open={!!a.generationPrompt}>
                <summary>{ui('Prompt preview')}</summary>
                <pre>{direction.text}</pre>
              </details>
            )}
            {provider === 'agy' && (
              <p>
                {ui(
                  'Open a separate AGY session with the brief and selected image. Ask it to save candidate.png, then collect the result here.',
                )}
              </p>
            )}
            {unavailable && (
              <small>
                {ui('This provider is unavailable. You can still copy the prompt or download the handoff.')}
              </small>
            )}
            <div className="sf-line wrap">
              <button
                className="sf-btn"
                disabled={!canShare}
                onClick={() =>
                  void perform(async () => {
                    await navigator.clipboard.writeText(direction.text);
                    direction.choice.reset();
                    tell(ui('Copied'));
                  })
                }
              >
                <FileOutput />
                {ui('Copy prompt')}
              </button>
              <button className="sf-btn" disabled={busy || full} onClick={() => input.current?.click()}>
                <Import />
                {ui('Import result')}
              </button>
              <button className="sf-btn" disabled={!canShare} onClick={() => operate('handoff')}>
                <Download />
                {ui('Handoff ZIP')}
              </button>
              {provider !== 'manual' && (
                <button
                  className="sf-btn primary push"
                  disabled={!canShare || full || unavailable}
                  onClick={() => operate('generate')}
                >
                  <Sparkles />
                  {provider === 'agy'
                    ? ui('Open in AGY')
                    : provider === 'gemini'
                      ? ui(a.generationPrompt ? 'Generate once with Gemini' : 'Generate with Gemini')
                      : ui(a.generationPrompt ? 'Generate once with Codex' : 'Generate with Codex')}
                </button>
              )}
            </div>
            {messages}
          </div>
        </Dialog>
      )}
    </>
  );
}
