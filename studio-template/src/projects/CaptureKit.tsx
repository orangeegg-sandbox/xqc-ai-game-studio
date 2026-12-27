import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileCheck2, ImagePlus, Check } from 'lucide-react';
import { mappedProperties } from '../../projects/connectors.mjs';
import { useText } from '../language';
import { download, projectPath, request, type Project, type Review, type Section } from './api';
import type { usePlan } from './usePlan';

type CheckResult = {
  ticket: string;
  source: 'runtime' | 'editor';
  capture?: 'camera' | 'game-view';
  rows: { key: string; label: string; unit: string; design: string | number; actual: string | number }[];
};
type Preview = CheckResult & { file: File; width: number; height: number; revision: string };
type Props = {
  editor: ReturnType<typeof usePlan>;
  token: string;
  scene: { path: string; hash?: string };
  engine: 'unity' | 'unreal' | 'custom';
  selected: string;
  select: (value: string) => void;
  section?: Section;
  review?: Review;
  reviews: Review[];
  chooseReview: (id: string) => void;
  work: (key: string, action: (signal: AbortSignal) => Promise<void>) => void;
  done: (current: Project, result: { item: Project; review: string }, signal: AbortSignal) => void;
};

function Frame({ file }: { file: File }) {
  const ui = useText();
  const [src, set] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img src={src} alt={ui('Returned game frame')} /> : null;
}

async function imageData(file: File) {
  const reader = new FileReader();
  return new Promise<string>((ok, fail) => {
    reader.onload = () => ok((reader.result as string).split(',')[1]);
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(file);
  });
}

