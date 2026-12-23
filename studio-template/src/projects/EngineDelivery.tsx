import { useEffect, useRef, useState } from 'react';
import { Check, Download, FileBox, FolderOpen, LoaderCircle, RefreshCw, RotateCcw } from 'lucide-react';
import { unzipSync } from 'fflate';
import { defaultEngine, engineSchema, engineNames } from '../../projects/design.mjs';
import { checkPackage, inspectFolder, installPackage, restorePackage } from '../../projects/folder-sync.mjs';
import type { Workspace } from './workspace';
import { request, projectPath, download, message, type EngineProfile } from './api';
import { useText } from '../language';
import { Dialog } from './ui';
import { playerWindow, verifiedPlayer } from './Engine';
import './delivery.css';

type Folder = FileSystemDirectoryHandle;
type Entry = { path: string; status: string; expected: string | null; after: string };
type Output = Awaited<ReturnType<typeof checkPackage>>;
type Restore = Awaited<ReturnType<typeof installPackage>>;
type Run = { root: Folder; rows: Restore };
type Pick = Window & { showDirectoryPicker?: (o: { mode: 'readwrite' }) => Promise<Folder> };
const typeLabels = {
  image: 'Images',
  model: '3D models',
  sprite: 'Sprites',
  audio: 'Audio',
  story: 'Story data',
} as const;
const states = { new: 'New', same: 'Up to date', conflict: 'Conflict', update: 'Update' } as const;
const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB';
type Props = { w: Workspace };
export default function EngineDelivery({ w }: Props) {
  const [last, remember] = useState<Run>();
  if (!w.deliveryOpen) return null;
  return <Delivery w={w} last={last} remember={remember} />;
}
function Delivery({ w, last, remember }: Props & { last?: Run; remember: (r?: Run) => void }) {
  const ui = useText();
  const [config, configure] = useState<EngineProfile>(w.plan.delivery ?? defaultEngine('three'));
  const [story, includeStory] = useState(!!w.plan.scenes.length),
    [rooms, includeRooms] = useState(false),
    [mix, includeMix] = useState(false),
    [hud, includeHud] = useState(false);
  const [plugins, setPlugins] = useState<string[]>([]);
  const [picks, include] = useState(new Set(w.plan.assets?.filter((a) => a.selected).map((a) => a.id)));
  const [characters, choose] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false),
    [problem, fail] = useState(''),
    [notice, tell] = useState('');
  const [root, setRoot] = useState<Folder>();
  const [preview, inspect] = useState<Entry[]>([]);
  const [pack, setPack] = useState<{ data: Output; zip: Blob; revision: string }>();
  const [confirm, authorize] = useState<'write' | 'restore'>();
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const schema = engineSchema.safeParse(config);
  const profile = config.kind;
  const dirty = pack && (w.editor.dirty || w.project.revision !== pack.revision);
  const blocked = !!dirty || preview.some((r) => r.status === 'conflict');
  const updates = preview.filter((r) => r.status === 'new' || r.status === 'update');
  const disabled =
    !schema.success ||
    (!picks.size && !Object.values(characters).some(Boolean) && !mix && !hud && !story && !plugins.length);
  const close = () => {
    if (!busy) w.deliveryPanel(false);
  };
  function clear() {
    inspect([]);
    setPack(undefined);
    setRoot(undefined);
    fail('');
    tell('');
  }
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (running.current) return;
    const control = new AbortController();
    running.current = control;
    wait(true);
    fail('');
    tell('');
    try {
      await task(control.signal);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') fail(message(e));
    } finally {
      wait(false);
      running.current = null;
      authorize(undefined);
    }
  }
  async function saveProfile() {
    if (!schema.success) throw Error(ui('Check the game folders.'));
    const old = w.editor.latest.current.plan;
    if (JSON.stringify(old.delivery) !== JSON.stringify(schema.data))
      w.edit((p) => ({ ...p, delivery: schema.data }));
    const requested = w.editor.latest.current.plan;
    const saved = await w.editor.flush();
    if (requested !== saved.plan) throw Error(ui('Reopen the saved project before applying changes.'));
    return saved;
  }
  function prepare(starter = false, play = false) {
    if (!schema.success) return;
    const tab = play ? playerWindow() : undefined;
    if (play && !tab) {
      fail(ui('Allow pop-ups to open the story preview.'));
      return;
    }
    void run(async (signal) => {
      try {
        const saved = await saveProfile();
        const res = await request(
          projectPath(w.id) + (play ? '/delivery/play' : '/delivery'),
          {
            revision: saved.revision,
            target: play ? 'three' : starter ? profile : 'files',
            story,
            rooms: story && rooms,
            mix,
            hud,
            assets: [...picks],
            plugins: play ? [] : plugins,
            characters: Object.values(characters).filter(Boolean),
          },
          signal,
        );
        if (play && tab) {
          const result = await res.json();
          signal.throwIfAborted();
          tab.location.replace(verifiedPlayer(result.url).href);
          return;
        }
        const zip = await res.blob();
        signal.throwIfAborted();
        if (saved !== w.editor.latest.current)
          throw Error(ui('The project changed. Prepare the files again.'));
        if (starter) {
          download(profile === 'unreal' ? 'unreal-import-kit.zip' : profile + '-story-preview.zip', zip);
          return;
        }
        const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
        const data = await checkPackage(w.id, schema.data, files);
        setPack({ data, zip, revision: saved.revision });
      } catch (error) {
        tab?.close();
        throw error;
      }
    });
  }
  function scan(folder?: Folder) {
    if (!pack) return;
    void run(async () => {
      const dir = folder ?? (await (window as Pick).showDirectoryPicker!({ mode: 'readwrite' }));
      inspect([]);
      setRoot(undefined);
      const scanned = await inspectFolder(dir, pack.data);
      setRoot(dir);
      inspect(scanned);
    });
  }
  function commit() {
    void run(async () => {
      if (confirm === 'restore' && last) {
        await restorePackage(last.root, last.rows);
        remember(undefined);
        tell(ui('Last install restored.'));
        if (pack && root) inspect(await inspectFolder(root, pack.data));
      } else if (confirm === 'write' && root && pack && !blocked && updates.length) {
        if ((await w.editor.flush()).revision !== pack.revision)
          throw Error(ui('The project changed. Prepare the files again.'));
        const latest = await request(projectPath(w.id));
        if ((await latest.json()).revision !== pack.revision)
          throw Error(ui('The project changed. Prepare the files again.'));
        const rows = await installPackage(root, pack.data, preview);
        remember({ rows, root });
        inspect(await inspectFolder(root, pack.data));
        tell(ui('Files verified in the selected folder.'));
      }
    });
  }
  return (
    <Dialog title={ui('Engine files')} wide close={close}>
      <fieldset className="dl-panel sf-stack" disabled={busy}>
        <div className="sf-line dl-head">
          <FileBox />
          <select
            aria-label={ui('Target engine')}
            value={profile}
            disabled={!!pack}
            onChange={(e) => {
              configure(defaultEngine(e.target.value));
              setPlugins([]);
              clear();
            }}
          >
            {Object.entries(engineNames).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {!pack && (
            <button
              type="button"
              className="chat-link"
              disabled={!schema.success || JSON.stringify(config) === JSON.stringify(w.plan.delivery)}
              onClick={() =>
                void run(async () => {
                  await saveProfile();
                  tell(ui('Engine settings saved.'));
                })
              }
            >
              {ui('Save engine settings')}
            </button>
          )}
          {pack && (
            <button className="chat-link" onClick={clear}>
              {ui('Edit selection')}
            </button>
          )}
          {last && (
            <button className="chat-link push" onClick={() => authorize('restore')}>
              <RotateCcw />
              {ui('Undo last install')}
            </button>
          )}
        </div>
        {!pack ? (
          <div className="dl-setup">
            <section className="sf-stack">
              <b>{ui('Game folders')}</b>
              {(Object.keys(typeLabels) as (keyof EngineProfile['folders'])[]).map((k) => (
                <label className="sf-field" key={k}>
                  {ui(typeLabels[k])}
                  <input
                    aria-label={ui(typeLabels[k])}
                    value={config.folders[k]}
                    onChange={(e) =>
                      configure({ ...config, folders: { ...config.folders, [k]: e.target.value } })
                    }
                  />
                </label>
              ))}
              {!schema.success && (
                <p role="alert" className="problem">
                  {ui(
                    'Use relative folders without dots. Unity starts with Assets and Unreal starts with Content.',
                  )}
                </p>
              )}
              <small>
                {profile === 'unreal'
                  ? ui(
                      'FBX and textures are source files. Import them in Unreal Editor to create native assets.',
                    )
                  : profile === 'unity'
                    ? ui('Blender converts selected models to FBX. Unity owns the .meta files.')
                    : ui('Static GLB, PNG, WAV and JSON files use the folders above.')}
              </small>
            </section>
            <section className="sf-stack">
              <div className="sf-line spread">
                <b>{ui('Include in export')}</b>
                <button type="button" className="chat-link" onClick={() => w.showPlugins(true)}>
                  {ui('Plugins')}
                </button>
              </div>
              {w.plan.connectors
                ?.filter((c) => c.enabled && c.manifest.engines.includes(profile))
                .map((c) => (
                  <label className="sf-line" key={c.manifest.id}>
                    <input
                      type="checkbox"
                      checked={plugins.includes(c.manifest.id)}
                      onChange={(e) =>
                        setPlugins(
                          e.target.checked
                            ? [...plugins, c.manifest.id]
                            : plugins.filter((id) => id !== c.manifest.id),
                        )
                      }
                    />
                    {ui('Game values')} · {c.manifest.name}
                  </label>
                ))}
              <label className="sf-line">
                <input
                  type="checkbox"
                  checked={story}
                  disabled={!w.plan.scenes.length}
                  onChange={(e) => includeStory(e.target.checked)}
                />
                {ui('Story and routes')} · {w.plan.scenes.length}
              </label>
              {story && w.plan.scenes.some((s) => s.room) && (
                <label className="sf-line">
                  <input type="checkbox" checked={rooms} onChange={(e) => includeRooms(e.target.checked)} />
                  {ui('Room layouts and placements')}
                </label>
              )}
              {w.plan.hud && (
                <label className="sf-line">
                  <input type="checkbox" checked={hud} onChange={(e) => includeHud(e.target.checked)} />
                  {ui('Game UI draft')}
                </label>
              )}
              {w.plan.sounds && (
                <label className="sf-line">
                  <input type="checkbox" checked={mix} onChange={(e) => includeMix(e.target.checked)} />
                  {ui('Sound mix draft')}
                </label>
              )}
              {(w.plan.assets ?? []).map((asset) => (
                <label className="sf-line dl-asset" key={asset.id}>
                  <input
                    type="checkbox"
                    disabled={!asset.selected}
                    checked={picks.has(asset.id)}
                    onChange={(e) => {
                      const s = new Set(picks);
                      if (e.target.checked) s.add(asset.id);
                      else s.delete(asset.id);
                      include(s);
                    }}
                  />
                  <span>{asset.name}</span>
                  <small className="push">
                    {asset.selected
                      ? 'v' + (asset.versions.findIndex((v) => v.id === asset.selected) + 1)
                      : ui('No selection')}
                  </small>
                </label>
              ))}
              {(w.plan.sprites?.characters ?? []).map((c) => (
                <label className="sf-field" key={c.id}>
                  {c.name}
                  <select
                    value={characters[c.id] ?? ''}
                    onChange={(e) => choose({ ...characters, [c.id]: e.target.value })}
                  >
                    <option value="">{ui('Skip')}</option>
                    {c.versions.map((v, i) => (
                      <option key={v.id} value={v.id}>
                        v{i + 1} · {v.origin}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              {!w.plan.assets?.some((a) => a.selected) && (
                <small>{ui('Choose a version in the asset library to include its game file.')}</small>
              )}
            </section>
          </div>
        ) : (
          <>
            <div className="dl-list" aria-label={ui('Game files')}>
              {Object.entries(pack.data.files).map(([path, data]) => {
                const state = preview.find((r) => r.path === path)?.status as keyof typeof states | undefined;
                return (
                  <div className="sf-line" key={path}>
                    <code>{path}</code>
                    <small className="push">{formatSize((data as Uint8Array).length)}</small>
                    {state && <b data-state={state}>{ui(states[state])}</b>}
                  </div>
                );
              })}
            </div>
            {root && (
              <div className="sf-line">
                <FolderOpen />
                <b>{root.name}</b>
                <button className="chat-link push" onClick={() => scan(root)}>
                  <RefreshCw />
                  {ui('Check files')}
                </button>
              </div>
            )}
            {blocked && (
              <p role="alert" className="problem">
                {dirty
                  ? ui('The project changed. Prepare the files again.')
                  : ui('Local edits detected. No files will be overwritten.')}
              </p>
            )}
          </>
        )}
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        {notice && <small role="status">{notice}</small>}
        <div className="dl-actions sf-line">
          {!pack ? (
            <>
              {story && w.plan.start && (
                <button disabled={disabled} className="sf-btn" onClick={() => prepare(true, true)}>
                  {ui('Play story preview')}
                </button>
              )}
              {profile === 'unreal' && (
                <button className="sf-btn" disabled={disabled} onClick={() => prepare(true)}>
                  <Download />
                  {ui('Unreal import kit')}
                </button>
              )}
              {['three', 'godot', 'unity'].includes(profile) && (
                <button
                  className="sf-btn"
                  disabled={disabled || !story || !w.plan.start}
                  onClick={() => prepare(true)}
                >
                  <Download />
                  {ui('Standalone story preview')}
                </button>
              )}
              <button className="sf-btn primary push" disabled={disabled} onClick={() => prepare()}>
                {ui('Prepare files')}
              </button>
            </>
          ) : (
            <>
              <button
                className="sf-btn"
                disabled={dirty}
                onClick={() => download(profile + '-game-files.zip', pack.zip)}
              >
                <Download />
                {ui('Download ZIP')}
              </button>
              {typeof (window as Pick).showDirectoryPicker === 'function' && (
                <button className="sf-btn" disabled={dirty} onClick={() => scan()}>
                  <FolderOpen />
                  {ui('Choose game folder')}
                </button>
              )}
              {root && (
                <button
                  className="sf-btn primary push"
                  disabled={blocked || !updates.length}
                  onClick={() => authorize('write')}
                >
                  <Check />
                  {ui('Install files')} · {updates.length}
                </button>
              )}
            </>
          )}
        </div>
      </fieldset>
      {busy && (
        <div className="sf-line" role="status">
          <LoaderCircle className="animate-spin" />
          {ui('Working…')}
        </div>
      )}
      {confirm && (
        <Dialog
          title={confirm === 'write' ? ui('Install files') : ui('Undo last install')}
          close={() => {
            if (!busy) authorize(undefined);
          }}
        >
          <div className="sf-stack">
            <b>{confirm === 'write' ? root?.name : last?.root.name}</b>
            <p>
              {confirm === 'write'
                ? ui('Only the listed files will change. Review the paths before writing.')
                : ui('Restore previous files and remove only unchanged files created by this install.')}
            </p>
            <div className="dl-list">
              {(confirm === 'write' ? updates : (last?.rows ?? [])).map((row) => (
                <code key={row.path}>{row.path}</code>
              ))}
            </div>
            <button className="sf-btn primary" disabled={busy} onClick={commit}>
              {confirm === 'write' ? ui('Confirm install') : ui('Confirm restore')}
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
