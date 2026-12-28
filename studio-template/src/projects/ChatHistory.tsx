import { memo, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock3,
  FilePenLine,
  LoaderCircle,
  Folder,
  FolderOpen,
  History,
  Inbox,
  Pencil,
  Pin,
  PinOff,
  Search,
  SquarePen,
  X,
} from 'lucide-react';
import { marked } from 'marked';
import { agentNames } from '../../projects/chat-models.mjs';
import { useLanguage, useText } from '../language';
import { api, message, request } from './api';
import { Dialog, Field } from './ui';
import { scopeNames } from './ChatScope';
import { ProviderIcon } from './ModelPicker';
import type { Agent } from './ProviderState';
import type { useChatHistory } from './useChatHistory';
import './history.css';

const areas = { ...scopeNames, review: 'Compare', general: 'General' } as const;
type Kind = keyof typeof areas;
type ChatRow = {
  id: string;
  first: string;
  title: string;
  category: string;
  pinned: boolean;
  revision: string | null;
  count: number;
  pending: number;
  updated: number;
  kind: Kind;
  kinds: Kind[];
  subject: string;
  agent: Agent;
  preview: string;
  snippet?: string;
  hit?: string;
};
type Results = { chats: ChatRow[]; categories: string[] };
type View = 'all' | 'pinned' | 'uncategorised' | { category: string };

