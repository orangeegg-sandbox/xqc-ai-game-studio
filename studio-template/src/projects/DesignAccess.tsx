import { useMemo, useState } from 'react';
import { EyeOff, Palette, ArrowUpRight, Pin, Check, Plus, X } from 'lucide-react';
import { useText } from '../language';
import { createObject, placeReference, promoteCard } from '../../projects/objects.mjs';
import { setHumanOnly } from '../../projects/audience.mjs';
import { artGuide, artPrompt, artRules } from '../../projects/art-direction.mjs';
import { useRuleChoice } from './RuleChoice';
import type { Workspace } from './workspace';
import type { DesignProps } from './Planning';
import { uid, message, type Plan } from './api';
import { Dialog, Field, ImageInput, Picture } from './ui';
import './design-access.css';

export function AudienceToggle({
  w,
  id,
  instance,
  compact = false,
  scope = 'item',
}: {
  w: Workspace;
  id: string;
  instance?: string;
  compact?: boolean;
  scope?: 'item' | 'board' | 'document' | 'source' | 'asset';
}) {
  const ui = useText();
  const direct = w.plan.humanOnly?.includes(id);
  const hidden = w.policy.hidden.has(id) || (!!instance && w.policy.hidden.has(instance));
  const inherited = hidden && !direct;
  const parent = w.policy.owners.get(id) ?? w.policy.owners.get(instance);
  const owner = inherited
    ? [...w.plan.boards, ...(w.plan.documents ?? []), ...w.plan.sections].find((b) => b.id === parent)?.title
    : undefined;
  const title = ui(
    inherited
      ? 'Human only · Inherited from a parent or linked source'
      : hidden
        ? 'Allow the agent to use this again'
        : scope === 'board'
          ? 'Keep this board and its child boards out of AI context'
          : scope === 'document'
            ? 'Keep every section in this document out of AI context'
            : scope === 'source'
              ? 'Keep this source and all its pins out of AI context'
              : 'Keep this item out of AI context',
  );
  return (
    <button
      type="button"
      className={'da-access' + (compact ? ' compact' : '')}
      disabled={inherited}
      aria-pressed={hidden}
      aria-label={ui(scope === 'document' ? 'Human only · Document' : 'Human only')}
      title={owner ? title + ' · ' + owner : title}
      onClick={() => w.edit((p) => setHumanOnly(p, id, !direct))}
    >
      <EyeOff />
      {(!compact || hidden) && <span>{ui(hidden ? 'Human only' : 'Hide from AI')}</span>}
    </button>
  );
}

export function DirectionButton({
  w,
  section,
  board,
  card,
  compact = false,
}: {
  w: Workspace;
  section?: string;
  board?: string;
  card?: string;
  compact?: boolean;
}) {
  const ui = useText();
  const current = w.plan.sections.find((s) => s.id === w.plan.artDirection);
  const selected = !!current && (!section || section === current.id);
  const hidden = !!section && w.policy.hidden.has(section);
  const name = ui(section && !selected ? 'Set as art direction' : 'Art direction');
  return (
    <button
      type="button"
      className={'da-direction' + (compact ? ' compact' : '')}
      aria-label={name}
      title={hidden ? ui('Human only') : selected ? name + ' · ' + current?.title : name}
      data-active={selected}
      disabled={hidden && !selected}
      onClick={() => w.openArt({ section, board, card })}
    >
      <Palette />
      {(!compact || board || (selected && !!section)) && <span>{name}</span>}
      {!compact && !section && current && (
        <small className="cx-cut">{w.policy.hidden.has(current.id) ? ui('Paused') : current.title}</small>
      )}
    </button>
  );
}

