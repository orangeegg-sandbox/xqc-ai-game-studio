import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  BookOpen,
  ChevronRight,
  Columns2,
  Globe2,
  LayoutDashboard,
  MessageCircle,
  Moon,
  Pin,
  Search,
  Send,
  Sun,
  Users,
} from 'lucide-react';
import { useLanguage, useText } from '../language';
import { api, message, projectPath, request } from './api';
import { roleName, useSharing, type Room } from './Sharing';
import { Collaboration } from './Collaboration';
import { CanvasText } from './CanvasText';
import { useImage } from './ui';
import './guest-review.css';

type ImageRef = { id?: string; blob: string; name: string; side?: 'A' | 'B' };
type Comment = {
  id: string;
  text: string;
  author: string;
  resolved: boolean;
  version?: string;
  number?: number;
  x?: number;
  y?: number;
};
type Entry = {
  id: string;
  kind: 'section' | 'board' | 'card' | 'review';
  group: string;
  title: string;
  text: string;
  comments: Comment[];
  images: ImageRef[];
};
type Published = { revision: string; entries: Entry[] };
type Mark = { version: string; x: number; y: number };
const tabs = [
  ['bible', 'Game Bible', BookOpen],
  ['canvas', 'Canvas', LayoutDashboard],
  ['review', 'Compare', Columns2],
] as const;
const tabFor = (entry: Entry) =>
  entry.kind === 'review' ? 'review' : entry.kind === 'section' ? 'bible' : 'canvas';
const kindNames = { section: 'Section', board: 'Canvas', card: 'Card', review: 'Compare' } as const;
const nameOf = (entry: Entry) => [entry.group, entry.title].filter(Boolean).join(' / ');

function ReviewImage({
  project,
  image,
  entry,
  pin,
  place,
  active,
  focus,
}: {
  project: string;
  image: ImageRef;
  entry: Entry;
  pin?: Mark;
  place?: (pin: Mark) => void;
  active: string;
  focus: (id: string) => void;
}) {
  const ui = useText();
  const src = useImage(project, image.blob);
  const pinHere = pin && pin.version === image.id;
  const [expanded, expand] = useState(false);
  const canMark = !!(place && image.id);
  function select(e: MouseEvent<HTMLButtonElement>) {
    if (!place || !image.id) return;
    const r = e.currentTarget.getBoundingClientRect();
    const bound = (n: number) => Math.max(0, Math.min(1, n));
    place({
      version: image.id,
      x: e.detail ? bound((e.clientX - r.left) / r.width) : 0.5,
      y: e.detail ? bound((e.clientY - r.top) / r.height) : 0.5,
    });
  }
  const imageElement = src ? (
    <img draggable={false} src={src} alt={image.name || entry.title} />
  ) : (
    <span role="status">{ui(src === '' ? 'Cannot read image' : 'Loading…')}</span>
  );
  return (
    <figure className="gr-figure" data-expanded={expanded}>
      <figcaption className="sf-line">
        {image.side && <b>{image.side}</b>}
        <span className="truncate">{image.name || entry.title}</span>
        <button className="pl-link push" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          {ui(expanded ? 'Fit image' : 'Enlarge image')}
        </button>
      </figcaption>
      <div className="gr-image-scroll">
        <div className="gr-pixels">
          {canMark ? (
            <button
              type="button"
              className="gr-target"
              aria-label={ui('Place pin') + ' · ' + image.side}
              disabled={!src}
              onClick={select}
            >
              {imageElement}
            </button>
          ) : (
            imageElement
          )}
          {image.id &&
            entry.comments
              .filter((c) => c.version === image.id)
              .map((c) => (
                <button
                  key={c.id}
                  className="gr-pin"
                  title={c.text}
                  aria-label={'#' + c.number + ' ' + c.text}
                  data-resolved={c.resolved}
                  aria-pressed={active === c.id}
                  onClick={() => focus(c.id)}
                  style={{ left: (c.x ?? 0) * 100 + '%', top: (c.y ?? 0) * 100 + '%' }}
                >
                  {c.number}
                </button>
              ))}
          {pinHere && (
            <span className="gr-pin gr-new" style={{ left: pin.x * 100 + '%', top: pin.y * 100 + '%' }}>
              <Pin />
            </span>
          )}
        </div>
      </div>
    </figure>
  );
}

