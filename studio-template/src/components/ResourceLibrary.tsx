import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Check,
  ChevronRight,
  Code2,
  Database,
  FileText,
  HardDrive,
  Layers,
  Library,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { search } from '../../library/search.mjs';
import './resourceLibrary.css';

const ids = ['texel', 'blueprint', 'web'] as const;
type SourceId = (typeof ids)[number];
type Entry = { id: string; title: string; category: string; summary: string; body: string; path: string };
type Version = { revision: string; hash: string };
type Pack = Version & { id: SourceId; entries: Entry[] };
type Collection = Pack & {
  name: string;
  repo: string;
  credit: string;
  license: string;
  previous: Version | null;
  warning?: string;
};
type Row = Entry & { source: SourceId };
type Action = 'check' | 'preview' | 'apply' | 'rollback';
const icons = { texel: Boxes, blueprint: Layers, web: Code2 };
const descriptions = {
  texel: 'Rendering techniques',
  blueprint: 'Game engineering',
  web: 'Web platform skills',
};
const short = (rev: string) => rev.slice(0, 9);

async function api<T>(id: SourceId, action?: Action, base = '', target = ''): Promise<T> {
  const r = await fetch(
    '/api/library/' + id + (action ? '/' + action : ''),
    action
      ? {
          method: 'POST',
          headers: { 'X-Library-Action': action, 'X-Library-Base': base, 'X-Library-Target': target },
        }
      : {},
  );
  const data = await r.json();
  if (!r.ok) throw Error(data.error || 'The local library is unavailable.');
  return data;
}

