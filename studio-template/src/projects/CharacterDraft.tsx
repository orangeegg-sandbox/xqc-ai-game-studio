import { useArtPrompt } from './DesignAccess';
import { useImageSource, type ImageRequest, type ImageResult } from './ImageProvider';
import { agentPlan, visibility } from '../../projects/audience.mjs';
import { textNow, useText } from '../language';
import { useState } from 'react';
import { ArrowRight, Check, FileImage, LoaderCircle, Sparkles, WandSparkles } from 'lucide-react';
import { assetChoices, type Plan } from './api';
import { TraceCharacter } from './TraceCharacter';
import { Field, ImageInput, Picture, useImage } from './ui';

export type Character = NonNullable<Plan['sprites']>['characters'][number];
export type Version = Character['versions'][number];
export type Slot = Character['slot'];
export type Tools = { available: boolean; version?: string; ai: boolean };
export const names = { traveler: 'Traveler', keeper: 'Keeper' } as const;
export const defaults = { traveler: '燈旅人 · Akari', keeper: '燈婆婆' };
export const concept = 'a87b43c8ae8739194f96c01558f216438d6afeabf87bab889b779bcaa6b28069';
type Inputs = {
  slot: Slot;
  name: string;
  character?: string;
  accent: string | null;
  cloth: string | null;
  art?: string;
  reference?: string;
};
type Props = {
  id: string;
  plan: Plan;
  tools?: Tools;
  character?: Character;
  base?: Version;
  starterArt: boolean;
  initial: Slot;
  reference?: string;
  busy: string;
  build: (values: Inputs) => void;
  generate: (
    slot: Slot,
    prompt: string,
    source: ImageRequest,
    reference?: string,
    direction?: string,
    exception?: boolean,
  ) => Promise<ImageResult | undefined>;
};

