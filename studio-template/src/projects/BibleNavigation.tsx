import {
  memo,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  EyeOff,
  FileText,
  FolderInput,
  PanelLeftClose,
  PanelRightClose,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ancestors, documentGraph, filterDocuments, relatedPages } from '../../projects/document-graph.mjs';
import { duplicateDocumentTitle } from '../../projects/bible-documents.mjs';
import type { BibleDoc } from '../tabs/GameBibleTab';
import type { Workspace } from './workspace';
import type { useBibleDocuments } from './BibleDocuments';
import { TagButton } from './DesignTags';
import { assignTag } from '../../projects/tags.mjs';
import { MarkdownFiles } from './MarkdownFiles';
import { Dialog } from './ui';
import { usePopoverMenu } from './usePopoverMenu';
import { useText } from '../language';
import './bible-navigation.css';

type Graph = ReturnType<typeof documentGraph>;
export type Book = {
  docs: BibleDoc[];
  active: BibleDoc;
  graph: Graph;
  local?: Workspace;
  title: (doc: BibleDoc) => string;
  actions: ReturnType<typeof useBibleDocuments>;
  select: (id: string) => void;
  open: (id: string) => void;
  move: (id: string, target: string | null | undefined) => void;
  filter: ReturnType<typeof useDocumentFilter>;
};

export function useDocumentFilter(graph: Graph, docs: BibleDoc[], local?: Workspace) {
  const [query, search] = useState('');
  const [selected, choose] = useState<string[]>([]);
  const [untagged, empty] = useState(false);
  const tags = useMemo(
    () => (local?.plan.tags ?? []).filter((t) => selected.includes(t.id)),
    [local?.plan.tags, selected],
  );
  const result = useMemo(
    () =>
      filterDocuments(
        graph,
        docs,
        local?.plan.tagged,
        query,
        tags.map((t) => t.id),
        untagged,
      ),
    [graph, docs, local?.plan.tagged, query, tags, untagged],
  );
  function toggle(id: string) {
    empty(false);
    choose((ids) => (ids.includes(id) ? ids.filter((k) => k !== id) : [...ids, id]));
  }
  return {
    ...result,
    query,
    search,
    tags,
    toggle,
    untagged,
    toggleUntagged() {
      choose([]);
      empty(!untagged);
    },
    clear() {
      search('');
      choose([]);
      empty(false);
    },
  };
}

export function DocumentTags({ book, inspector = false }: { book: Book; inspector?: boolean }) {
  const ui = useText();
  const { local, active } = book;
  if (!local) return null;
  return (
    <div className="bn-tags">
      {local.plan.tags
        ?.filter((t) => local.plan.tagged?.[active.id]?.includes(t.id))
        .map((t) => (
          <span className="dt-pill" style={{ '--tag-color': t.color } as CSSProperties} key={t.id}>
            <i />
            <span title={t.name}>{t.name}</span>
            <button
              aria-label={ui('Remove document tag') + ' · ' + t.name}
              title={ui('Remove document tag')}
              onClick={() => local.edit((p) => assignTag(p, [active.id], t.id, false))}
            >
              <X />
            </button>
          </span>
        ))}
      <TagButton
        inline
        w={local}
        targets={[active.id]}
        label={ui(inspector ? 'Edit document tags' : 'Document tags')}
      />
    </div>
  );
}