// No upstream HTML, executable examples, embedded images or automatic link resolution.
function Article({ entry, source }: { entry: Entry; source: Collection }) {
  const sourceRoot = 'https://github.com/' + source.repo + '/blob/' + source.revision + '/';
  const lines = entry.body.split('\n');
  if (lines[0].startsWith('# ')) lines.shift();
  const parts = lines
    .join('\n')
    .trim()
    .split(/(\x60{3}[\s\S]*?\x60{3})/g);
  return (
    <article className="rl-reader">
      <div className="rl-meta">
        {source.name} <ChevronRight />
        {entry.category}
      </div>
      <h2>{entry.title}</h2>
      <details className="rl-cite">
        <summary>Use this guide with an assistant</summary>
        <p>
          Give your assistant this reference ID. Ask it to use the local library and treat examples as source
          material only.
        </p>
        <code>
          {source.id} · {entry.id}
        </code>
      </details>
      {entry.body.includes(entry.summary) ? null : <p className="rl-summary">{entry.summary}</p>}
      <div className="rl-prose">
        {parts.map((part, i) =>
          part.startsWith('\x60\x60\x60') ? (
            <pre key={i}>
              {part
                .replace(/^\x60{3}[^\n]*\n?/, '')
                .slice(0, -3)
                .trimEnd()}
            </pre>
          ) : (
            part.split(/\n{2,}/).map((p, j) => {
              const clean = p.trim();
              if (!clean) return null;
              const key = i + '-' + j;
              return /^#{1,5} [^\n]+$/.test(clean) ? (
                <h3 key={key}>{clean.replace(/^#+ /, '')}</h3>
              ) : (
                <p key={key}>{clean}</p>
              );
            })
          ),
        )}
      </div>
      <footer>
        <a href={sourceRoot + entry.path} target="_blank" rel="noopener noreferrer">
          Original source <ArrowUpRight />
        </a>
        <a href={sourceRoot + source.license} target="_blank" rel="noopener noreferrer">
          Licence &amp; credits <ArrowUpRight />
        </a>
        <p>
          {source.credit}{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY 4.0
          </a>
        </p>
        <code>
          {source.repo} · {short(source.revision)}
        </code>
      </footer>
    </article>
  );
}

function changes(old: Entry[], next: Entry[]) {
  const left = new Map(old.map((e) => [e.id, e]));
  const result: { label: string; before?: Entry; after?: Entry }[] = [];
  for (const e of next) {
    const before = left.get(e.id);
    if (!before || JSON.stringify(before) !== JSON.stringify(e))
      result.push({ label: before ? 'Changed' : 'Added', before, after: e });
    left.delete(e.id);
  }
  for (const before of left.values()) result.push({ label: 'Removed', before });
  return result;
}

function Updates({
  collections,
  replace,
  back,
}: {
  collections: Collection[];
  replace: (source: Collection) => void;
  back: () => void;
}) {
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [latest, setLatest] = useState<Partial<Record<SourceId, string>>>({});
  const [proposal, setProposal] = useState<Pack>();
  const [restore, setRestore] = useState<Collection>();
  const [index, setIndex] = useState(0);
  const selected = collections.find((c) => c.id === proposal?.id);
  const diff = useMemo(
    () => (proposal && selected ? changes(selected.entries, proposal.entries) : []),
    [selected, proposal],
  );

  async function run(c: Collection, action: Action, target = '') {
    setBusy(action + ' · ' + c.name);
    setNotice('');
    try {
      if (action === 'check') {
        setLatest((p) => ({ ...p, [c.id]: undefined }));
        const { revision } = await api<{ revision: string }>(c.id, action);
        setLatest((p) => ({ ...p, [c.id]: revision }));
        setNotice(
          c.name +
            (c.revision === revision
              ? ' is up to date.'
              : ' has a different upstream revision. Preview it to check the actual changes.'),
        );
      } else if (action === 'preview') {
        setProposal(await api<Pack>(c.id, action, c.hash, target));
        setIndex(0);
      } else {
        const updated = await api<Collection>(c.id, action, c.hash, target);
        replace(updated);
        setProposal(undefined);
        setRestore(undefined);
        setLatest((p) => ({ ...p, [c.id]: undefined }));
        setNotice(
          c.name +
            (action === 'apply' ? ' updated.' : ' restored.') +
            ' The previous copy is available locally.',
        );
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy('');
    }
  }
  const message = (
    <div className="rl-message" role="status">
      {busy ? 'Working · ' + busy : notice}
    </div>
  );
  if (proposal && selected) {
    const pair = diff[index];
    return (
      <div className="rl-updates">
        <button
          className="rl-btn"
          disabled={!!busy}
          onClick={() => {
            setProposal(undefined);
            setNotice('');
          }}
        >
          <ArrowLeft /> Discard preview
        </button>
        <h2>{selected.name} · Review changes</h2>
        <p>
          {short(selected.revision)} → {short(proposal.revision)} ·{' '}
          {['Added', 'Changed', 'Removed']
            .map((label) => label + ' ' + diff.filter((p) => p.label === label).length)
            .join(' · ')}
        </p>
        <p className="rl-hash">SHA-256 · {proposal.hash}</p>
        {pair ? (
          <>
            <select
              aria-label="Changed documents"
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
            >
              {diff.map((p, i) => (
                <option key={i} value={i}>
                  {p.label} · {p.after?.title || p.before?.title}
                </option>
              ))}
            </select>
            <div className="rl-compare">
              {[pair.before, pair.after].map((entry, i) => (
                <div key={i}>
                  <strong>{i ? 'Incoming' : 'Installed'}</strong>
                  <pre>
                    {entry ? [entry.title, entry.category, entry.summary, entry.body].join('\n\n') : '—'}
                  </pre>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p>There are no changes to the selected documents.</p>
        )}
        <button
          className="rl-btn primary"
          disabled={!!busy}
          onClick={() => run(selected, 'apply', proposal.hash)}
        >
          <Check />
          Apply reviewed version
        </button>
        {message}
      </div>
    );
  }
  return (
    <div className="rl-updates">
      <button className="rl-btn" onClick={back}>
        <ArrowLeft />
        Back to library
      </button>
      <h2>Manage offline copies</h2>
      <p>
        Check contacts api.github.com for one public repository. Preview downloads that revision from
        codeload.github.com (up to 70 MB). Your searches, project files and notes stay local.
      </p>
      <p>
        Only reference text and skill guides are updated. Active instructions, scripts and MCP settings are
        unchanged. One previous version is retained.
      </p>
      {collections.map((c) => {
        const Icon = icons[c.id],
          remote = latest[c.id];
        return (
          <section key={c.id}>
            <div className={'rl-symbol ' + c.id}>
              <Icon />
            </div>
            <div className="rl-source">
              <strong>{c.name}</strong>
              <span>
                {c.repo} · {c.entries.length} guides
              </span>
              <code>
                Local {short(c.revision)}
                {remote ? ' · GitHub ' + short(remote) : ''}
              </code>
              {c.warning && <p>{c.warning}</p>}
            </div>
            {restore === c ? (
              <>
                <button className="rl-btn" onClick={() => setRestore(undefined)} disabled={!!busy}>
                  Cancel
                </button>
                <button
                  className="rl-btn primary"
                  disabled={!!busy}
                  onClick={() => run(c, 'rollback', c.previous!.hash)}
                >
                  Restore {short(c.previous!.revision)}
                </button>
              </>
            ) : (
              <>
                {!!c.previous && (
                  <button className="rl-btn" disabled={!!busy} onClick={() => setRestore(c)}>
                    Restore previous
                  </button>
                )}
                {remote && remote !== c.revision ? (
                  <button
                    className="rl-btn primary"
                    disabled={!!busy || !!c.warning}
                    onClick={() => run(c, 'preview', remote)}
                  >
                    Download preview
                  </button>
                ) : (
                  <button className="rl-btn" disabled={!!busy || !!c.warning} onClick={() => run(c, 'check')}>
                    <RefreshCw />
                    Check GitHub
                  </button>
                )}
              </>
            )}
          </section>
        );
      })}
      {message}
    </div>
  );
}

export function ResourceLibrary({ close, dark }: { close: () => void; dark: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [error, setError] = useState('');
  const [manage, setManage] = useState(false);
  const [scope, setScope] = useState<SourceId | 'all'>('all');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [key, setKey] = useState('texel/screen-space-reflections');
  const pending = useRef<Promise<PromiseSettledResult<Collection>[]> | null>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    let current = true;
    pending.current ??= Promise.allSettled(ids.map((id) => api<Collection>(id)));
    pending.current.then((results) => {
      if (!current) return;
      setCollections(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
      if (results.some((r) => r.status === 'rejected'))
        setError('One or more local collections could not be opened. Check the Studio server and snapshots.');
    });
    return () => {
      current = false;
      dialog.close();
    };
  }, []);
  const entries = useMemo(
    () => collections.flatMap((c) => c.entries.map((e) => ({ ...e, source: c.id }))),
    [collections],
  );
  const scoped = useMemo(
    () => entries.filter((e) => scope === 'all' || scope === e.source),
    [entries, scope],
  );
  const categories = useMemo(() => Array.from(new Set(scoped.map((e) => e.category))).sort(), [scoped]);
  const results = useMemo(() => {
    const list = search(
      scoped.filter((e) => !category || e.category === category),
      query,
    );
    if (query.trim()) return list;
    const spotlight = [
      'screen-space-reflections',
      'camera-shake--unity-technologies-com-unity-cinemachine',
      'accessibility/accessibility',
    ];
    const rank = (e: Row) => {
      const n = spotlight.indexOf(e.id);
      return n === -1 ? 99 : n;
    };
    return list.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
  }, [scoped, category, query]);
  const uid = (r: Row) => r.source + '/' + r.id;
  const entry = results.find((e) => uid(e) === key) ?? results[0];
  const active = collections.find((c) => c.id === entry?.source);
  const reset = () => {
    setKey('');
    setCategory('');
  };
  const problem = error || collections.find((c) => c.warning)?.warning;
  return (
    <dialog
      ref={ref}
      className={'rl-dialog' + (dark ? ' rl-dark' : '')}
      aria-label="Resource library"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="rl-top">
        <Library />
        <h1>Resource library</h1>
        <span className="rl-local">
          <HardDrive />
          Offline · {entries.length}
        </span>
        <button className="rl-btn rl-manage" onClick={() => setManage(!manage)}>
          {manage ? <BookOpen /> : <RefreshCw />}
          {manage ? 'Browse' : 'Check for updates'}
        </button>
        <button className="rl-close" aria-label="Close library" onClick={close}>
          <X />
        </button>
      </div>
      {problem && (
        <div className="rl-warning" role="alert">
          {problem}
        </div>
      )}
      {manage ? (
        <Updates
          collections={collections}
          back={() => setManage(false)}
          replace={(replacement) =>
            setCollections((all) => all.map((c) => (c.id === replacement.id ? replacement : c)))
          }
        />
      ) : (
        <div className="rl-layout">
          <div className="rl-side">
            <div className="rl-overline">Collections</div>
            <button
              aria-pressed={scope === 'all'}
              onClick={() => {
                setScope('all');
                reset();
              }}
            >
              <Database />
              All guides <span>{entries.length}</span>
            </button>
            {collections.map((c) => {
              const Icon = icons[c.id];
              return (
                <button
                  key={c.id}
                  aria-pressed={scope === c.id}
                  title={c.name}
                  onClick={() => {
                    setScope(c.id);
                    reset();
                  }}
                >
                  <div className={'rl-symbol ' + c.id}>
                    <Icon />
                  </div>
                  <div>
                    {c.name}
                    <small>{descriptions[c.id]}</small>
                  </div>
                  <span>{c.entries.length}</span>
                </button>
              );
            })}
            <div className="rl-help">
              <ShieldCheck /> <strong>Local reference only</strong>
              <p>Search stays on this device. Try water, 鏡頭震動 or 無障礙. No AI tools run here.</p>
            </div>
          </div>
          <div className="rl-results">
            <label>
              <Search />
              <input
                type="search"
                aria-label="Search resources"
                placeholder="Search guides…"
                value={query}
                maxLength={150}
                autoFocus
                onChange={(e) => {
                  setQuery(e.target.value);
                  setKey('');
                }}
              />
            </label>
            <select
              value={category}
              aria-label="Filter by topic"
              onChange={(e) => {
                setCategory(e.target.value);
                setKey('');
              }}
            >
              <option value="">All topics</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <div className="rl-overline">
              {results.length} {results.length === 1 ? 'result' : 'results'}
            </div>
            <div key={scope + category + query} className="rl-list">
              {results.map((r) => (
                <button key={uid(r)} aria-pressed={entry === r} onClick={() => setKey(uid(r))}>
                  <small>
                    <i className={r.source} />
                    {r.category}
                  </small>
                  <strong>{r.title}</strong>
                  <span>{r.summary}</span>
                </button>
              ))}
              {!results.length && (
                <p>
                  {!collections.length && !error
                    ? 'Opening local files…'
                    : 'No matches. Try water, 鏡頭震動 or accessibility.'}
                </p>
              )}
            </div>
          </div>
          {entry && active ? (
            <Article key={uid(entry)} entry={entry} source={active} />
          ) : (
            <div className="rl-empty">
              <FileText />
              Select a guide
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
