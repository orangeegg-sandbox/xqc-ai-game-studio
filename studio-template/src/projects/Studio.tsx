import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleHelp,
  CloudOff,
  Download,
  FileUp,
  FolderOpen,
  Home,
  LayoutGrid,
  Library,
  Moon,
  Plus,
  Redo2,
  Search,
  Ship,
  Sparkles,
  Sun,
  Undo2,
  Workflow,
  Columns2,
  NotebookPen,
  Link2,
  Play,
} from 'lucide-react';
import { ResourceLibrary } from '../components/ResourceLibrary';
import { api, message, projectPath, uid, type Project, type Recent, type Change, type Plan } from './api';
import { Brand, Dialog, Field, Info } from './ui';
import { usePlan } from './usePlan';
import { Graph } from './Graph';
import { Bible } from './Bible';
import { ReviewPage, type Origin, type AttachmentSelection } from './Review';
import { Attachments } from './Attachments';
import { useEngine, Evidence, capture } from './Engine';
import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-tc';
import './studio.css';

const Demo = lazy(() => import('../App'));
const initial = new URLSearchParams(location.search);
const views = [
  ['overview', 'Overview', Home],
  ['canvas', 'Canvas', LayoutGrid],
  ['bible', 'Game Bible', BookOpen],
  ['story', 'Story & Rules', Workflow],
  ['reviews', 'Visual Review', Columns2],
] as const;
export type View = (typeof views)[number][0];
export type Editing = {
  plan: Plan;
  change: Change;
  id: string;
  compare: (origin: 'scene' | 'section', key: string, reviewId?: string) => void;
};
function setUrl(id?: string, view?: string, review?: string) {
  const url = new URL(location.pathname, location.origin);
  if (id) url.searchParams.set('project', id);
  if (view) url.searchParams.set('view', view);
  if (view === 'reviews' && review) url.searchParams.set('review', review);
  history.replaceState(null, '', url);
}
function Projects({ open, tools }: { open: (p: Project) => void; tools: React.ReactNode }) {
  const [recent, setRecent] = useState<Recent[]>([]);
  const [name, setName] = useState(''),
    [q, search] = useState('');
  const [creating, setCreating] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    api<Recent[]>('projects')
      .then(setRecent)
      .catch((e) => fail(message(e)));
  }, []);
  async function run(load: () => Promise<Project>) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      open(await load());
    } catch (e) {
      fail(e instanceof SyntaxError ? '無法讀取備份。請選擇 Studio JSON 檔案。' : message(e));
    } finally {
      setBusy(false);
    }
  }
  const filtered = recent.filter((r) => r.name.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase()));
  return (
    <div className="sf-home">
      <div className="sf-head">
        <Brand />
        <span className="sf-heading-slash">/</span>
        <strong>Projects</strong>
        <div className="push sf-line">{tools}</div>
      </div>
      <div className="sf-home-scroll">
        <div className="sf-home-inner">
          <div className="sf-line spread sf-home-title">
            <div>
              <div className="kicker">Local workspace</div>
              <h1>我的遊戲企劃</h1>
            </div>
            <div className="sf-line">
              <input
                ref={input}
                hidden
                aria-label="匯入備份檔案"
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f)
                    void run(async () => {
                      if (f.size > 96 * 1024 * 1024) throw Error('備份大於 96 MB。');
                      return api<Project>('import', JSON.parse(await f.text()));
                    });
                }}
              />
              <button className="sf-btn" onClick={() => input.current?.click()} disabled={busy}>
                <FileUp />
                匯入備份
              </button>
              <button
                className="sf-btn primary"
                onClick={() => {
                  setName('');
                  setCreating(true);
                }}
                disabled={busy}
              >
                <Plus />
                新增專案
              </button>
            </div>
          </div>
          <div className="sf-hero">
            <div>
              <span className="sf-tag">THREE.JS　 /　 STUDIO</span>
              <h2>渡輪閘口</h2>
              <p>雨夜裡，玩家找得到登船的路嗎？從同一個鏡頭比較概念與遊戲畫面，逐步修正場景。</p>
              <button
                className="sf-btn"
                onClick={() =>
                  run(async () => {
                    const sample = await api<Project>('projects', { name: '渡輪閘口', example: true });
                    try {
                      return await capture(sample, sample.plan.reviews[0]);
                    } catch (e) {
                      setRecent(await api<Recent[]>('projects'));
                      throw Error('已建立專案，未能擷取。' + message(e));
                    }
                  })
                }
                disabled={busy}
              >
                <Ship />
                {busy ? '正在準備…' : '建立範例並擷取'}
                <ArrowRight />
              </button>
            </div>
          </div>
          {error && !creating && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          <div className="sf-line spread recent-title">
            <h2>最近的專案</h2>
            <label className="sf-search">
              <Search />
              <input
                type="search"
                aria-label="搜尋專案"
                value={q}
                onChange={(e) => search(e.target.value)}
                placeholder="搜尋企劃…"
              />
            </label>
          </div>
          <div className="sf-project-grid">
            {filtered.map((r) => (
              <button
                key={r.id}
                className="sf-project"
                disabled={busy || (r.issue && !r.recoverable)}
                title={r.id}
                onClick={() => {
                  if (!r.issue) void run(() => api(projectPath(r.id)));
                  else if (confirm('從上一個有效版本建立獨立副本？原始檔案會保留。'))
                    void run(() => api(projectPath(r.id) + '/recover', {}));
                }}
              >
                <div className="sf-line spread">
                  <FolderOpen />
                  <small>
                    {r.issue ? '需要修復' : new Date(r.updated).toLocaleString('zh-HK', { hour12: false })}
                  </small>
                </div>
                <h3>{r.name}</h3>
                <p>
                  {r.issue
                    ? r.recoverable
                      ? '從上一版還原為副本'
                      : '檔案格式不支援或已損壞。原檔已保留。'
                    : r.pitch || '開始記錄遊戲構思'}
                </p>
                <div className="sf-line">
                  <small>
                    {r.id.slice(0, 8)} · {r.scenes || 0} 幕 · {r.reviews || 0} 審閱
                  </small>
                  <ArrowRight className="push" />
                </div>
              </button>
            ))}
            {!filtered.length && (
              <button className="sf-project blank" onClick={() => setCreating(true)}>
                <Plus />
                建立空白遊戲企劃
              </button>
            )}
          </div>
          <div className="sf-line spread bottom-note">
            <span>儲存在這部電腦的 .studio/projects。匯入只會建立新副本。</span>
            <a href="/?tab=canvas&notour=1">
              瀏覽原版示範工作區 <ArrowUpRight />
            </a>
          </div>
        </div>
      </div>
      {creating && (
        <Dialog title="建立遊戲企劃" close={() => setCreating(false)}>
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void run(() => api('projects', { name: name.trim() }));
            }}
          >
            <Field label="專案名稱" value={name} update={setName} focus hint="例如　最後一班渡輪" />
            <Info>一個空白企劃，附自由畫布、設計文件及故事流程。毋須登入、選定引擎或連接 AI。</Info>
            {error && (
              <p className="problem" role="alert">
                {error}
              </p>
            )}
            <button className="sf-btn primary" disabled={!name.trim() || busy}>
              建立專案
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}

