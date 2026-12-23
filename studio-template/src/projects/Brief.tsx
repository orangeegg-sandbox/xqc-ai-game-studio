import { useMemo, useState } from 'react';
import { Check, ClipboardCopy, Download, FileText, Link2, MessageCircle, Search } from 'lucide-react';
import { useArtPrompt } from './DesignAccess';
import { agentPlan, visibility } from '../../projects/audience.mjs';
import { areas, sources } from '../../projects/project-context.mjs';
import { purposes, briefText, implementationRows } from '../../projects/brief.mjs';
import { useLanguage } from '../language';
import { Dialog, Field } from './ui';
import { download, type Plan, type GameLayout } from './api';
import './brief.css';

export type BriefStart = {
  ids: string[];
  passage?: string;
  purpose?: keyof typeof purposes;
  goal?: string;
  criteria?: string;
};
type Source = { kind: keyof typeof areas; id: string; title: string; body: string; related: string[] };
type Props = {
  plan: Plan;
  hud?: GameLayout;
  initial: BriefStart;
  close: () => void;
  stage: (text: string) => void;
};
export default function Brief({ plan: full, hud, initial, close, stage }: Props) {
  const policy = useMemo(() => visibility(full), [full]);
  const plan = useMemo(() => agentPlan(full, policy) as Plan, [full, policy]);
  const { ui, language } = useLanguage();
  const [query, search] = useState(''),
    [goal, write] = useState(initial.goal ?? ''),
    [criteria, verify] = useState(initial.criteria ?? '');
  const [passage, quote] = useState(
    initial.ids.some((id) => policy.hidden.has(id)) ? '' : (initial.passage ?? ''),
  );
  const [selected, select] = useState(
    new Set(passage ? [] : initial.ids.filter((id) => !policy.hidden.has(id))),
  );
  const [purpose, choose] = useState<keyof typeof purposes>(initial.purpose ?? 'implementation');
  const [copied, copy] = useState(''),
    [fallback, prompt] = useState(false);
  const [includeEngine, toggle] = useState(!!plan.delivery);
  const items = useMemo(() => sources(plan, hud) as Source[], [plan, hud]);
  const chosen = items.filter((r) => selected.has(r.id));
  const [overrides, redact] = useState<Record<string, string>>({});
  const [editing, edit] = useState('');
  const related = new Set(
    chosen.flatMap((r) => r.related).filter((id) => !selected.has(id) && items.some((r) => r.id === id)),
  );
  const excerpts = chosen.map((row) => ({
    ...row,
    area: ui(areas[row.kind]),
    body: overrides[row.id] ?? row.body,
  }));
  const rows =
    purpose === 'implementation'
      ? implementationRows(plan, excerpts, includeEngine ? plan.delivery : undefined, language)
      : excerpts;
  const generated = briefText({
    purpose,
    language,
    goal,
    criteria,
    engine: includeEngine ? plan.delivery : undefined,
    selected: rows,
    passage,
  });
  const direction = useArtPrompt(
    plan,
    generated,
    (purpose === 'image' || purpose === 'model') &&
      !!(passage || chosen.length || goal.trim()) &&
      !chosen.some((r) => r.id === plan.artDirection),
  );
  const [manual, revise] = useState<{ text: string }>();
  const custom = !!manual;
  const final = manual?.text ?? direction.text;
  const available = !!final.trim() && (custom || !!(passage.trim() || chosen.length || goal.trim()));
  async function copyNow() {
    try {
      await navigator.clipboard.writeText(final);
      copy(final);
      prompt(false);
    } catch {
      prompt(true);
      const box = document.querySelector<HTMLTextAreaElement>('.brief-preview textarea');
      box?.focus();
      box?.select();
    }
  }
  const filtered = items.filter((r) =>
    (ui(areas[r.kind]) + ' ' + r.title + ' ' + r.body).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Dialog title={ui('Export brief')} close={close} wide>
      <div className="brief-root">
        <div className="brief-config sf-stack">
          <fieldset disabled={custom} className="sf-stack">
            <label className="sf-field">
              {ui('Purpose')}
              <select
                aria-label={ui('Purpose')}
                value={purpose}
                onChange={(e) => choose(e.target.value as typeof purpose)}
              >
                {Object.entries(purposes).map(([key, label]) => (
                  <option key={key} value={key}>
                    {ui(label)}
                  </option>
                ))}
              </select>
            </label>
            {direction.control}
            {purpose !== 'notes' && (
              <Field
                label={ui('Instructions')}
                value={goal}
                update={write}
                rows={2}
                hint={ui('What should the other agent deliver?')}
              />
            )}
            {passage !== '' && (
              <Field label={ui('Highlighted text')} value={passage} update={quote} rows={3} max={65536} />
            )}
            <div className="sf-line">
              <b>
                {ui('Sources')} · {chosen.length}
              </b>
              <button disabled={!selected.size} className="chat-link push" onClick={() => select(new Set())}>
                {ui('Clear all')}
              </button>
            </div>
            <label className="brief-find">
              <Search />
              <input
                type="search"
                placeholder={ui('Find project text…')}
                aria-label={ui('Find project text')}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div className="brief-rows">
              {filtered.map((row) => (
                <div key={row.id} className="brief-row" data-selected={selected.has(row.id)}>
                  <div className="sf-line">
                    <label>
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={(e) => {
                          const s = new Set(selected);
                          if (e.target.checked) s.add(row.id);
                          else s.delete(row.id);
                          select(s);
                        }}
                      />
                      <span>
                        <small>{ui(areas[row.kind])}</small>
                        <b>{row.title || ui('Untitled')}</b>
                      </span>
                    </label>
                    <button
                      className="ic"
                      disabled={!selected.has(row.id)}
                      title={ui('Edit excerpt')}
                      aria-label={ui('Edit excerpt') + ' · ' + row.title}
                      onClick={() => edit(editing === row.id ? '' : row.id)}
                    >
                      <FileText />
                    </button>
                  </div>
                  {editing === row.id && selected.has(row.id) && (
                    <textarea
                      aria-label={ui('Excerpt')}
                      rows={4}
                      value={overrides[row.id] ?? row.body}
                      onChange={(e) => redact({ ...overrides, [row.id]: e.target.value })}
                    />
                  )}
                </div>
              ))}
              {!filtered.length && <small>{ui('No matching sources')}</small>}
            </div>
            {related.size > 0 && (
              <button
                className="chat-link"
                onClick={() => {
                  select(new Set([...selected, ...related]));
                  search('');
                }}
              >
                <Link2 />
                {ui('Include linked sources')} · {related.size}
              </button>
            )}
            {purpose !== 'notes' && (
              <Field label={ui('Acceptance criteria')} value={criteria} update={verify} rows={2} />
            )}
            {purpose !== 'notes' && plan.delivery && (
              <label className="sf-line">
                <input type="checkbox" checked={includeEngine} onChange={(e) => toggle(e.target.checked)} />
                {ui('Include engine name')}
              </label>
            )}
          </fieldset>
        </div>
        <div className="brief-preview">
          <div className="sf-line">
            <b>{ui('Output')}</b>
            {!!policy.hidden.size && <small>{ui('Human-only items excluded')}</small>}
            <small className="push">
              {final.length.toLocaleString()} {ui('characters')}
            </small>
          </div>
          <textarea
            aria-label={ui('Prompt preview')}
            value={final}
            onChange={(e) => revise({ text: e.target.value })}
          />
          {custom && (
            <button className="chat-link" onClick={() => revise(undefined)}>
              {ui('Discard prompt edits and adjust sources')}
            </button>
          )}
          {fallback && <small role="status">{ui('Press Ctrl+C to copy the selected prompt.')}</small>}
          <div className="sf-line">
            <button
              className="sf-btn"
              disabled={!available}
              onClick={() =>
                download('studio-brief.md', new Blob([final], { type: 'text/markdown;charset=utf-8' }))
              }
            >
              <Download />
              .md
            </button>
            <button
              className="sf-btn"
              disabled={!available || final.length > 5000}
              title={ui('Stage up to 5,000 characters without sending')}
              onClick={() => stage(final)}
            >
              <MessageCircle />
              {ui('To chat')}
            </button>
            <button className="sf-btn primary push" disabled={!available} onClick={() => void copyNow()}>
              {copied === final ? <Check /> : <ClipboardCopy />}
              {copied === final ? ui('Copied') : ui('Copy prompt')}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
