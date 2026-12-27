import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  FileCode2,
  FileUp,
  Folder,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { emptyIntelligence, projectSkill, projectStandard } from '../../projects/design.mjs';
import { setHumanOnly } from '../../projects/audience.mjs';
import { planSchema } from '../../projects/model.mjs';
import { skillDraft, skillInput } from '../../projects/project-skills.mjs';
import {
  confirmedRules,
  ruleDocument,
  ruleSeed,
  saveStandard,
  sameStandard,
  standardText,
} from '../../projects/standards.mjs';
import { safeDocument } from '../../projects/chat-files.mjs';
import { useLanguage, useText } from '../language';
import { api, message, projectPath, uid, type Intelligence, type Plan } from './api';
import { serviceText } from './serviceText';
import { Dialog, Field } from './ui';
import { AudienceToggle } from './DesignAccess';
import type { Workspace } from './workspace';
import './project-guidance.css';

type Skill = NonNullable<Intelligence['skills']>[number];
type Destination = '.agents' | '.claude';
type Copy = {
  name: string;
  destination: Destination;
  state: 'installed' | 'outdated' | 'missing' | 'changed';
  path: string;
};
type Preview = { path: string; ticket: string; prior: string; next: string; root: string; remove: boolean };
type Page = 'list' | 'skill' | 'rules' | 'rule' | 'copies' | 'preview';
export type GuidanceIntent = {
  view?: 'list' | 'rules' | 'skill' | 'rule';
  prompt?: string;
  reading?: string;
  id?: string;
  saved?: () => void;
  insert?: (name: string) => void;
};

const modes = { auto: 'Automatic', manual: 'By name only', off: 'Disabled' } as const;
const copyState = {
  installed: 'Installed',
  outdated: 'Out of date',
  missing: 'File missing',
  changed: 'Changed outside Studio',
} as const;

