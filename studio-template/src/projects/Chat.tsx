import { useEffect, useRef, useState } from 'react';
import { designExcerpt, selectedText } from '../../projects/selection.mjs';
import { ArrowRight, Bot, CircleStop, FileDiff, MessageSquarePlus, RotateCcw, Send, X } from 'lucide-react';
import type { AttachmentSelection } from './Review';
import { Attachments, type Prepared } from './Attachments';
import { api, projectPath, uid, message, request, type Project, type Proof } from './api';
import { Dialog, Info, Picture } from './ui';
import type { usePlan } from './usePlan';
import './chat.css';

type Mode = 'Plan' | 'Auto';
type Job = {
  id: string;
  project: string;
  agent: string;
  mode: Mode;
  revision: string;
  status: string;
  updated: number;
  created: number;
  prompt: string;
  follow?: string;
  reference?: AttachmentSelection;
  context: {
    review?: { title: string };
    mark?: { number: number; comment: string };
    editScope?: { file: string; property: string; currentX: number };
  };
  images: { kind: string }[];
  events: { stage: string; label: string; time: number }[];
  error?: string;
  reply?: string;
  checks?: string[];
  x?: number;
  planHash?: string;
  proof?: Proof;
  applied?: string;
  resultVersion?: string;
  restoredVersion?: string;
  lastRevision?: string;
  saveFrom?: string;
};
type Capability = { version: string; name: string; images: boolean; transport: string };
type Props = {
  editor: ReturnType<typeof usePlan>;
  open: boolean;
  close: () => void;
  selection?: AttachmentSelection;
  setSelection: (a?: AttachmentSelection) => void;
  go: (review: string) => void;
  busy: (status: boolean) => void;
};
const ongoing = (r: Job) => ['thinking', 'checking', 'applying', 'restoring'].includes(r.status);
const states: Record<string, string> = {
  thinking: '分析中',
  checking: '驗證中',
  applying: '套用中',
  interrupted: '需要核對',
  waiting: '等候批准',
  applied: '已套用 · 待驗收',
  restoring: '還原中',
  restored: '已還原',
  blocked: '未套用',
  cancelled: '已停止',
  declined: '計劃已取消',
  answered: '已回覆',
};

function PlanPreview({ project, job }: { project: Project; job: Job }) {
  const review = project.plan.reviews.find((r) => r.id === job.reference?.review);
  const version = review?.versions.find((v) => v.id === job.reference?.right);
  const proof = version ? project.proofs?.[version.id] : undefined;
  const proposal = job.x;
  const scope = job.context.editScope;
  if (!proposal || !scope) return null;
  const result = review?.versions.find((v) => v.id === (job.restoredVersion ?? job.resultVersion));
  const x = job.status === 'restored' ? scope.currentX : proposal;
  return (
    <>
      <div className="chat-diff">
        <div className="sf-line">
          <FileDiff />
          <b>{scope.file}</b>
        </div>
        <code>{scope.property}</code>
        <div className="sf-line">
          <b>{job.status === 'restored' ? proposal : scope.currentX}</b>
          <ArrowRight />
          <b>{x} m</b>
        </div>
      </div>
      {version &&
        proof &&
        !result &&
        job.status === 'waiting' &&
        (() => {
          const [x0, y0, x1, y1] = proof.light.crateBounds;
          const offset =
            ((proposal - scope.currentX) * Math.cos((proof.camera.yaw * Math.PI) / 180)) / proof.camera.width;
          return (
            <figure>
              <div className="chat-plan-image">
                <Picture id={project.id} blob={version.blob} alt="修改前的畫面" />
                <i
                  style={{
                    left: x0 * 100 + '%',
                    width: (x1 - x0) * 100 + '%',
                    top: y0 * 100 + '%',
                    height: (y1 - y0) * 100 + '%',
                  }}
                />
                <i
                  className="proposed"
                  style={{
                    left: (x0 + offset) * 100 + '%',
                    width: (x1 - x0) * 100 + '%',
                    top: y0 * 100 + '%',
                    height: (y1 - y0) * 100 + '%',
                  }}
                />
              </div>
              <figcaption>提案示意 · 白框是原位，綠框是預計位置，尚未改檔。</figcaption>
            </figure>
          );
        })()}
      {result && version && (
        <figure className="chat-versions">
          <div>
            <Picture id={project.id} blob={version.blob} alt="原始實機" />
          </div>
          <div>
            <Picture id={project.id} blob={result.blob} alt="最新實機" />
          </div>
          <figcaption>
            原圖 / {job.restoredVersion ? '還原' : '套用'} · 引路燈 {job.proof?.light.visible}/15 ·
            東西通道已驗證
          </figcaption>
        </figure>
      )}
    </>
  );
}

