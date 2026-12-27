import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  ChevronRight,
  ImageIcon,
  ListChecks,
  LoaderCircle,
  Pause,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { useText } from '../language';
import { message, projectPath, request, uid, type DesignAsset } from './api';
import { useProviders } from './ProviderState';
import { useRuleChoice } from './RuleChoice';
import { normaliseImage } from './ImageProvider';
import { registerCandidate, type CandidateResult } from './assetCandidates';
import {
  assetProblems,
  savedBatch,
  setupBatch,
  type BatchRow,
  type Check as Report,
  type Setup,
  type Measurement,
} from './batchSettings';
import { Dialog, Picture } from './ui';
import type { Workspace } from './workspace';
import './asset-batch.css';

type Props = { w: Workspace; active?: string; close: () => void };
type Mode = 'single' | 'batch' | 'check';
type Result = CandidateResult & {
  encoded?: string;
  media?: string;
  ticket?: string;
  task?: string;
  credits?: number | null;
};
const label = { codex: 'Codex Image', gemini: 'Gemini API', meshy: 'Meshy CLI' };

function Controls({
  ruleChoice,
  w,
  settings,
  row,
  asset,
  update,
}: {
  ruleChoice: ReturnType<typeof useRuleChoice>;
  w: Workspace;
  settings: Setup;
  row: BatchRow;
  asset: DesignAsset;
  update: (patch: Partial<BatchRow>) => void;
}) {
  const ui = useText();
  const { reference, model, local, text, prompt, limit, art } = settings.details(asset, row);
  const { available, guide, palette, photos } = settings;
  const hasReference = !!asset.reference && !w.policy.media.has(asset.reference);
  const setPrompt = (generationPrompt: string) => {
    w.edit(
      (plan) => ({
        ...plan,
        assets: plan.assets?.map((a) => (a.id === asset.id ? { ...a, generationPrompt } : a)),
      }),
      'batch-prompt:' + asset.id,
    );
    if (row.done) update({});
  };
  return (
    <>
      <label className="sf-field">
        {ui('Generator')}
        <select
          aria-label={ui('Generator')}
          disabled={!!row.ticket}
          value={row.provider}
          onChange={(e) => update({ provider: e.target.value as BatchRow['provider'] })}
        >
          <option value="local">{ui(model ? 'Local · 3D relief' : 'Local · pixel art')}</option>
          {(['codex', 'gemini', 'meshy'] as const)
            .filter((k) => !model || k === 'meshy')
            .map((k) => (
              <option key={k} value={k} disabled={!available[k]}>
                {label[k]}
                {!available[k] ? ' · ' + ui('Unavailable') : ''}
              </option>
            ))}
        </select>
      </label>
      {!available[row.provider] && (
        <small className="problem">{ui('Check the provider installation and project permissions.')}</small>
      )}
      {row.ticket ? (
        <div className="ab-accepted">
          <b>{row.task ? ui('Submitted to Meshy') : ui('Check submission before retrying')}</b>
          <code>{row.task ?? row.ticket}</code>
          <small>{ui('Check result uses the existing task. Closing Studio does not cancel it.')}</small>
        </div>
      ) : (
        <>
          <div className="ab-source">
            {reference && <Picture id={w.id} blob={reference} alt={ui('Source image')} />}
            <label className="sf-field">
              {ui('Source image')}
              <select
                aria-label={ui('Source image')}
                value={row.source}
                onChange={(e) => update({ source: e.target.value })}
              >
                <option value="none">{ui(local ? 'Choose a PNG' : 'No image')}</option>
                {hasReference && <option value="reference">{ui('Asset reference')}</option>}
                {art?.blob && <option value="art">{ui('Art direction')}</option>}
                {photos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {row.source !== 'none' && !reference && (
                  <option value={row.source} disabled>
                    {ui('Unavailable')}
                  </option>
                )}
              </select>
            </label>
          </div>
          {guide && (!local || !!palette.length || !!guide.blob) && (
            <label className="ab-toggle">
              <input
                type="checkbox"
                checked={row.direction}
                onChange={(e) =>
                  update({
                    direction: e.target.checked,
                    colors: false,
                    source: row.source === 'art' ? 'none' : row.source,
                  })
                }
              />
              {ui('Art direction')} · {guide.title}
            </label>
          )}
          {row.direction && !guide && (
            <button className="sf-btn" onClick={() => update({ direction: false, colors: false })}>
              {ui('Remove unavailable guide')}
            </button>
          )}
          {local ? (
            <>
              <div className="ab-fields">
                <label className="sf-field">
                  {ui('Longest edge')}
                  <select
                    aria-label={ui('Longest edge')}
                    value={row.side}
                    onChange={(e) => update({ side: Number(e.target.value) })}
                  >
                    {[8, 16, 24, 32, 48, 64, 96, 128].map((s) => (
                      <option key={s} value={s}>
                        {s} px
                      </option>
                    ))}
                  </select>
                </label>
                {model && (
                  <label className="sf-field">
                    {ui('Depth')} · {row.depth}%
                    <input
                      type="range"
                      min={1}
                      max={50}
                      aria-label={ui('Depth')}
                      value={row.depth}
                      onChange={(e) => update({ depth: Number(e.target.value) })}
                    />
                  </label>
                )}
              </div>
              {!!palette.length && !!art && (
                <label className="ab-toggle">
                  <input
                    type="checkbox"
                    checked={row.colors}
                    onChange={(e) => update({ colors: e.target.checked })}
                  />
                  {ui('Match guide palette')} <Colors values={palette} />
                </label>
              )}
              <small>
                {ui(
                  model
                    ? 'Build a textured GLB from the opaque silhouette. A transparent PNG gives the clearest outline.'
                    : 'Downsample with crisp edges and a transparent background. The source file stays unchanged.',
                )}
              </small>
            </>
          ) : (
            <>
              {row.provider === 'meshy' && !model && (
                <label className="sf-field">
                  {ui('Image model')}
                  <select
                    aria-label={ui('Image model')}
                    value={row.model}
                    onChange={(e) => update({ model: e.target.value as BatchRow['model'] })}
                  >
                    <option>gpt-image-2</option>
                    <option>nano-banana-2</option>
                  </select>
                </label>
              )}
              {row.provider === 'meshy' && model && (
                <small>
                  {ui(
                    reference
                      ? 'Meshy T2.5 · textured from the image. The prompt guides the texture.'
                      : 'Meshy T2.5 · geometry preview without textures.',
                  )}
                </small>
              )}
              <label className="sf-field">
                <span className="sf-line">
                  {ui('Generation prompt')}
                  <small className={'push ' + (prompt.length > limit ? 'problem' : '')}>
                    {prompt.length} / {limit}
                  </small>
                </span>
                <textarea
                  aria-label={ui('Generation prompt')}
                  value={text}
                  onChange={(e) => setPrompt(e.target.value)}
                  maxLength={8192}
                  rows={4}
                />
              </label>
              {ruleChoice.control(setPrompt)}
              {(art || prompt !== text) && !ruleChoice.blocked && (
                <details>
                  <summary>{ui('Full prompt')}</summary>
                  <pre>{prompt}</pre>
                </details>
              )}
            </>
          )}
          {model && (
            <label className="sf-field">
              {ui('Triangle budget')}
              <input
                type="number"
                aria-label={ui('Triangle budget')}
                min={100}
                max={30000}
                defaultValue={row.triangles}
                onBlur={(e) => {
                  const value = Math.max(100, Math.min(30000, Math.round(+e.target.value)));
                  e.target.value = String(value);
                  if (value !== row.triangles) update({ triangles: value });
                }}
              />
            </label>
          )}
        </>
      )}
      {asset.versions.length >= 48 && <small className="problem">{ui('Candidate limit reached.')}</small>}
    </>
  );
}

function Colors({ values }: { values: string[] }) {
  return (
    <span className="ab-colors">
      {values.map((v) => (
        <i key={v} title={v} aria-label={v} style={{ backgroundColor: v }} />
      ))}
    </span>
  );
}
function Findings({
  r,
  a,
  report,
  width,
  height,
}: {
  r: BatchRow;
  a: DesignAsset;
  report?: Report;
  width: number;
  height: number;
}) {
  const ui = useText();
  const v = a.versions.at(-1);
  const stats = report?.version === v?.id ? report?.stats : undefined;
  if (!v) return <p>{ui('No candidates yet')}</p>;
  if (!stats) return <p>{ui('Run checks to inspect the latest candidates.')}</p>;
  const warnings = assetProblems(a, r, stats, width, height);
  return (
    <div className="ab-findings">
      <div className="sf-line">
        <b>
          v{a.versions.indexOf(v) + 1} · {v.name}
        </b>
        <small className="push">{v.source}</small>
      </div>
      {stats.width ? (
        <>
          <strong>
            {stats.width} × {stats.height} px
          </strong>
          <p>
            {ui('Opaque pixels')} · {stats.opaque}%
          </p>
          {!!stats.palette?.length && <Colors values={stats.palette} />}
          {stats.outside != null && (
            <p>
              {ui('Outside guide palette')} · {stats.outside}%
            </p>
          )}
        </>
      ) : (
        <>
          <strong>
            {stats.triangles?.toLocaleString()} {ui('triangles')}
          </strong>
          <p>
            {ui('Textures')} · {stats.textures} · {Math.round((stats.bytes ?? 0) / 1024)} KB
          </p>
          <p>
            {ui('Triangle budget')} · {r.triangles.toLocaleString()}
          </p>
        </>
      )}
      {warnings.length ? (
        warnings.map((s) => (
          <span key={s} className="ab-flag">
            {ui(s)}
          </span>
        ))
      ) : (
        <b className="sf-line">
          <Check />
          {ui('Checks passed')}
        </b>
      )}
    </div>
  );
}

export default function AssetBatch({ w, active, close }: Props) {
  const ui = useText(),
    p = useProviders(),
    key = 'studio:asset-batch:' + w.id;
  const setup = useMemo(
    () => setupBatch(w, p.catalog?.tools, p.prefs.image),
    [w.plan, p.catalog, p.prefs.image],
  );
  const { assets } = setup;
  const [rows, setRows] = useState(() => savedBatch(key, setup, active));
  const current = useRef(rows);
  const [focus, select] = useState(active ?? rows[0]?.id),
    [query, find] = useState('');
  const [checking, tab] = useState(false),
    [width, W] = useState(0),
    [height, H] = useState(0);
  const [reports, report] = useState<Record<string, Report>>({});
  const [persisted, remember] = useState(true),
    [pause, pausing] = useState(false);
  const [clear, confirm] = useState('');
  const [running, progress] = useState<{ id: string; index: number; total: number; mode: Mode }>();
  const stop = useRef<AbortController | null>(null),
    pauseAfter = useRef(false);
  const queue = rows.flatMap((r) => {
    const a = assets.find((item) => item.id === r.id);
    if (!a) return [];
    return r.done && !a.versions.some((v) => v.id === r.done)
      ? [{ ...r, done: undefined, credits: undefined }]
      : [r];
  });
  const local = queue.filter((r) => r.provider === 'local' && !r.done && !r.ticket);
  const asset = assets.find((a) => a.id === focus) ?? assets.find((a) => a.id === queue[0]?.id) ?? assets[0];
  const row = queue.find((r) => r.id === asset?.id);
  const persist = (next: BatchRow[]) => {
    current.current = next;
    setRows(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      remember(true);
    } catch {
      remember(false);
    }
  };
  useEffect(
    () => () => {
      stop.current?.abort();
    },
    [],
  );
  function patch(id: string, values: Partial<BatchRow>) {
    persist(current.current.map((r) => (r.id === id ? { ...r, ...values } : r)));
  }
  function update(values: Partial<BatchRow>) {
    if (!row) return;
    patch(row.id, { ...values, done: undefined, credits: undefined, started: false });
    report((old) => ({ ...old, [row.id]: {} }));
  }
  function toggle(a: DesignAsset, checked: boolean) {
    if (!checked && rows.some((r) => r.id === a.id && r.ticket)) return;
    select(a.id);
    persist(checked ? [...queue, setup.prepare(a)] : queue.filter((r) => r.id !== a.id));
  }
  function openCandidate(id: string) {
    w.selectAsset(id);
    close();
  }
  const setReport = (id: string, value: Report) => report((old) => ({ ...old, [id]: value }));
  async function run(mode: Mode, items: BatchRow[]) {
    if (stop.current || !items.length) return;
    const controller = new AbortController(),
      signal = controller.signal;
    stop.current = controller;
    pauseAfter.current = false;
    pausing(false);
    confirm('');
    let expected = w.plan;
    try {
      for (let i = 0; i < items.length; i++) {
        if (pauseAfter.current || signal.aborted) break;
        const r = items[i],
          id = r.id;
        const a = assets.find((a) => a.id === id);
        if (!a) continue;
        progress({ id, index: i + 1, total: items.length, mode });
        select(id);
        setReport(id, {});
        try {
          const saved = await w.editor.flush();
          signal.throwIfAborted();
          if (saved.plan !== expected) throw Error(ui('The project changed. Reopen the latest version.'));
          const post = async (action: string, data: object) =>
            (
              await request(
                projectPath(w.id) + '/assets/' + action,
                { asset: id, revision: saved.revision, ...data },
                signal,
              )
            ).json();
          if (mode === 'check') {
            const v = a.versions.at(-1);
            if (v) {
              const stats: Measurement = await post('inspect', { version: v.id });
              setReport(id, { version: v.id, stats });
            }
            continue;
          }
          const d = setup.details(a, r);
          if (!d.valid || (mode === 'batch' && !d.local))
            throw Error(ui('Review the generator, prompt and source image.'));
          patch(id, { started: true });
          let result: Result;
          if (d.local) {
            result = await post('pixels', { ...d.visual, useColors: r.colors, depth: r.depth, side: r.side });
          } else {
            if (mode !== 'single' || items.length !== 1)
              throw Error(ui('Review the generator, prompt and source image.'));
            const args = {
              ...d.visual,
              exception: ruleChoice.exception,
              provider: r.provider,
              prompt: d.text,
              requestId: uid(),
              consent: true,
            };
            ruleChoice.reset();
            if (r.provider === 'meshy') {
              let ticket = r.ticket;
              if (!ticket) {
                patch(id, { ticket: args.requestId });
                const accepted: { task: string; ticket: string } = await post('meshy', {
                  ...args,
                  model: r.model,
                  triangles: r.triangles,
                });
                ticket = accepted.ticket;
                patch(id, accepted);
              }
              result = await post('result', { ticket });
            } else {
              result = await post('generate', args);
              if (result.encoded) result.blob = (await normaliseImage(w.id, result, signal)).blob!;
            }
          }
          signal.throwIfAborted();
          if (w.editor.latest.current.plan !== expected)
            throw Error(ui('The project changed. Reopen the latest version.'));
          const added = registerCandidate(
            w,
            a,
            result,
            r.provider,
            a.name,
            d.prompt,
            d.reference,
            d.local ? d.credit : '',
          );
          expected = w.editor.latest.current.plan;
          await w.editor.flush();
          patch(id, {
            done: added.version.id,
            ticket: undefined,
            task: undefined,
            started: false,
            credits: result.credits ?? undefined,
          });
        } catch (e) {
          setReport(id, { error: signal.aborted ? ui('Stopped') : message(e) });
          if (w.editor.latest.current.plan !== expected) break;
        }
      }
    } finally {
      stop.current = null;
      progress(undefined);
      pausing(false);
    }
  }
  const subset = assets.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase()));
  const action = !!row && !!asset ? setup.details(asset, row) : undefined;
  const ruleChoice = useRuleChoice(action?.constraints?.conflicts ?? [], action?.text ?? '',
    [w.id, w.project.revision, row?.id, row?.source, row?.provider].join('/'));
  return (
    <Dialog
      title={ui('Asset batch')}
      wide
      close={() => {
        if (!stop.current) close();
      }}
    >
      <div className="ab-root">
        <div className="sf-line ab-tabs">
          <button className="sf-btn" aria-pressed={!checking} disabled={!!running} onClick={() => tab(false)}>
            <Sparkles />
            {ui('Generate')}
          </button>
          <button className="sf-btn" aria-pressed={checking} disabled={!!running} onClick={() => tab(true)}>
            <ListChecks />
            {ui('Consistency')}
          </button>
          <small className="push">
            {queue.length} / {assets.length} · {ui('Selected')}
          </small>
        </div>
        <div className="ab-main">
          <section className="ab-left">
            <label className="sf-line">
              <Search />
              <input
                aria-label={ui('Search assets')}
                placeholder={ui('Search assets…')}
                type="search"
                value={query}
                onChange={(e) => find(e.target.value)}
              />
            </label>
            <div className="sf-line">
              <button
                className="chat-link"
                disabled={!!running || !subset.length}
                onClick={() =>
                  persist([
                    ...queue,
                    ...subset.filter((a) => !queue.some((r) => r.id === a.id)).map(setup.prepare),
                  ])
                }
              >
                {ui('Select all')}
              </button>
              <button
                className="chat-link push"
                disabled={!!running || !queue.length}
                onClick={() => persist(queue.filter((r) => !!r.ticket))}
              >
                {ui('Clear selection')}
              </button>
            </div>
            <div className="ab-list">
              {subset.map((a) => {
                const r = queue.find((r) => r.id === a.id);
                const last = reports[a.id];
                const rep = last?.version && last.version !== a.versions.at(-1)?.id ? undefined : last;
                const issues = r && rep?.stats ? assetProblems(a, r, rep.stats, width, height) : [];
                const state = !r
                  ? ''
                  : rep?.error
                    ? ui('Needs attention')
                    : checking
                      ? !a.versions.length
                        ? ui('No candidates yet')
                        : rep?.stats
                          ? issues.length
                            ? ui(issues[0])
                            : ui('Checks passed')
                          : ui('Unchecked')
                      : r.ticket
                        ? ui('Check result')
                        : r.done
                          ? ui('Ready')
                          : r.started
                            ? ui('Interrupted')
                            : r.provider === 'local'
                              ? ui('Local')
                              : label[r.provider];
                const Icon = a.kind === 'model' ? Box : ImageIcon;
                return (
                  <div key={a.id} className="ab-item" data-active={asset?.id === a.id}>
                    <input
                      type="checkbox"
                      aria-label={ui('Select') + ' · ' + a.name}
                      checked={!!r}
                      disabled={!!running || !!r?.ticket}
                      onChange={(e) => toggle(a, e.target.checked)}
                    />
                    <button
                      onClick={() => {
                        select(a.id);
                        confirm('');
                      }}
                      aria-pressed={asset?.id === a.id}
                    >
                      {running?.id === a.id ? <LoaderCircle className="animate-spin" /> : <Icon />}
                      <span>
                        <b>{a.name || ui('Untitled')}</b>
                        <small className={rep?.error || issues.length ? 'problem' : ''}>{state}</small>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
          <section className="ab-right" key={asset?.id}>
            {!asset ? (
              <p>{ui('Choose an available asset.')}</p>
            ) : (
              <>
                <div className="sf-line">
                  <h3>{asset.name || ui('Untitled')}</h3>
                  {asset.versions.length > 0 && (
                    <button
                      className="chat-link push"
                      disabled={!!running}
                      onClick={() => openCandidate(asset.id)}
                    >
                      {ui('View asset')}
                      <ChevronRight />
                    </button>
                  )}
                </div>
                {!row ? (
                  <button className="sf-btn" disabled={!!running} onClick={() => toggle(asset, true)}>
                    {ui('Add to batch')}
                  </button>
                ) : checking ? (
                  <>
                    <div className="ab-fields">
                      {(
                        [
                          [ui('Target width'), width, W],
                          [ui('Target height'), height, H],
                        ] as const
                      ).map(([name, n, set]) => (
                        <label key={name} className="sf-field">
                          {name}
                          <input
                            type="number"
                            min="1"
                            max="4096"
                            placeholder={ui('Any')}
                            value={n || ''}
                            onChange={(e) => set(Math.min(4096, Math.max(0, Math.round(+e.target.value))))}
                          />
                        </label>
                      ))}
                    </div>
                    <Findings a={asset} r={row} report={reports[asset.id]} width={width} height={height} />
                    {!!setup.palette.length && (
                      <div>
                        {ui('Art direction')} <Colors values={setup.palette} />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <fieldset className="ab-controls" disabled={!!running}>
                      <Controls w={w} asset={asset} row={row} update={update} settings={setup} ruleChoice={ruleChoice} />
                      {row.ticket && (
                        <button
                          className="chat-link"
                          onClick={() => {
                            if (clear === row.id) {
                              update({ ticket: undefined, task: undefined });
                              confirm('');
                            } else confirm(row.id);
                          }}
                        >
                          {ui(clear === row.id ? 'Forget this task without cancelling it' : 'Forget task')}
                        </button>
                      )}
                      <div className="ab-action">
                        {row.done && (
                          <small role="status">
                            {ui('Candidate ready. Export selection unchanged.')}
                            {row.credits !== undefined ? ' · ' + row.credits + ' ' + ui('credits') : ''}
                          </small>
                        )}
                        <button
                          className={'sf-btn ' + (action?.local ? '' : 'primary')}
                          disabled={!action?.valid || !setup.available[row.provider] || clear === row.id || ruleChoice.blocked}
                          onClick={() => run('single', [row])}
                        >
                          <Sparkles />
                          {row.ticket
                            ? ui('Check result')
                            : row.provider === 'local'
                              ? ui('Build candidate')
                              : ui('Generate once') + ' · ' + label[row.provider]}
                        </button>
                      </div>
                    </fieldset>
                  </>
                )}
                {reports[asset.id]?.error && (
                  <p role="alert" className="problem">
                    {reports[asset.id].error}
                  </p>
                )}
              </>
            )}
          </section>
        </div>
        {!persisted && (
          <p role="alert" className="problem">
            {ui('Batch settings could not be saved in this browser.')}
          </p>
        )}
        <div className="sf-line ab-footer">
          {running ? (
            <>
              <span role="status" className="sf-line">
                <LoaderCircle className="animate-spin" />
                {running.index} / {running.total} · {assets.find((a) => a.id === running.id)?.name}
              </span>
              {running.mode !== 'single' && (
                <button
                  className="sf-btn push"
                  disabled={pause}
                  onClick={() => {
                    pauseAfter.current = true;
                    pausing(true);
                  }}
                >
                  <Pause />
                  {ui(pause ? 'Pausing…' : 'Pause after this item')}
                </button>
              )}
              <button className="sf-btn" onClick={() => stop.current?.abort()}>
                {ui('Stop')}
              </button>
            </>
          ) : checking ? (
            <>
              <small>{ui('Checks use the latest candidate in each selected asset.')}</small>
              <button
                className="sf-btn primary push"
                disabled={!queue.length}
                onClick={() => run('check', queue)}
              >
                <ListChecks />
                {ui('Run checks')}
              </button>
            </>
          ) : (
            <>
              <small>{ui('Local jobs run together. Start each provider request separately.')}</small>
              <button
                className="sf-btn primary push"
                disabled={!local.length}
                onClick={() => run('batch', local)}
              >
                <Play />
                {ui('Run local')} ({local.length})
              </button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
