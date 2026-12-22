import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Columns2,
  FileUp,
  Folder,
  FolderOpen,
  Plus,
  Search,
  Ship,
  Download,
  Link2,
  Redo2,
  Undo2,
  Flame,
  Orbit,
} from 'lucide-react';
import { api, message, projectPath, type Project, type Recent } from './api';
import { Dialog, Field } from './ui';
import { capture, Evidence, openHotaru } from './Engine';
import { ReviewPage } from './Review';
import type { Workspace } from './workspace';

const demoUrl = (game: string) => '/?tab=canvas&notour=1&game=' + game;

export function ProjectPicker({
  local,
  close,
  startupError,
}: {
  local?: Workspace;
  close: () => void;
  startupError?: string;
}) {
  const [recent, list] = useState<Recent[]>([]);
  const [query, search] = useState('');
  const [creating, create] = useState(false);
  const [name, rename] = useState('');
  const [busy, wait] = useState(false);
  const [error, fail] = useState(startupError || '');
  const input = useRef<HTMLInputElement>(null);
  const refresh = () =>
    api<Recent[]>('projects')
      .then(list)
      .catch((e) => fail(message(e)));
  useEffect(() => {
    void refresh();
  }, []);
  async function run(load: () => Promise<string>) {
    if (busy || local?.agentBusy) return;
    wait(true);
    fail('');
    try {
      await local?.editor.flush();
      location.assign(await load());
    } catch (e) {
      fail(e instanceof SyntaxError ? '請選擇 Studio 匯出的 JSON 備份。' : message(e));
      wait(false);
    }
  }
  const projectUrl = (p: Pick<Project, 'id'>, view = 'canvas') => '/?project=' + p.id + '&view=' + view;
  const filtered = recent.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Dialog
      title={creating ? '新增專案' : 'Projects'}
      close={() => {
        if (!busy) creating ? create(false) : close();
      }}
    >
      {creating ? (
        <form
          className="sf-stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim())
              void run(async () => projectUrl(await api<Project>('projects', { name: name.trim() })));
          }}
        >
          <Field label="專案名稱" value={name} update={rename} focus hint="例如　最後一班渡輪" />
          <p>建立本機企劃，從空白 Canvas 開始。之後可以連接引擎和 Codex。</p>
          <div className="sf-line">
            <button type="button" className="sf-btn" onClick={() => create(false)}>
              取消
            </button>
            <button className="sf-btn primary push" disabled={!name.trim() || busy}>
              建立專案
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="sf-line sf-picker-head">
            <label className="sf-search">
              <Search />
              <input
                placeholder="Search projects…"
                aria-label="搜尋專案"
                value={query}
                onChange={(e) => search(e.target.value)}
                autoFocus
              />
            </label>
            <input
              type="file"
              hidden
              aria-label="匯入備份檔案"
              ref={input}
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f)
                  void run(async () => {
                    if (f.size > 96 * 1024 * 1024) throw Error('備份大於 96 MB。');
                    return projectUrl(await api<Project>('import', JSON.parse(await f.text())));
                  });
              }}
            />
            <button className="sf-btn" disabled={busy} onClick={() => input.current?.click()}>
              <FileUp />
              匯入備份
            </button>
            <button className="sf-btn primary" disabled={busy} onClick={() => create(true)}>
              <Plus />
              新增專案
            </button>
          </div>
          <div className="sf-picker-list">
            <h3>Local projects</h3>
            {filtered.map((p) => (
              <button
                key={p.id}
                title={p.id}
                aria-current={local?.id === p.id ? 'true' : undefined}
                disabled={busy || (p.issue && !p.recoverable)}
                onClick={() => {
                  if (local?.id === p.id && !p.issue) {
                    close();
                    return;
                  }
                  if (!p.issue) void run(async () => projectUrl(p));
                  else if (confirm('從上一個有效版本建立獨立副本？原始檔案會保留。'))
                    void run(async () => projectUrl(await api<Project>(projectPath(p.id) + '/recover', {})));
                }}
              >
                {p.id === local?.id ? <FolderOpen /> : <Folder />}
                <span>
                  <strong>{p.name}</strong>
                  <small>
                    {p.issue
                      ? p.recoverable
                        ? '從上一版還原為副本'
                        : '檔案格式不支援或已損壞。原檔已保留。'
                      : p.scenes + ' scenes · ' + p.reviews + ' reviews'}
                  </small>
                </span>
                {local?.id === p.id ? (
                  <Check className="push good" />
                ) : (
                  <small className="push">
                    {p.updated ? new Date(p.updated).toLocaleString('zh-HK', { hour12: false }) : ''}
                  </small>
                )}
              </button>
            ))}
            {!filtered.length && (
              <p>{query ? '沒有相符的本機專案。' : '暫時未有本機專案，可先試玩下方範例。'}</p>
            )}
            <button
              className="sf-ferry-row"
              disabled={busy}
              aria-label="開啟螢火橋"
              onClick={() =>
                run(async () => {
                  const p = await openHotaru();
                  return projectUrl(p, 'reviews') + '&review=' + p.plan.reviews[0].id;
                })
              }
            >
              <Columns2 />
              <span>
                <strong>{busy ? '正在準備…' : '螢火橋 · HD-2D RPG'}</strong>
                <small>外部遊戲　·　Play 及概念圖對照</small>
              </span>
              <ChevronRight className="push" />
            </button>
            <button
              className="sf-ferry-row"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const p = await api<Project>('projects', { example: true });
                  try {
                    await capture(p, p.plan.reviews[0]);
                    return projectUrl(p, 'reviews') + '&review=' + p.plan.reviews[0].id;
                  } catch (e) {
                    await refresh();
                    throw Error('已建立專案，未能擷取。' + message(e));
                  }
                })
              }
              aria-label="建立範例並擷取"
            >
              <Ship />
              <span>
                <strong>{busy ? '正在準備…' : '建立範例並擷取'}</strong>
                <small>Three.js · 渡輪閘口 · 新的私人副本</small>
              </span>
              <ChevronRight className="push" />
            </button>
            <h3>Demo projects · temporary</h3>
            <div className="sf-line">
              <button
                className="sf-btn"
                disabled={busy}
                onClick={() => run(async () => demoUrl('last-lantern'))}
              >
                <Flame />
                Last Lantern
              </button>
              <button
                className="sf-btn"
                disabled={busy}
                onClick={() => run(async () => demoUrl('space-hoops'))}
              >
                <Orbit />
                Space Hoops
              </button>
            </div>
          </div>
          <small>企劃和圖片保存在 .studio/projects。匯入備份會建立新副本。</small>
        </>
      )}
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

