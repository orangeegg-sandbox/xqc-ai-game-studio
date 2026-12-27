import { useMemo, useState } from 'react';
import { Box, Check, FileText, Link2, MapPin, Plus, Search, Calculator } from 'lucide-react';
import {
  createObject,
  objectInfo,
  objectKinds,
  objectSchema,
  placeReference,
  promoteCard,
  sectionText,
} from '../../projects/objects.mjs';
import { linkedImage } from '../../projects/board-data.mjs';
export { linkedImage };
import { areas, sources } from '../../projects/project-context.mjs';
import { useText } from '../language';
import { Calculations, valueDraft, finishDraft, resolveEditor } from './ValueLinks';
import { uid, type Section, type ObjectDetails, type Plan, type Card, message } from './api';
import type { Workspace } from './workspace';
import { Dialog, Field, Picture } from './ui';
import type { DesignProps } from './Planning';

export type ObjectAction =
  | { mode: 'new'; board?: string; asset?: string; document?: string; screen?: boolean }
  | { mode: 'edit'; id: string }
  | { mode: 'promote'; board: string; card: string }
  | { mode: 'pin'; board?: string; source?: string };
type Props = Pick<DesignProps, 'w' | 'navigate'>;
type Category = ObjectDetails['kind'];
type Info = NonNullable<ReturnType<typeof objectInfo>>;