function Excerpt({ text, query }: { text: string; query: string }) {
  const plain = marked.Lexer.lexInline(text.replace(/^#{1,6}\s+/, ''))
    .map((token) => ('text' in token && typeof token.text === 'string' ? token.text : token.raw))
    .join('');
  const index = query ? plain.toLowerCase().indexOf(query.toLowerCase()) : -1;
  return (
    <span className="ch-snippet">
      {index < 0 ? (
        plain
      ) : (
        <>
          {plain.slice(0, index)}
          <mark>{plain.slice(index, index + query.length)}</mark>
          {plain.slice(index + query.length)}
        </>
      )}
    </span>
  );
}

function EditChat({
  row,
  categories,
  save,
  cancel,
  busy,
}: {
  row: ChatRow;
  categories: string[];
  save: (row: ChatRow) => void;
  cancel: () => void;
  busy: boolean;
}) {
  const ui = useText();
  const [title, rename] = useState(row.title);
  const [category, move] = useState(row.category);
  return (
    <form
      className="sf-stack ch-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const value = category.trim();
        if (!busy && title.trim())
          save({
            ...row,
            title: title.trim(),
            category: categories.find((c) => c.toLowerCase() === value.toLowerCase()) ?? value,
          });
      }}
    >
      <Field label={ui('Chat title')} value={title} update={rename} max={120} focus />
      <div className="sf-field">
        <label htmlFor="ch-category">{ui('Category')}</label>
        <div className="sf-line">
          <input
            id="ch-category"
            list="ch-categories"
            value={category}
            maxLength={48}
            placeholder={ui('Type a new category or choose one')}
            onChange={(e) => move(e.target.value)}
          />
          {category && (
            <button
              type="button"
              className="ic"
              aria-label={ui('Remove category')}
              title={ui('Remove category')}
              onClick={() => move('')}
            >
              <X />
            </button>
          )}
        </div>
        <datalist id="ch-categories">
          {categories.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>
      <div className="sf-line">
        <button type="button" className="sf-btn" onClick={cancel} disabled={busy}>
          {ui('Cancel')}
        </button>
        <button type="submit" className="sf-btn primary push" disabled={busy || !title.trim()}>
          <Check />
          {ui('Save changes')}
        </button>
      </div>
    </form>
  );
}

export const ChatHistory = memo(function ChatHistory({
  history,
  drafts,
  select,
  project,
  disabled,
  sidebar,
  width,
  running,
}: {
  history: ReturnType<typeof useChatHistory>;
  drafts?: (show:boolean)=>void;
  select: (id?: string, hit?: string) => void;
  project: string;
  disabled: boolean;
  sidebar: boolean;
  width: number;
  running?: string;
}) {
  const { ui, language } = useLanguage();
  const [query, search] = useState('');
  const [area, filter] = useState('');
  const [view, choose] = useState<View>('all');
  const [data, replace] = useState<Results>({ chats: [], categories: [] });
  const [error, fail] = useState('');
  const [loading, wait] = useState(true);
  const [editing, edit] = useState<ChatRow>();
  const [saving, save] = useState(false);
  const [version, refresh] = useState(0);
  const { base } = history;
  const text = query.trim();
  const dates = useMemo(
    () => ({
      full: new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }),
      short: new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric' }),
    }),
    [language],
  );
  const visible = sidebar || history.show;
  const activity = sidebar ? history.activity : '';
  useEffect(() => {
    if (!visible) return;
    const ctrl = new AbortController();
    wait(true);
    const timer = window.setTimeout(
      async () => {
        try {
          const res = text
            ? await request(base + '/search', { query: text }, ctrl.signal)
            : await request(base, undefined, ctrl.signal);
          const result: Results = await res.json();
          if (!ctrl.signal.aborted) {
            replace(result);
            fail('');
          }
        } catch (e) {
          if (!ctrl.signal.aborted) fail(message(e));
        } finally {
          if (!ctrl.signal.aborted) wait(false);
        }
      },
      text ? 200 : sidebar ? 60 : 0,
    );
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [base, text, version, activity, visible, sidebar]);

  function newChat() {
    search('');
    filter('');
    choose('all');
    select();
  }

  async function update(row: ChatRow) {
    if (saving) return;
    save(true);
    fail('');
    try {
      const { id, first: anchor, revision, pinned, title, category } = row;
      await api(base + '/' + id, { anchor, revision, pinned, title, category });
      history.edit(id, title, category);
      if (editing && typeof view === 'object' && view.category !== category)
        choose(category ? { category } : 'all');
      else if (editing && view === 'uncategorised' && category) choose({ category });
      edit(undefined);
      refresh((n) => n + 1);
    } catch (e) {
      fail(message(e));
    } finally {
      save(false);
    }
  }

  if (!visible && !editing) return null;
  const results = data.chats.filter((r) => !history.show || !area || r.kinds.some((k) => areas[k] === area));
  const matches = (r: ChatRow, v: View) =>
    typeof v === 'object'
      ? r.category === v.category
      : v === 'pinned'
        ? r.pinned
        : v === 'uncategorised'
          ? !r.category
          : true;
  const rows = results.filter((r) => matches(r, view));
  const menu = (v: View, name: string, Icon: typeof Folder) => {
    const active =
      typeof v === 'object' ? typeof view === 'object' && v.category === view.category : view === v;
    return (
      <button
        type="button"
        key={typeof v === 'object' ? 'cat-' + name : v}
        aria-pressed={active}
        aria-label={name}
        title={name}
        onClick={() => choose(v)}
      >
        <Icon />
        <span>{name}</span>
        <small>{results.filter((r) => matches(r, v)).length}</small>
      </button>
    );
  };
  const busy = saving || history.loading;
  const actions = (row: ChatRow) => {
    const pin = row.pinned ? ui('Unpin chat') : ui('Pin chat');
    return (
      <div className="sf-line ch-actions">
        <button
          type="button"
          className="ic"
          disabled={busy || loading}
          title={pin}
          aria-label={pin}
          onClick={() => update({ ...row, pinned: !row.pinned })}
        >
          {row.pinned ? <PinOff /> : <Pin />}
        </button>
        <button
          type="button"
          className="ic"
          disabled={busy || loading}
          title={ui('Edit chat')}
          aria-label={ui('Edit chat')}
          onClick={() => {
            fail('');
            edit(row);
          }}
        >
          <Pencil />
        </button>
      </div>
    );
  };
  // Both presentations use the same query, per-project permissions and edit
  // revision. Opening the full catalogue keeps the rail in place behind it.
  const rail = sidebar && (
    <nav className="ch-rail" style={{ width }} aria-label={ui('Project chats')}>
      <div className="ch-project" title={project}>
        <FolderOpen />
        <strong>{project}</strong>
        {drafts && <button className="ic push" type="button" title={ui('Local drafts')} aria-label={ui('Local drafts')} onClick={()=>drafts(true)}><FilePenLine/></button>}
      </div>
      <button type="button" className="ch-create" disabled={disabled || busy} onClick={newChat}>
        <SquarePen />
        {ui('New chat')}
      </button>
      <label className="sf-search">
        <Search />
        <input
          type="search"
          maxLength={160}
          value={query}
          onChange={(e) => search(e.target.value)}
          aria-label={ui('Search chats')}
          placeholder={ui('Search chats')}
        />
      </label>
      <label className="ch-filter">
        <select
          value={typeof view === 'object' ? 'cat:' + view.category : view}
          onChange={(e) => {
            const value = e.target.value;
            choose(value.startsWith('cat:') ? { category: value.slice(4) } : (value as View));
          }}
          aria-label={ui('Chat categories')}
        >
          <option value="all">{ui('All chats')}</option>
          <option value="pinned">{ui('Pinned')}</option>
          <option value="uncategorised">{ui('Uncategorised')}</option>
          {data.categories.length > 0 && (
            <optgroup label={ui('Categories')}>
              {data.categories.map((category) => (
                <option key={category} value={'cat:' + category}>
                  {category}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <ChevronDown />
      </label>
      <div className="ch-rail-list" role="list" aria-busy={loading}>
        {rows.map((row, i) => (
          <div key={row.id} role="listitem">
            {(!i || row.pinned !== rows[i - 1].pinned) && (
              <h4>{row.pinned ? ui('Pinned') : ui('Recent chats')}</h4>
            )}
            <div className="ch-thread" data-current={row.id === history.id}>
              <button
                type="button"
                className="ch-switch"
                disabled={disabled || busy || loading}
                aria-current={row.id === history.id}
                aria-label={row.title}
                title={row.title}
                onClick={() => select(row.id, row.hit)}
              >
                <span className="ch-line">
                  {running === row.id ? (
                    <LoaderCircle className="ct-spin" aria-label={ui('Working')} />
                  ) : row.pending > 0 ? (
                    <Clock3 className="ch-await" aria-label={ui('Awaiting approval')} />
                  ) : (
                    <ProviderIcon id={row.agent} />
                  )}
                  <span>{row.title}</span>
                  <time title={dates.full.format(row.updated)}>{dates.short.format(row.updated)}</time>
                </span>
                {text && row.snippet ? (
                  <Excerpt text={row.snippet} query={text} />
                ) : (
                  row.category && <small>{row.category}</small>
                )}
              </button>
              {actions(row)}
            </div>
          </div>
        ))}
        {!rows.length && (
          <p>
            {ui(loading ? 'Loading…' : text || area || view !== 'all' ? 'No matching chats' : 'No chats yet')}
          </p>
        )}
        {error && !editing && !history.show && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
      </div>
    </nav>
  );
  if (sidebar && !editing && !history.show) return rail;
  return (
    <>
      {rail}
      <Dialog
        wide={!editing}
        title={editing ? ui('Edit chat') : ui('Chat history')}
        close={() => {
          if (busy) return;
          fail('');
          history.fail('');
          if (editing) {
            edit(undefined);
            refresh((n) => n + 1);
          } else history.display(false);
        }}
      >
        {editing ? (
          <EditChat
            row={editing}
            categories={data.categories}
            save={update}
            busy={busy}
            cancel={() => {
              edit(undefined);
              fail('');
              refresh((n) => n + 1);
            }}
          />
        ) : (
          <div className="ch-history">
            <div className="sf-line ch-tools">
              <label className="sf-search">
                <Search />
                <input
                  autoFocus
                  type="search"
                  maxLength={160}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  aria-label={ui('Search chats')}
                  placeholder={ui('Search titles and messages…')}
                />
              </label>
              <select value={area} onChange={(e) => filter(e.target.value)} aria-label={ui('Workspace')}>
                <option value="">{ui('All workspaces')}</option>
                {[...new Set(Object.values(areas))].map((k) => (
                  <option key={k} value={k}>
                    {ui(k)}
                  </option>
                ))}
              </select>
              <button className="sf-btn primary" disabled={disabled || busy} onClick={newChat}>
                <SquarePen />
                {ui('New chat')}
              </button>
            </div>
            <div className="ch-contents">
              <nav aria-label={ui('Chat categories')}>
                <b title={project}>{project}</b>
                {drafts && <button type="button" className="sf-line" onClick={()=>{history.display(false);drafts(true)}}><FilePenLine/>{ui('Local drafts')}</button>}
                {menu('all', ui('All chats'), History)}
                {menu('pinned', ui('Pinned'), Pin)}
                <h4>{ui('Categories')}</h4>
                {menu('uncategorised', ui('Uncategorised'), Inbox)}
                {data.categories.map((category) =>
                  menu(
                    { category },
                    category,
                    typeof view === 'object' && view.category === category ? FolderOpen : Folder,
                  ),
                )}
              </nav>
              <div className="ch-results" aria-busy={loading} role="list">
                {rows.map((row) => {
                  const areaName = areas[row.kind] ?? 'General';
                  return (
                    <div role="listitem" key={row.id} className="ch-row" data-current={row.id === history.id}>
                      <button
                        className="ch-open"
                        disabled={disabled || busy || loading}
                        aria-current={row.id === history.id}
                        aria-label={row.title}
                        onClick={() => select(row.id, row.hit)}
                      >
                        <span className="sf-line">
                          <ProviderIcon id={row.agent} />
                          <b title={row.title}>{row.title}</b>
                          {row.pinned && <Pin className="ch-pinned" />}
                          <time className="push" title={new Date(row.updated).toLocaleString(language)}>
                            {new Date(row.updated).toLocaleString(language, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </time>
                        </span>
                        <Excerpt text={row.snippet || row.preview} query={text} />
                        <span className="sf-line ch-meta">
                          {row.category && <span className="ch-tag">{row.category}</span>}
                          <small>
                            {[
                              ui(areaName),
                              row.subject,
                              row.agent === 'local' ? ui('Local planner') : agentNames[row.agent],
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                          {row.pending > 0 && <small className="ch-await">{ui('Awaiting approval')}</small>}
                          <small className="ch-count">
                            {row.count} {ui(row.count === 1 ? 'exchange' : 'exchanges')}
                          </small>
                        </span>
                      </button>
                      {actions(row)}
                    </div>
                  );
                })}
                {!rows.length && (
                  <div className="ch-empty">
                    <History />
                    <b>
                      {loading
                        ? ui('Loading…')
                        : text || area || view !== 'all'
                          ? ui('No matching chats')
                          : ui('No chats yet')}
                    </b>
                    {!loading && !text && !area && view === 'all' && (
                      <p>{ui('Send a message to start this project’s history.')}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
            {!!data.chats.length && (
              <small>{ui('Use the pencil to rename a chat or give it a category.')}</small>
            )}
          </div>
        )}
        {(error || history.error) && (
          <p role="alert" className="problem">
            {error || history.error}
          </p>
        )}
      </Dialog>
    </>
  );
});