export function Overview({
  local: w,
  close,
  openProjects,
}: {
  local: Workspace;
  close: () => void;
  openProjects: () => void;
}) {
  const p = w.plan;
  const rows = [
    ['name', '遊戲名稱', 0],
    ['pitch', '一句話構思', 2],
    ['audience', '目標玩家', 2],
    ['core', '核心玩法', 2],
    ['question', '第一次試玩要驗證甚麼？', 2],
    ['platform', '平台', 0],
    ['budget', '開發時間與預算', 0],
    ['scope', '今次不做甚麼？', 2],
  ] as const;
  return (
    <Dialog title="Project overview" close={close} wide>
      <div className="sf-line sf-project-tools">
        <button className="sf-btn" onClick={openProjects}>
          <FolderOpen />
          我的專案
        </button>
        <button
          className="sf-btn"
          onClick={() => {
            close();
            w.engine.connect();
          }}
        >
          <Link2 />
          {w.engine.enabled ? 'Three.js' : 'Connections'}
        </button>
        <button
          className="sf-btn"
          onClick={() => {
            close();
            w.openReview();
          }}
        >
          <Columns2 />
          Visual Review
        </button>
        <button
          className="sf-btn push"
          onClick={() => void w.editor.exportDraft().catch((e) => w.notify(message(e)))}
        >
          <Download />
          匯出備份
        </button>
      </div>
      <div className="sf-fields">
        {rows.map(([k, label, n]) => (
          <Field
            key={k}
            label={label}
            value={p[k]}
            rows={n}
            update={(value) => w.change({ ...p, [k]: value }, k)}
          />
        ))}
      </div>
      <div className="sf-line">
        <button
          className="ic"
          aria-label="復原"
          onClick={() => w.editor.step(true)}
          disabled={!w.editor.canUndo}
        >
          <Undo2 />
        </button>
        <button
          className="ic"
          aria-label="重做"
          onClick={() => w.editor.step(false)}
          disabled={!w.editor.canRedo}
        >
          <Redo2 />
        </button>
        <small>{w.editor.error || w.notice || (w.editor.dirty ? '儲存中…' : '已儲存')}</small>
        <button className="sf-btn primary push" onClick={close}>
          完成
        </button>
      </div>
    </Dialog>
  );
}

export function SaveIssue({ local: w }: { local: Workspace }) {
  const { editor, notice, notify } = w;
  const { error, flush } = editor;
  if (!notice && !error) return null;
  return (
    <div className="workbench">
      <div className="sf-error sf-line" role="alert">
        {error || notice}
        {error ? (
          <>
            <button
              onClick={() =>
                flush()
                  .then(() => notify(''))
                  .catch(() => {})
              }
            >
              重試儲存
            </button>
            <button onClick={() => editor.exportDraft().catch((e) => notify(message(e)))}>匯出草稿</button>
            <button
              onClick={() => {
                if (confirm('放棄未儲存的修改，重新開啟已儲存版本？')) location.reload();
              }}
            >
              重開
            </button>
          </>
        ) : (
          <button onClick={() => notify('')}>關閉</button>
        )}
      </div>
    </div>
  );
}

export function LocalReview({
  local: w,
  character,
  back,
  jump,
  attach,
}: {
  local: Workspace;
  character: (blob: string) => void;
  back: () => void;
  jump: (type: 'section' | 'scene', id: string) => void;
  attach: () => void;
}) {
  return (
    <div className="workbench review-workspace">
      <div className="sf-line rv-nav">
        <button className="sf-btn" aria-label="返回工作區" onClick={back}>
          <ArrowLeft />
          Back
        </button>
        <Columns2 />
        <b>Visual Review</b>
        <span>/</span>
        <span className="truncate">{w.plan.name}</span>
        <div className="sf-line push">
          <button
            className="ic"
            aria-label="復原"
            title="Undo"
            disabled={!w.editor.canUndo}
            onClick={() => w.editor.step(true)}
          >
            <Undo2 />
          </button>
          <button
            className="ic"
            aria-label="重做"
            title="Redo"
            disabled={!w.editor.canRedo}
            onClick={() => w.editor.step(false)}
          >
            <Redo2 />
          </button>
        </div>
      </div>
      <ReviewPage
        {...w}
        character={character}
        external={w.project.connection?.external}
        setReviewId={w.selectReview}
        create={w.createReview}
        captureControls={w.engine.controls}
        details={(version) => <Evidence project={w.project} version={version} />}
        jump={jump}
        attach={(item) => {
          w.attach(item);
          attach();
        }}
      />
    </div>
  );
}