export function sourceName(info: Info) {
  return info.object ? objectKinds[info.object.kind as Category] : areas[info.kind as keyof typeof areas];
}
export function usesOf(p: Plan, id: string) {
  return [
    ...p.boards.flatMap((b) =>
      b.cards.filter((c) => c.reference === id).map((c) => ({ board: b.id, card: c.id, title: b.title })),
    ),
    ...p.scenes.flatMap(
      (s) =>
        s.room?.features
          .filter((f) => f.object === id)
          .map((f) => ({ scene: s.id, feature: f.id, title: s.title })) ?? [],
    ),
  ];
}
export function displayedCard(p: Plan, c: Card) {
  const source = c.reference ? objectInfo(p, c.reference) : undefined;
  return { title: source?.title ?? c.title, body: source?.body ?? c.text, source };
}
export function ObjectBadge({
  section,
  w,
  open,
  onPlacement,
  onScreen,
  preview,
}: {
  section: Section;
  preview?: string;
  w: Workspace;
  open?: (id: string) => void;
  onPlacement?: (id: string) => void;
  onScreen?: (id: string) => void;
}) {
  const ui = useText(),
    object = section.object;
  if (!object) return null;
  const asset = w.plan.assets?.find((a) => a.id === object.asset);
  const img = linkedImage(w.plan, section.id);
  const first =
    w.plan.boards.find((b) => b.sections?.includes(section.id)) ??
    w.plan.boards.find((b) => b.cards.some((c) => c.reference === section.id));
  const refs = usesOf(w.plan, section.id).filter((r) => !('board' in r) || r.board !== first?.id);
  return (
    <div className="cx-facts workbench">
      {preview ? (
        <img src={preview} alt={section.title} />
      ) : (
        img && <Picture id={w.id} blob={img} alt={section.title} />
      )}
      <div className="cx-grow">
        <div className="sf-line">
          <button className="cx-kind" onClick={() => w.editObject({ mode: 'edit', id: section.id })}>
            <Box />
            {ui(objectKinds[object.kind])}
          </button>
          {asset && (
            <small className="cx-cut">
              {asset.name} ·{' '}
              {asset.selected
                ? 'v' + (asset.versions.findIndex((v) => v.id === asset.selected) + 1)
                : ui('No selection')}
            </small>
          )}
          <button className="pl-link push" onClick={() => w.editObject({ mode: 'edit', id: section.id })}>
            {ui('Edit properties')}
          </button>
        </div>
        {!!object.properties.length && (
          <dl className="cx-properties">
            {object.properties.map((row) => (
              <div key={row.name}>
                <dt>
                  {row.formula && <Calculator className="vl-indicator" aria-label={ui('Formula')} />}
                  {row.name}
                </dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="cx-wrap">
          {object.kind === 'interface' && !w.usesHudEditor && onScreen && (
            <button className="cx-use" onClick={() => onScreen(section.id)}>
              <Link2 />
              {ui('Open in Game UI')}
            </button>
          )}
          {refs.map((r) =>
            'card' in r ? (
              <button type="button" className="cx-use" key={r.card} onClick={() => open?.(r.card)}>
                <Link2 />
                {r.title}
              </button>
            ) : (
              <button
                type="button"
                key={r.feature}
                className="cx-use"
                onClick={() => onPlacement?.(r.feature)}
              >
                <MapPin />
                {r.title}
              </button>
            ),
          )}
          <button
            className="pl-link"
            type="button"
            onClick={() => w.editObject({ mode: 'pin', source: section.id })}
          >
            <Plus />
            {ui('Add to Canvas')}
          </button>
        </div>
      </div>
    </div>
  );
}
function RecordEditor({ w, navigate, action }: { action: Exclude<ObjectAction, { mode: 'pin' }> } & Props) {
  const ui = useText(),
    p = w.plan;
  const section = action.mode === 'edit' ? p.sections.find((s) => s.id === action.id) : undefined;
  const board = action.mode === 'edit' ? undefined : p.boards.find((b) => b.id === action.board);
  const card = action.mode === 'promote' ? board?.cards.find((c) => c.id === action.card) : undefined;
  const screen = action.mode === 'new' && action.screen;
  const [kind, select] = useState<Category>(section?.object?.kind ?? (screen ? 'interface' : 'character'));
  const [title, rename] = useState(section?.title ?? (card?.title || card?.text.slice(0, 90) || ''));
  const [body, write] = useState(card?.text ?? '');
  const [prepared] = useState(() => valueDraft(p));
  const [previewId] = useState(() => section?.id ?? uid());
  const [rows, edit] = useState(prepared.sections.find((s) => s.id === previewId)?.object?.properties ?? []);
  const [asset, attach] = useState(
    section?.object?.asset ?? (action.mode === 'new' ? (action.asset ?? '') : ''),
  );
  const [problem, fail] = useState('');
  const start = useState(p)[0];
  const stale = start !== p;
  const info = objectSchema.safeParse({ kind, asset: asset || null, properties: rows });
  const record = {
    id: previewId,
    title,
    text: section?.text ?? body,
    object: info.success ? info.data : { kind, asset: asset || null, properties: rows },
  };
  const sections = section
    ? prepared.sections.map((s) => (s.id === previewId ? { ...s, ...record } : s))
    : [...prepared.sections, record];
  const evaluation = useMemo(() => resolveEditor(p, sections), [p, title, kind, asset, rows, body]);
  const ok = title.trim() && info.success && !stale && !evaluation.error;
  function close() {
    w.editObject(undefined);
  }
  function commit() {
    if (!ok || !info.success) return;
    try {
      const resolved = finishDraft(p, evaluation.view);
      const data = resolved.sections.find((s) => s.id === previewId)!.object!;
      const next = structuredClone({
        ...p,
        sections: resolved.sections.filter((s) => section || s.id !== previewId),
      });
      const page = board && next.boards.find((b) => b.id === board.id);
      let id: string, instance: string | undefined;
      if (action.mode === 'edit' && section) {
        const s = next.sections.find((r) => r.id === section.id)!;
        s.title = title.trim();
        s.object = data;
        if (data.kind !== 'interface') delete s.layout;
        id = section.id;
      } else if (action.mode === 'promote' && card && page) {
        const note = page.cards.find((c) => c.id === card.id)!;
        note.title = title.trim();
        note.text = body;
        const s = promoteCard(next, page, note, kind);
        s.object = data;
        id = s.id;
        instance = note.id;
      } else if (action.mode === 'new') {
        const s = createObject(next, { title, body, ...data });
        id = s.id;
        if (action.document) next.sections.at(-1)!.document = action.document;
        if (page) instance = placeReference(next, page, id).id;
      } else return;
      w.change(next);
      close();
      if (instance) navigate('canvas', instance);
      else if (action.mode === 'new') navigate(screen ? 'ui-hud' : 'bible', id);
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <Dialog
      title={ui(
        action.mode === 'new'
          ? screen
            ? 'New screen'
            : 'New design object'
          : action.mode === 'promote'
            ? 'Promote to Game Bible'
            : section?.object
              ? 'Edit properties'
              : 'Make a design object',
      )}
      close={close}
    >
      <form
        className="sf-stack cx-form"
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
      >
        <div className="cx-form-name">
          <Field focus label={ui(screen ? 'Screen name' : 'Object name')} value={title} update={rename} />
          <label className="sf-field">
            {ui('Object type')}
            <select
              aria-label={ui('Object type')}
              value={kind}
              disabled={!!screen || !!section?.layout?.layers.length}
              title={
                section?.layout?.layers.length
                  ? ui('Remove the screen layers before changing its type.')
                  : undefined
              }
              onChange={(e) => select(e.target.value as Category)}
            >
              {(Object.keys(objectKinds) as Category[]).map((k) => (
                <option key={k} value={k}>
                  {ui(objectKinds[k])}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!section ? (
          <Field label={ui('Description')} value={body} update={write} max={8192} rows={3} />
        ) : (
          <small className="cx-short-text">
            {sectionText({ ...section, object: undefined }).slice(0, 300)}
          </small>
        )}
        <label className="sf-field">
          {ui('Primary asset')}
          <select aria-label={ui('Primary asset')} value={asset} onChange={(e) => attach(e.target.value)}>
            <option value="">{ui('No link')}</option>
            {p.assets?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.kind}
              </option>
            ))}
          </select>
        </label>
        <Calculations rows={rows} edit={edit} section={previewId} {...evaluation} />
        {!info.success && !evaluation.error && rows.every((r) => r.name.trim()) && (
          <p className="problem">{ui('Use unique property names.')}</p>
        )}
        {stale && <p className="problem">{ui('The project changed. Reopen the latest version.')}</p>}
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        <div className="sf-line">
          <small>
            {board
              ? 'Game Bible → ' + board.title
              : section
                ? ui('Shared across linked views')
                : 'Game Bible'}
          </small>
          <button type="button" className="sf-btn push" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary" disabled={!ok}>
            <Check />
            {ui(section ? 'Save changes' : screen ? 'Create screen' : 'Create object')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function ObjectDialog(props: Props) {
  const a = props.w.author!;
  if (a.mode === 'pin') return <Pin {...props} action={a} />;
  return <RecordEditor {...props} action={a} />;
}
function Pin({ w, navigate, action }: { action: Extract<ObjectAction, { mode: 'pin' }> } & Props) {
  const ui = useText(),
    plan = w.plan;
  const [target, select] = useState(action.board ?? w.board);
  const [source, pick] = useState(action.source ?? '');
  const [query, search] = useState('');
  const [group, filter] = useState('');
  const [problem, fail] = useState('');
  const board = plan.boards.find((b) => b.id === target);
  const types = ['section', 'asset', 'rule', 'scene'] as const;
  const items = useMemo(() => sources(plan).filter((i) => types.includes(i.kind)), [plan]);
  const shown = items.filter(
    (i) =>
      (!group || group === i.kind) &&
      (i.title + ' ' + i.body).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const close = () => w.editObject(undefined);
  const row = items.find((i) => i.id === source);
  function submit() {
    if (!board || !row) return;
    try {
      const updated = structuredClone(board);
      const id = placeReference(plan, updated, source).id;
      w.edit((p) => ({ ...p, boards: p.boards.map((b) => (b.id === target ? updated : b)) }));
      close();
      navigate('canvas', id);
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <Dialog title={ui('Add reference')} close={close}>
      <div className="sf-stack">
        <label className="sf-field">
          {ui('Destination board')}
          <select
            aria-label={ui('Destination board')}
            value={target}
            onChange={(e) => select(e.target.value)}
          >
            {plan.boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        {!action.source && (
          <>
            <label className="sf-search">
              <Search />
              <input
                type="search"
                autoFocus
                aria-label={ui('Find an item')}
                placeholder={ui('Find an item')}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div className="cx-wrap">
              <button className="cx-use" aria-pressed={!group} onClick={() => filter('')}>
                {ui('All')}
              </button>
              {types.map((k) => (
                <button key={k} className="cx-use" aria-pressed={group === k} onClick={() => filter(k)}>
                  {ui(areas[k])}
                </button>
              ))}
            </div>
            <div className="cx-options">
              {shown.map((r) => (
                <button key={r.id} aria-pressed={source === r.id} onClick={() => pick(r.id)}>
                  <FileText />
                  <span className="cx-grow cx-cut">{r.title || ui('Untitled')}</span>
                  <small>{ui(areas[r.kind as keyof typeof areas])}</small>
                </button>
              ))}
              {!shown.length && <p>{ui('No matching sources')}</p>}
            </div>
          </>
        )}
        {row && <b className="cx-cut">{row.title}</b>}
        {problem && <p className="problem">{problem}</p>}
        <div className="sf-line">
          <button className="sf-btn" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary push" disabled={!row || !board} onClick={submit}>
            <Link2 />
            {ui('Add to Canvas')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