export function Chat({ editor, open, close, selection, setSelection, go, busy }: Props) {
  const { project, flush } = editor;
  const base = projectPath(project.id) + '/agent';
  const [started, start] = useState(false);
  const [mode, chooseMode] = useState<Mode>('Plan');
  const [images, prepare] = useState<Prepared[] | null>(null);
  const [consent, agree] = useState(false),
    [edit, allow] = useState(false),
    [onlyText, textOnly] = useState(false);
  const [draft, compose] = useState('');
  const [jobs, replaceJobs] = useState<Job[]>([]);
  const [follow, link] = useState('');
  const [capability, setCapability] = useState<Capability | null>(null);
  const [installed, available] = useState<boolean>();
  const [problem, fail] = useState('');
  const [offline, disconnected] = useState(false),
    [retries, reconnect] = useState(0);
  const [posting, post] = useState(false);
  const [showRequest, inspect] = useState<Job>();
  const [expanded, expand] = useState(false);
  const [includeDesign, setDesign] = useState(false);
  const [showContext, previewContext] = useState(false);
  const [restoring, confirmRestore] = useState<Job>();
  const list = useRef<HTMLDivElement>(null);
  const last = jobs.at(-1);
  const running = jobs.find(ongoing);
  const tied = project.plan.reviews.find((r) => r.id === selection?.review);
  const mark = tied?.notes.find((m) => m.id === selection?.mark);
  const previous = jobs.find((j) => j.id === follow);
  const canEdit =
    tied?.active &&
    tied.active === selection?.right &&
    mark?.version === tied.active &&
    mark.status !== 'resolved' &&
    project.proofs?.[tied.active] &&
    project.connection?.connected &&
    !project.connection.error;
  const textual = onlyText || !selection || capability?.images === false;
  const current = useRef(editor);
  current.current = editor;
  const activeAttach = useRef(selection);
  const seen = useRef(new Set<string>());
  useEffect(() => agree(false), [draft, follow, images, mode, onlyText, edit, project.plan]);
  useEffect(() => {
    if (open) start(true);
  }, [open]);
  useEffect(() => {
    allow(false);
    agree(false);
    setDesign(false);
    textOnly(false);
    activeAttach.current = selection;
  }, [selection]);
  useEffect(() => {
    busy(!!running || posting);
  }, [running, posting, busy]);

  // The stream contains only this Studio project's jobs. A dropped connection
  // reconnects to a local log and never repeats the original model request.
  useEffect(() => {
    if (!started) return;
    const abort = new AbortController();
    const onUpdate = async (record: Job) => {
      if (abort.signal.aborted || record.project !== project.id) return;
      replaceJobs((prev) =>
        [...prev.filter((j) => j.id !== record.id), record].sort((a, b) => a.created - b.created).slice(-80),
      );
      const rev = record.lastRevision;
      if (!rev || !record.saveFrom || seen.current.has(rev)) return;
      seen.current.add(rev);
      const live = current.current;
      if (live.latest.current.revision !== record.saveFrom) return;
      const refreshed = await api<Project>(projectPath(project.id));
      if (abort.signal.aborted || live.latest.current.revision === rev) return;
      if (
        !current.current.dirty &&
        live.latest.current.revision === record.saveFrom &&
        refreshed.revision === rev
      ) {
        current.current.replace(refreshed);
      } else fail('實機版本已更新，仍保留這裏的草稿。請先匯出草稿，再重新開啟企劃核對。');
    };
    const watch = async () => {
      const data = await api<{ jobs: Job[]; available: boolean; connected: Capability | null }>(base);
      if (abort.signal.aborted) return;
      available(data.available);
      setCapability(data.connected);
      replaceJobs(data.jobs);
      disconnected(false);
      const res = await request(base + '/events', undefined, abort.signal);
      const stream = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      while (!abort.signal.aborted) {
        const { value, done } = await stream.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) if (line.trim()) await onUpdate(JSON.parse(line));
      }
      if (!abort.signal.aborted) disconnected(true);
    };
    watch().catch(() => {
      if (!abort.signal.aborted) disconnected(true);
    });
    return () => abort.abort();
  }, [started, base, retries, project.id]);

  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [last?.updated, last?.events.length, open, selection]);

  async function operate(fn: () => Promise<void>) {
    post(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail(message(e));
    } finally {
      post(false);
    }
  }
  function connect() {
    void operate(async () => {
      const info = await api<Capability>(base + '/connect', { enabled: !capability });
      setCapability(capability ? null : info);
      agree(false);
    });
  }
  function send() {
    void operate(async () => {
      const saved = await flush();
      const payload = {
        id: uid(),
        revision: saved.revision,
        agent: 'codex',
        mode,
        prompt: draft,
        consent,
        design: includeDesign,
        reviewed: JSON.stringify(selectedText(project.plan, tied, mark, includeDesign, previous)),
        edit: !!canEdit && edit,
        textOnly: textual,
        reference: selection,
        follow: follow || undefined,
        images: textual ? [] : images?.map(({ kind, version, data }) => ({ kind, version, data })),
      };
      await api<Job>(base + '/tasks', payload);
      compose('');
      setDesign(false);
      setSelection();
      link('');
      agree(false);
      allow(false);
      prepare(null);
      expand(false);
    });
  }
  function command(job: Job, action: 'approve' | 'decline' | 'cancel' | 'restore', revise = false) {
    void operate(async () => {
      const revision = action === 'cancel' || action === 'decline' ? null : (await flush()).revision;
      await api(base + '/' + job.id + '/' + action, {
        revision,
        planHash: job.planHash,
        applied: job.applied,
      });
      if (revise) {
        chooseMode('Plan');
        compose(job.prompt);
        setSelection(job.reference);
        link(job.id);
      }
      confirmRestore(undefined);
    });
  }

  const hasImages = !!images?.length && activeAttach.current === selection;
  const canSend =
    !!capability &&
    !posting &&
    !running &&
    !offline &&
    consent &&
    draft.trim() &&
    (!selection || (!!tied && (!selection.mark || !!mark))) &&
    (textual || hasImages);
  const waiting = last?.status === 'waiting' && !selection && !draft && !follow;
  const drafting = !running && (!waiting || expanded);
  return (
    <aside className="sf-chat" aria-label="Studio chat" hidden={!open}>
      <div className="chat-head">
        <div className="sf-line spread">
          <h2>Studio chat</h2>
          <button className="ic" aria-label="收起對話" onClick={close}>
            <X />
          </button>
        </div>
        <div className="sf-line">
          <select aria-label="Agent" value="codex" onChange={() => {}}>
            <option value="codex">Codex</option>
            <option value="godot" disabled>
              其他 Agent · 未接入
            </option>
          </select>
          <button
            className="sf-btn"
            disabled={!!running || posting || offline || installed === false}
            onClick={connect}
          >
            {capability ? '中斷連接' : '連接 Codex'}
          </button>
        </div>
        <small>
          {capability
            ? capability.version + (capability.images ? ' · 圖文 · 唯讀模型' : ' · 純文字')
            : installed === false
              ? '本機找不到相容的 Codex'
              : '以本機 ChatGPT 登入 · 請求會使用帳戶額度'}
        </small>
      </div>
      <div className="chat-log" ref={list} aria-live="polite">
        {!jobs.length && !selection && (
          <div className="chat-intro">
            <Bot />
            <h3>這一幕想改甚麼？</h3>
            <p>在實機畫面圈選物件，按「加入對話」。可先用 Plan 檢視修改方案。沒有圖片也可以討論設計。</p>
            <p>每次只傳送你選定的文字和圖片。對話保存在這個專案，模型不會直接讀取你的資料夾。</p>
          </div>
        )}
        {jobs.map((job) => (
          <section key={job.id} className="chat-turn" data-status={job.status}>
            <div className="chat-user">
              <small>
                {job.mode} · {job.images.length} 張圖{' '}
                {job.context.mark ? '· #' + job.context.mark.number : ''}
              </small>
              <p>{job.prompt}</p>
              <button className="chat-link" onClick={() => inspect(job)}>
                檢視已送出的內容
              </button>
            </div>
            <div className="sf-line">
              <Bot />
              <b>Codex</b>
              <small>{states[job.status] || job.status}</small>
            </div>
            {job.reply && <p>{job.reply}</p>}
            {job.error && <p className="problem">{job.error}</p>}
            {job.checks?.length ? (
              <details>
                <summary>建議檢查 · {job.checks.length}</summary>
                {job.checks.map((c, i) => (
                  <p key={i}>{c}</p>
                ))}
              </details>
            ) : null}
            <PlanPreview project={project} job={job} />
            <details className="chat-events" open={ongoing(job)}>
              <summary>工作紀錄</summary>
              {job.events.map((e, i) => (
                <p key={i}>
                  {new Date(e.time).toLocaleTimeString('zh-HK', { hour12: false })}　{e.label}
                </p>
              ))}
            </details>
            {job.status === 'waiting' && (
              <div className="sf-line wrap">
                <button
                  className="sf-btn primary"
                  disabled={posting || !!running || offline}
                  onClick={() => command(job, 'approve')}
                >
                  批准此計劃
                </button>
                <button
                  className="sf-btn"
                  disabled={posting || !!running}
                  onClick={() => command(job, 'decline', true)}
                >
                  修改方案
                </button>
                <button
                  className="sf-btn"
                  disabled={posting || !!running}
                  onClick={() => command(job, 'decline')}
                >
                  取消計劃
                </button>
              </div>
            )}
            {job.status === 'applied' && (
              <button
                className="sf-btn"
                disabled={posting || !!running || offline}
                onClick={() => confirmRestore(job)}
              >
                <RotateCcw />
                還原此次改動
              </button>
            )}
            {job.reference && (
              <button className="chat-link" onClick={() => go(job.reference!.review)}>
                開啟對應審閱 <ArrowRight />
              </button>
            )}
            {job.reply && !ongoing(job) && (
              <button className="chat-link" onClick={() => link(follow === job.id ? '' : job.id)}>
                <MessageSquarePlus />
                {follow === job.id ? '移除引用' : '引用這次問答'}
              </button>
            )}
          </section>
        ))}
      </div>
      {offline && (
        <div className="chat-offline">
          連線已中斷，未自動重送。
          <button className="chat-link" onClick={() => reconnect(retries + 1)}>
            核對紀錄
          </button>
        </div>
      )}
      {problem && (
        <p className="chat-offline problem" role="alert">
          {problem}
        </p>
      )}
      <div className={'chat-compose' + (selection ? ' attached' : '')}>
        {selection && (
          <Attachments
            key={[selection.review, selection.mark, selection.left, selection.right].join('-')}
            project={project}
            selection={selection}
            clear={() => {
              setSelection();
              prepare(null);
            }}
            changed={prepare}
          />
        )}
        {follow && (
          <div className="sf-line spread">
            <small>引用問答 · {previous?.prompt}</small>
            <button className="ic" aria-label="移除問答引用" onClick={() => link('')}>
              <X />
            </button>
          </div>
        )}
        {running ? (
          <button
            className="sf-btn danger"
            onClick={() => command(running, 'cancel')}
            disabled={posting || offline}
          >
            <CircleStop />
            停止處理
          </button>
        ) : (
          <>
            <div className="sf-line mode">
              {(['Auto', 'Plan'] as const).map((m) => (
                <button key={m} aria-pressed={mode === m} onClick={() => chooseMode(m)}>
                  {m}
                </button>
              ))}
              <small>{mode === 'Auto' ? '驗證通過即套用' : '先看方案，批准才執行'}</small>
            </div>
            {!drafting ? (
              <button className="sf-btn" onClick={() => expand(true)}>
                另寫訊息
              </button>
            ) : (
              <>
                {mark?.comment && !draft && (
                  <button className="chat-link" onClick={() => compose(mark.comment.slice(0, 5000))}>
                    用這則留言起草，送出前可修改
                  </button>
                )}
                <textarea
                  aria-label="對話訊息"
                  rows={3}
                  placeholder="說明設計問題或修改要求…"
                  maxLength={5000}
                  value={draft}
                  onChange={(e) => compose(e.target.value)}
                />
                {selection && (
                  <label>
                    <input
                      type="checkbox"
                      checked={textual}
                      disabled={capability?.images === false}
                      onChange={(e) => textOnly(e.target.checked)}
                    />
                    只傳文字及相對座標
                  </label>
                )}
                <div className="sf-line spread">
                  <label>
                    <input
                      type="checkbox"
                      checked={includeDesign}
                      onChange={(e) => {
                        setDesign(e.target.checked);
                        agree(false);
                      }}
                    />
                    附上設計摘要
                  </label>
                  <button type="button" className="chat-link" onClick={() => previewContext(true)}>
                    核對內容
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
      {drafting && (
        <div className="chat-send">
          {canEdit && (
            <label>
              <input type="checkbox" checked={edit} onChange={(e) => allow(e.target.checked)} />
              此要求可改動渡輪範例的木箱 X 座標
            </label>
          )}
          <small>
            {edit && canEdit ? '將附上木箱範圍、燈位和不可變條件。' : '目前只能討論，不改遊戲。'}
            {selection ? ' 包含視角及所選留言。' : ''}
          </small>
          <label>
            <input type="checkbox" checked={consent} onChange={(e) => agree(e.target.checked)} />
            同意把這次選定內容送往 Codex 模型
          </label>
          <button className="sf-btn primary" disabled={!canSend} onClick={send}>
            <Send />
            {mode === 'Plan' ? '送出 Plan' : '執行 Auto'} · {textual ? 0 : (images?.length ?? 0)} 張圖
          </button>
        </div>
      )}
      {showContext && (
        <Dialog title="將送給 Codex 的資料" close={() => previewContext(false)}>
          <div className="sf-stack">
            <h3>
              {mode} · {textual ? '純文字' : (images?.length ?? 0) + ' 張圖片'}
            </h3>
            <p>{draft || '尚未輸入要求'}</p>
            {tied && (
              <p>
                {tied.name} · {tied.route}
              </p>
            )}
            {mark && (
              <p>
                #{mark.number} · {mark.shape} · ({mark.x.toFixed(3)}, {mark.y.toFixed(3)}) · {mark.comment}
              </p>
            )}
            {!textual && (
              <div className="rv-previews">
                {images?.map((i) => (
                  <div key={i.kind}>
                    <img src={i.data} alt={i.label} />
                    <small>{i.label}</small>
                  </div>
                ))}
              </div>
            )}
            {follow && (
              <p>
                引用上次的文字問答 · {previous?.prompt}
                <br />
                {previous?.reply}
              </p>
            )}
            {includeDesign && (
              <>
                <h3>設計摘要 · 最多三個相關段落和場景</h3>
                <pre>{JSON.stringify(designExcerpt(project.plan, tied), null, 2)}</pre>
              </>
            )}
            <Info>
              {canEdit && edit
                ? '允許向右移動裝飾木箱。會附上檔名、欄位、位置範圍、燈位、遮擋採樣和保留條件。'
                : '只討論，不授權改動。'}{' '}
              只傳送選定內容給本機 Codex 處理。Codex 使用雲端模型，請勿附上機密。
            </Info>
          </div>
        </Dialog>
      )}
      {showRequest && (
        <Dialog title="送出內容紀錄" close={() => inspect(undefined)}>
          <div className="sf-stack">
            <p>{showRequest.prompt}</p>
            <p>
              {showRequest.context.review?.title}　{showRequest.context.mark?.comment}
            </p>
            <pre>
              {JSON.stringify(
                { context: showRequest.context, images: showRequest.images, follow: showRequest.follow },
                null,
                2,
              )}
            </pre>
            <Info>只記錄圖片識別及摘要，不會再次呼叫模型。</Info>
          </div>
        </Dialog>
      )}
      {restoring && (
        <Dialog title="還原木箱位置？" close={() => confirmRestore(undefined)}>
          <div className="sf-stack">
            <p>先核對現有版本，重拍原本畫面，再還原 dock.scene.json。新的手動修改不會被覆蓋。</p>
            <button
              className="sf-btn primary"
              disabled={posting}
              onClick={() => command(restoring, 'restore')}
            >
              確認還原
            </button>
            {problem && <p className="problem">{problem}</p>}
          </div>
        </Dialog>
      )}
    </aside>
  );
}
