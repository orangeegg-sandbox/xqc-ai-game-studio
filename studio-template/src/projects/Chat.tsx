import { useEffect, useRef, useState } from 'react';
import { comparisonNotes, designExcerpt, selectedText } from '../../projects/selection.mjs';
import {
  ArrowRight,
  Bot,
  CircleStop,
  FileDiff,
  MessageSquarePlus,
  RotateCcw,
  ArrowUp,
  Ellipsis,
  X,
} from 'lucide-react';
import type { AttachmentSelection } from './Review';
import { Attachments, type Prepared } from './Attachments';
import { api, projectPath, uid, message, request, type Project, type Mark, type Proof } from './api';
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
    marks?: { number: number; side: string; comment: string }[];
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
        !proof.mode &&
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
            原圖 / {job.restoredVersion ? '還原' : '套用'} · 引路燈{' '}
            {job.proof && !job.proof.mode ? job.proof.light.visible : '–'}/15 · 東西通道已驗證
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
  const [edit, allow] = useState(false);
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
    !project.connection?.external &&
    project.proofs?.[tied.active] &&
    project.connection?.connected &&
    !project.connection.error;
  const marks: Mark[] = comparisonNotes(tied, selection);
  const textual = (!selection?.left && !selection?.right) || capability?.images === false;
  const suggested =
    selection?.left || selection?.right
      ? marks.length
        ? '請按編號逐一比較畫面差異，提出具體修改建議。'
        : '請比較這次的畫面，說明最值得改善的地方。'
      : '';
  const intent = draft.trim() || suggested;
  const current = useRef(editor);
  current.current = editor;
  const activeAttach = useRef(selection);
  const seen = useRef(new Set<string>());
  useEffect(() => allow(false), [selection, mode, project.plan]);
  useEffect(() => {
    if (open) start(true);
  }, [open]);
  useEffect(() => {
    setDesign(false);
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
      allow(false);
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
        prompt: intent,
        // The explicit send control authorises this one reviewed snapshot.
        consent: true,
        design: includeDesign,
        reviewed: JSON.stringify(selectedText(project.plan, tied, selection, includeDesign, previous)),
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

  const hasImages =
    !!images?.length &&
    activeAttach.current === selection &&
    images.every((i) => selection?.[i.kind] === i.version);
  const canSend =
    !!capability &&
    !posting &&
    !running &&
    !offline &&
    !!intent &&
    (!selection || (!!tied && (!selection.mark || !!mark))) &&
    (textual || hasImages);
  const waiting = last?.status === 'waiting' && !selection && !draft && !follow;
  const drafting = !running && (!waiting || expanded);
  return (
    <aside className="sf-chat" aria-label="Studio chat" hidden={!open}>
      <div className="chat-head">
        <div className="sf-line">
          <Bot />
          <select aria-label="Agent" value="codex" onChange={() => {}}>
            <option value="codex">Codex</option>
            <option value="other" disabled>
              其他 Agent · 未接入
            </option>
          </select>
          <button
            className={'chat-connect push' + (capability ? ' connected' : '')}
            aria-label={capability ? '中斷連接' : '連接 Codex'}
            title={capability ? capability.version + ' · 按此中斷連接' : '使用本機 ChatGPT 登入'}
            disabled={!!running || posting || offline || installed === false}
            onClick={connect}
          >
            {capability ? '已連接' : installed === false ? '未安裝' : '連接 Codex'}
          </button>
          <button className="ic" aria-label="收起對話" onClick={close}>
            <X />
          </button>
        </div>
        {capability?.images === false && <small>此連接只支援文字，會附上編號和相對位置。</small>}
        {!capability && installed !== false && <small>連接只檢查登入。送出時才使用雲端模型額度。</small>}
      </div>
      <div className="chat-log" ref={list} aria-live="polite">
        {!jobs.length && (
          <div className="chat-welcome">
            <h3>{selection ? '這一幕想改甚麼？' : '想先討論哪一部分？'}</h3>
            <p>
              {selection
                ? '可以只寫「#1 太暗，#2 向右移」。也可以直接送出，讓 Codex 按編號比較。'
                : '直接寫下問題，或從 Compare 加入畫面。'}
            </p>
          </div>
        )}
        {jobs.map((job) => (
          <section key={job.id} className="chat-turn" data-status={job.status}>
            <div className="chat-user">
              <small>
                {job.mode} · {job.images.length} 張圖{' '}
                {job.context.marks?.length
                  ? '· ' + job.context.marks.length + ' 個標記'
                  : job.context.mark
                    ? '· #' + job.context.mark.number
                    : ''}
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
      <div className="chat-compose">
        {running ? (
          <button
            className="sf-btn danger"
            onClick={() => command(running, 'cancel')}
            disabled={posting || offline}
          >
            <CircleStop />
            停止處理
          </button>
        ) : !drafting ? (
          <button className="sf-btn" onClick={() => expand(true)}>
            另寫訊息
          </button>
        ) : (
          <>
            <div className="chat-input">
              {selection && (
                <Attachments
                  key={[selection.review, selection.mark, selection.left, selection.right].join('-')}
                  project={project}
                  selection={selection}
                  textual={textual}
                  changed={prepare}
                  inspect={() => previewContext(true)}
                  clear={() => {
                    setSelection();
                    prepare(null);
                  }}
                />
              )}
              {follow && (
                <div className="sf-line sf-quoted">
                  <span className="truncate">引用 · {previous?.prompt}</span>
                  <button
                    type="button"
                    className="ic push"
                    aria-label="移除問答引用"
                    onClick={() => link('')}
                  >
                    <X />
                  </button>
                </div>
              )}
              {includeDesign && (
                <button className="chat-link" onClick={() => setDesign(false)}>
                  設計摘要 ×
                </button>
              )}
              {canEdit && edit && (
                <button type="button" className="chat-link" onClick={() => allow(false)}>
                  允許調整木箱 ×
                </button>
              )}
              <textarea
                aria-label="對話訊息"
                rows={3}
                maxLength={5000}
                placeholder={selection ? '補充想法，或直接按編號比較…' : '輸入訊息…'}
                value={draft}
                onChange={(e) => compose(e.target.value)}
              />
              <div className="sf-line chat-bottom">
                <div className="mode sf-line">
                  {(['Plan', 'Auto'] as const).map((m) => (
                    <button
                      type="button"
                      key={m}
                      aria-pressed={mode === m}
                      title={m === 'Plan' ? '先看方案，批准後執行' : '獲授權的修改會在驗證後套用'}
                      onClick={() => chooseMode(m)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="ic"
                  aria-label="核對內容"
                  title="查看附圖、設計摘要及操作範圍"
                  onClick={() => previewContext(true)}
                >
                  <Ellipsis />
                </button>
                <button
                  type="button"
                  className="sf-btn primary push"
                  aria-label={mode === 'Plan' ? '送出 Plan' : '執行 Auto'}
                  title={
                    !capability
                      ? '請先連接 Codex'
                      : textual
                        ? '送給 Codex'
                        : hasImages
                          ? '把這次對照和全部編號送給 Codex'
                          : '正在準備圖片'
                  }
                  onClick={send}
                  disabled={!canSend}
                >
                  {posting ? '處理中' : mode === 'Auto' && canEdit && edit ? '執行' : '送出'}
                  <ArrowUp />
                </button>
              </div>
            </div>
            {capability && (
              <small className="chat-disclosure">
                送往 Codex 雲端
                {canEdit && edit ? (mode === 'Plan' ? ' · 批准後才改動' : ' · 驗證後會套用') : ' · 只討論'}
              </small>
            )}
          </>
        )}
      </div>
      {showContext && (
        <Dialog title="這次對話" close={() => previewContext(false)} wide>
          <div className="sf-stack">
            {tied && <h3>{tied.name}</h3>}
            {!textual && (
              <div className="compare-previews">
                {images?.map((i) => (
                  <figure key={i.kind}>
                    <img src={i.data} alt={i.label} />
                    <figcaption>{i.label}</figcaption>
                  </figure>
                ))}
                {!hasImages && <small>正在準備圖片…</small>}
              </div>
            )}
            {!!marks.length && (
              <div className="compare-list">
                {marks.map((m) => (
                  <p key={m.id}>
                    <b>
                      {m.version === selection?.left ? 'A' : 'B'} · #{m.number}
                    </b>
                    　{m.comment || '位置標記'}
                  </p>
                ))}
              </div>
            )}
            <p>{intent || '尚未輸入要求'}</p>
            {follow && (
              <p>
                {previous?.prompt}
                <br />
                {previous?.reply}
              </p>
            )}
            {mark?.comment && !draft && (
              <button
                type="button"
                className="sf-btn"
                onClick={() => {
                  compose(mark.comment.slice(0, 5000));
                  previewContext(false);
                }}
              >
                用這則留言起草，送出前可修改
              </button>
            )}
            <label className="sf-line">
              <input type="checkbox" checked={includeDesign} onChange={(e) => setDesign(e.target.checked)} />
              附上設計摘要
            </label>
            {includeDesign && <pre>{JSON.stringify(designExcerpt(project.plan, tied), null, 2)}</pre>}
            {canEdit && (
              <label className="sf-line">
                <input type="checkbox" checked={edit} onChange={(e) => allow(e.target.checked)} />
                此要求可改動渡輪範例的木箱 X 座標
              </label>
            )}
            <Info>
              {canEdit && edit
                ? '只允許把選取的裝飾木箱往右移。會附上位置、燈位和保留條件。'
                : '只討論，不改遊戲。'}
              按「送出」才會把此內容送往 Codex 雲端，使用現有帳戶額度。
            </Info>
            <button className="sf-btn primary" onClick={() => previewContext(false)}>
              完成
            </button>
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
