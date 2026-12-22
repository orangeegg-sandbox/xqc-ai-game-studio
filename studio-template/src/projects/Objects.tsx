import { useMemo, useState } from 'react';
import { Box, Check, FileText, Link2, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import {
  createObject,
  objectInfo,
  objectKinds,
  objectSchema,
  placeReference,
  promoteCard,
  sectionText,
} from '../../projects/objects.mjs';
import { candidateFor } from '../../projects/design.mjs';
import { areas, sources } from '../../projects/project-context.mjs';
import { useText } from '../language';
import { type Section, type ObjectDetails, type Plan, type Card, message } from './api';
import type { Workspace } from './workspace';
import { Dialog, Field, Picture } from './ui';
import type { DesignProps } from './Planning';

export type ObjectAction =
  | { mode: 'new'; board?: string; asset?: string; document?: string }
  | { mode: 'edit'; id: string }
  | { mode: 'promote'; board: string; card: string }
  | { mode: 'pin'; board?: string; source?: string };
type Props = Pick<DesignProps, 'w' | 'navigate'>;
type Category = ObjectDetails['kind'];
type Info = NonNullable<ReturnType<typeof objectInfo>>;

export function sourceName(info: Info) {
  return info.object ? objectKinds[info.object.kind as Category] : areas[info.kind as keyof typeof areas];
}
export function linkedImage(plan: Plan, id: string) {
  const source = objectInfo(plan, id);
  const asset = plan.assets?.find((a) => a.id === source?.asset);
  const selected = candidateFor(asset);
  return selected?.format === 'png'
    ? selected.blob
    : (plan.sections.find((s) => s.id === id)?.media?.[0]?.blob ??
        (source?.kind === 'scene' ? plan.scenes.find((s) => s.id === id)?.image : undefined));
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
  preview,
}: {
  section: Section;
  preview?: string;
  w: Workspace;
  open?: (id: string) => void;
  onPlacement?: (id: string) => void;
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
                <dt>{row.name}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="cx-wrap">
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
  const [kind, select] = useState<Category>(section?.object?.kind ?? 'character');
  const [title, rename] = useState(section?.title ?? (card?.title || card?.text.slice(0, 90) || ''));
  const [body, write] = useState(card?.text ?? '');
  const [rows, edit] = useState(section?.object?.properties ?? []);
  const [asset, attach] = useState(
    section?.object?.asset ?? (action.mode === 'new' ? (action.asset ?? '') : ''),
  );
  const [problem, fail] = useState('');
  const start = useState(p)[0];
  const stale = start !== p;
  const info = objectSchema.safeParse({ kind, asset: asset || null, properties: rows });
  const ok = title.trim() && info.success && !stale;
  function close() {
    w.editObject(undefined);
  }
  function commit() {
    if (!ok || !info.success) return;
    try {
      const next = structuredClone(p);
      const page = board && next.boards.find((b) => b.id === board.id);
      let id: string, instance: string | undefined;
      if (action.mode === 'edit' && section) {
        const s = next.sections.find((r) => r.id === section.id)!;
        s.title = title.trim();
        s.object = info.data;
        id = section.id;
      } else if (action.mode === 'promote' && card && page) {
        const note = page.cards.find((c) => c.id === card.id)!;
        note.title = title.trim();
        note.text = body;
        const s = promoteCard(next, page, note, kind);
        s.object = info.data;
        id = s.id;
        instance = note.id;
      } else if (action.mode === 'new') {
        const s = createObject(next, { title, body, ...info.data });
        id = s.id;
        if (action.document) next.sections.at(-1)!.document = action.document;
        if (page) instance = placeReference(next, page, id).id;
      } else return;
      w.change(next);
      close();
      if (instance) navigate('canvas', instance);
      else if (action.mode === 'new') navigate('bible', id);
    } catch (e) {
      fail(message(e));
    }
  }
  function field(i: number, patch: Partial<ObjectDetails['properties'][number]>) {
    edit(rows.map((row, k) => (k === i ? { ...row, ...patch } : row)));
  }
  return (
    <Dialog
      title={ui(
        action.mode === 'new'
          ? 'New design object'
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
          <Field focus label={ui('Object name')} value={title} update={rename} />
          <label className="sf-field">
            {ui('Object type')}
            <select
              aria-label={ui('Object type')}
              value={kind}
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
        <div className="sf-line spread">
          <b>{ui('Properties')}</b>
          <button
            className="pl-link"
            type="button"
            disabled={rows.length >= 40}
            onClick={() => edit([...rows, { name: '', value: '' }])}
          >
            <Plus />
            {ui('Add property')}
          </button>
        </div>
        {rows.map((row, i) => (
          <div key={i} className="cx-field-row">
            <input
              type="text"
              maxLength={64}
              aria-label={ui('Property name') + ' ' + (i + 1)}
              value={row.name}
              placeholder={ui('Property name')}
              onChange={(e) => field(i, { name: e.target.value })}
            />
            <input
              type="text"
              maxLength={500}
              aria-label={ui('Value') + ' ' + (i + 1)}
              value={row.value}
              placeholder={ui('Value')}
              onChange={(e) => field(i, { value: e.target.value })}
            />
            <button
              type="button"
              className="ic danger"
              aria-label={ui('Remove property') + ' ' + (i + 1)}
              onClick={() => edit(rows.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        {!info.success && rows.every((r) => r.name.trim()) && (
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
            {ui(section ? 'Save changes' : 'Create object')}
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
