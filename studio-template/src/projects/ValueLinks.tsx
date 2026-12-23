import { createPortal } from 'react-dom';
import { useState, useMemo } from 'react';
import { Calculator, Plus, Trash2, Link2, Unlink, Check, ArrowRight, Braces } from 'lucide-react';
import { letter, milliseconds, valueChanges, valueLinks, resolveValues } from '../../projects/values.mjs';
import { uid, message, type Plan, type Card, type ObjectDetails } from './api';
import { Dialog } from './ui';
import { serviceText } from './serviceText';
import { useText } from '../language';
import type { Workspace } from './workspace';
import './values.css';

type Property = ObjectDetails['properties'][number];
type Rule = Plan['rules'][number];
type Binding = NonNullable<Property['formula']>;
type Token = NonNullable<Rule['whenBinding']>;
type Change = { id: string; kind: string; title: string; detail: string };

// Old projects do not have property IDs. Give the picker temporary IDs
// and only persist the ones the author actually uses.
export function valueDraft(p: Plan): Plan {
  return {
    ...p,
    sections: p.sections.map((s) =>
      s.object
        ? {
            ...s,
            object: {
              ...s.object,
              properties: s.object.properties.map((f) => (f.id ? f : { ...f, id: uid() })),
            },
          }
        : s,
    ),
  };
}
export function finishDraft(p: Plan, draft: Plan): Plan {
  const next: Plan = resolveValues(draft);
  const keep = new Set<string>(valueLinks(next).map((l) => l.property));
  for (const c of next.connectors ?? []) for (const id of Object.values(c.links)) keep.add(id);
  for (const s of p.sections) for (const f of s.object?.properties ?? []) if (f.id) keep.add(f.id);
  return {
    ...next,
    sections: next.sections.map((s) =>
      s.object
        ? {
            ...s,
            object: {
              ...s.object,
              properties: s.object.properties.map((f) => {
                if (
                  f.formula ||
                  f.minimum !== undefined ||
                  f.maximum !== undefined ||
                  !f.id ||
                  keep.has(f.id)
                )
                  return f;
                const { id, ...plain } = f;
                return plain;
              }),
            },
          }
        : s,
    ),
  };
}
export function hasValueUses(plan: Plan, source: string) {
  const props = plan.sections.find((s) => s.id === source)?.object?.properties ?? [];
  return (
    valueLinks(plan).some((l) => l.source === source && l.target !== source) ||
    !!plan.connectors?.some((c) => Object.values(c.links).some((id) => props.some((f) => f.id === id)))
  );
}
function choices(p: Plan) {
  return p.sections.flatMap((s) =>
    (s.object?.properties ?? []).flatMap((f) =>
      f.id && f.name.trim() ? [{ id: f.id, name: f.name, source: s.id, title: s.title, value: f.value }] : [],
    ),
  );
}
type Option = ReturnType<typeof choices>[number];
function Picker({
  options,
  value,
  label,
  select,
  empty,
}: {
  options: Option[];
  value: string;
  label: string;
  select: (id: string) => void;
  empty: string;
}) {
  return (
    <select
      className="vl-pick"
      value={value}
      onChange={(e) => select(e.target.value)}
      aria-label={label}
      title={label}
    >
      <option value="">{empty}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.title} · {o.name} = {o.value.slice(0, 72)}
        </option>
      ))}
    </select>
  );
}
function Inputs({ options, ids, set }: { options: Option[]; ids: string[]; set: (ids: string[]) => void }) {
  const ui = useText();
  return (
    <div className="vl-inputs">
      {ids.map((id, i) => (
        <div className="sf-line" key={i}>
          <b>{letter(i)}</b>
          <Picker
            options={options}
            value={id}
            label={ui('Input') + ' ' + letter(i)}
            empty={ui('Choose a property')}
            select={(v) => set(ids.map((old, k) => (i === k ? v : old)))}
          />
          {i === ids.length - 1 && i > 0 && (
            <button
              type="button"
              className="ic"
              aria-label={ui('Remove input') + ' ' + letter(i)}
              onClick={() => set(ids.slice(0, -1))}
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
      {ids.length < 8 && (
        <button type="button" className="pl-link" onClick={() => set([...ids, ''])}>
          <Plus />
          {ui('Add input')}
        </button>
      )}
    </div>
  );
}
export function Calculations({
  rows,
  edit,
  view,
  section,
  changes,
  error,
}: {
  rows: Property[];
  edit: (rows: Property[]) => void;
  view: Plan;
  section: string;
  changes: Change[];
  error: string;
}) {
  const ui = useText();
  const [focus, choose] = useState<string>();
  const book = choices(view);
  const output = view.sections.find((s) => s.id === section)?.object?.properties ?? [];
  function change(i: number, f: Property) {
    edit(rows.map((v, k) => (k === i ? f : v)));
  }
  return (
    <>
      <div className="sf-line spread">
        <b>{ui('Properties')}</b>
        <button
          type="button"
          className="pl-link"
          disabled={rows.length >= 40}
          onClick={() => edit([...rows, { name: '', value: '', id: uid() }])}
        >
          <Plus />
          {ui('Add property')}
        </button>
      </div>
      <div className="vl-fields">
        {rows.map((f, i) => {
          const outputValue = output.find((o) => o.id === f.id)?.value ?? f.value;
          const options = book.filter((v) => v.id !== f.id);
          const calc = f.formula;
          const set = (patch: Partial<Binding>) =>
            change(i, { ...f, formula: { expression: 'A', inputs: [''], ...calc, ...patch } });
          const open = focus === f.id && !!calc;
          return (
            <div className="vl-row" key={f.id}>
              <div className="vl-cells">
                <input
                  type="text"
                  maxLength={64}
                  aria-label={ui('Property name') + ' ' + (i + 1)}
                  placeholder={ui('Property name')}
                  value={f.name}
                  onChange={(e) => change(i, { ...f, name: e.target.value })}
                />
                <input
                  type="text"
                  maxLength={500}
                  aria-label={ui('Value') + ' ' + (i + 1)}
                  placeholder={ui('Value')}
                  value={calc ? (error ? '' : outputValue) : f.value}
                  readOnly={!!calc}
                  onChange={(e) => change(i, { ...f, value: e.target.value })}
                  onClick={() => {
                    if (calc) choose(f.id);
                  }}
                />
                <button
                  type="button"
                  className="ic"
                  aria-pressed={!!calc}
                  aria-expanded={!!open}
                  title={ui('Link or calculate')}
                  aria-label={ui('Link or calculate') + ' ' + (i + 1)}
                  onClick={() => {
                    if (!calc) set({});
                    choose(open ? undefined : f.id);
                  }}
                >
                  <Calculator />
                </button>
                <button
                  type="button"
                  className="ic danger"
                  aria-label={ui('Remove property') + ' ' + (i + 1)}
                  onClick={() => edit(rows.filter((_, j) => j !== i))}
                >
                  <Trash2 />
                </button>
              </div>
              {open && (
                <section className="vl-box">
                  <Inputs options={options} ids={calc.inputs} set={(inputs) => set({ inputs })} />
                  {!options.length && <small>{ui('Create another property to use as an input.')}</small>}
                  <label className="sf-field">
                    {ui('Formula')}
                    <input
                      aria-label={ui('Formula')}
                      spellCheck={false}
                      maxLength={200}
                      value={calc.expression}
                      onChange={(e) => set({ expression: e.target.value })}
                    />
                  </label>
                  <small>{ui('A copies a value. Try A - B, A * B or max(0, A - B).')}</small>
                  <details open={f.minimum !== undefined || f.maximum !== undefined}>
                    <summary>{ui('Expected range')}</summary>
                    <div className="vl-pair">
                      {(['minimum', 'maximum'] as const).map((bound) => (
                        <label key={bound} className="sf-field">
                          {ui(bound === 'minimum' ? 'Minimum' : 'Maximum')}
                          <input
                            type="number"
                            step="any"
                            value={f[bound] ?? ''}
                            onChange={(e) =>
                              change(i, {
                                ...f,
                                [bound]: e.target.value === '' ? undefined : e.target.valueAsNumber,
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </details>
                  <div className="sf-line spread">
                    <b className="good">{!error && ' = ' + outputValue}</b>
                    <button
                      type="button"
                      className="pl-link"
                      onClick={() => {
                        const { formula, minimum, maximum, ...field } = f;
                        change(i, { ...field, value: error ? f.value : outputValue });
                        choose(undefined);
                      }}
                    >
                      <Unlink />
                      {ui('Keep value and unlink')}
                    </button>
                  </div>
                </section>
              )}
            </div>
          );
        })}
      </div>
      {error && (
        <p className="problem" role="alert">
          {serviceText(error)}
        </p>
      )}
      {!error && changes.length > 0 && (
        <div className="vl-effects">
          <b className="sf-line">
            <ArrowRight />
            {ui('Also updates')} · {changes.length}
          </b>
          {changes.map((c, i) => (
            <div key={i}>
              <small>{c.title}</small>
              <span>{c.detail}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function resolveEditor(p: Plan, sections: Plan['sections']) {
  const draft = { ...p, sections };
  try {
    const view: Plan = resolveValues(draft);
    return { view, changes: valueChanges(p, view) as Change[], error: '' };
  } catch (e) {
    return { view: draft, changes: [], error: message(e) };
  }
}

export function EventLinks({
  w,
  card,
  board,
  stop,
}: {
  w: Workspace;
  card: Card;
  board: string;
  stop: () => void;
}) {
  const ui = useText();
  const draft = useMemo(() => valueDraft(w.plan), [w.plan]);
  const [problem, fail] = useState('');
  const [shown, show] = useState(!!card.bindings);
  function bind(part: 'start' | 'duration', key: string) {
    stop();
    try {
      const bindings = { ...card.bindings };
      if (key) bindings[part] = key;
      else delete bindings[part];
      const next = {
        ...w.plan,
        sections: draft.sections,
        boards: w.plan.boards.map((b) =>
          b.id !== board
            ? b
            : {
                ...b,
                cards: b.cards.map((c) =>
                  c.id === card.id
                    ? {
                        ...c,
                        timing: card.timing,
                        bindings: bindings.start || bindings.duration ? bindings : undefined,
                      }
                    : c,
                ),
              },
        ),
      };
      w.change(finishDraft(w.plan, next));
      fail('');
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <div className="vl-event">
      <button type="button" className="pl-link" aria-expanded={shown} onClick={() => show(!shown)}>
        <Link2 />
        {ui('Link event to properties')}
      </button>
      {shown && (
        <div className="vl-pair">
          {(['start', 'duration'] as const).map((part) => {
            const options = choices(draft).filter((o) => {
              try {
                milliseconds(o.value, part);
                return true;
              } catch {
                return false;
              }
            });
            return (
              <label key={part} className="sf-field">
                {ui(part === 'start' ? 'Start from' : 'Duration from')}
                <Picker
                  value={card.bindings?.[part] ?? ''}
                  label={ui(part === 'start' ? 'Start from' : 'Duration from')}
                  options={options}
                  select={(v) => bind(part, v)}
                  empty={ui('Manual timing')}
                />
              </label>
            );
          })}
        </div>
      )}
      {shown && (
        <small>{ui('Only properties in ms or s are listed. Manual timing keeps the last value.')}</small>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
export function RuleLinks({ w, rule }: { w: Workspace; rule: Rule }) {
  const [open, show] = useState(false);
  const ui = useText();
  return (
    <div
      className="workbench vl-rule"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button className="pl-link" type="button" onClick={() => show(true)}>
        <Braces />
        {ui(rule.whenBinding || rule.thenBinding ? 'Edit linked rule' : 'Link rule values')}
      </button>
      {open &&
        createPortal(
          <RuleDialog w={w} rule={rule} close={() => show(false)} />,
          document.querySelector('.studio-dark') ?? document.getElementById('root')!,
        )}
    </div>
  );
}
function RuleDialog({ w, rule, close }: { w: Workspace; rule: Rule; close: () => void }) {
  const ui = useText();
  const [start] = useState(w.plan);
  const [draft] = useState(() => valueDraft(start));
  const [data, change] = useState(rule);
  const [problem, fail] = useState('');
  let next: Plan | undefined;
  let invalid = '';
  try {
    next = finishDraft(start, { ...draft, rules: draft.rules.map((r) => (r.id === data.id ? data : r)) });
  } catch (e) {
    invalid = message(e);
  }
  const output = next?.rules.find((r) => r.id === data.id);
  return (
    <Dialog title={ui('Link rule values')} close={close}>
      <div className="sf-stack">
        {(['when', 'then'] as const).map((part) => {
          const key = part === 'when' ? 'whenBinding' : 'thenBinding';
          const bind = data[key];
          function set(v: Token) {
            change({ ...data, [key]: v });
          }
          return (
            <div className="vl-box" key={part}>
              <div className="sf-line spread">
                <b>{ui(part === 'when' ? 'When · Trigger' : 'Then · Response')}</b>
                {bind ? (
                  <button
                    type="button"
                    className="pl-link"
                    onClick={() =>
                      change({ ...data, [part]: output?.[part] ?? data[part], [key]: undefined })
                    }
                  >
                    <Unlink />
                    {ui('Keep value and unlink')}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="pl-link"
                    onClick={() => set({ template: data[part], inputs: [''] })}
                  >
                    <Link2 />
                    {ui(part === 'when' ? 'Link trigger' : 'Link response')}
                  </button>
                )}
              </div>
              {bind ? (
                <>
                  <Inputs
                    options={choices(draft)}
                    ids={bind.inputs}
                    set={(inputs) => set({ ...bind, inputs })}
                  />
                  <label className="sf-field">
                    {ui(part === 'when' ? 'Trigger template' : 'Response template')}
                    <textarea
                      aria-label={ui(part === 'when' ? 'Trigger template' : 'Response template')}
                      value={bind.template}
                      onChange={(e) => set({ ...bind, template: e.target.value })}
                      rows={2}
                      maxLength={8192}
                    />
                  </label>
                  <small>
                    {ui('Place {A} in the text where the first value belongs. Use {B} for the second.')}
                  </small>
                  {output && <p className="vl-result">{output[part]}</p>}
                </>
              ) : (
                <textarea
                  aria-label={ui(part === 'when' ? 'When · Trigger' : 'Then · Response')}
                  value={data[part]}
                  onChange={(e) => change({ ...data, [part]: e.target.value })}
                  maxLength={8192}
                  rows={2}
                />
              )}
            </div>
          );
        })}
        {(invalid || problem) && (
          <p role="alert" className="problem">
            {serviceText(invalid || problem)}
          </p>
        )}
        <div className="sf-line">
          <button type="button" className="sf-btn" onClick={close}>
            {ui('Cancel')}
          </button>
          <button
            type="button"
            disabled={!next}
            className="sf-btn primary push"
            onClick={() => {
              if (start !== w.plan) {
                fail(ui('The project changed. Reopen the latest version.'));
                return;
              }
              if (next) {
                w.change(next);
                close();
              }
            }}
          >
            <Check />
            {ui('Save changes')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