function Overview({ plan: p, change, go }: { plan: Plan; change: Change; go: (v: View) => void }) {
  const entries = [
    ['name', '遊戲名稱', '遊戲名稱', 0],
    ['pitch', '一句話構思', '玩家是誰？想完成甚麼？最大的阻力是甚麼？', 3],
    ['audience', '目標玩家', '希望誰會玩？他們有多少時間？', 2],
    ['core', '核心玩法', '玩家最常作出的取捨及回報', 3],
    ['question', '第一次試玩要驗證甚麼？', '你希望在玩家的行為中看見甚麼？', 2],
    ['platform', '平台', 'Desktop / Browser', 0],
    ['budget', '開發時間與預算', '一個月 / 一人', 0],
    ['scope', '今次不做甚麼？', '保留主線，暫緩支線…', 2],
  ] as const;
  return (
    <div className="sf-scroll">
      <div className="sf-overview">
        <div className="kicker">Project overview</div>
        <h1>遊戲構思</h1>
        <div className="sf-over-grid">
          <section className="sf-panel sf-stack">
            {entries.map(([key, label, hint, rows]) => (
              <Field
                key={key}
                label={label}
                value={p[key]}
                hint={hint}
                rows={rows}
                update={(s) => change({ ...p, [key]: s }, key)}
              />
            ))}
          </section>
          <aside className="sf-stack">
            <section className="sf-panel sf-stack">
              <h3>從構思到第一幕</h3>
              {(
                [
                  ['canvas', '在白板貼上參考圖', p.boards.some((b) => b.cards.some((c) => c.image))],
                  ['bible', '寫一條設計要求', p.sections.some((s) => s.text.trim())],
                  [
                    'story',
                    '建立兩條故事分支',
                    p.scenes.some((s) => p.links.filter((l) => l.from === s.id).length > 1),
                  ],
                  ['reviews', '比較參考圖與實機畫面', p.reviews.some((r) => r.active && r.target)],
                ] as const
              ).map(([v, label, ok]) => (
                <button key={v} className="sf-task" onClick={() => go(v)}>
                  {ok ? <Check className="good" /> : <span className="sf-dot" />}
                  {label}
                  <ArrowRight className="push" />
                </button>
              ))}
            </section>
            <div className="sf-panel sf-stack">
              <h3>第一個小測試</h3>
              <p>{p.question || '先做一個能量度玩家選擇的小場景。遇到岔路，甚麼線索會讓玩家改變決定？'}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
function Workspace({
  initialProject,
  tools,
  home,
}: {
  initialProject: Project;
  tools: React.ReactNode;
  home: () => void;
}) {
  const editor = usePlan(initialProject);
  const engine = useEngine(editor);
  const { project, dirty, change, step, flush, error } = editor;
  const { id, plan } = project;
  const [view, go] = useState<View>(
    views.find(([v]) => v === new URLSearchParams(location.search).get('view'))?.[0] ?? 'overview',
  );
  const [notice, setNotice] = useState('');
  const [selected, select] = useState('');
  const [chapter, section] = useState('');
  const [board, boardId] = useState('');
  const [chat, toggleChat] = useState(false);
  const [reviewId, setReviewId] = useState(() => new URLSearchParams(location.search).get('review') || '');
  const [origin, createReview] = useState<Origin>();
  const [attachment, setAttachment] = useState<AttachmentSelection>();
  const [draft, setDraft] = useState('');
  useEffect(() => {
    setUrl(id, view, reviewId);
  }, [view, id, reviewId]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,textarea,[contenteditable],dialog')) return;
      if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        step(!e.shiftKey && e.key.toLowerCase() === 'z');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const edit: Editing = {
    plan,
    id,
    change,
    compare: (type, key, rid) => {
      const matches = plan.reviews.filter((r) =>
        type === 'scene' ? r.scenes.includes(key) : r.sections.includes(key),
      );
      const found = matches.find((r) => r.id === (rid || reviewId)) ?? matches[0];
      if (found) {
        setReviewId(found.id);
        createReview(undefined);
      } else createReview({ [type]: key });
      go('reviews');
    },
  };
  return (
    <>
      <div className="sf-head">
        <button
          className="ic"
          aria-label="我的專案"
          title="儲存並回到專案列表"
          onClick={async () => {
            try {
              await flush();
              home();
            } catch (e) {
              setNotice(message(e));
            }
          }}
        >
          <Home />
        </button>
        <span className="sf-project-title" title={id}>
          {plan.name || '未命名'}
        </span>
        <button
          className={'sf-engine ' + (engine.enabled ? 'on' : '')}
          title="專案連接"
          aria-label="專案連接"
          onClick={engine.connect}
        >
          <Link2 />
          <span>{engine.enabled ? 'Three.js' : 'Connections'}</span>
        </button>
        <span className={'sf-save ' + (error ? 'bad' : '')} role="status">
          {error ? <CloudOff /> : dirty ? <span className="sf-dot" /> : <Check />}
          {error ? '未儲存' : dirty ? '儲存中' : '已儲存'}
        </span>
        <nav>
          {views.map(([v, label, Icon]) => (
            <button key={v} aria-pressed={v === view} onClick={() => go(v)} title={label}>
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <div className="sf-line push">
          <button
            className="ic"
            aria-label="復原"
            title="Undo"
            onClick={() => step(true)}
            disabled={!editor.canUndo}
          >
            <Undo2 />
          </button>
          <button
            className="ic"
            aria-label="重做"
            title="Redo"
            onClick={() => step(false)}
            disabled={!editor.canRedo}
          >
            <Redo2 />
          </button>
          <button
            className="ic"
            aria-label="匯出備份"
            title="匯出備份"
            onClick={() => editor.exportDraft().catch((e) => setNotice(message(e)))}
          >
            <Download />
          </button>
          {tools}
          <button className="sf-btn primary" aria-pressed={chat} onClick={() => toggleChat(!chat)}>
            <Sparkles />
            Studio chat
          </button>
        </div>
      </div>
      {engine.panel}
      {(notice || error) && (
        <div className="sf-error sf-line" role="alert">
          {error || notice}
          {error && (
            <>
              <button onClick={() => editor.exportDraft().catch((e) => setNotice(message(e)))}>
                匯出草稿
              </button>
              <button
                onClick={() => {
                  if (confirm('放棄未儲存的修改，重新開啟已儲存版本？')) location.reload();
                }}
              >
                重開
              </button>
            </>
          )}
          {!error && <button onClick={() => setNotice('')}>關閉</button>}
        </div>
      )}
      <main className="sf-body">
        <div className="sf-page">
          {view === 'overview' && <Overview {...edit} go={go} />}
          {view === 'canvas' && <Graph {...edit} kind="canvas" selected={board} select={boardId} />}
          {view === 'story' && <Graph {...edit} kind="story" selected={selected} select={select} />}
          {view === 'bible' && <Bible {...edit} selected={chapter} select={section} />}
          {view === 'reviews' && (
            <ReviewPage
              {...edit}
              reviewId={reviewId}
              setReviewId={setReviewId}
              origin={origin}
              create={createReview}
              captureControls={engine.controls}
              details={(version) => <Evidence project={project} version={version} />}
              jump={(type, key) => {
                if (type === 'section') {
                  section(key);
                  go('bible');
                } else {
                  select(key);
                  go('story');
                }
              }}
              attach={(item) => {
                setAttachment(item);
                toggleChat(true);
              }}
            />
          )}
        </div>
        {chat && (
          <aside className="sf-rail sf-chat">
            <div className="sf-line spread">
              <h3>Studio chat</h3>
              <button className="ic" aria-label="收起對話" onClick={() => toggleChat(false)}>
                ×
              </button>
            </div>
            {attachment && (
              <Attachments
                key={[attachment.review, attachment.mark, attachment.left, attachment.right].join('-')}
                project={project}
                selection={attachment}
                clear={() => setAttachment(undefined)}
              />
            )}
            <Field rows={4} label="本機草稿" value={draft} update={setDraft} />
            <Info>送出前請檢查圖片和留言。草稿不會自動傳送。</Info>
          </aside>
        )}
      </main>
    </>
  );
}

export function Studio() {
  const [project, set] = useState<Project>();
  const [opening, busy] = useState(initial.has('project'));
  const [failure, fail] = useState('');
  const [library, openLibrary] = useState(false);
  const [dark, toggleDark] = useState(() => {
    try {
      return localStorage.getItem('studio:darkMode') === '1';
    } catch {
      return false;
    }
  });
  const demo = initial.has('tab') || initial.has('game') || initial.has('library') || initial.has('guide');
  useEffect(() => {
    if (demo) return;
    document.documentElement.classList.toggle('studio-dark', dark);
    try {
      localStorage.setItem('studio:darkMode', dark ? '1' : '0');
    } catch {}
  }, [dark, demo]);
  useEffect(() => {
    const id = initial.get('project');
    if (id && !demo && /^[a-f0-9-]{36}$/.test(id))
      api<Project>(projectPath(id))
        .then(set)
        .catch((e) => fail(message(e)))
        .finally(() => busy(false));
    else busy(false);
  }, [demo]);
  if (demo)
    return (
      <Suspense fallback={<p>Opening Studio…</p>}>
        <Demo />
      </Suspense>
    );
  const tools = (
    <>
      <button className="ic" aria-label="Library" title="Library" onClick={() => openLibrary(true)}>
        <Library />
      </button>
      <button className="ic" aria-label="切換主題" title="Dark / Light" onClick={() => toggleDark(!dark)}>
        {dark ? <Sun /> : <Moon />}
      </button>
    </>
  );
  return (
    <div className={'workbench' + (dark ? ' night' : '')}>
      {opening ? (
        <p>開啟中…</p>
      ) : project ? (
        <Workspace
          key={project.id}
          initialProject={project}
          home={() => {
            set(undefined);
            setUrl();
          }}
          tools={tools}
        />
      ) : (
        <>
          {failure && <div className="sf-error">{failure}</div>}
          <Projects
            tools={tools}
            open={(p) => {
              setUrl(p.id, p.connection?.connected && p.plan.reviews.length ? 'reviews' : 'overview');
              fail('');
              set(p);
            }}
          />
        </>
      )}
      {library && <ResourceLibrary dark={dark} close={() => openLibrary(false)} />}
    </div>
  );
}