function SkillForm({
  initial,
  path,
  close,
  save,
}: {
  initial: Partial<Skill>;
  path: string;
  close: () => void;
  save: (s: Skill) => Promise<void>;
}) {
  const ui = useText();
  const [data, set] = useState<Skill>(() => ({
    id: uid(),
    name: '',
    description: '',
    body: '',
    source: '',
    triggers: '',
    mode: 'auto',
    ...initial,
  }));
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const update = (changes: Partial<Skill>) => set((prior) => ({ ...prior, ...changes }));
  const valid = projectSkill.safeParse(data);
  const problem = valid.success ? '' : valid.error.issues[0]?.path[0];
  const link = /^https:\/\/(?:github\.com|raw\.githubusercontent\.com)\//iu.test(data.source);
  async function read(load: () => Promise<string>, source: string) {
    fail('');
    wait(true);
    try {
      const text = await load();
      if (!safeDocument(text)) throw Error(ui('Choose a non-empty UTF-8 text file.'));
      const draft = skillDraft(text, source);
      if (draft.body.length > 24000) throw Error(ui('Choose an excerpt up to 24,000 characters.'));
      update({ ...draft, mode: data.mode, name: initial.id ? data.name : draft.name });
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="kg-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid.success || busy) return;
        wait(true);
        fail('');
        try {
          await save(valid.data);
        } catch (e) {
          fail(message(e));
        } finally {
          wait(false);
        }
      }}
    >
      <fieldset className="kg-form" disabled={busy}>
        <div className="sf-line wrap">
          <button type="button" className="sf-btn" onClick={() => file.current?.click()}>
            <FileUp />
            {ui('Import Markdown')}
          </button>
          <input
            hidden
            type="file"
            ref={file}
            accept=".md,.markdown,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.currentTarget.value = '';
              if (!f) return;
              if (f.size > 96 * 1024) return fail(ui('Choose a Markdown file under 96 KB.'));
              void read(
                async () => new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()),
                '',
              );
            }}
          />
          <small>{ui('Import a SKILL.md or paste a reading. Review the text before saving.')}</small>
        </div>
        <div className="kg-source">
          <Field
            label={ui('Source link (optional)')}
            value={data.source}
            hint="https://…"
            max={1024}
            update={(source) => update({ source })}
          />
          {link && (
            <button
              type="button"
              className="sf-btn"
              onClick={() =>
                void read(
                  async () => (await api<{ text: string }>(path, { action: 'read', url: data.source })).text,
                  data.source,
                )
              }
            >
              {ui('Load from GitHub')}
            </button>
          )}
        </div>
        {data.source && (
          <small>
            {ui(
              link
                ? 'Load a public Markdown file to replace this draft. Scripts and other files stay on GitHub.'
                : 'This link is a citation. Paste the relevant text below.',
            )}
          </small>
        )}
        <div className="kg-grid">
          <label className="sf-field">
            {ui('Skill name')}
            <input
              autoFocus
              disabled={!!initial.id}
              value={data.name}
              maxLength={63}
              placeholder="pixel-rig"
              onChange={(e) => update({ name: e.target.value })}
            />
          </label>
          <label className="sf-field">
            {ui('Activation')}
            <select value={data.mode} onChange={(e) => update({ mode: e.target.value as Skill['mode'] })}>
              {(Object.keys(modes) as Skill['mode'][]).map((m) => (
                <option key={m} value={m}>
                  {ui(modes[m])}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Field
          label={ui('When to use this skill')}
          value={data.description}
          max={500}
          hint={ui('Rig a pixel character for a 3D scene')}
          update={(description) => update({ description })}
        />
        {data.mode === 'auto' && (
          <Field
            label={ui('Trigger phrases (optional)')}
            max={240}
            value={data.triggers}
            hint={ui('Comma separated. Leave blank to match the name and description.')}
            update={(triggers) => update({ triggers })}
          />
        )}
        <Field
          label={ui('Instructions or reading')}
          rows={7}
          max={24000}
          value={data.body}
          hint={ui('Describe the steps and checks for this game.')}
          update={(body) => update({ body })}
        />
        <small>
          {ui('Studio uses the text as a reference. Native installation has a separate preview.')}
        </small>
        {problem === 'name' && data.name && (
          <p className="problem">{ui('Use lowercase letters, numbers and single hyphens.')}</p>
        )}
        {problem === 'source' && (
          <p className="problem">{ui('Use an HTTPS link without credentials, query or fragment.')}</p>
        )}
        {data.body.length > 24000 && (
          <p role="alert" className="problem">
            {ui('Choose an excerpt up to 24,000 characters.')}
          </p>
        )}
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <div className="sf-line kg-actions">
          <button type="button" className="sf-btn" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary push" disabled={!valid.success}>
            {ui('Save project skill')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function RuleForm({
  plan,
  id,
  prompt,
  save,
  close,
}: {
  plan: Plan;
  id?: string;
  prompt?: string;
  save: (next: Plan) => Promise<void>;
  close: () => void;
}) {
  const { ui, language } = useLanguage();
  const prior = plan.intelligence?.decisions.find((d) => d.id === id)?.revisions.at(-1);
  const source = plan.sections.find((s) => s.id === prior?.section);
  const initial = prompt
    ? ruleSeed(prompt, language === 'zh-Hant')
    : (prior?.standard ?? { key: '', value: '' });
  const [key, name] = useState(initial.key);
  const [value, write] = useState(initial.value);
  const [aliases, alias] = useState(prior?.standard?.aliases ?? '');
  const [reason, explain] = useState(prior?.reason ?? '');
  const suggestion = ruleDocument(plan, key);
  const [dest, choose] = useState<string | undefined>(source && (source.document ?? 'overview'));
  const document = dest ?? suggestion.id;
  const [title, rename] = useState<string>();
  const newDocument = title ?? ui(suggestion.art ? 'Art direction' : 'Project rules');
  const [error, fail] = useState('');
  const [saving, wait] = useState(false);
  const standard = { key, value, aliases };
  const [updatedValue, ...updatedReason] = source?.text.split(/\n\n/u) ?? [];
  const changed =
    source && prior?.standard && source.text.trim() !== standardText(prior.standard.value, prior.reason);
  const visible = plan.documents?.filter((d) => !plan.humanOnly?.includes(d.id)) ?? [];
  const other = plan.intelligence?.decisions.find(
    (d) =>
      d.id !== id &&
      d.revisions.at(-1)?.active &&
      sameStandard(d.revisions.at(-1)?.standard?.key ?? '', key) &&
      key.trim(),
  );
  const invalid = !projectStandard.safeParse(standard).success || (!document && !newDocument.trim());
  return (
    <form
      className="kg-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (saving || invalid || other) return;
        wait(true);
        fail('');
        try {
          await save(saveStandard(plan, { standard, id, reason, document, newDocument }) as Plan);
        } catch (e) {
          fail(serviceText(message(e)));
        } finally {
          wait(false);
        }
      }}
    >
      <div className="kg-grid">
        <Field
          label={ui('Rule name')}
          focus
          value={key}
          update={name}
          max={74}
          hint={ui('Character height')}
        />
        <Field label={ui('Confirmed value')} value={value} update={write} max={80} hint="64 px" />
      </div>
      <Field
        label={ui('Also applies to (optional)')}
        value={aliases}
        update={alias}
        max={240}
        hint={ui('Other names, separated by commas')}
      />
      <Field label={ui('Reason')} value={reason} update={explain} max={1000} rows={2} />
      <div className="kg-grid">
        <label className="sf-field">
          {ui('Game Bible document')}
          <select value={document} onChange={(e) => choose(e.target.value)}>
            <option value="">{ui('New document')}</option>
            <option value="overview">{ui('Overview & Core Loop')}</option>
            {visible.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
        {!document && <Field label={ui('Document title')} value={newDocument} update={rename} />}
      </div>
      {source && (
        <div className="kg-example">
          <small>{ui('Current Game Bible section')}</small>
          <strong>{source.title}</strong>
          <pre>{source.text}</pre>
          {changed &&
            updatedValue &&
            updatedValue.length <= 80 &&
            !updatedValue.includes('\n') &&
            updatedReason.join('\n\n').length <= 1000 && (
              <button
                type="button"
                className="pl-link"
                onClick={() => {
                  write(updatedValue);
                  explain(updatedReason.join('\n\n'));
                }}
              >
                {ui('Use the edited Bible text')}
              </button>
            )}
        </div>
      )}
      <div className="kg-example">
        <small>{ui(source ? 'Replace this section with' : 'New Game Bible section')}</small>
        <strong>{key || ui('Rule name')}</strong>
        <pre>{standardText(value, reason)}</pre>
      </div>
      <small>
        {ui('Chat checks this rule across the project and asks about detected conflicts, including in Auto.')}
      </small>
      {other && <p className="problem">{ui('This rule already exists. Revise it instead.')}</p>}
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      <div className="sf-line kg-actions">
        <button type="button" className="sf-btn" onClick={close}>
          {ui('Cancel')}
        </button>
        <button className="sf-btn primary push" disabled={invalid || !!other || saving}>
          {ui('Confirm project rule')}
        </button>
      </div>
    </form>
  );
}

export default function ProjectGuidance({
  w,
  intent,
  go,
}: {
  w: Workspace;
  intent: GuidanceIntent;
  go: (id: string) => void;
}) {
  const { ui, language } = useLanguage();
  const { plan } = w;
  const meta = plan.intelligence ?? (emptyIntelligence() as Intelligence);
  const skills = meta.skills ?? [];
  const decisions = meta.decisions.filter((d) => d.revisions.at(-1)?.standard);
  const current = confirmedRules(plan);
  const [page, setPage] = useState<Page>(intent.view ?? 'list');
  const [snapshot, remember] = useState(plan);
  const [selected, select] = useState(intent.id);
  const [prompt, setPrompt] = useState(intent.prompt);
  const [reading, setReading] = useState(intent.reading);
  const [busy, wait] = useState(false);
  const [note, notify] = useState('');
  const [error, fail] = useState('');
  const [preview, review] = useState<Preview>();
  const [dest, destination] = useState<Destination>('.agents');
  const [copies, installed] = useState<Copy[]>([]);
  const [remove, confirmRemoval] = useState('');
  const [query, search] = useState('');
  const path = projectPath(w.id) + '/skills';
  const initial = selected
    ? skills.find((s) => s.id === selected)
    : reading
      ? skillDraft(reading)
      : skillInput(prompt ?? '');
  const match = (text: string) => text.toLowerCase().includes(query.toLowerCase().trim());
  const ruleId =
    selected ??
    (prompt
      ? decisions.find((d) => {
          const std = d.revisions.at(-1)?.standard;
          const seeded = ruleSeed(prompt, language === 'zh-Hant');
          return std && sameStandard(std.key, seeded.key);
        })?.id
      : undefined);
  const close = () => {
    if (!busy) w.showGuidance(undefined);
  };
  const open = (next: Page, id?: string) => {
    remember(w.editor.latest.current.plan);
    select(id);
    setPage(next);
    confirmRemoval('');
    setPrompt(undefined);
    setReading(undefined);
    notify('');
    fail('');
    search('');
  };
  useEffect(() => {
    let live = true;
    if (['list', 'copies'].includes(page)) {
      api<Copy[]>(path, { action: 'list' })
        .then((items) => {
          if (live) installed(items);
        })
        .catch((e) => {
          if (live) fail(message(e));
        });
    }
    return () => {
      live = false;
    };
  }, [page, path, w.project.revision]);
  const commandSaved = useRef(false);
  async function commit(next: Plan, target: 'rules' | 'list', text: string) {
    if (snapshot !== w.editor.latest.current.plan && (page === 'skill' || page === 'rule'))
      throw Error(ui('The design changed. Reopen the form to review the latest version.'));
    const checked = planSchema.safeParse(next);
    if (!checked.success) throw Error(ui('Check the project limits and the names in this form.'));
    w.change(next);
    await w.editor.flush();
    if (!commandSaved.current && (prompt || reading) && (page === 'skill' || page === 'rule')) {
      intent.saved?.();
      commandSaved.current = true;
    }
    open(target);
    notify(text);
  }
  async function act(work: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail('');
    notify('');
    try {
      await work();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  const writeSkills = (next: Skill[], text: string) =>
    commit(
      {
        ...skills
          .filter((s) => !next.some((item) => item.id === s.id))
          .reduce((p, s) => setHumanOnly(p, s.id, false) as Plan, plan),
        intelligence: { ...meta, skills: next },
      },
      'list',
      text,
    );
  const previewFile = (name: string, destination: Destination, remove = false) =>
    act(async () => {
      const { revision } = await w.editor.flush();
      const result = await api<Preview>(path, { action: 'preview', name, destination, revision, remove });
      review(result);
      open('preview');
    });
  const title =
    page === 'skill'
      ? ui(selected ? 'Edit project skill' : 'Add project skill')
      : page === 'rule'
        ? ui(ruleId ? 'Revise project rule' : 'Add project rule')
        : page === 'preview'
          ? ui('Review native skill')
          : ui('Skills & rules');
  const back = () =>
    open(page === 'rule' ? 'rules' : page === 'preview' && preview?.remove ? 'copies' : 'list');
  const editing = page === 'skill' || page === 'rule' || page === 'preview';
  const list = skills.filter((s) => match(s.name + ' ' + s.description));
  const settings = decisions.filter((d) => match(d.revisions.at(-1)!.title));
  return (
    <Dialog title={title} close={close} wide>
      <div className="kg-root">
        <div className="sf-line kg-nav">
          {editing ? (
            <button type="button" className="pl-link" onClick={back} disabled={busy}>
              <ArrowLeft />
              {ui('Back')}
            </button>
          ) : (
            (['list', 'rules', 'copies'] as const).map((p) => (
              <button className="kg-tab" aria-pressed={p === page} key={p} onClick={() => open(p)}>
                {ui(p === 'rules' ? 'Project rules' : p === 'list' ? 'Project skills' : 'Native copies')}
                <span>{p === 'list' ? skills.length : p === 'rules' ? decisions.length : copies.length}</span>
              </button>
            ))
          )}
          <span className="sf-line push kg-project" title={plan.name}>
            <Folder />
            <b>{plan.name}</b>
          </span>
        </div>
        {note && (
          <div role="status" className="sf-line good">
            <Check />
            {note}
          </div>
        )}
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        {page === 'skill' && (
          <SkillForm
            initial={initial as Partial<Skill>}
            close={back}
            path={path}
            save={async (s) => {
              if (skills.some((other) => s.name === other.name && s.id !== other.id))
                throw Error(ui('A skill with this name already exists. Edit the saved skill instead.'));
              await writeSkills(
                selected ? skills.map((item) => (item.id === selected ? s : item)) : [s, ...skills],
                ui('Saved for this project. Native installation is optional.'),
              );
            }}
          />
        )}
        {page === 'rule' && (
          <RuleForm
            plan={plan}
            id={ruleId}
            prompt={prompt}
            save={(next) => commit(next, 'rules', ui('Saved in Game Bible and design decisions.'))}
            close={back}
          />
        )}
        {(page === 'list' || page === 'rules') && (
          <div className="sf-line kg-toolbar">
            <input
              type="search"
              placeholder={ui('Search skills and rules')}
              value={query}
              aria-label={ui('Search skills and rules')}
              onChange={(e) => search(e.target.value)}
            />
            <button
              className="sf-btn primary"
              disabled={busy}
              onClick={() => open(page === 'list' ? 'skill' : 'rule')}
            >
              <Plus />
              {ui(page === 'list' ? 'Add project skill' : 'Add project rule')}
            </button>
          </div>
        )}
        {page === 'list' && (
          <>
            {!skills.length && (
              <div className="kg-example">
                <b>{ui('Keep a workflow or reading with this game.')}</b>
                <p>
                  {ui(
                    'Attach a Markdown file in Chat and type “Add this project skill”, or start with /skill.',
                  )}
                </p>
                <code>/skill pixel-rig: {ui('Set a pivot for each limb. Keep the pixel grid aligned.')}</code>
              </div>
            )}
            {skills.length > 0 && !list.length && <p>{ui('No matches')}</p>}
            {list.map((s) => {
              const hidden = w.policy.hidden.has(s.id);
              const enabled = !hidden && s.mode !== 'off';
              const installedCopy = copies.some((c) => c.name === s.name && c.state !== 'missing');
              const copy = copies.find((c) => c.name === s.name && c.destination === dest);
              return (
                <article key={s.id} className="kg-entry">
                  <div className="sf-line">
                    <FileCode2 />
                    <b>{'$' + s.name}</b>
                    <small>{ui(hidden ? 'Human only' : modes[s.mode])}</small>
                    <div className="push">
                      <AudienceToggle w={w} id={s.id} compact />
                    </div>
                    <button
                      className="ic"
                      aria-label={ui('Edit project skill')}
                      title={ui('Edit project skill')}
                      onClick={() => open('skill', s.id)}
                    >
                      <Pencil />
                    </button>
                    <button
                      className="ic"
                      title={ui('Remove skill')}
                      aria-label={ui('Remove skill')}
                      onClick={() => confirmRemoval(s.id)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <p>{s.description}</p>
                  {!enabled && installedCopy && (
                    <button type="button" className="pl-link" onClick={() => open('copies')}>
                      {ui('A native copy is still available to coding agents. Review copies')}
                    </button>
                  )}
                  <details>
                    <summary>{ui('Instructions or reading')}</summary>
                    <pre>{s.body}</pre>
                    {s.source && <small>{s.source}</small>}
                  </details>
                  {remove === s.id ? (
                    <div className="sf-line wrap">
                      <small>{ui('Remove from Studio? Native copies are managed separately.')}</small>
                      <button className="sf-btn" onClick={() => confirmRemoval('')}>
                        {ui('Cancel')}
                      </button>
                      <button
                        className="sf-btn"
                        disabled={busy}
                        onClick={() =>
                          void act(() =>
                            writeSkills(
                              skills.filter((r) => r.id !== s.id),
                              ui('Skill removed from Studio.'),
                            ),
                          )
                        }
                      >
                        {ui('Confirm removal')}
                      </button>
                    </div>
                  ) : (
                    <div className="sf-line wrap">
                      {intent.insert && enabled && (
                        <button
                          className="sf-btn"
                          onClick={() => {
                            close();
                            intent.insert?.(s.name);
                          }}
                        >
                          {ui('Use in Chat')}
                        </button>
                      )}
                      {enabled && copy?.state !== 'installed' && copy?.state !== 'changed' && (
                        <button
                          type="button"
                          className="sf-btn"
                          disabled={busy}
                          onClick={() => void previewFile(s.name, dest)}
                        >
                          {ui(copy ? 'Review update' : 'Preview install')}
                          <ChevronRight />
                        </button>
                      )}
                      {copy && (
                        <button type="button" className="pl-link sf-line" onClick={() => open('copies')}>
                          {copy.state === 'installed' && <Check />}
                          {ui(copyState[copy.state])} · {dest === '.agents' ? 'Codex' : 'Claude Code'}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
            {skills.length > 0 && (
              <label className="sf-line kg-target">
                {ui('Native destination')}
                <select value={dest} onChange={(e) => destination(e.target.value as Destination)}>
                  <option value=".agents">Codex · .agents/skills/</option>
                  <option value=".claude">Claude Code · .claude/skills/</option>
                </select>
              </label>
            )}
          </>
        )}
        {page === 'rules' && (
          <>
            {!decisions.length && (
              <div className="kg-example">
                <b>{ui('Save decisions that should apply across this game.')}</b>
                <p>{ui('In Chat, type a rule to review where it will be saved.')}</p>
                <code>/rule {ui('Character height')} = 64 px</code>
              </div>
            )}
            {decisions.length > 0 && !settings.length && <p>{ui('No matches')}</p>}
            {settings.map((d) => {
              const rev = d.revisions.at(-1)!;
              const hidden = w.policy.hidden.has(d.id);
              const source = plan.sections.find((s) => s.id === rev.section);
              return (
                <article className="kg-entry" key={d.id}>
                  <div className="sf-line">
                    <BookOpen />
                    <b>{rev.title}</b>
                    <small>
                      v{d.revisions.length} ·{' '}
                      {ui(
                        !rev.active
                          ? 'Retired'
                          : hidden
                            ? 'Human only'
                            : current.some((r) => r.id === d.id)
                              ? 'Active'
                              : 'Review source',
                      )}
                    </small>
                    <div className="push">
                      <AudienceToggle w={w} id={d.id} compact />
                    </div>
                  </div>
                  {rev.reason && <p>{rev.reason}</p>}
                  <div className="sf-line wrap">
                    <button
                      className="sf-btn"
                      disabled={!source}
                      onClick={() => {
                        close();
                        go(source!.id);
                      }}
                    >
                      {ui('Open in Game Bible')}
                    </button>
                    <button className="sf-btn" disabled={hidden || busy} onClick={() => open('rule', d.id)}>
                      <Pencil />
                      {ui('Revise')}
                    </button>
                    {rev.active && (
                      <button
                        className="pl-link push"
                        disabled={busy}
                        onClick={() =>
                          void act(() =>
                            commit(
                              {
                                ...plan,
                                intelligence: {
                                  ...meta,
                                  decisions: meta.decisions.map((v) =>
                                    v === d
                                      ? {
                                          ...v,
                                          revisions: [
                                            ...v.revisions,
                                            { ...rev, active: false, date: Date.now() },
                                          ],
                                        }
                                      : v,
                                  ),
                                },
                              },
                              'rules',
                              ui('Rule retired. The Bible section remains available for reference.'),
                            ),
                          )
                        }
                      >
                        {ui('Retire decision')}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </>
        )}
        {page === 'copies' && (
          <>
            <p>
              {ui(
                'Native files are snapshots in this project. Editing, hiding or disabling a Studio skill does not change an installed copy.',
              )}
            </p>
            {!copies.length && (
              <div className="kg-example">{ui('No native skills installed by this Studio profile.')}</div>
            )}
            {copies.map((c) => (
              <article key={c.path} className="kg-entry">
                <b>{c.path}</b>
                <div className="sf-line wrap">
                  <small>{ui(copyState[c.state])}</small>
                  {c.state !== 'changed' && (
                    <button
                      className="sf-btn push"
                      disabled={busy}
                      onClick={() => void previewFile(c.name, c.destination, true)}
                    >
                      {ui('Review removal')}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </>
        )}
        {page === 'preview' && preview && (
          <>
            <div className="kg-example">
              <small>{preview.root}</small>
              <b>{preview.path}</b>
              <p>
                {ui(
                  'Other coding agents can read this file. Only confirm text you trust. No scripts or global settings will be installed.',
                )}
              </p>
            </div>
            {preview.prior && preview.next && (
              <details>
                <summary>{ui('Current file')}</summary>
                <pre>{preview.prior}</pre>
              </details>
            )}
            <pre className="kg-file">{preview.next || preview.prior || ui('File missing')}</pre>
            <div className="sf-line kg-actions">
              <button className="sf-btn" disabled={busy} onClick={back}>
                {ui('Cancel')}
              </button>
              <button
                className="sf-btn primary push"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await api(path, { action: 'apply', ticket: preview.ticket });
                    open('copies');
                    notify(ui(preview.remove ? 'Native copy removed.' : 'Installed in this project only.'));
                  })
                }
              >
                {ui(preview.remove ? 'Remove native copy' : 'Install for this project')}
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
