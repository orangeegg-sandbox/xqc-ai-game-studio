import { useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Download,
  FileCheck2,
  FileJson,
  Layers,
  Play,
  Plug,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useText } from '../language';
import { engineNames } from '../../projects/design.mjs';
import {
  compareValues,
  convert,
  exportValues,
  guardSpec,
  inspectValues,
  installPlugin,
  pluginManifest,
  enabled,
} from '../../projects/connectors.mjs';
import { valueCatalog } from '../../projects/values.mjs';
import { artGuide } from '../../projects/art-direction.mjs';
import { api, download, message, projectPath, request, uid, upload, type Plan, type Review } from './api';
import type { Workspace } from './workspace';
import { Dialog } from './ui';
import { serviceText } from './serviceText';
import { playerWindow, verifiedPlayer } from './Engine';
import { valueDraft, finishDraft } from './ValueLinks';
import './plugins.css';

type Connector = NonNullable<Plan['connectors']>[number];
type CheckResult = Connector['checks'][number];
type Spec = Connector['manifest'];
type Tool = NonNullable<Plan['disabledTools']>[number];
const apps = { codex: 'Codex', gemini: 'Gemini', agy: 'AGY', blender: 'Blender', aseprite: 'Aseprite' };
const kinds = { data: 'Data file', source: 'Source constants', runtime: 'Runtime report' } as const;
const results = {
  match: 'Matches',
  changed: 'Changed',
  unchecked: 'Not checked',
  blocked: 'Unavailable',
} as const;
function saveJSON(name: string, data: unknown) {
  download(name, new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
}

export default function Plugins({ w }: { w: Workspace }) {
  const ui = useText();
  const p = w.plan,
    all = p.connectors ?? [];
  const [selected, choose] = useState(all[0]?.manifest.id ?? '');
  const [pending, review] = useState<Spec>();
  const [issue, fail] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const close = () => w.showPlugins(false);
  const selectedPlugin = all.find((c) => c.manifest.id === selected);
  function activate(manifest: Spec) {
    try {
      const connectors = installPlugin(w.editor.latest.current.plan, manifest);
      w.edit((q) => ({ ...q, connectors }));
      choose(manifest.id);
      review(undefined);
      fail('');
    } catch {
      fail(ui('Check the plugin name, version and fields.'));
    }
  }
  async function read(f?: File) {
    if (!f) return;
    try {
      if (f.size > 64000) throw Error();
      const spec = pluginManifest.parse(JSON.parse(await f.text()));
      if (all.some((c) => c.manifest.id === spec.id)) {
        fail(ui('Plugin already installed.'));
        return;
      }
      review(spec);
      fail('');
    } catch {
      fail(ui('Choose a valid Studio values plugin JSON.'));
    }
  }
  return (
    <Dialog title={ui('Project plugins')} close={close} wide>
      <div className="vp-root">
        <div className="vp-tabs" role="group" aria-label={ui('Plugins')}>
          <button type="button" aria-pressed={!selected} onClick={() => choose('')}>
            <Plug />
            {ui('Built-in tools')}
          </button>
          {all.map((c) => (
            <button
              key={c.manifest.id}
              aria-pressed={selected === c.manifest.id}
              onClick={() => choose(c.manifest.id)}
            >
              <Layers />
              {c.manifest.name}
              {!c.enabled && <small>{ui('Off')}</small>}
            </button>
          ))}
          <input
            hidden
            type="file"
            accept=".json,application/json"
            ref={file}
            aria-label={ui('Plugin manifest')}
            onChange={(e) => {
              void read(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="push"
            disabled={all.length >= 24}
            onClick={() => file.current?.click()}
          >
            <Upload />
            {ui('Install from JSON')}
          </button>
        </div>
        {issue && (
          <p className="problem" role="alert">
            {serviceText(issue)}
          </p>
        )}
        {selectedPlugin ? (
          <Mapping key={selected} w={w} plugin={selectedPlugin} done={() => choose('')} />
        ) : (
          <>
            <div>
              <h3>{ui('Tools allowed for this project')}</h3>
              <small>{ui('Allowing a tool does not install it, sign in or start a job.')}</small>
            </div>
            <div className="vp-tools">
              {(Object.keys(apps) as Tool[]).map((key) => (
                <label key={key} className="sf-line">
                  <input
                    type="checkbox"
                    aria-label={apps[key]}
                    checked={enabled(p, key)}
                    disabled={w.agentBusy}
                    onChange={(e) => {
                      const active = e.target.checked;
                      w.edit((plan) => {
                        const list = new Set(plan.disabledTools);
                        if (active) list.delete(key);
                        else list.add(key);
                        return { ...plan, disabledTools: [...list] };
                      });
                    }}
                  />
                  <b>{apps[key]}</b>
                  <small className="push">
                    {ui(
                      key === 'codex'
                        ? 'Chat and images'
                        : key === 'gemini'
                          ? 'Image generation'
                          : key === 'agy'
                            ? 'Prompt handoff'
                            : key === 'blender'
                              ? 'Models and FBX'
                              : 'Sprite editing',
                    )}
                  </small>
                </label>
              ))}
            </div>
            <div className="vp-note">
              <ShieldCheck />
              <div>
                <b>{ui('Engine value plugins')}</b>
                <p>
                  {ui(
                    'Install a list of fields to share with a game. Plugins cannot run scripts or choose a game folder.',
                  )}
                </p>
                <div className="sf-line wrap">
                  {!all.some((c) => c.manifest.id === guardSpec.id) && (
                    <button type="button" className="sf-btn" onClick={() => review(guardSpec)}>
                      <Box />
                      {ui('Add Lantern Guard')}
                    </button>
                  )}
                  <button
                    className="pl-link"
                    onClick={() => saveJSON('lantern-guard.studio-plugin.json', guardSpec)}
                  >
                    {ui('Download example manifest')}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
        <div className="sf-line">
          <button className="sf-btn primary push" onClick={close}>
            {ui('Done')}
          </button>
        </div>
      </div>
      {pending && (
        <Dialog title={ui('Install value plugin')} close={() => review(undefined)}>
          <div className="sf-stack">
            <h3>
              {pending.name} · v{pending.version}
            </h3>
            <small>{pending.engines.map((k) => engineNames[k]).join(' · ')}</small>
            <div className="vp-keys">
              {pending.fields.map((f) => (
                <span key={f.key}>
                  {f.key} · {f.type} {f.unit}
                </span>
              ))}
            </div>
            <p>
              {ui(
                'This adds a disabled data mapping to this project. Choose the properties before enabling it.',
              )}
            </p>
            <div className="sf-line">
              <button className="sf-btn" onClick={() => review(undefined)}>
                {ui('Cancel')}
              </button>
              <button className="sf-btn primary push" onClick={() => activate(pending)}>
                {ui('Install plugin')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}

function Mapping({ w, plugin: c, done }: { w: Workspace; plugin: Connector; done: () => void }) {
  const { manifest: m } = c;
  const p = w.plan,
    ui = useText();
  const [engine, setEngine] = useState<CheckResult['engine']>(
    p.delivery && m.engines.includes(p.delivery.kind) ? p.delivery.kind : m.engines[0],
  );
  const [issue, fail] = useState(''),
    [busy, wait] = useState(false),
    [deleting, confirm] = useState(false);
  const [staged, stage] = useState<CheckResult>();
  const receipt = staged ?? c.checks.find((q) => q.engine === engine);
  const input = useRef<HTMLInputElement>(null);
  const capture = useRef<HTMLInputElement>(null);
  const draft = useMemo(() => valueDraft(p), [p]);
  const catalog = useMemo(
    () => Array.from(valueCatalog(draft).values()).filter((row) => !w.policy.hidden.has(row.section.id)),
    [draft, w.policy],
  );
  const rows = compareValues(draft, c, receipt) as {
    slot: Spec['fields'][number];
    row?: { field: { id: string }; section: { id: string } };
    value?: string | number;
    problem?: string;
    state: keyof typeof results;
    actual?: string | number;
  }[];
  const filled = rows.every((r) => !r.problem),
    ready = c.enabled && filled;
  const demo = m.id === guardSpec.id && ['three', 'godot'].includes(engine);
  function edit(data: Partial<Connector>) {
    if (w.editor.latest.current.plan !== p)
      return fail(ui('Reopen the saved project before applying changes.'));
    const next = {
      ...draft,
      connectors: draft.connectors!.map((x) => (x.manifest.id === m.id ? { ...x, ...data } : x)),
    };
    w.change(finishDraft(p, next));
    stage(undefined);
    fail('');
  }
  async function read(f?: File) {
    if (!f) return;
    wait(true);
    fail('');
    try {
      if (f.size > 512 * 1024) throw Error(ui('Choose a file smaller than 512 KB.'));
      const report = inspectValues(p, w.id, m.id, engine, f.name, await f.text()) as CheckResult;
      if (w.editor.latest.current.plan !== p)
        throw Error(ui('Reopen the saved project before applying changes.'));
      stage(report);
    } catch (e) {
      fail(
        e instanceof SyntaxError || (e instanceof Error && e.name === 'ZodError')
          ? ui('Check the file type and values.')
          : message(e),
      );
    } finally {
      wait(false);
    }
  }
  async function compare(f?: File) {
    if (!f || !ready) return;
    wait(true);
    fail('');
    try {
      const guide = artGuide(p);
      const { blob } = await upload(w.id, f);
      const existing = p.reviews.find((r) => r.id === c.review && !r.hudScreen);
      if (w.editor.latest.current.plan !== p)
        throw Error(ui('Reopen the saved project before applying changes.'));
      if ((existing && existing.versions.length >= 300) || (!existing && p.reviews.length >= 500))
        throw Error(ui('The review is full.'));
      const sections = Array.from(new Set(rows.flatMap((r) => (r.row ? [r.row.section.id] : []))));
      if (guide && !sections.includes(guide.id)) sections.push(guide.id);
      if (!sections.length) throw Error(ui('Choose a shared section.'));
      const review: Review = existing
        ? structuredClone(existing)
        : {
            id: uid(),
            name: m.name + ' · ' + ui('Game values'),
            route: 'arrival',
            sections,
            scenes: [],
            target: null,
            approved: null,
            active: null,
            notes: [],
            versions: [],
          };
      if (!existing && guide?.blob) {
        review.target = uid();
        review.versions.push({
          id: review.target,
          label: guide.title,
          blob: guide.blob,
          created: Date.now(),
          captureId: null,
          side: 'A',
          source: 'reference',
        });
      }
      review.active = uid();
      review.versions.push({
        id: review.active,
        label: engineNames[engine] + ' · ' + f.name.slice(0, 130),
        blob,
        created: Date.now(),
        captureId: null,
        side: 'B',
        source: 'manual',
      });
      w.edit((plan) => ({
        ...plan,
        reviews: existing
          ? plan.reviews.map((r) => (r.id === review.id ? review : r))
          : [...plan.reviews, review],
        connectors: plan.connectors?.map((x) => (x.manifest.id === m.id ? { ...x, review: review.id } : x)),
      }));
      await w.editor.flush();
      w.deliveryPanel(false);
      w.showPlugins(false);
      w.openReview(review.id);
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  async function launch(play: boolean) {
    const tab = play ? playerWindow() : null;
    if (play && !tab) {
      fail(ui('Allow pop-ups to open the story preview.'));
      return;
    }
    wait(true);
    fail('');
    try {
      const project = await w.editor.flush();
      if (project.plan !== p) throw Error(ui('Reopen the saved project before applying changes.'));
      const payload = { revision: project.revision, plugin: m.id, engine };
      const path = projectPath(w.id) + '/plugins/';
      if (tab) {
        const result = await api<{ url: string }>(path + 'play', payload);
        tab.location.replace(verifiedPlayer(result.url).href);
      } else {
        const res = await request(path + 'starter', payload);
        download(engine + '-guard-test.zip', await res.blob());
      }
    } catch (e) {
      tab?.close();
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="vp-map" disabled={busy}>
      <div className="sf-line wrap">
        <label className="sf-line">
          <input
            type="checkbox"
            checked={c.enabled}
            disabled={!filled && !c.enabled}
            onChange={(e) => edit({ enabled: e.target.checked })}
          />
          <b>{ui('Enabled')}</b>
        </label>
        <small>v{m.version}</small>
        <select
          className="vp-engine"
          aria-label={ui('Plugin engine')}
          value={engine}
          onChange={(e) => {
            setEngine(e.target.value as CheckResult['engine']);
            stage(undefined);
            fail('');
          }}
        >
          {m.engines.map((kind) => (
            <option key={kind} value={kind}>
              {engineNames[kind]}
            </option>
          ))}
        </select>
        <button className="pl-link push" onClick={() => saveJSON(m.id + '.studio-plugin.json', m)}>
          <Download />
          {ui('Manifest')}
        </button>
        <button className="ic danger" aria-label={ui('Remove plugin')} onClick={() => confirm(true)}>
          <Trash2 />
        </button>
      </div>
      <div className="vp-rows">
        <div className="vp-row vp-heading">
          <span>{ui('Game field')}</span>
          <span>{ui('Game Bible property')}</span>
          <span>{ui('Design')}</span>
          <span>{ui('Checked')}</span>
        </div>
        {rows.map(({ slot, row, value, problem, state, actual }) => (
          <div key={slot.key} className="vp-row" data-state={state}>
            <div>
              <b>{slot.label}</b>
              <small title={slot.key}>{slot.key}</small>
            </div>
            <select
              aria-label={ui('Bind') + ' · ' + slot.key}
              value={row?.field.id ?? ''}
              onChange={(e) => {
                const links = { ...c.links };
                if (e.target.value) links[slot.key] = e.target.value;
                else delete links[slot.key];
                edit({ links });
              }}
            >
              <option value="">
                {problem === 'Human only' ? ui('Human only') : ui('Choose a property')}
              </option>
              {catalog
                .filter((o) => {
                  if (o.field.id === row?.field.id) return true;
                  try {
                    convert(o.field.value, slot);
                    return true;
                  } catch {
                    return false;
                  }
                })
                .map((o) => (
                  <option key={o.field.id} value={o.field.id}>
                    {o.label}
                  </option>
                ))}
            </select>
            <span title={problem ? serviceText(problem) : String(value)}>
              {problem ? '—' : String(value)}
            </span>
            <span title={ui(results[state as keyof typeof results])}>
              {actual === undefined || problem ? '—' : String(actual)}
            </span>
          </div>
        ))}
      </div>
      {!filled && <small>{ui('Map each field to a compatible shared property.')}</small>}
      {receipt && (
        <div className="vp-proof">
          <div className="sf-line wrap">
            <FileCheck2 />
            <b>{ui(kinds[receipt.kind])}</b>
            <span className="cx-cut">{receipt.file}</span>
            <span className="push">
              {rows.filter((r) => r.state === 'match').length} / {rows.length} {ui('matches')}
            </span>
          </div>
          <small>
            {new Date(receipt.at).toLocaleString()} · {ui('Snapshot only. Recheck after changing the game.')}
          </small>
          <div className="sf-line">
            {staged ? (
              <>
                <button className="pl-link" onClick={() => stage(undefined)}>
                  {ui('Cancel')}
                </button>
                <button
                  className="sf-btn primary push"
                  disabled={!ready}
                  onClick={() => edit({ checks: [...c.checks.filter((r) => r.engine !== engine), staged] })}
                >
                  <Check />
                  {ui('Save check')}
                </button>
              </>
            ) : (
              <button
                className="pl-link"
                onClick={() => edit({ checks: c.checks.filter((r) => r.engine !== engine) })}
              >
                {ui('Forget check')}
              </button>
            )}
          </div>
        </div>
      )}
      <div className="sf-line wrap">
        <button
          className="sf-btn"
          disabled={!ready}
          onClick={() => saveJSON('studio-values-' + m.id + '.json', exportValues(p, w.id, m.id, engine))}
        >
          <FileJson />
          {ui('Download values')}
        </button>
        <button className="sf-btn" disabled={!ready} onClick={() => input.current?.click()}>
          <FileCheck2 />
          {ui('Check game file')}
        </button>
        <button className="sf-btn" disabled={!ready || !!staged} onClick={() => capture.current?.click()}>
          {ui('Compare capture')}
        </button>
        <input
          type="file"
          hidden
          ref={capture}
          aria-label={ui('Game capture file')}
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            void compare(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <input
          type="file"
          ref={input}
          hidden
          aria-label={ui('Game value file')}
          accept=".json,.ts,.js,.mjs,.gd,.cpp,.cs,.h"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {demo && (
          <button className="sf-btn" disabled={!ready} onClick={() => launch(false)}>
            <Download />
            {engine === 'three' ? ui('Three.js test') : ui('Godot test')}
          </button>
        )}
        {demo && engine === 'three' && (
          <button className="sf-btn primary" disabled={!ready} onClick={() => launch(true)}>
            <Play />
            {ui('Play guard test')}
          </button>
        )}
      </div>
      <small>
        {ui(
          'Check a Studio JSON file, runtime report or source constants. Only matched fields and the filename are saved.',
        )}
      </small>
      {issue && (
        <p className="problem" role="alert">
          {serviceText(issue)}
        </p>
      )}
      {deleting && (
        <Dialog title={ui('Remove plugin')} close={() => confirm(false)}>
          <div className="sf-stack">
            <p>
              {ui(
                'Remove these mappings and saved checks? The Game Bible and game files will stay in place.',
              )}
            </p>
            <div className="sf-line">
              <button className="sf-btn" onClick={() => confirm(false)}>
                {ui('Cancel')}
              </button>
              <button
                className="sf-btn danger push"
                onClick={() => {
                  w.edit((plan) => ({
                    ...plan,
                    connectors: plan.connectors?.filter((entry) => entry.manifest.id !== m.id),
                  }));
                  done();
                }}
              >
                {ui('Confirm deletion')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </fieldset>
  );
}