export function CaptureKit({
  editor,
  token,
  scene,
  engine,
  selected,
  select,
  section,
  review,
  reviews,
  chooseReview,
  work,
  done,
}: Props) {
  const ui = useText();
  const { plan, id } = editor.project;
  const base = projectPath(id) + '/engine/';
  const input = useRef<HTMLInputElement>(null);
  const [preview, show] = useState<Preview>();
  const [downloaded, mark] = useState(false);
  const plugins = useMemo(
    () =>
      plan.connectors?.filter(
        (c) =>
          c.enabled &&
          c.manifest.engines.includes(engine) &&
          mappedProperties(plan, c).every((row: { problem?: string }) => !row.problem),
      ) ?? [],
    [plan, engine],
  );
  const plugin = plugins.find((c) => c.manifest.id === selected);
  const fields = plugin?.manifest.fields ?? [];
  const [dragging, drag] = useState(false);
  const info = {
    token,
    path: scene.path,
    hash: scene.hash,
    section: section?.id,
    plugin: plugin?.manifest.id,
  };
  function getKit() {
    work('kit', async (signal) => {
      const { revision } = await editor.flush();
      const response = await request(base + 'kit', { ...info, revision }, signal);
      download('studio-' + engine + '-capture.zip', await response.blob());
      mark(true);
    });
  }
  function read(files: File[]) {
    if (!files.length || !section) return;
    show(undefined);
    work('check-return', async (signal) => {
      const file = files.find((f) => /\.png$/i.test(f.name));
      const json = files.find((f) => /\.json$/i.test(f.name));
      if (files.length !== 2 || !file || !json || file.size > 8 * 1024 * 1024 || json.size > 125000)
        throw Error(ui('Choose one PNG up to 8 MiB and its JSON report.'));
      let report;
      try {
        report = JSON.parse((await json.text()).replace(/^\uFEFF/, ''));
      } catch {
        throw Error(ui('Check the report fields and types against the capture kit.'));
      }
      const bytes = await file.arrayBuffer();
      if (bytes.byteLength < 57) throw Error(ui('Select the original PNG and its matching report.json.'));
      const view = new DataView(bytes);
      const width = view.getUint32(16),
        height = view.getUint32(20);
      if (
        view.getUint32(0) !== 0x89504e47 ||
        view.getUint32(4) !== 0x0d0a1a0a ||
        !width ||
        !height ||
        width > 4096 ||
        height > 4096
      )
        throw Error(ui('Use a still PNG up to 4096 pixels per side.'));
      const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      const imageHash = Array.from(sum, (b) => b.toString(16).padStart(2, '0')).join('');
      const { revision } = await editor.flush();
      const response = await request(
        base + 'check-return',
        { ...info, revision, report, imageHash, review: review?.id },
        signal,
      );
      const result: CheckResult = await response.json();
      try {
        const image = await createImageBitmap(file);
        image.close();
      } catch {
        throw Error(ui('Use a still PNG up to 4096 pixels per side.'));
      }
      if (!signal.aborted) show({ ...result, revision, file, width, height });
    });
  }
  function apply() {
    if (!preview) return;
    work('import-return', async (signal) => {
      const current = await editor.flush();
      if (current.revision !== preview.revision) throw Error(ui('Review the returned screenshot again.'));
      const png = await imageData(preview.file);
      const response = await request(
        base + 'import-return',
        {
          token,
          revision: current.revision,
          ticket: preview.ticket,
          approve: true,
          png,
        },
        signal,
      );
      done(current, await response.json(), signal);
    });
  }
  if (!section) return <p>{ui('Choose a Game Bible requirement to link the returned frame.')}</p>;
  return (
    <div className="sf-stack eb-kit">
      <div className="eb-pair">
        <label className="sf-field">
          {ui('Game values')}
          <select
            value={plugin?.manifest.id ?? ''}
            disabled={!!preview}
            onChange={(e) => {
              select(e.target.value);
              mark(false);
            }}
          >
            <option value="">{ui('Screenshot only')}</option>
            {plugins.map((c) => (
              <option key={c.manifest.id} value={c.manifest.id}>
                {c.manifest.name}
              </option>
            ))}
          </select>
        </label>
        <label className="sf-field">
          {ui('Compare destination')}
          <select
            value={review?.id ?? ''}
            disabled={!!preview}
            onChange={(e) => chooseReview(e.target.value)}
          >
            <option value="">{ui('New review')}</option>
            {reviews.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {preview ? (
        <>
          <div className="eb-return">
            <div>
              <Frame file={preview.file} />
              <small>
                {ui(
                  preview.capture === 'camera'
                    ? 'Main Camera without overlay UI'
                    : preview.capture === 'game-view'
                      ? 'Game view'
                      : 'External screenshot',
                )}{' '}
                · {preview.width} × {preview.height}
              </small>
            </div>
            <div className="sf-stack">
              <b className="sf-line">
                <FileCheck2 />
                {ui(preview.source === 'editor' ? 'Editor snapshot' : 'Runtime report')}
              </b>
              {!!preview.rows.length && (
                <div className="eb-readings">
                  <div>
                    <b>{ui('Property')}</b>
                    <b>{ui('Design')}</b>
                    <b>{ui('Observed')}</b>
                  </div>
                  {preview.rows.map((row) => (
                    <div key={row.key} data-changed={row.actual !== row.design}>
                      <span title={row.key}>
                        {row.label}
                        {row.unit && <small> ({row.unit})</small>}
                      </span>
                      <code>{row.design}</code>
                      <span className="eb-observed">
                        <span aria-label={ui(row.actual === row.design ? 'Matches' : 'Changed')}>
                          {row.actual === row.design ? '=' : '≠'}
                        </span>
                        <code>{row.actual}</code>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p>
                {ui(
                  preview.rows.length
                    ? 'This saves the latest check in Plugins. Game Bible values stay unchanged.'
                    : 'The screenshot will be added as an external image in Compare.',
                )}
              </p>
            </div>
          </div>
          <div className="sf-line eb-actions">
            <button className="sf-btn" onClick={() => show(undefined)}>
              {ui('Back')}
            </button>
            <button className="sf-btn primary push" onClick={apply}>
              <Check />
              {ui('Import into Compare')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="eb-kit-action">
            <div>
              <b>{ui('1. Take a screenshot in your game')}</b>
              <p>
                {ui(
                  engine === 'unity'
                    ? 'In Unity Play mode, use the Studio menu for the full Game view or Main Camera only.'
                    : engine === 'unreal'
                      ? 'In Unreal Editor, run the kit’s Python helper with the map open.'
                      : 'Save the game view and observed.json together. Run node collect.mjs in the kit folder.',
                )}
              </p>
              {!!fields.length && <small className="sf-path">{fields.map((f) => f.key).join(' · ')}</small>}
              {!plugins.length && <small>{ui('Enable a mapped value plugin to include a check.')}</small>}
            </div>
            <button className="sf-btn" onClick={getKit}>
              <Download />
              {ui('Download kit')}
            </button>
          </div>
          <div
            className="eb-kit-action"
            data-dragging={dragging}
            onDragOver={(e) => {
              e.preventDefault();
              drag(true);
            }}
            onDragLeave={(e) => {
              if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
                drag(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              drag(false);
              read(Array.from(e.dataTransfer.files));
            }}
          >
            <div>
              <b>{ui('2. Check the returned files')}</b>
              <p>
                {ui('Drop capture.png and report.json here together. You can review them before saving.')}
              </p>
            </div>
            <button className="sf-btn primary" onClick={() => input.current?.click()}>
              <ImagePlus />
              {ui('Choose PNG and report')}
            </button>
            <input
              ref={input}
              type="file"
              hidden
              multiple
              accept=".png,.json"
              aria-label={ui('Returned files')}
              onChange={(e) => {
                read(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </div>
          {downloaded && (
            <div className="sf-line good" role="status">
              <Check />
              {ui('Extract the kit outside the game. Follow the included README.')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