const swatches = ['c51b2c', 'da7528', '027974', '345cbb', '9f396d'];
function ColorChoice({
  label,
  value,
  pick,
}: {
  label: string;
  value: string | null;
  pick: (s: string | null) => void;
}) {
  const ui = useText();
  return (
    <div className="sc-choices">
      <span>{label}</span>
      <button type="button" className="sc-original" onClick={() => pick(null)} aria-pressed={!value}>
        {ui('Original')}
      </button>
      {swatches.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={label + ' #' + hex}
          className="sc-dot"
          style={{ backgroundColor: '#' + hex }}
          onClick={() => pick(hex)}
          aria-pressed={value === hex}
        >
          {value === hex && <Check />}
        </button>
      ))}
      <label className="sc-other" title={ui(' custom color')}>
        <input
          type="color"
          aria-label={label + ui(' custom color')}
          value={'#' + (value ?? 'a64d46')}
          onChange={(e) => pick(e.target.value.slice(1))}
        />
      </label>
    </div>
  );
}
function draftHint(slot: Slot, photo?: string) {
  if (photo !== concept) return '';
  return slot === 'traveler'
    ? textNow(
        'Focus on the traveler to the left of the bridge. Keep her high navy ponytail, red scarf, short cape, gold bag clasp and brown boots.',
      )
    : textNow(
        'The silver-haired keeper at the teahouse door. Keep her red hairpin, ivory kimono, folded hands and plum blossoms on the hem.',
      );
}
export function CharacterDraft({
  id,
  plan,
  starterArt,
  tools,
  character,
  base,
  initial,
  reference,
  busy,
  build,
  generate,
}: Props) {
  const ui = useText();
  const [slot, setSlot] = useState(initial);
  const [name, rename] = useState(character?.name ?? (starterArt ? defaults[initial] : ''));
  const library = assetChoices(plan, 'png');
  const view = agentPlan(plan) as Plan;
  const policy = visibility(plan);
  const options = view.reviews
    .flatMap((r) => r.versions.filter((v) => v.side === 'A').map((v) => ({ key: v.blob, name: v.label })))
    .concat(
      assetChoices(view, 'png'),
      view.boards.flatMap((b) =>
        b.cards.flatMap((c) => (c.image ? [{ key: c.image, name: c.title || b.title }] : [])),
      ),
    )
    .filter((v, i, a) => !policy.media.has(v.key) && a.findIndex((k) => k.key === v.key) === i);
  const ref = reference ?? base?.reference ?? options[0]?.key;
  const [photo, choose] = useState<string | undefined>(ref);
  const [mode, setMode] = useState<'hotaru' | 'custom' | 'trace' | 'ai'>(
    base?.layout === 'custom'
      ? 'custom'
      : reference && (!starterArt || reference !== concept)
        ? 'trace'
        : starterArt
          ? 'hotaru'
          : 'custom',
  );
  const [traced, cutout] = useState<{ blob: string; reference?: string }>();
  const [custom, store] = useState(base?.layout === 'custom' ? base.art : undefined);
  const [result, generated] = useState<string>();
  const resultUrl = useImage(id, result);
  const source = useImageSource(id, plan, slot, generated);
  const [prompt, describe] = useState(base?.prompt ?? draftHint(initial, ref));
  const direction = useArtPrompt(plan, prompt, true, {
    label: 'Character', scope: [id, slot, source.request.provider, photo].join('/'), change: describe,
  });
  const blocked = !!photo && policy.media.has(photo);
  const [accent, dye] = useState<string | null>(base?.accent ?? null);
  const [cloth, paint] = useState<string | null>(base?.cloth ?? null);
  const art =
    mode === 'custom' ? custom : mode === 'ai' ? result : mode === 'trace' ? traced?.blob : undefined;
  const tracing = mode === 'trace' && !traced;
  const ai = mode === 'ai' && !result;
  const instruction =
    slot === 'traveler'
      ? ui('Three equal cells in one row, facing right, front and back.')
      : ui('One full-length standing character.');
  return (
    <fieldset className="sf-stack" disabled={!!busy}>
      <div className="sc-ident">
        <fieldset disabled={!!character}>
          <Field label={ui('Character name')} value={name} update={rename} max={64} />
        </fieldset>
        <label className="sf-field">
          {ui('Animation type')}
          <select
            value={slot}
            disabled={!!character}
            onChange={(e) => {
              const next = e.target.value as Slot;
              if (starterArt && name === defaults[slot]) rename(defaults[next]);
              if (prompt === draftHint(slot, photo)) describe(draftHint(next, photo));
              setSlot(next);
              store(undefined);
              generated(undefined);
              cutout(undefined);
              dye(null);
              paint(null);
            }}
          >
            <option value="traveler">{ui(starterArt ? 'Traveler · Four-way walk' : 'Four-way walk')}</option>
            <option value="keeper">{ui(starterArt ? 'Keeper · Idle' : 'Idle animation')}</option>
          </select>
        </label>
      </div>
      {base?.origin === 'aseprite' && (
        <small>
          {ui(
            'Regenerating starts from the source art. Hand edits stay in the earlier version. To keep drawing, use Edit in Aseprite.',
          )}
        </small>
      )}
      <div className="sc-tabs" aria-label={ui('Choose source art')}>
        {(
          [
            ['hotaru', ui('Hotaru artwork')],
            ['trace', ui('Trace concept')],
            ['custom', ui('Import artwork')],
            ['ai', ui('AI artwork')],
          ] as const
        )
          .filter(([key]) => key !== 'hotaru' || starterArt)
          .map(([key, label]) => (
            <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>
              {label}
            </button>
          ))}
      </div>
      {tracing ? (
        <TraceCharacter
          key={slot}
          id={id}
          choices={options}
          initial={photo}
          slot={slot}
          finish={(blob, reference) => cutout({ blob, reference })}
        />
      ) : ai ? (
        <div className="sc-draft-art">
          <div className="sc-ai-ref">
            <div className="sc-keyart">
              {photo ? (
                <Picture id={id} blob={photo} alt={ui('Character reference for AI')} />
              ) : (
                <FileImage />
              )}
            </div>
            <label className="sf-field">
              {ui('Reference')}
              <select
                value={photo ?? ''}
                onChange={(e) => {
                  if (prompt === draftHint(slot, photo)) describe(draftHint(slot, e.target.value));
                  choose(e.target.value || undefined);
                }}
              >
                <option value="">{ui('Text prompt only')}</option>
                {direction.active?.blob && !options.some((o) => o.key === direction.active?.blob) && (
                  <option value={direction.active.blob}>{ui('Art direction image')}</option>
                )}
                {photo && photo !== direction.active?.blob && !options.some((o) => o.key === photo) && (
                  <option value={photo}>{ui('Uploaded reference')}</option>
                )}
                {options.map((v) => (
                  <option value={v.key} key={v.key}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <ImageInput
              id={id}
              label={ui('Choose another concept')}
              done={(v) => {
                if (prompt === draftHint(slot, photo)) describe('');
                choose(v);
              }}
            />
          </div>
          <div className="sf-stack">
            {source.control}
            <Field
              label={ui('Character description')}
              rows={5}
              value={prompt}
              hint={ui('Who should appear? Which features, clothing or colors must stay?')}
              update={describe}
              max={1800}
            />
            {direction.control}
            {blocked && <small className="problem">{ui('Human-only image excluded')}</small>}
            <small>
              {ui('Transparent background.')} {instruction}
            </small>
          </div>
        </div>
      ) : (
        <>
          <div className="sc-keyart">
            {mode === 'hotaru' ? (
              <img
                className={'sc-built-in ' + slot}
                src="/hotaru-poses.png"
                alt={ui('Hotaru character art')}
              />
            ) : art ? (
              <Picture id={id} blob={art} alt={ui('Source art')} />
            ) : (
              <FileImage />
            )}
          </div>
          {mode === 'trace' && traced && (
            <button className="sc-text" type="button" onClick={() => cutout(undefined)}>
              {ui('Trace again')}
            </button>
          )}
          {mode === 'custom' && library.length > 0 && (
            <label className="sf-field">
              {ui('Asset library')}
              <select
                aria-label={ui('Library artwork')}
                value={custom && library.some((a) => a.key === custom) ? custom : ''}
                onChange={(e) => store(e.target.value || undefined)}
              >
                <option value="">{ui('Choose artwork')}</option>
                {library.map((v, i) => (
                  <option key={v.key + i} value={v.key}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {mode === 'custom' && (
            <div className="sf-line">
              <ImageInput id={id} label={ui('Upload artwork')} done={(v) => store(v)} />
              <small>
                {instruction} {ui('Use a transparent or solid background. Leave space between the poses.')}
              </small>
            </div>
          )}
          {result && mode === 'ai' && (
            <div className="sf-line">
              {resultUrl && (
                <a className="sf-btn" href={resultUrl} download="character-art.png">
                  {ui('Download artwork')}
                </a>
              )}
              <button type="button" className="sc-text" onClick={() => generated(undefined)}>
                {ui('Back to description')}
              </button>
            </div>
          )}
          <ColorChoice
            label={mode === 'hotaru' ? (slot === 'traveler' ? ui('Scarf') : ui('Belt')) : ui('Red areas')}
            value={accent}
            pick={dye}
          />
          {slot === 'traveler' && (
            <ColorChoice
              label={mode === 'hotaru' ? ui('Coat') : ui('Navy areas')}
              value={cloth}
              pick={paint}
            />
          )}
        </>
      )}
      {tools && !tools.available && !ai && (
        <p role="alert" className="problem">
          {ui('Aseprite 1.3 or newer was not found. Check the Aseprite settings.')}
        </p>
      )}
      {!tracing && (
        <div className="sf-line spread sc-generate">
          <small>
            {ai
              ? source.manual
                ? ui('Manual import')
                : ui('Review the artwork before using it.')
              : 'Aseprite · 64 × 64 · ' + (slot === 'traveler' ? '128' : '8') + ui(' frames · Local')}
          </small>
          {ai ? (
            !source.manual && (
              <button
                type="button"
                className="sf-btn primary"
                disabled={blocked || source.disabled || !prompt.trim() || (!source.request.ticket && direction.choice.blocked)}
                onClick={async () => {
                  direction.choice.reset();
                  source.receive(await generate(slot, prompt, source.request, photo, direction.active?.id, direction.choice.exception));
                }}
              >
                <Sparkles />
                {source.action}
              </button>
            )
          ) : (
            <button
              type="button"
              className="sf-btn primary"
              onClick={() =>
                build({
                  name: name.trim(),
                  slot,
                  character: character?.id,
                  art,
                  accent,
                  cloth,
                  reference:
                    mode === 'trace'
                      ? traced?.reference
                      : mode === 'custom' && art === base?.art
                        ? base?.reference
                        : mode === 'custom'
                          ? library.find((v) => v.key === art)?.reference
                          : undefined,
                })
              }
              disabled={!tools?.available || !name.trim() || (mode !== 'hotaru' && !art)}
            >
              {busy ? <LoaderCircle className="animate-spin" /> : <WandSparkles />}
              {ui('Generate animation')}
              <ArrowRight />
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
