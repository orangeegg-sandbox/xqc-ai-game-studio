import { useEffect, useRef, useState } from 'react';
import { useArtPrompt } from './DesignAccess';
import { useImageSource, normaliseImage } from './ImageProvider';
import { proposalFor } from '../../projects/hud-proposal.mjs';
import { studyHash, teahouseStudy } from '../../projects/teahouse-study.mjs';
import { Check, Images, LoaderCircle, ImagePlus, Sparkles } from 'lucide-react';
import { hudReview, referenceOf } from '../../projects/hud-screens.mjs';
import { sectionImages } from '../../projects/markdown-images.mjs';
import { useText } from '../language';
import { api, projectPath, uid, request, message, type Review, type Version, type Plan } from './api';
import { Dialog, Field, Picture, ImageInput } from './ui';
import type { Workspace } from './workspace';

type Choice = { blob: string; name: string };
export function projectImages(plan: Plan) {
  const items: Choice[] = [
    ...(plan.assets ?? []).flatMap((a) =>
      a.versions.flatMap((v, i) =>
        v.format === 'png' ? [{ blob: v.blob, name: a.name + ' · v' + (i + 1) }] : [],
      ),
    ),
    ...plan.reviews.flatMap((r) =>
      r.versions.filter((v) => v.side === 'A').map((v) => ({ blob: v.blob, name: v.label })),
    ),
    ...plan.boards.flatMap((b) =>
      b.cards.flatMap((c) => (c.image ? [{ blob: c.image, name: c.title || b.title }] : [])),
    ),
    ...plan.sections.flatMap(sectionImages),
    ...plan.scenes.flatMap((s) => (s.image ? [{ blob: s.image, name: s.title }] : [])),
    ...(plan.sprites?.characters.flatMap((c) =>
      c.versions.map((v, i) => ({ blob: v.art, name: c.name + ' · v' + (i + 1) })),
    ) ?? []),
  ];
  return items.filter((v, i) => items.findIndex((k) => k.blob === v.blob) === i);
}
type Props = {
  w: Workspace;
  review?: Review;
  width: number;
  study: (a: Version, r: Review) => void;
};
export function HudReference({ w, review, width, study }: Props) {
  const ui = useText();
  const [dialog, open] = useState(false);
  const ref = referenceOf(review) as Version | undefined;
  return (
    <div className="gu-reference">
      <button
        className="gu-source"
        onClick={() => open(true)}
        aria-label={ref ? ui('Change reference') : ui('Add reference')}
      >
        {ref ? <Picture id={w.id} blob={ref.blob} alt={ref.label} /> : <ImagePlus />}
        <span>{ref ? ui('Reference A') : ui('Add reference')}</span>
      </button>
      {ref && review && (
        <>
          <button
            onClick={() => study(ref, review)}
            title={ui('Study & draft')}
            aria-label={ui('Study & draft')}
            className="chat-link gu-study"
          >
            <Sparkles />
            {ui('Study & draft')}
          </button>
        </>
      )}
      {dialog && <SourcePicker w={w} review={review} width={width} close={() => open(false)} study={study} />}
    </div>
  );
}
function SourcePicker({
  w,
  review,
  width,
  study,
  close,
}: Pick<Props, 'w' | 'review' | 'width' | 'study'> & { close: () => void }) {
  const ui = useText();
  const screen = w.hudScreen;
  const choices = projectImages(w.plan).filter((c) => screen !== 'arrival' || c.blob !== studyHash);
  const initial = referenceOf(review);
  const [mode, tab] = useState<'library' | 'ai'>('library');
  const [selection, select] = useState<Choice | undefined>(() =>
    initial
      ? { name: initial.label, blob: initial.blob }
      : screen === 'arrival'
        ? { name: ui('Teahouse · Local study'), blob: 'study' }
        : choices[0],
  );
  const [prompt, write] = useState(
    ui(
      'Redesign this HUD with dark cedar lacquer, fine brass borders and warm paper keycaps. Keep the scene and characters visible.',
    ),
  );
  const [busy, wait] = useState(false),
    [problem, fail] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const direction = useArtPrompt(w.plan, prompt);
  const source = selection?.blob;
  const generation = useImageSource(w.id, w.plan, screen, (blob) => {
    const label =
      generation.provider === 'codex'
        ? 'Codex'
        : generation.provider === 'gemini'
          ? 'Gemini'
          : generation.provider === 'agy'
            ? 'AGY'
            : ui('Manual');
    select({ blob, name: label + ' · ' + ui('UI concept') });
    tab('library');
  });
  const path = projectPath(w.id);
  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return;
    const task = new AbortController();
    active.current = task;
    wait(true);
    fail('');
    try {
      await work(task.signal);
    } catch (e) {
      if (!task.signal.aborted) fail(message(e));
    } finally {
      active.current = null;
      wait(false);
    }
  }
  function generate() {
    void perform(async (signal) => {
      const saved = await w.editor.flush();
      if (saved.plan !== w.plan) throw Error(ui('Reopen the saved project before applying changes.'));
      const response = await request(
        path + '/hud/art',
        {
          ...generation.request,
          revision: saved.revision,
          build: saved.connection?.build,
          width,
          screen,
          requestId: uid(),
          prompt,
          direction: direction.active?.id,
          consent: true,
        },
        signal,
      );
      generation.receive(await normaliseImage(w.id, await response.json(), signal));
    });
  }
  const isSample = screen === 'arrival' && (source === 'study' || source === studyHash);
  function useSource(analyze: boolean, offline = false) {
    if (!selection) return;
    void perform(async (signal) => {
      let { blob } = selection;
      if (blob === 'study') {
        const res = await fetch('/teahouse-study.png', { signal });
        if (!res.ok) throw Error(ui('Cannot read image'));
        const image = await res.blob();
        signal.throwIfAborted();
        blob = (await api<{ blob: string }>(path + '/images', image)).blob;
      }
      signal.throwIfAborted();
      const current = w.editor.latest.current.plan;
      const old = current.reviews.find((r) => r.hudScreen === screen);
      const before = old ?? (hudReview(screen, width) as Review);
      const existing = before.versions.find(
        (v) => v.blob === blob && v.side === 'A' && v.source === 'reference',
      );
      if (!existing && before.versions.length >= 300)
        throw Error(ui('The review is full. Export a backup first.'));
      const v: Version = existing ?? {
        id: uid(),
        blob,
        label: selection.name.slice(0, 160),
        side: 'A',
        created: Date.now(),
        source: 'reference',
        captureId: null,
      };
      const next = {
        ...before,
        target: v.id,
        versions: existing ? before.versions : [...before.versions, v],
      };
      let hud = current.hud;
      if (offline) {
        const original = hud?.draft ?? w.project.connection!.hud!;
        hud = { ...hud, draft: proposalFor(original, { screen, icons: [] }, teahouseStudy.edits) };
        w.showInGame(false);
      }
      if (offline || !existing || before.target !== v.id)
        w.change({
          ...current,
          hud,
          reviews: old
            ? current.reviews.map((r) => (r.id === old.id ? next : r))
            : [...current.reviews, next],
        });
      w.attach(undefined);
      close();
      if (analyze) study(v, next);
    });
  }
  return (
    <Dialog
      title={ui('UI reference')}
      close={() => {
        active.current?.abort();
        close();
      }}
      wide
    >
      <fieldset className="gu-picker sf-stack" disabled={busy}>
        <div className="sf-line">
          <div className="gu-segments">
            <button aria-pressed={mode === 'library'} onClick={() => tab('library')}>
              <Images />
              {ui('Project images')}
            </button>
            <button aria-pressed={mode === 'ai'} onClick={() => tab('ai')}>
              <Sparkles />
              {ui('Generate')}
            </button>
          </div>
          {mode === 'library' && (
            <ImageInput id={w.id} label={ui('Upload image')} done={(blob, name) => select({ blob, name })} />
          )}
        </div>
        {mode === 'ai' ? (
          <>
            {generation.control}
            <Field label={ui('Art direction')} rows={4} max={1800} value={prompt} update={write} />
            {direction.control}
            <div className="sf-line">
              {!generation.manual && (
                <>
                  <small>{ui('Uses this screen in the current game as the visual input.')}</small>
                  <button
                    className="sf-btn primary push"
                    disabled={!prompt.trim() || w.agentBusy || generation.disabled}
                    onClick={generate}
                  >
                    <Sparkles />
                    {generation.action}
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="gu-reference-grid">
              <div>
                {screen === 'arrival' && (
                  <button
                    aria-pressed={isSample}
                    onClick={() => select({ name: ui('Teahouse · Local study'), blob: 'study' })}
                  >
                    <img src="/teahouse-study.png" alt="" />
                    <span>{ui('Teahouse · Local study')}</span>
                  </button>
                )}
                {choices.map((o) => (
                  <button key={o.blob} aria-pressed={o.blob === source} onClick={() => select(o)}>
                    <Picture id={w.id} blob={o.blob} alt="" />
                    <span>{o.name}</span>
                  </button>
                ))}
              </div>
              <figure>
                {selection ? (
                  source === 'study' ? (
                    <img src="/teahouse-study.png" alt={selection.name} />
                  ) : (
                    <Picture id={w.id} blob={selection.blob} alt={selection.name} />
                  )
                ) : (
                  ui('Upload an image to create the first version.')
                )}
                {selection && <figcaption>{selection.name}</figcaption>}
              </figure>
            </div>
            <div className="sf-line">
              {isSample && (
                <button
                  className="sf-btn"
                  onClick={() => useSource(false, true)}
                  title={ui('Reuse the saved Codex design without a new request.')}
                >
                  {ui('Load sample draft')}
                </button>
              )}
              {initial && review && (
                <button
                  className="chat-link"
                  onClick={() => {
                    w.edit((p) => ({
                      ...p,
                      reviews: p.reviews.map((r) => (r.id === review.id ? { ...r, target: null } : r)),
                    }));
                    w.attach(undefined);
                    close();
                  }}
                >
                  {ui('Unlink reference')}
                </button>
              )}
              <button disabled={!selection} className="sf-btn push" onClick={() => useSource(false)}>
                <Check />
                {ui('Use reference')}
              </button>
              <button disabled={!selection} className="sf-btn primary" onClick={() => useSource(true)}>
                <Sparkles />
                {ui('Study & draft')}
              </button>
            </div>
          </>
        )}
        {busy && (
          <div className="sf-line" role="status">
            <LoaderCircle className="animate-spin" />
            {ui('Working…')}
          </div>
        )}
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
      </fieldset>
    </Dialog>
  );
}