function Swatches({ text }: { text: string }) {
  const colours = [...new Set(text.match(/#[0-9a-f]{6}\b/gi) ?? [])].slice(0, 8);
  if (!colours.length) return null;
  return (
    <span className="da-swatches" aria-hidden="true">
      {colours.map((hex) => (
        <i key={hex} title={hex} style={{ backgroundColor: hex }} />
      ))}
    </span>
  );
}
export function DirectionDialog({ w, navigate }: Pick<DesignProps, 'w' | 'navigate'>) {
  const ui = useText();
  const setup = w.artSetup!;
  const board = w.plan.boards.find((b) => b.id === setup.board);
  const card = board?.cards.find((c) => c.id === setup.card);
  const prior = w.plan.sections.find((s) => s.id === w.plan.artDirection);
  const active = artGuide(w.plan);
  const eligible = w.plan.sections.filter((s) => !w.policy.hidden.has(s.id));
  const selected = eligible.find((s) => s.id === (setup.section ?? card?.reference));
  const draft =
    card &&
    !card.reference &&
    !w.policy.hidden.has(card.id) &&
    !w.plan.storyboard?.some((s) => s.card === card.id)
      ? card
      : undefined;
  const [id, choose] = useState(
    selected?.id ?? (draft ? 'idea' : (active?.id ?? (eligible.length ? '' : 'new'))),
  );
  const [title, name] = useState(ui('Art direction'));
  const [body, write] = useState('');
  const [photo, attach] = useState<string>();
  const [error, fail] = useState('');
  const [pin, setPin] = useState(!!board && !w.policy.hidden.has(board.id));
  const section = eligible.find((s) => s.id === id);
  const guide = section && artGuide({ ...w.plan, artDirection: id });
  const close = () => w.openArt(undefined);
  const pinned = section && board?.cards.find((c) => c.reference === id);
  const ready =
    id === 'new'
      ? !!title.trim() && !!body.trim()
      : id === 'idea'
        ? !!draft && (!!draft.title.trim() || !!draft.text.trim() || !!draft.image)
        : !!section;
  function apply() {
    if (!ready) return;
    try {
      const plan = structuredClone(w.editor.latest.current.plan);
      const page = plan.boards.find((b) => b.id === board?.id);
      let source = plan.sections.find((s) => s.id === id);
      let instance = pinned?.id;
      if (id === 'new') {
        source = createObject(plan, { kind: 'custom', title, body, properties: [], asset: null });
        if (source && photo) source.media = [{ id: uid(), name: title.trim(), size: 'PNG', blob: photo }];
      } else if (id === 'idea' && draft && page) {
        const c = page.cards.find((c) => c.id === draft.id);
        if (!c) throw Error(ui('This item is no longer available.'));
        if (!c.title.trim() && !c.text.trim()) c.title = ui('Art direction');
        source = promoteCard(plan, page, c, 'custom');
        if (source && !source.media?.length && c.attachments?.length) {
          const ref = c.attachments[0];
          source.media = [{ id: uid(), name: ref.title, blob: ref.blob, size: 'PNG' }];
        }
        instance = c.id;
      }
      if (!source || w.policy.hidden.has(source.id)) throw Error(ui('Choose a shared section.'));
      plan.artDirection = source.id;
      if (pin && page && !instance) instance = placeReference(plan, page, source.id).id;
      w.change(plan);
      close();
      if (instance && page) navigate('canvas', instance);
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <Dialog title={ui('Art direction')} close={close}>
      <div className="sf-stack da-dialog">
        {prior && (
          <div className="sf-line da-current">
            <Palette />
            <span className="cx-cut">{prior.title || ui('Untitled section')}</span>
            {!active && <small>{ui('Paused · Human only')}</small>}
            <button
              className="pl-link push"
              type="button"
              title={ui('Open source')}
              onClick={() => {
                close();
                navigate('bible', prior.id);
              }}
            >
              {ui('Game Bible')}
              <ArrowUpRight />
            </button>
          </div>
        )}
        <label className="sf-field">
          {ui('Source section')}
          <select aria-label={ui('Source section')} value={id} onChange={(e) => choose(e.target.value)}>
            <option value="" disabled>
              {ui('Choose a Game Bible section')}
            </option>
            {draft && (
              <option value="idea">
                {ui('Use selected card')} · {draft.title || draft.text.slice(0, 56)}
              </option>
            )}
            <option value="new">{ui('Create an art direction section')}</option>
            {eligible.map((s) => (
              <option key={s.id} value={s.id}>
                {[
                  w.plan.documents?.find((d) => d.id === s.document)?.title,
                  s.title || ui('Untitled section'),
                ]
                  .filter(Boolean)
                  .join(' / ')}
              </option>
            ))}
          </select>
        </label>
        {id === 'new' && (
          <>
            <Field label={ui('Section title')} value={title} update={name} />
            <Field
              label={ui('Visual rules')}
              hint={ui('Palette, lighting, shapes, framing and what to avoid…')}
              value={body}
              update={write}
              rows={5}
              max={1400}
            />
            {photo ? (
              <div className="sf-line">
                <Picture id={w.id} blob={photo} alt={ui('Reference image')} />
                <button className="ic" aria-label={ui('Remove image')} onClick={() => attach(undefined)}>
                  <X />
                </button>
              </div>
            ) : (
              <ImageInput id={w.id} label={ui('Add reference image')} done={attach} />
            )}
          </>
        )}
        {id === 'idea' && draft && (
          <div className="da-sample">
            <b>{draft.title}</b>
            <p>{draft.text}</p>
            <small>{ui('This creates a Game Bible section and keeps the same card and links.')}</small>
          </div>
        )}
        {guide && (
          <div className="da-sample">
            {guide.blob && <Picture id={w.id} blob={guide.blob} alt={guide.title} />}
            <strong>{guide.title}</strong> <Swatches text={guide.body} />
            <p>{guide.body}</p>
            {guide.shortened && <small>{ui('First 1,400 characters only')}</small>}
          </div>
        )}
        {board && !w.policy.hidden.has(board.id) && !pinned && id !== 'idea' && (
          <label className="sf-line">
            <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} />
            <Pin />
            {ui('Pin to this board')} · {board.title}
          </label>
        )}
        <small>
          {ui('Visual prompts use this section’s text and properties. You choose whether to send an image.')}
        </small>
        <div className="sf-line wrap">
          {prior && (
            <button
              className="pl-link"
              onClick={() => {
                w.edit(({ artDirection, ...rest }) => rest);
                close();
              }}
            >
              {ui('Clear art direction')}
            </button>
          )}
          <button className="sf-btn push" type="button" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary" disabled={!ready} onClick={apply}>
            {id === 'new' ? <Plus /> : <Check />}
            {ui(pin && !pinned && id !== 'idea' ? 'Use and pin' : 'Use art direction')}
          </button>
        </div>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

export function useArtPrompt(plan: Plan, prompt: string, visual = true,
  subject?: { label: string; scope: string; change: (s: string) => void }) {
  const ui = useText();
  const guide = useMemo(() => (visual ? artGuide(plan) : undefined), [plan, visual]);
  const [enabled, toggle] = useState(true);
  const active = enabled ? guide : undefined;
  const constraints = visual && subject ? artRules(plan, prompt, subject.label) : undefined;
  const choice = useRuleChoice(constraints?.conflicts ?? [], prompt, subject?.scope ?? '');
  const control = <>
  {guide ? (
    <div className="da-use">
      <label className="sf-line">
        <input
          type="checkbox"
          aria-label={ui('Use art direction')}
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
        />
        <Palette />
        <b>{ui('Art direction')}</b>
        <span className="cx-cut">{guide.title}</span>
        <Swatches text={guide.body} />
      </label>
      {enabled && (
        <details>
          <summary>{ui('Included guidance')}</summary>
          <p>{guide.body}</p>
          {guide.shortened && <small>{ui('First 1,400 characters only')}</small>}
        </details>
      )}
    </div>
  ) : null}
  {!!constraints?.rules.length && <div className="da-use">
    <b>{ui('Project rules')}</b>
    {constraints.rules.filter((r) => !constraints.conflicts.some((c) => c.rule.id === r.id))
      .map((r) => <div key={r.id}>{r.key} · {r.value}</div>)}
    {subject && choice.control(subject.change)}
  </div>}
  </>;
  return { control, active, choice, hasRules: !!constraints?.rules.length,
    reset: () => { toggle(true); choice.reset(); }, text: artPrompt(prompt, active, constraints) as string };
}