function Detail({
  room,
  entry,
  revision,
  reload,
}: {
  room: Room;
  entry: Entry;
  revision: string;
  reload: () => void;
}) {
  const ui = useText();
  const [text, write] = useState(''),
    [pending, wait] = useState(false),
    [error, fail] = useState('');
  const [pin, place] = useState<Mark>();
  const [active, choose] = useState('');
  const reviewer = room.role === 'reviewer',
    comparison = entry.kind === 'review';
  const ready = revision === room.revision;
  const validPin = pin && entry.images.some((i) => i.id === pin.version) ? pin : undefined;
  const canPost = reviewer && !pending && ready && !!text.trim() && (!comparison || !!validPin);
  const inputId = 'gr-note';
  function focus(id: string) {
    choose(id);
    document.getElementById('gr-comment-' + id)?.scrollIntoView({ block: 'nearest' });
  }
  async function post() {
    if (!canPost) return;
    wait(true);
    fail('');
    try {
      const saved = await api<{ id: string }>(projectPath(room.project) + '/feedback', {
        revision,
        kind: entry.kind,
        id: entry.id,
        text: text.trim(),
        ...validPin,
      });
      write('');
      place(undefined);
      choose(saved.id);
      reload();
    } catch (e) {
      fail(message(e));
      reload();
    } finally {
      wait(false);
    }
  }
  return (
    <div className="gr-detail">
      <article className="gr-page">
        <div className="gr-reading">
          <small>{entry.group || ui(kindNames[entry.kind])}</small>
          <h1>{entry.title || ui('Untitled')}</h1>
          {entry.text && <CanvasText text={entry.text} />}
          {comparison && reviewer && <p>{ui('Select a point on either image, then leave a comment.')}</p>}
          {entry.images.length > 0 && (
            <div className="gr-pair">
              {entry.images.map((i) => (
                <ReviewImage
                  key={i.id ?? i.blob}
                  image={i}
                  project={room.project}
                  entry={entry}
                  active={active}
                  focus={focus}
                  pin={validPin}
                  place={
                    reviewer && comparison
                      ? (mark) => {
                          place(mark);
                          document.getElementById(inputId)?.focus();
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          )}
          {entry.kind === 'board' && (
            <p>{ui('Select a card in this board to read its details or feedback.')}</p>
          )}
        </div>
      </article>
      <aside className="gr-thread">
        <h3 className="sf-line">
          <MessageCircle />
          {ui('Comments')} · {entry.comments.length}
        </h3>
        <div className="gr-comments">
          {!entry.comments.length && <small>{ui('No comments yet.')}</small>}
          {entry.comments.map((c) => (
            <div key={c.id} id={'gr-comment-' + c.id} className="gr-comment" data-active={c.id === active}>
              <div className="sf-line">
                {c.number !== undefined && (
                  <button className="pl-link" onClick={() => focus(c.id)}>
                    #{c.number}
                  </button>
                )}
                <b>{c.author === 'user' ? ui('Project team') : c.author}</b>
                {c.resolved && <small className="good">{ui('Resolved')}</small>}
              </div>
              <p>{c.text}</p>
            </div>
          ))}
        </div>
        {reviewer && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void post();
            }}
          >
            {comparison && (
              <div className="sf-line">
                <Pin />
                <small>
                  {validPin
                    ? ui('Pin on image') + ' ' + entry.images.find((i) => i.id === validPin.version)?.side
                    : ui('Choose a point first')}
                </small>
                {validPin && (
                  <button className="pl-link push" type="button" onClick={() => place(undefined)}>
                    {ui('Clear pin')}
                  </button>
                )}
              </div>
            )}
            <textarea
              rows={3}
              id={inputId}
              aria-label={ui('New comment')}
              maxLength={2000}
              placeholder={ui('What needs attention?')}
              value={text}
              disabled={pending}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void post();
                }
              }}
            />
            {error && (
              <p role="alert" className="problem">
                {error}
              </p>
            )}
            <button className="sf-btn primary" disabled={!canPost}>
              <Send />
              {ui('Post comment')}
            </button>
          </form>
        )}
      </aside>
    </div>
  );
}