function Filters({ book }: { book: Book }) {
  const ui = useText();
  const filter = book.filter;
  const pop = usePopoverMenu(226, 'left', 340);
  const tags = book.local?.plan.tags ?? [];
  return (
    <div className="bn-filters">
      <label className="bn-search">
        <Search />
        <input
          type="search"
          value={filter.query}
          aria-label={ui('Search documents')}
          placeholder={ui('Search docs…')}
          onChange={(e) => filter.search(e.target.value)}
        />
      </label>
      {book.local && (
        <div className="bn-chips">
          {filter.tags.map((t) => (
            <button
              key={t.id}
              onClick={() => filter.toggle(t.id)}
              aria-label={ui('Remove filter') + ' · ' + t.name}
            >
              <i style={{ background: t.color }} />
              <span>{t.name}</span>
              <X />
            </button>
          ))}
          {filter.untagged && (
            <button onClick={filter.toggleUntagged}>
              {ui('Untagged')}
              <X />
            </button>
          )}
          <button {...pop.trigger} aria-label={ui('Filter by tag')}>
            <Plus />
            {ui('Filter')}
          </button>
          {filter.active && filter.matches.size > 0 && (
            <button className="bn-clear" onClick={filter.clear}>
              {ui('Clear filters')}
            </button>
          )}
          <div
            {...pop.panel}
            className="workbench bn-options"
            role="group"
            aria-label={ui('Document filters')}
          >
            <button
              data-option=""
              role="checkbox"
              aria-checked={filter.untagged}
              onClick={filter.toggleUntagged}
            >
              <i />
              {ui('Untagged')}
              {filter.untagged && <Check />}
            </button>
            {tags.length > 0 && <small>{ui('Match all selected tags')}</small>}
            {tags.map((tag) => {
              const on = filter.tags.some((t) => t.id === tag.id);
              return (
                <button
                  key={tag.id}
                  role="checkbox"
                  data-option=""
                  aria-checked={on}
                  onClick={() => filter.toggle(tag.id)}
                >
                  <i style={{ background: tag.color }} />
                  <span>{tag.name}</span>
                  {on && <Check />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const dragType = 'application/x-studio-bible-document';

type TreeEvents = {
  select: Book['select'];
  openTab: Book['actions']['openTab'];
  split: Book['actions']['split'];
  toggle: (id: string) => void;
  start: (id: string) => void;
  keys: (e: KeyboardEvent<HTMLButtonElement>, id: string, expanded: boolean, children: boolean) => void;
};

// A keystroke updates the document body, rarely the tree labels. Keep
// untouched rows out of reconciliation while commands follow the active pane.
const PageButtons = memo(function PageButtons({
  id,
  title,
  label,
  active,
  childPages,
  expanded,
  filtering,
  deferActions,
  color,
  tag,
  hidden,
  events,
  context,
  more,
}: {
  id: string;
  title: string;
  label: string;
  active: boolean;
  childPages: boolean;
  expanded: boolean;
  filtering: boolean;
  deferActions: boolean;
  color?: string;
  tag?: string;
  hidden?: boolean;
  events: RefObject<TreeEvents>;
  context: Book['actions']['context'];
  more: Book['actions']['more'];
}) {
  const ui = useText();
  // Hidden action buttons and their icons dominate the cost of mounting a
  // long tree. Keep every page and its context menu in keyboard navigation,
  // and mount its inline controls the first time that row is approached.
  const [visited, visit] = useState(false);
  const ready = active || !deferActions || visited;
  const reveal = ready ? undefined : () => visit(true);
  return (
    <>
      {childPages ? (
        <button
          type="button"
          className="bn-fold"
          onFocus={reveal}
          onPointerEnter={reveal}
          aria-expanded={expanded}
          disabled={filtering}
          aria-label={ui(expanded ? 'Collapse' : 'Expand') + ' · ' + label}
          onClick={() => events.current.toggle(id)}
        >
          <ChevronRight />
        </button>
      ) : (
        <span className="bn-spacer" onPointerEnter={reveal} />
      )}
      <button
        type="button"
        className="bn-page"
        data-page={id}
        onFocus={reveal}
        onPointerEnter={reveal}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
        title={label}
        {...context(id)}
        onClick={(event) => {
          const { split, select, openTab } = events.current;
          if (event.altKey && split) split(event.shiftKey ? 'down' : 'right', id);
          else if ((event.ctrlKey || event.metaKey) && openTab) openTab(id);
          else select(id);
        }}
        onAuxClick={(e) => {
          if (e.button === 1 && events.current.openTab) {
            e.preventDefault();
            events.current.openTab(id);
          }
        }}
        onKeyDown={(e) => {
          context(id).onKeyDown?.(e);
          if (!e.defaultPrevented) events.current.keys(e, id, expanded, childPages);
        }}
      >
        <i style={{ background: color }} title={tag} />
        <span>{label}</span>
        {hidden && <EyeOff />}
      </button>
      {ready && (
        <span className="bn-actions">
          <button
            aria-label={ui('Add child document') + ' · ' + label}
            title={ui('Add child document')}
            onClick={() => events.current.start(id)}
          >
            <Plus />
          </button>
          {more({ id, title })}
        </span>
      )}
    </>
  );
});

export function DocumentTree({
  book,
  storage,
  create,
  close,
  canvas,
}: {
  book: Book;
  storage: string;
  create: (title: string, parent?: string) => void;
  close?: () => void;
  canvas?: () => void;
}) {
  const { active, actions, docs, graph, filter, local, title } = book;
  const ui = useText();
  const key = 'studio:bible-folded:' + storage;
  const [folded, setFolded] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(key) ?? '[]'));
    } catch {
      return new Set();
    }
  });
  const [adding, add] = useState<string>();
  const [name, rename] = useState('');
  const [drag, dragFrom] = useState('');
  const [over, dragOver] = useState('');
  const tree = useRef<HTMLElement>(null);
  const byId = new Map(docs.map((d) => [d.id, d]));
  const duplicate = !!name.trim() && duplicateDocumentTitle(docs, name);
  function start(parent = '') {
    add(parent);
    rename('');
  }
  function toggle(id: string) {
    setFolded((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify([...folded]));
    } catch {}
  }, [key, folded]);
  // Reveal a newly selected page, but never rewrite saved folds while searching.
  const path = ancestors(graph, active.id).join('/');
  useLayoutEffect(() => {
    if (filter.active) return;
    setFolded((old) => {
      const next = new Set(old);
      for (const id of path.split('/')) next.delete(id);
      return next.size === old.size ? old : next;
    });
    const frame = requestAnimationFrame(() =>
      tree.current
        ?.querySelector('[aria-current="page"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [active.id, path]);
  function keys(e: KeyboardEvent<HTMLButtonElement>, id: string, expanded: boolean, hasChildren: boolean) {
    const nodes = Array.from(tree.current?.querySelectorAll<HTMLButtonElement>('.bn-page') ?? []);
    const pos = nodes.indexOf(e.currentTarget);
    if (e.key === 'ArrowDown') nodes[pos + 1]?.focus();
    else if (e.key === 'ArrowUp') nodes[pos - 1]?.focus();
    else if (e.key === 'ArrowRight' && hasChildren) {
      if (expanded) nodes[pos + 1]?.focus();
      else toggle(id);
    } else if (e.key === 'ArrowLeft') {
      if (hasChildren && expanded && !filter.active) toggle(id);
      else nodes.find((n) => n.dataset.page === graph.parent.get(id))?.focus();
    } else return;
    e.preventDefault();
  }
  const commands = { select: book.select, openTab: actions.openTab, split: actions.split, start, keys, toggle };
  const events = useRef<TreeEvents>(commands);
  useLayoutEffect(() => {
    events.current = commands;
  });
  const canDrop = (id: string) =>
    drag && drag !== id && graph.parent.get(drag) !== id && !ancestors(graph, id).includes(drag);
  function branch(id: string, depth: number): React.ReactNode {
    if (!filter.visible.has(id)) return null;
    const doc = byId.get(id)!;
    const children = graph.children.get(id)!.filter((key) => filter.visible.has(key));
    const expanded = children.length > 0 && (filter.active || !folded.has(id));
    const tag = local?.plan.tags?.find((t) => local.plan.tagged?.[id]?.includes(t.id));
    const label = title(doc);
    return (
      <li key={id} data-depth={depth} data-page-id={id}>
        <div
          className="bn-row"
          data-active={active.id === id}
          data-ancestor={!filter.matches.has(id)}
          data-drop={over === id}
          data-reference-source={local ? 'document' : undefined}
          data-reference-id={local ? id : undefined}
          draggable={!!local || id !== graph.ids[0]}
          onDragStart={(e) => {
            e.stopPropagation();
            if (id === graph.ids[0]) return;
            dragFrom(id);
            e.dataTransfer.effectAllowed = local ? 'linkMove' : 'move';
            e.dataTransfer.setData(dragType, id);
          }}
          onDragEnd={() => {
            dragFrom('');
            dragOver('');
          }}
          onDragOver={(e) => {
            if (canDrop(id)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              dragOver(id);
            }
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) dragOver('');
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (canDrop(id) && e.dataTransfer.getData(dragType) === drag) {
              book.move(drag, id);
              if (folded.has(id)) toggle(id);
            }
            dragFrom('');
            dragOver('');
          }}
        >
          <PageButtons
            id={id}
            title={doc.title}
            label={label}
            active={active.id === id}
            childPages={!!children.length}
            expanded={expanded}
            filtering={filter.active}
            deferActions={filter.visible.size > 24}
            color={tag?.color}
            tag={tag?.name}
            hidden={local?.policy.hidden.has(id)}
            events={events}
            context={actions.context}
            more={actions.more}
          />
        </div>
        {expanded && <ul>{children.map((child) => branch(child, depth + 1))}</ul>}
      </li>
    );
  }
  return (
    <div className="bn-tree">
      {close && (
        <div className="bn-project">
          <div>
            <FileText />
            <strong>Game Bible</strong>
            <button
              onClick={close}
              aria-label={ui('Collapse table of contents')}
              title={ui('Collapse table of contents')}
            >
              <PanelLeftClose />
            </button>
          </div>
          <span>
            <i />
            <span className="truncate" title={local?.plan.name}>
              {local?.plan.name ?? ui('Synced from Canvas')}
            </span>
          </span>
        </div>
      )}
      <Filters book={book} />
      <div className="bn-label">
        <span>
          {ui('Documents')} ({filter.active ? filter.matches.size + ' / ' : ''}
          {docs.length})
        </span>
        {local && <MarkdownFiles w={local} compact />}
        <button title={ui('Create a new Game Bible document')} onClick={() => start()}>
          <Plus />
          {ui('New')}
        </button>
      </div>
      {adding !== undefined && (
        <form
          className="bn-create"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || duplicate || (adding && !byId.has(adding))) return;
            filter.clear();
            create(name.trim(), adding || undefined);
            add(undefined);
          }}
        >
          {adding && byId.has(adding) && (
            <small>
              {ui('Parent')} · {title(byId.get(adding)!)}
            </small>
          )}
          <div>
            <input
              autoFocus
              maxLength={160}
              value={name}
              aria-label={ui('Document name')}
              placeholder={ui('Doc title...')}
              onChange={(e) => rename(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') add(undefined);
              }}
            />
            <button title={ui('Add')} aria-label={ui('Add')} disabled={!name.trim() || duplicate}>
              <Check />
            </button>
            <button type="button" aria-label={ui('Cancel')} onClick={() => add(undefined)}>
              <X />
            </button>
          </div>
          {duplicate && <small role="alert">{ui('Choose a unique document title.')}</small>}
        </form>
      )}
      <nav ref={tree} aria-label={ui('Vault documents')}>
        <ul>{graph.roots.map((id: string) => branch(id, 0))}</ul>
        {!filter.matches.size && (
          <div className="bn-empty">
            <p>{ui('No matching documents')}</p>
            <button onClick={filter.clear}>{ui('Clear filters')}</button>
          </div>
        )}
        <button className="bn-new" onClick={() => start()}>
          <Plus />
          {ui('New document')}
        </button>
      </nav>
      {canvas && (
        <div className="bn-footer">
          <button onClick={canvas}>
            {ui('Open Ideas Canvas')}
            <ArrowUpRight />
          </button>
          <small>{local ? ui('Saved with this project') : ui('Auto-updated when Canvas picks change')}</small>
        </div>
      )}
    </div>
  );
}

export function MoveDocument({ book, id, close }: { book: Book; id: string; close: () => void }) {
  const ui = useText();
  const doc = book.docs.find((d) => d.id === id);
  const [parent, choose] = useState(doc?.parentId === undefined ? 'auto' : (doc.parentId ?? 'root'));
  if (!doc) return null;
  return (
    <Dialog title={ui('Move document')} close={close}>
      <form
        className="sf-stack"
        onSubmit={(e) => {
          e.preventDefault();
          book.move(id, parent === 'auto' ? undefined : parent === 'root' ? null : parent);
          close();
        }}
      >
        <strong>{book.title(doc)}</strong>
        <label className="sf-field">
          {ui('Parent document')}
          <select value={parent} onChange={(e) => choose(e.target.value)}>
            <option value="auto">{ui('Automatic from wiki links')}</option>
            <option value="root">{ui('Top level')}</option>
            {book.docs
              .filter((d) => d.id !== id && !ancestors(book.graph, d.id).includes(id))
              .map((d) => (
                <option value={d.id} key={d.id}>
                  {book.title(d)}
                </option>
              ))}
          </select>
        </label>
        <small>{ui('Moving a page keeps its wiki links and access settings.')}</small>
        <div className="sf-line">
          <button type="button" className="sf-btn push" onClick={close}>
            {ui('Cancel')}
          </button>
          <button className="sf-btn primary">
            <FolderInput />
            {ui('Save changes')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function DocumentInspector({
  width,
  book,
  map,
  section,
  jump,
  close,
}: {
  width: number;
  book: Book;
  map: boolean;
  section: string;
  jump: (id: string, heading?: number) => void;
  close: () => void;
}) {
  const ui = useText();
  const { local, active, graph, title } = book;
  const children = graph.children.get(active.id)!;
  const outgoing = graph.outgoing.get(active.id)!;
  const incoming = graph.incoming.get(active.id)!;
  const modified = local?.editor.files?.modified?.[active.id];
  const updated = modified ?? local?.project.updated;
  function links(label: string, ids: string[]) {
    if (!ids.length) return null;
    return (
      <section>
        <h3>
          {label} ({ids.length})
        </h3>
        {ids.map((id) => {
          const target = book.docs.find((d) => d.id === id)!;
          const color = local?.plan.tags?.find((t) => local.plan.tagged?.[id]?.includes(t.id))?.color;
          const count = relatedPages(graph, id).size - 1;
          return (
            <button
              key={id}
              className="bn-related"
              onClick={() => book.select(id)}
              title={title(target)}
              aria-label={title(target)}
            >
              <FileText style={{ color }} />
              <span>
                {title(target)}
                {map && (
                  <small>
                    {count} {ui(count === 1 ? 'link' : 'links')}
                  </small>
                )}
              </span>
              <ChevronRight />
            </button>
          );
        })}
      </section>
    );
  }
  return (
    <aside className="bn-inspector" style={{ width }} aria-label={ui('Document inspector')}>
      <div className="bn-label">
        <span>{ui('Inspector')}</span>
        <button aria-label={ui('Collapse inspector')} title={ui('Collapse inspector')} onClick={close}>
          <PanelRightClose />
        </button>
      </div>
      <div className="bn-inside">
        {map && (
          <section>
            <strong>
              <FileText />
              {title(active)}
            </strong>
            <button className="bn-open" onClick={() => book.open(active.id)}>
              {ui('Open Doc')}
              <ArrowUpRight />
            </button>
          </section>
        )}
        {local && (
          <section>
            <h3>{ui('Tags')}</h3>
            <DocumentTags book={book} inspector />
          </section>
        )}
        <section>
          <h3>{ui('Outline')}</h3>
          <nav aria-label={ui('Document sections')}>
            {!active.sections.length && <small>{ui('No sections yet')}</small>}
            {active.sections.map((s) => (
              <div key={s.id}>
                <button
                  type="button"
                  className="bn-chapter"
                  aria-current={section === s.id ? 'location' : undefined}
                  title={s.title}
                  onClick={() => jump(s.id)}
                >
                  {s.title || ui('Untitled section')}
                </button>
                {s.markdown?.headings.map((h, index) => (
                  <button
                    type="button"
                    className="bm-outline"
                    key={h.id}
                    style={{ '--level': Math.min(3, h.depth - 1) } as CSSProperties}
                    title={h.title}
                    onClick={() => jump(s.id, index)}
                  >
                    {h.title}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </section>
        {links(ui('Children'), children)}
        {links(
          ui('Related documents'),
          outgoing.filter((id) => !children.includes(id)),
        )}
        {links(ui('Backlinks'), incoming)}
        {updated && (
          <section className="bn-meta">
            <small>
              {ui(modified ? 'File modified' : 'Project saved')} ·{' '}
              <time dateTime={new Date(updated).toISOString()}>
                {new Date(updated).toLocaleString(document.documentElement.lang, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </small>
            <small>
              {ui('Outgoing links')} · {outgoing.length}
            </small>
          </section>
        )}
      </div>
    </aside>
  );
}