export default function GuestReview({ room }: { room: Room }) {
  const { ui, language, setLanguage } = useLanguage();
  const sharing = useSharing();
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem('studio:darkMode') === '1';
    } catch {
      return false;
    }
  });
  const [data, load] = useState<Published>();
  const [tick, refresh] = useState(0);
  const [error, fail] = useState('');
  const [query, search] = useState('');
  const [selected, pick] = useState('');
  const [tab, show] = useState<(typeof tabs)[number][0]>('bible');
  const [started, begin] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle('studio-dark', dark);
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('studio:darkMode', dark ? '1' : '0');
    } catch {}
  }, [dark]);
  useEffect(() => {
    sharing.setView(tab);
  }, [tab, sharing.setView]);
  useEffect(() => {
    const controller = new AbortController();
    void request(projectPath(room.project) + '/review-space', undefined, controller.signal)
      .then((res) => res.json())
      .then((result: Published) => {
        if (controller.signal.aborted) return;
        load(result);
        fail('');
        if (!started && result.entries.length) {
          show(tabFor(result.entries[0]));
          begin(true);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(message(e));
      });
    return () => controller.abort();
  }, [room.project, room.revision, tick]);
  const entries = useMemo(() => data?.entries.filter((e) => tabFor(e) === tab) ?? [], [data, tab]);
  const filtered = useMemo(
    () =>
      entries.filter((e) =>
        [e.group, e.title, e.text].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [entries, query],
  );
  const current = filtered.find((e) => e.id === selected) ?? filtered[0];
  const reload = () => refresh((i) => i + 1);
  return (
    <main className="workbench gr-root">
      <header className="sf-line gr-header">
        <b className="truncate">{room.name}</b>
        <small className="gr-role">{ui(roleName[room.role!])}</small>
        <nav className="sf-line">
          {tabs.map(([id, title, Icon]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                show(id);
                search('');
                pick('');
              }}
            >
              <Icon />
              {ui(title)}
            </button>
          ))}
        </nav>
        <div className="sf-line push">
          <button
            className="ic"
            aria-label={ui('Toggle light or dark mode')}
            title={ui('Toggle light or dark mode')}
            onClick={() => theme(!dark)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="sf-btn"
            aria-label={ui('Interface language')}
            onClick={() => setLanguage(language === 'en' ? 'zh-Hant' : 'en')}
          >
            <Globe2 />
            {language === 'en' ? '繁體中文' : 'English'}
          </button>
          <button
            className="co-top"
            aria-label={ui('Participants')}
            title={ui('Participants')}
            onClick={() => sharing.show(true)}
          >
            <Users />
            {room.members.length}
          </button>
        </div>
      </header>
      {error ? (
        <div className="sf-empty">
          <p role="alert">{error}</p>
          <button className="sf-btn" onClick={reload}>
            {ui('Retry')}
          </button>
        </div>
      ) : !data ? (
        <div className="sf-empty" role="status">
          {ui('Opening Studio…')}
        </div>
      ) : (
        <div className="gr-area" data-refreshing={data.revision !== room.revision}>
          <aside className="gr-browse">
            <div className="sf-line gr-search">
              <Search />
              <input
                type="search"
                aria-label={ui('Search shared items')}
                placeholder={ui('Search shared items')}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select
              aria-label={ui('Shared item')}
              value={current?.id ?? ''}
              onChange={(e) => pick(e.target.value)}
            >
              {filtered.map((e) => (
                <option key={e.id} value={e.id}>
                  {nameOf(e) || ui('Untitled')}
                </option>
              ))}
            </select>
            <div className="gr-list">
              {filtered.map((e, i) => (
                <div key={e.id}>
                  {!!e.group && filtered[i - 1]?.group !== e.group && e.kind !== 'card' && (
                    <small>{e.group}</small>
                  )}
                  <button
                    aria-pressed={e.id === current?.id}
                    title={nameOf(e)}
                    data-kind={e.kind}
                    onClick={() => pick(e.id)}
                  >
                    <span className="truncate">{e.title || ui('Untitled')}</span>
                    {!!e.comments.length && <small>{e.comments.length}</small>}
                    <ChevronRight />
                  </button>
                </div>
              ))}
            </div>
            {!filtered.length && <small>{ui('No matches')}</small>}
          </aside>
          {current ? (
            <Detail key={current.id} entry={current} revision={data.revision} room={room} reload={reload} />
          ) : (
            <div className="sf-empty">
              <h2>{ui(entries.length ? 'No matches' : 'Nothing shared here yet')}</h2>
              {entries.length ? (
                <button className="sf-btn" onClick={() => search('')}>
                  {ui('Clear search')}
                </button>
              ) : (
                <p>{ui('Choose another workspace or ask the host to share an item.')}</p>
              )}
            </div>
          )}
        </div>
      )}
      {sharing.open && <Collaboration />}
    </main>
  );
}
