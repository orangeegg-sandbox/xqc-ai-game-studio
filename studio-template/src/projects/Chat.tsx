import { canvasImages, maxCanvasImages, maxComments } from '../../projects/board-data.mjs';
import { changeNode, type CanvasRequest } from './CardActivity';
import {
  agentPlan,
  privateTarget,
  privateReview,
  reusableExchange,
  visibility,
} from '../../projects/audience.mjs';
import { recall } from '../../projects/recall.mjs';
import { focusName, guidanceFor, projectCommand } from '../../projects/project-skills.mjs';
import { confirmedRules, followRules, ruleConflicts } from '../../projects/standards.mjs';
import type { GuidanceIntent } from './ProjectGuidance';
import { artGuide, visualRequest } from '../../projects/art-direction.mjs';
import { defaultProjectScope, projectPolicy } from '../../projects/project-context.mjs';
import { playerWindow, verifiedPlayer } from './Engine';
import { ProjectPreview, projectPreview, type Proposal, type ProjectChange } from './ProjectPreview';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { DraftPreview, ScopeName, type Scope, type ScreenLink } from './ChatScope';
import type { ChatTarget, TaskIntent } from './api';
import {
  comparisonNotes,
  designExcerpt,
  selectedText,
  selectionContext,
  messageContext as projectContext,
} from '../../projects/selection.mjs';
import {
  ArrowRight,
  CircleStop,
  FileDiff,
  MessageSquarePlus,
  RotateCcw,
  ArrowUp,
  Ellipsis,
  ArrowDown,
  ListPlus,
  BookmarkPlus,
  ExternalLink,
  Library,
  History,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  SquarePen,
  FileOutput,
  Info as InfoIcon,
  Plus,
  Quote,
  Settings2,
  Terminal,
  X,
} from 'lucide-react';
import type { AttachmentSelection } from './Review';
import { Attachments, type Prepared } from './Attachments';
import { api, isGuest, projectPath, uid, message, request, type Project, type Mark, type Proof } from './api';
import { useLanguage, useText } from '../language';
import { serviceText } from './serviceText';
import { HelpChoice } from './HelpChoice';
import { Dialog, Field, Info, Picture } from './ui';
import type { usePlan } from './usePlan';
import './chat.css';
import { agentNames } from '../../projects/chat-models.mjs';
import { chatLabel } from '../../projects/chat-label.mjs';
import { enabled } from '../../projects/connectors.mjs';
import { soundView } from '../../projects/sounds.mjs';
import { useProviders, type Agent, type Capability, type Selection } from './ProviderState';
import { ChatModel, generationName, ProviderIcon } from './ModelPicker';
import { ChatFiles, useChatFiles, type FileMeta } from './ChatFiles';
import { useChatDraft } from './ChatDrafts';
import { ariaKeys, useShortcuts, keyboardTitle } from './shortcuts';
import { ChatMarkdown, ChatActivity } from './ChatReply';
import { ResizeHandle } from '../components/ResizeHandle';
import { ChatComposer } from './ChatComposer';
import { ChatUsage } from './ChatUsage';
import { CopyText } from './Markdown';
import { ProjectLocation } from './ProjectLocation';
import { ModePicker, ProjectAccess, type Access, type Mode } from './ChatControls';
import { maxChatImages } from '../../projects/chat-files.mjs';
import './conversation.css';
import { ChatHistory } from './ChatHistory';
import { ongoing, useChatHistory } from './useChatHistory';
import { RunningChats } from './RunningChats';
import { gameRequest, useChatGame } from './useChatGame';
import type { Workspace } from './workspace';
import { useChatPanel } from './useChatPanel';
import './chat-panel.css';
import { useSharing } from './Sharing';

const WorldPreview = lazy(() => import('./WorldPreview'));
export type Job = {
  id: string;
  claudeSession?: { id: string; name: string; continued: boolean };
  thread?: string;
  project: string;
  agent: Agent;
  generation?: Selection;
  reportedModel?: string;
  mode: Mode;
  target?: ChatTarget;
  proposal?: Proposal;
  code?: {
    engine: string;
    files: string[];
    changes?: { path: string; created: boolean; syntax: string | null }[];
    receipt?: string;
  };
  edits?: NonNullable<
    import('zod').z.infer<typeof import('../../projects/hud-proposal.mjs').hudAnswer>['edits']
  >;
  revision: string;
  status: string;
  updated: number;
  created: number;
  prompt: string;
  follow?: string;
  reference?: AttachmentSelection;
  context: {
    guidance?: ReturnType<typeof guidanceFor>;
    files?: FileMeta[];
    project?: object;
    selection?: Scope;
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
type Visual = { card: string; media: string; blob: string; title: string; sketch: boolean };
const visualKey = (v: Visual) => [v.card, v.media, v.blob].join('/');
type Props = {
  popup?: Window;
  popupBlocked: boolean;
  dismissBlocked: () => void;
  detachChat: () => void;
  resumeTask: string;
  clearStep: (id: string) => void;
  guidanceDialog: (initial: GuidanceIntent) => void;
  workspace: import('../components/TopBar').StudioTab | 'review';
  canvasRequest?: CanvasRequest;
  clearCanvasRequest: () => void;
  remember: (title: string, note: string, target?: ChatTarget, review?: string) => void;
  staged?: string;
  stage: (text?: string) => void;
  brief: (reply?: string, checks?: string[]) => void;
  editor: ReturnType<typeof usePlan>;
  open: boolean;
  maximized: boolean;
  showChat: (view: 'dock' | 'panel') => void;
  close: () => void;
  selection?: AttachmentSelection;
  target?: ChatTarget;
  openScreen: ScreenLink;
  engine: Workspace['engine'];
  implement?: (section:string,prompt?:string)=>void;
  jump: (change: ProjectChange) => void;
  task: (intent: TaskIntent, target?: ChatTarget) => void;
  setSelection: (a?: AttachmentSelection) => void;
  go: (review: string) => void;
  busy: (status: boolean) => void;
};
const states: Record<string, import('../language').Label> = {
  thinking: 'Analyzing',
  checking: 'Verifying',
  applying: 'Applying',
  interrupted: 'Needs review',
  archived: 'Read-only history',
  waiting: 'Awaiting approval',
  applied: 'Applied · Review pending',
  restoring: 'Restoring',
  restored: 'Restored',
  blocked: 'Not applied',
  cancelled: 'Stopped',
  declined: 'Plan canceled',
  answered: 'Answered',
  drafted: 'Draft updated',
  updated: 'Project updated',
  implemented: 'Game files updated',
};

function DesignSummary({
  project,
  review,
}: {
  project: Project;
  review?: Project['plan']['reviews'][number];
}) {
  const ui = useText();
  // Render the same explicit selection that the service checks on send.
  const excerpt = designExcerpt(project.plan, review);
  const rows = [
    [ui('Game name'), excerpt.title],
    [ui('One-line pitch'), excerpt.pitch],
    [ui('Target audience'), excerpt.audience],
    [ui('What should the first playtest verify?'), excerpt.question],
    ...excerpt.sections.map((s: { title: string; text: string }) => [
      s.title || ui('Untitled section'),
      s.text || ui('No content'),
    ]),
    ...excerpt.scenes.map((s: { title: string; action: string; intent: string; outcome: string }) => [
      s.title || ui('Scene'),
      [s.action, s.intent, s.outcome].filter(Boolean).join(' · ') || ui('No content'),
    ]),
  ];
  return (
    <dl aria-label={ui('Design summary')} className="chat-summary">
      {rows.map(([key, value], i) =>
        key && value ? (
          <div key={i}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

function PlanPreview({ project, job }: { project: Project; job: Job }) {
  const ui = useText();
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
                <Picture id={project.id} blob={version.blob} alt={ui('Before the change')} />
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
              <figcaption>
                {ui(
                  'Plan preview · White marks the current position and green the proposed one. No files changed.',
                )}
              </figcaption>
            </figure>
          );
        })()}
      {result && version && (
        <figure className="chat-versions">
          <div>
            <Picture id={project.id} blob={version.blob} alt={ui('Original capture')} />
          </div>
          <div>
            <Picture id={project.id} blob={result.blob} alt={ui('Latest capture')} />
          </div>
          <figcaption>
            {ui('Original /')} {job.restoredVersion ? ui('Restore') : ui('Apply')} {ui('· Guide light')}{' '}
            {job.proof && !job.proof.mode ? job.proof.light.visible : '–'}
            {ui('/15 · Both routes verified')}
          </figcaption>
        </figure>
      )}
    </>
  );
}

export function Chat({
  popup,
  popupBlocked,
  dismissBlocked,
  detachChat,
  resumeTask,
  clearStep,
  guidanceDialog,
  workspace,
  canvasRequest,
  clearCanvasRequest,
  remember,
  staged,
  stage,
  brief,
  editor,
  open,
  maximized,
  showChat,
  close,
  selection: incoming,
  setSelection,
  go,
  busy,
  target: activeTarget,
  openScreen,
  engine,
  implement,
  jump,
  task,
}: Props) {
  const { ui, language } = useLanguage();
  const { project: stored, flush } = editor;
  const policy = useMemo(() => visibility(stored.plan), [stored.plan]);
  const project = useMemo<Project>(
    () => ({
      ...stored,
      plan: agentPlan(soundView(stored.plan, stored.connection), policy) as Project['plan'],
    }),
    [stored, policy],
  );
  const reusable = (job: Job) => reusableExchange(job, stored.plan, policy);
  const base = projectPath(project.id) + '/agent';
  const providers = useProviders();
  const provider = providers.localOnly
    ? 'local'
    : staged !== undefined && providers.prefs.agent === 'local'
      ? 'codex'
      : providers.prefs.agent;
  const restricted = provider !== 'local' && !enabled(stored.plan, provider);
  const model = providers.model(provider);
  const selectionSettings = providers.selection(provider);
  const setProvider = (agent: Agent) => providers.edit({ agent });
  const { room } = useSharing();
  const team = room?.project === project.id ? room.thread : undefined;
  const history = useChatHistory(project.id, team);
  const shared = team && history.id === team;
  const [mode, setMode] = useState<Mode>('Plan');
  const isolated = staged !== undefined;
  const [problem, fail] = useState('');
  const game = useChatGame({
    editor, engine, thread: history.id, mode, provider, jobs: history.jobs, activity: history.activity,
    privateChat: !shared && !isolated, fail,
  });
  const grantKey = JSON.stringify([project.id, history.id, provider, isolated]);
  const [grant, setGrant] = useState<{ key: string; value: Access }>();
  const access = game.grant ? 'game' : grant?.key === grantKey ? grant.value : 'smart';
  useEffect(() => setGrant((old) => (old?.key === grantKey ? old : undefined)), [grantKey]);
  const scopeMode = access === 'read' || access === 'edit' || access === 'game' ? 'project' : access;
  function chooseAccess(value: Access) {
    if (value === 'game') return game.pick();
    if (game.grant) game.revoke();
    allow(false);
    setGrant({ key: grantKey, value });
  }
  function chooseMode(next: Mode) {
    if (next === 'Auto' && game.grant && !game.grant.auto) return game.pick('Auto');
    if (next === 'Ask' && next !== mode && access === 'edit') chooseAccess('read');
    setMode(next);
  }
  const [heldBrief, holdBrief] = useState<string>();
  const heldReview = stored.plan.reviews.find((r) => r.id === incoming?.review);
  const privateFocus =
    !isolated && (privateTarget(policy, activeTarget) || privateReview(policy, heldReview, incoming));
  const blocked = privateFocus && scopeMode !== 'project';
  const selection = isolated || privateFocus ? undefined : incoming;
  const local = !isolated && provider === 'local';
  const [started, start] = useState(false);
  const [images, prepare] = useState<Prepared[] | null>(null);
  const [edit, allow] = useState(false);
  const [detached, detach] = useState('');
  const targetKey =
    activeTarget?.kind === 'hud'
      ? [activeTarget.kind, activeTarget.view, activeTarget.screen, activeTarget.layer].join('/')
      : activeTarget?.kind === 'animation'
        ? ['animation', activeTarget.id, activeTarget.clip, activeTarget.from, activeTarget.to].join('/')
        : activeTarget?.kind === 'cards'
          ? [activeTarget.id, ...activeTarget.cards].join('/')
          : activeTarget?.id || '';
  const candidate = privateFocus
    ? undefined
    : (selectionContext(project.plan, activeTarget, project.connection) as Scope | undefined);
  const target = !isolated && candidate && detached !== targetKey ? activeTarget : undefined;
  const scope = target ? candidate : undefined;
  const draftingUI = target?.kind === 'hud' && target.view === 'draft';
  const draftKey = JSON.stringify([
    history.id,
    privateFocus ? (blocked ? 'private' : 'shared-project') : targetKey || selection?.review || 'general',
    target?.kind === 'section' ? target.layer : undefined,
    selection?.mark, selection?.left, selection?.right, detached, isolated,
  ]);
  const privateDraft = !isGuest && !shared && !isolated && !privateFocus;
  const savedDraft = useChatDraft(project.id, history.id, draftKey, stored.plan.humanOnly?.join('/') ?? '', privateDraft, open);
  const draft = staged ?? savedDraft.text;
  const compose = (value: string) =>
    isolated ? stage(value) : savedDraft.change({text:value});
  const jobs = history.jobs;
  const turns = useMemo(() => jobs.map((job) => {
    const proposal = projectPreview(job.proposal);
    const reviewable = job.status === 'waiting' && !!job.planHash &&
      (job.code ? Array.isArray(job.code.changes) && !!job.code.changes.length :
        job.proposal ? !!proposal : !!job.edits || (Number.isFinite(job.x) && !!job.context.editScope));
    return { job, proposal, reviewable };
  }), [jobs]);
  const sessionKey = 'studio:claude-sessions:' + project.id;
  const [retainClaude, retainSession] = useState(() => {
    try {
      return localStorage.getItem(sessionKey) !== 'off';
    } catch {
      return true;
    }
  });
  const persistClaude =
    !game.grant && !shared && provider === 'claude' && retainClaude && !isolated && scopeMode !== 'selection';
  const [resume, showResume] = useState<Job['claudeSession'] | null>();
  const latestClaude = [...jobs]
    .reverse()
    .find((j) => j.agent === 'claude' && j.claudeSession)?.claudeSession;
  const resumeCommand =
    resume && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(resume.id)
      ? 'claude --resume ' + resume.id
      : undefined;
  const running = history.running.get(history.id) ?? jobs.find(ongoing);
  const anyRunning = !!history.running.size || !!running;
  const [quoted, link] = useState<Job>();
  const follow = quoted?.id;
  const capability = restricted ? undefined : providers.connection(project.id, provider);
  const installed = provider === 'local' || providers.catalog?.agents[provider].available;
  const needKey = !isGuest && provider === 'deepseek' && installed === false;
  const [offline, disconnected] = useState(false),
    [retries, reconnect] = useState(0);
  const [posting, post] = useState(false);
  const fileKey = JSON.stringify([
    project.id,
    draftKey,
    savedDraft.cleared,
    isolated,
    selection?.review,
    selection?.left,
    selection?.right,
    detached,
  ]);
  const uploads = useChatFiles(
    fileKey,
    blocked || isolated || posting || savedDraft.pending,
    stored.plan.humanOnly?.join('/') ?? '',
    savedDraft.files, files=>savedDraft.change({files}),
  );
  const photos = uploads.files.filter((file) => file.kind === 'image');
  const panel = useChatPanel({ open, maximized, showChat, guest: isGuest, project:project.id, thread: history.id, host:popup ?? window });
  const { list, following, atBottom, scrollDown } = panel;
  const lastScroll = useRef({ id: '', status: '' });
  const composer = useRef<HTMLDivElement>(null);
  const [lastSent, setLastSent] = useState('');
  const focusComposer = useCallback(() =>
    requestAnimationFrame(() =>
      composer.current?.querySelector<HTMLElement>('textarea, [role="textbox"]')?.focus(),
    ), []);
  const [showRequest, inspect] = useState<Job>();
  const [expanded, expand] = useState(false);
  useEffect(() => {
    if (!open || !resumeTask || history.loading || savedDraft.pending) return;
    clearStep('');
    if (target?.kind !== 'task' || resumeTask !== target.id || isolated || blocked) return;
    if (!draft.trim()) compose(ui('Continue this implementation plan. Work on the next unchecked step and explain how to verify it.'));
    else fail(ui('Your existing draft was kept. Finish it before resuming this task.'));
    expand(true);
    focusComposer();
  }, [open, resumeTask, history.loading, savedDraft.pending]);
  const [designEnabled, setDesign] = useState(false);
  const includeDesign = !isolated && designEnabled;
  const [showContext, previewContext] = useState(false);
  const [placing, place] = useState<{
    scene: string;
    position: 'after' | 'before' | 'branch';
    title: string;
  }>();
  const [previewWorld, previewRooms] = useState<{ plan: Project['plan']; start: string }>();
  const [restoring, confirmRestore] = useState<Job>();
  const last = jobs.at(-1);
  const tied = project.plan.reviews.find((r) => r.id === selection?.review);
  const mark = tied?.notes.find((m) => m.id === selection?.mark);
  const previous =
    !isolated && quoted && (quoted.thread ?? quoted.project) === history.id && reusable(quoted)
      ? quoted
      : undefined;
  useEffect(() => {
    link(undefined);
    holdBrief(undefined);
    setPicks({});
    setDesign(false);
    place(undefined);
    prepare(null);
  }, [stored.plan.humanOnly?.join('/')]);
  const canEdit =
    !shared &&
    mode !== 'Ask' &&
    scopeMode !== 'project' &&
    tied?.active &&
    tied.active === selection?.right &&
    mark?.version === tied.active &&
    mark.status !== 'resolved' &&
    !project.connection?.external &&
    project.proofs?.[tied.active] &&
    !project.proofs[tied.active].mode &&
    project.connection?.connected &&
    !project.connection.error;
  const marks: Mark[] = comparisonNotes(tied, selection);
  // Null means the user excluded this item. A new version is eligible only
  // after an explicit Ask agent or a new choice in this message.
  const [picks, setPicks] = useState<Record<string, Record<string, string | null>>>({});
  const offered: Visual[] =
    open && !isolated && !selection && target?.kind === 'cards' ? canvasImages(project.plan, target) : [];
  const textConnection = local || model?.images === false || capability?.images === false;
  const chosen = textConnection ? [] : offered.filter((v) => picks[draftKey]?.[v.media] === v.blob);
  const setChosen = (refs: Visual[]) =>
    setPicks((old) => ({
      ...old,
      [draftKey]: Object.fromEntries(offered.map((v) => [v.media, refs.includes(v) ? v.blob : null])),
    }));
  const textual =
    textConnection || (!selection?.left && !selection?.right && !chosen.length && !photos.length);
  const count =
    photos.length +
    chosen.length +
    (!textConnection ? Number(!!selection?.left) + Number(!!selection?.right) : 0);
  const setup = !isolated && !blocked && projectCommand(draft, !!uploads.files.length);
  const fileError =
    local && uploads.files.length && setup !== 'skill'
      ? ui('Choose a chat model for attachments.')
      : photos.length && textConnection
        ? ui('This model is text-only. Remove the images or switch models.')
        : count > maxChatImages
          ? ui('Choose up to four images per message.')
          : '';
  const hasMedia = !!uploads.files.length || !!chosen.length;
  const study = !!(draftingUI && selection?.left && !selection?.right && !textual);
  const suggested = study
    ? ui(
        'Study reference A and draft this screen with the available game assets. Keep the game text and explain any differences.',
      )
    : selection?.left || selection?.right
      ? marks.length
        ? ui('Compare the numbered differences one by one and suggest specific changes.')
        : ui('Compare these frames and explain which differences matter most.')
      : '';
  const intent =
    draft.trim() ||
    (local
      ? ''
      : suggested || (hasMedia ? ui('Review the attached material and summarize your findings.') : ''));
  const projectScope =
    !blocked &&
    (!isolated || scopeMode === 'project') &&
    (local ||
      (!edit &&
        (scopeMode === 'project' ||
          (scopeMode === 'smart' &&
            (!candidate || !!scope) &&
            defaultProjectScope(target, selection, intent)))));
  const projectAccess = game.grant ? 'edit' : projectScope && (access === 'read' || access === 'edit') ? access : undefined;
  const withGuidance = open && !blocked && !edit && (projectScope || (!isolated && scopeMode === 'smart'));
  const knowledge = useMemo(() => withGuidance ? guidanceFor(project.plan, intent, target) : undefined,
    [withGuidance, project.plan, intent, targetKey, detached]);
  const [resolveRule, askRule] = useState(false);
  useEffect(() => { askRule(false); }, [fileKey, grantKey, intent, stored.revision, mode, access, open]);
  const conflicts = useMemo(() => knowledge?.rules.length ?
    ruleConflicts(confirmedRules(project.plan), intent, focusName(project.plan, target)) : [],
    [knowledge, project.plan, intent, targetKey, detached]);
  const correction = conflicts.length ? followRules(intent, conflicts) : undefined;
  const readOnly = projectPolicy(mode, projectAccess) === 'read';
  const reviewSource = implement && !game.grant && !isolated && !selection && !privateFocus && !readOnly &&
    target?.kind==='section' && !posting && !running
    ? () => {previewContext(false); implement(target.id, draft);}
    : undefined;
  // A visual question can use the art guide without broadening an ordinary
  // selection into the full project planner (especially for HUD editing).
  const guidance =
    !projectScope && !edit && scopeMode === 'smart' && target && visualRequest(project.plan, intent, target)
      ? artGuide(project.plan)
      : undefined;
  const index = useMemo(
    () =>
      projectScope && open ? projectContext(project.plan, intent, target, tied, projectAccess) : undefined,
    [open, projectScope, projectAccess, project.plan, intent, targetKey, detached, tied],
  );
  useEffect(() => {
    if (isolated) {
      setDesign(false);
      link(undefined);
      allow(false);
      expand(true);
    }
  }, [isolated]);
  const [useMemory, rememberForMessage] = useState(true);
  const memories = useMemo(
    () =>
      open &&
      !isolated &&
      !blocked &&
      !edit &&
      (target || tied || projectScope) &&
      (local || scopeMode !== 'selection')
        ? recall(project.plan, intent, target, tied)
        : [],
    [
      project.plan,
      open,
      blocked,
      isolated,
      edit,
      intent,
      targetKey,
      detached,
      tied,
      projectScope,
      local,
      scopeMode,
    ],
  );
  const assessed = !!index && 'assessment' in index;
  const recallNow = !!(memories.length && useMemory && !assessed);
  const agentName = local ? ui('Local planner') : agentNames[provider];
  useEffect(() => {
    if (open && (provider === 'claude' || provider === 'agy') && !restricted && installed)
      void providers.discover(project.id, provider);
  }, [open, provider, restricted, installed, project.id]);
  function resetAgentDraft() {
    allow(false);
    link(undefined);
    fail('');
  }
  useEffect(resetAgentDraft, [provider]);
  const current = useRef(editor);
  current.current = editor;
  const activeAttach = useRef(selection);
  const seen = useRef(new Set<string>());
  useEffect(() => allow(false), [selection, mode, project.plan]);
  useEffect(() => {
    detach('');
    link(undefined);
    setDesign(false);
    expand(false);
  }, [targetKey]);
  useEffect(() => {
    if (open) start(true);
  }, [open]);
  useEffect(() => {
    setDesign(false);
    activeAttach.current = selection;
  }, [selection]);
  useEffect(() => {
    busy(anyRunning || posting);
  }, [anyRunning, posting, busy]);

  // Ask agent stages a draft on exactly the requested selection. Changing
  // boards or switching to a brief must not carry picture permissions along.
  useEffect(() => {
    if (!open || !canvasRequest || selection || savedDraft.pending) return;
    if (blocked) {
      clearCanvasRequest();
      return;
    }
    if (isolated) {
      holdBrief(staged);
      stage(undefined);
      return;
    }
    const { board, cards } = canvasRequest;
    if (
      !activeTarget ||
      !['board', 'cards'].includes(activeTarget.kind) ||
      !('id' in activeTarget) ||
      activeTarget.id !== board
    )
      return;
    const selected = activeTarget.kind === 'cards' ? activeTarget.cards : [];
    if (cards.length !== selected.length || cards.some((id) => !selected.includes(id))) return;
    if (detached) {
      detach('');
      return;
    }
    if (cards.length === 1 && !draft.trim()) compose(ui('Develop this idea'));
    setChosen(offered.filter((v) => picks[draftKey]?.[v.media] !== null).slice(0, maxCanvasImages));
    link(undefined);
    expand(true);
    clearCanvasRequest();
  }, [open, canvasRequest?.token, targetKey, detached, isolated, selection, savedDraft.pending]);

  // The stream contains only this Studio project's jobs. A dropped connection
  // reconnects to a local log and never repeats the original model request.
  useEffect(() => {
    if (!started) return;
    const abort = new AbortController();
    const onUpdate = async (record: Job) => {
      if (abort.signal.aborted || record.project !== project.id) return;
      history.observe([record]);
      if (team) return; // Shared revisions are received through usePlan, preserving local undo.
      const rev = record.lastRevision;
      if (!rev || !record.saveFrom || seen.current.has(rev)) return;
      seen.current.add(rev);
      const live = current.current;
      if (live.latest.current.revision !== record.saveFrom) return;
      const refreshed = await api<Project>(projectPath(project.id));
      if (abort.signal.aborted || live.latest.current.revision === rev ||
          live.latest.current.revision === refreshed.revision) return;
      if (
        !current.current.dirty &&
        live.latest.current.revision === record.saveFrom
      ) {
        current.current.replace(refreshed);
      } else fail(ui('The game frame changed. Export your draft before reopening the project.'));
    };
    const watch = async () => {
      if (current.current.dirty && current.current.latest.current.plan.disabledTools)
        await current.current.flush();
      if (abort.signal.aborted) return;
      const version = providers.change.current;
      const data = await api<{ jobs: Job[]; connections: Capability[] }>(base);
      if (abort.signal.aborted) return;
      providers.observe(project.id, data.connections ?? [], version);
      history.connect(data.jobs);
      disconnected(false);
      // The guest service publishes a version when a shared turn changes.
      // Reload that thread only, even through a proxy that buffers streams.
      if (isGuest) return;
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
  }, [
    started,
    base,
    retries,
    project.id,
    stored.plan.disabledTools?.join('/'),
    team,
    isGuest && room?.chatVersion,
  ]);

  useEffect(() => {
    const el = list.current;
    if (!open || !el || !last) return;
    const old = lastScroll.current;
    lastScroll.current = { id: last.id, status: last.status };
    if (old.id !== last.id || !following.current) {
      if (old.id !== last.id) scrollDown();
      return;
    }
    const answer = el.lastElementChild?.querySelector<HTMLElement>('.ct-answer');
    if (
      answer &&
      last.reply &&
      old.status === 'thinking' &&
      !ongoing(last) &&
      answer.scrollHeight > el.clientHeight - 60
    ) {
      el.scrollTop += answer.getBoundingClientRect().top - el.getBoundingClientRect().top - 10;
    } else scrollDown();
  }, [last?.id, last?.status, last?.updated, open]);

  useEffect(() => {
    const anchor = history.jump;
    if (!anchor || !open) return;
    const id = anchor.before ?? anchor.id;
    if (!id) return scrollDown();
    const el = list.current?.querySelector<HTMLElement>('[data-turn="' + id + '"]');
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    if (anchor.before) return;
    el.classList.add('ch-hit');
    const t = setTimeout(() => el.classList.remove('ch-hit'), 2300);
    return () => {
      clearTimeout(t);
      el.classList.remove('ch-hit');
    };
  }, [history.jump]);
  const switchingDisabled = posting || uploads.loading || !!providers.connecting || isolated;
  const settings = useRef(new Map<string, { provider: Agent; mode: Mode; selection: Selection; access: Access }>());
  const selectChat = useCallback(async (id?: string, hit?: string) => {
    if (switchingDisabled || history.loading) return;
    if (id === history.id && !hit && !history.newer) {
      history.display(false);
      focusComposer();
      return;
    }
    settings.current.set(history.id, {provider,mode,selection:selectionSettings,access});
    if (id) {
      if (!(await history.load(id, hit))) return;
      const saved = settings.current.get(id);
      if (saved && !providers.localOnly) {
        setMode(saved.mode);
        if (saved.access === 'selection' || saved.access === 'read')
          setGrant({key:JSON.stringify([project.id,id,saved.provider,false]),value:saved.access});
        providers.edit({agent:saved.provider, models:saved.provider==='local' ? providers.prefs.models :
          {...providers.prefs.models,[saved.provider]:saved.selection}});
      }
    } else history.start();
    history.display(false);
    link(undefined);
    setDesign(false);
    allow(false);
    setSelection(undefined);
    prepare(null);
    place(undefined);
    expand(false);
    fail('');
    rememberForMessage(true);
    following.current = true;
    if (!hit) focusComposer();
  }, [switchingDisabled, history, setSelection, focusComposer, provider, mode, selectionSettings, providers, access, project.id]);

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
  function resolveScene() {
    if (!placing) return;
    const scene = project.plan.scenes.find((s) => s.id === placing.scene);
    if (!scene) return;
    void operate(async () => {
      const saved = await flush();
      const prompt =
        'Add a new scene “' + placing.title.trim() + '” ' + placing.position + ' ' + scene.title + '.';
      const target = { kind: 'scene' as const, id: scene.id };
      const selection = selectionContext(project.plan, target, project.connection);
      const reviewed = selectedText(project.plan, null, null, false, null, selection, { prompt, target });
      await api(base + '/tasks', {
        id: uid(),
        thread: history.id,
        workspace: isolated ? 'general' : workspace,
        revision: saved.revision,
        agent: 'local',
        mode: 'Plan',
        consent: true,
        edit: false,
        projectScope: true,
        placement: placing,
        textOnly: true,
        prompt,
        target,
        reviewed: JSON.stringify(reviewed),
        images: [],
      });
      place(undefined);
    });
  }
  function openSkills() {
    guidanceDialog({ insert: (name) => {
      const next = '$' + name + ' ' + draft;
      if (next.length > 5000) return fail(ui('Shorten the draft before inserting a skill.'));
      compose(next);
      expand(true); focusComposer();
    } });
  }
  function send() {
    if (draft.trim() === '/resume') {
      if (shared) return fail(ui('Native transcripts are unavailable in shared chat.'));
      showResume(latestClaude ?? null);
      compose('');
      return;
    }
    if (setup) {
      if (isGuest) return fail(ui('Only the host can manage project skills and rules.'));
      if (posting || uploads.loading || running) return;
      if (setup === 'list') {
        compose('');
        guidanceDialog({ view: draft.trim() === '/rules' ? 'rules' : 'list', insert: (name) => {
          compose('$' + name + ' '); focusComposer();
        } });
        return;
      }
      if (uploads.files.length && (setup !== 'skill' || uploads.files.length !== 1 ||
        !/\.(?:md|markdown|txt)$/iu.test(uploads.files[0].name)))
        return fail(ui('Attach a single Markdown or text file to import a project skill.'));
      const file = uploads.files[0];
      const reading = file && new TextDecoder().decode(Uint8Array.from(atob(file.data), (s) => s.charCodeAt(0)));
      fail('');
      guidanceDialog({ view: setup, prompt: draft, reading, saved: () => {
        savedDraft.change({text:'', files:[]}); setLastSent(uid());
      }, insert: (name) => { compose('$' + name + ' '); focusComposer(); } });
      return;
    }
    if (!canSend) return;
    if (!game.grant && game.canCode && !local && !readOnly && !edit && scopeMode !== 'selection' &&
      gameRequest(intent)) return game.pick(mode, true);
    sendChecked();
  }
  function sendChecked() {
    if (conflicts.length) return askRule(true);
    submit(intent, false);
  }
  function submit(prompt: string, exception: boolean) {
    if (!canSend || !prompt.trim()) return;
    askRule(false);
    void operate(async () => {
      const saved = await flush();
      if (saved.plan !== stored.plan) throw Error(ui('Reopen the saved project before applying changes.'));
      // Connect only the selected provider on first Send. A failed check keeps
      // the draft and attachments and never invokes another model.
      if (provider !== 'local' && !capability) {
        const info = await providers.connect(editor, provider, true);
        if (info?.images === false && !textual)
          throw Error(ui('This provider accepts text only. Review your message before sending.'));
        if (current.current.latest.current.plan !== stored.plan || current.current.dirty)
          throw Error(ui('The project changed. Reopen the latest version.'));
      }
      const payload = {
        id: uid(),
        thread: history.id,
        workspace: isolated ? 'general' : workspace,
        revision: saved.revision,
        agent: provider,
        gameScope: game.grant?.scope,
        ...(persistClaude ? { persistClaude: true } : {}),
        generation: local ? undefined : selectionSettings,
        projectScope,
        projectAccess,
        mode,
        prompt,
        ...(withGuidance && !projectScope ? { guidance: true } : {}),
        ...(exception ? { exception: true } : {}),
        // The explicit send control authorises this one reviewed snapshot.
        consent: true,
        design: includeDesign,
        direction: guidance?.id,
        recall: recallNow,
        target,
        reviewed: JSON.stringify(
          selectedText(
            project.plan,
            tied,
            selection,
            includeDesign,
            previous,
            scope,
            projectScope ? { prompt, target, access: projectAccess } : undefined,
            chosen,
            guidance?.id,
            recallNow ? { prompt, target } : undefined,
            uploads.files,
            withGuidance ? { prompt, target, exception } : undefined,
          ),
        ),
        files: uploads.files.map(({ name, data, kind }) => ({ name, data, kind })),
        edit: mode !== 'Ask' && !local && !!canEdit && edit,
        textOnly: textual,
        reference: selection,
        follow: previous?.id,
        images:
          textual || !selection ? [] : images?.map(({ kind, version, data }) => ({ kind, version, data })),
        canvasImages: chosen.map(({ card, media, blob }) => ({ card, media, blob })),
      };
      try {
        history.sent(await api<Job>(base + '/tasks', payload));
      } catch (e) {
        if (provider !== 'local') providers.forget(provider);
        throw e;
      }
      // A new message gets its own undo stack. A failed send keeps the
      // previous editor, its attachments and the selection intact.
      setLastSent(payload.id);
      following.current = true;
      rememberForMessage(true);
      if (isolated) stage(undefined);
      else {
        savedDraft.change({text:'',files:[]});
        setPicks((old) => {
          const next = { ...old };
          delete next[draftKey];
          return next;
        });
      }
      setDesign(false);
      setSelection();
      link(undefined);
      allow(false);
      prepare(null);
      expand(false);
      focusComposer();
    });
  }
  function commentAction(job: Job) {
    const dest = job.target,
      text = job.reply?.trim();
    if (
      job.status !== 'answered' ||
      !text ||
      text.length > 2000 ||
      !(dest?.kind === 'board' || (dest?.kind === 'cards' && dest.cards.length === 1))
    )
      return null;
    const board = project.plan.boards.find((b) => b.id === dest.id);
    const card = dest.kind === 'cards' ? dest.cards[0] : undefined;
    const item = card ? board?.cards.find((c) => c.id === card) : board;
    if (!item || (item.comments?.length ?? 0) >= maxComments) return null;
    const author = job.agent;
    const saved = item.comments?.some((c) => c.author === author && c.text === text);
    return (
      <button
        type="button"
        className="ic"
        disabled={saved || posting || !!running}
        aria-label={ui(saved ? 'Saved as comment' : 'Save reply as comment')}
        title={ui(saved ? 'Saved as comment' : 'Save reply as comment')}
        onClick={() =>
          editor.change(
            changeNode(editor.latest.current.plan, dest.id, card, (n) => ({
              ...n,
              comments: [
                ...(n.comments ?? []),
                { id: uid(), author, text, created: Date.now(), resolved: false },
              ],
            })),
          )
        }
      >
        <MessageSquarePlus />
      </button>
    );
  }
  function rehearse(job: Job) {
    const tab = playerWindow();
    if (!tab) {
      fail(ui('Allow pop-ups to open the story preview.'));
      return;
    }
    void operate(async () => {
      try {
        const data = await api<{ url: string }>(base + '/' + job.id + '/preview', {
          revision: job.revision,
          planHash: job.planHash,
        });
        tab.location.replace(verifiedPlayer(data.url).href);
      } catch (e) {
        tab.close();
        throw e;
      }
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
      if (revise && reusable(job)) {
        chooseMode('Plan');
        const conflicts = job.proposal?.conflicts;
        const rules = Array.isArray(conflicts) ? conflicts.flatMap((c) =>
          typeof c?.key === 'string' && typeof c.expected === 'string' ? [c.key + ' · ' + c.expected] : []) : [];
        const request = [job.prompt, ui('Follow the confirmed project rules.'), ...new Set(rules)].join('\n');
        compose(rules.length && request.length <= 5000 ? request : job.prompt);
        setSelection(job.reference);
        link(job);
      }
      confirmRestore(undefined);
    });
  }

  const hasImages =
    !!images?.length &&
    activeAttach.current === selection &&
    images.every((i) => selection?.[i.kind] === i.version);
  const canSend =
    !savedDraft.pending &&
    !blocked &&
    !(providers.localOnly && isolated) &&
    (provider === 'local' ||
      (!restricted &&
        installed === true &&
        !!model &&
        !providers.connecting &&
        !providers.fetching.includes(provider))) &&
    !uploads.loading &&
    !fileError &&
    !uploads.error &&
    !posting &&
    !history.loading &&
    !history.newer &&
    !running &&
    !game.pending &&
    !(mode === 'Auto' && game.grant && !game.grant.auto) &&
    !offline &&
    !!intent &&
    (!selection || (!!tied && (!selection.mark || !!mark))) &&
    (textual || (!selection && !!(chosen.length || photos.length)) || hasImages);
  const waiting =
    last && turns.at(-1)?.reviewable &&
    !selection &&
    !draft && !uploads.files.length &&
    !follow &&
    (!last.target || JSON.stringify(last.target) === JSON.stringify(target));
  const drafting = !waiting || expanded || !!running;
  const sizeLabel = ui(maximized ? 'Restore chat to side' : 'Maximize chat');
  const keys=useShortcuts();
  const conversation = (
    <aside
      className={'sf-chat ct-chat' + (uploads.dragging ? ' ct-drag' : '')}
      aria-label={ui('Studio chat')}
      hidden={!open}
      {...uploads.handlers}
    >
      {uploads.dragging && (
        <div className="ct-drop-zone">
          <Plus />
          {ui('Drop files to attach')}
        </div>
      )}
      <div className="chat-head">
        <div className="sf-line ch-bar">
          {panel.canToggleSidebar && (
            <button
              className="ic"
              type="button"
              title={ui(panel.sidebar ? 'Hide chat sidebar' : 'Show chat sidebar')}
              aria-label={ui(panel.sidebar ? 'Hide chat sidebar' : 'Show chat sidebar')}
              aria-expanded={panel.sidebar}
              onClick={panel.toggleSidebar}
            >
              {panel.sidebar ? <PanelLeftClose /> : <PanelLeftOpen />}
            </button>
          )}
          {isGuest ? (
            <strong className="ch-title">{ui('Shared chat')}</strong>
          ) : (
            <>
              <button
                type="button"
                className="ch-title"
                aria-label={ui('Chat history')}
                title={[stored.plan.name, history.title, ui('Chat history')].filter(Boolean).join(' · ')}
                aria-haspopup="dialog"
                onClick={() => history.display(true)}
              >
                {!maximized && <History />}
                <span>{history.title || ui(maximized ? 'New chat' : 'Chat history')}</span>
                <ChevronDown />
              </button>
              {!panel.sidebar && (
                <button
                  type="button"
                  className="ic push"
                  aria-label={ui('New chat')}
                  title={ui('New chat')}
                  disabled={switchingDisabled || history.loading}
                  onClick={() => selectChat()}
                >
                  <SquarePen />
                </button>
              )}
            </>
          )}
          {(panel.sidebar || isGuest) && <span className="push" />}
          {!isGuest && team && (
            <button
              type="button"
              className="ic"
              disabled={switchingDisabled || history.loading || !!shared}
              title={ui('Shared chat')}
              aria-label={ui('Shared chat')}
              onClick={() => void selectChat(team)}
            >
              <MessageSquarePlus />
            </button>
          )}
          {!providers.localOnly && <button
            type="button"
            className="ic"
            aria-label={ui('Providers')}
            title={ui('Providers')}
            onClick={() => {window.focus(); providers.show(true)}}
          >
            <Settings2 />
          </button>}
          {!shared && !game.grant && (provider === 'claude' || latestClaude) && (
            <button
              type="button"
              className="ic"
              title={ui('Resume in Claude Code')}
              aria-label={ui('Resume in Claude Code')}
              onClick={() => showResume(latestClaude ?? null)}
            >
              <Terminal />
            </button>
          )}
          {!isGuest && !popup && maximized && (
            <button type="button" className="ic" onClick={detachChat}
              title={ui('Open Chat in a separate window')} aria-label={ui('Open Chat in a separate window')}>
              <ExternalLink />
            </button>
          )}
          <button
            type="button"
            className="ic ct-size"
            data-chat-size=""
            title={[sizeLabel,keyboardTitle(keys.maximize)].filter(Boolean).join(' · ')}
            aria-label={sizeLabel}
            aria-keyshortcuts={ariaKeys(keys.maximize)}
            onClick={panel.toggle}
          >
            {maximized ? <Minimize2 /> : <Maximize2 />}
            {maximized && <span>{ui('Dock')}</span>}
          </button>
          {!popup && <button
            type="button"
            className="ic"
            aria-label={ui('Close chat')}
            title={ui('Close chat')}
            onClick={close}
          >
            <X />
          </button>}
        </div>
        {popupBlocked && <div className="sf-line co-chat-note" role="alert">
          {ui('Allow pop-ups for Studio to open Chat in another window.')}
          <button className="ic push" aria-label={ui('Dismiss')} onClick={dismissBlocked}><X/></button>
        </div>}
        {shared && (
          <small className="co-chat-note">
            {ui('The host and editors can read this chat and its attachments.')}
          </small>
        )}
        <div className="sf-line ct-heading">
          {scope ? (
            <div className="chat-scope sf-line" data-chat-scope={scope.kind}>
              <button type="button" title={ui('Review message')} onClick={() => previewContext(true)}>
                <ScopeName scope={scope} />
              </button>
              <button
                className="ic"
                aria-label={ui('Remove selection')}
                title={ui('Remove selection')}
                onClick={() => detach(targetKey)}
              >
                <X />
              </button>
            </div>
          ) : tied ? (
            <button
              type="button"
              className="chat-scope"
              data-chat-scope="review"
              onClick={() => previewContext(true)}
            >
              <span className="chat-location">
                <small>{ui('Compare')}</small>
                <b>{tied.name}</b>
              </span>
            </button>
          ) : null}
          {privateFocus && !blocked && <small>{ui('Human-only items excluded')}</small>}
          {!isolated && candidate && !scope && (
            <button className="chat-link" onClick={() => detach('')}>
              {ui('Use current selection')}
            </button>
          )}
          {!isGuest && !isolated && !blocked && (
            <button type="button" className={'ic ct-library' + (knowledge ? ' active' : '')}
              title={ui('Skills & rules') + ' · /skills'} aria-label={ui('Skills & rules')} onClick={openSkills}>
              <Library />
            </button>
          )}
          <ProjectAccess
            access={access}
            mode={mode}
            local={local}
            canCode={game.canCode}
            disabled={posting || !!running || history.loading}
            choose={chooseAccess}
          />
        </div>
        {game.badge(posting || !!running || history.loading)}
        {blocked && (
          <div className="chat-scope sf-line" role="status" data-chat-scope="private">
            <b>{ui('Human only')}</b>
            <span>{ui('Select a shared item to chat.')}</span>
          </div>
        )}
        {!local && selection && textConnection && (
          <small>{ui('This text-only connection receives mark numbers and relative positions.')}</small>
        )}
      </div>
      <div
        className="chat-log"
        ref={list}
        role="log"
        aria-label={ui('Conversation')}
        onScroll={panel.trackPosition}
      >
        {history.earlier && jobs.length > 0 && (
          <button
            type="button"
            className="chat-link ch-pager"
            disabled={history.loading}
            onClick={() => history.load(history.id, undefined, jobs[0].id)}
          >
            {ui('Load earlier messages')}
          </button>
        )}
        {!jobs.length && !history.loading && (
          <div className="chat-welcome">
            <h3>
              {local
                ? ui('What should change in the project?')
                : draftingUI
                  ? ui('What should change on this screen?')
                  : selection
                    ? ui('What would you change in this scene?')
                    : ui('What would you like to discuss?')}
            </h3>
            <p>
              {target?.kind === 'cards' || target?.kind === 'board'
                ? local
                  ? ui('Try “Comment: Check the entrance” or “Mark this as in progress”.')
                  : ui('Ask about the layout, propose connected ideas or leave a comment on this selection.')
                : local
                  ? ui('Add a scene, a named asset, a task or a design section. This planner runs locally.')
                  : draftingUI && !selection
                    ? ui(
                        'Describe a change to the selected layer, or add a new label. Plan shows a preview first.',
                      )
                    : selection
                      ? ui(
                          'Try “#1 too dark, #2 move right” or send just the numbered frames for comparison.',
                        )
                      : target?.kind === 'section'
                        ? ui('Ask about this section or attach a reference.')
                        : ui('Attach files with +, drop or paste.')}
            </p>
            {reviewSource && <button type="button" className="chat-link" onClick={reviewSource}>
              {ui('Implement in game')}
            </button>}
            {local && (
              <div className="sf-line wrap">
                <button type="button" className="chat-link" onClick={() => compose(ui('Check project'))}>
                  {ui('Check project')}
                </button>
                {target && (
                  <button
                    type="button"
                    className="chat-link"
                    onClick={() => compose(ui('What depends on this?'))}
                  >
                    {ui('What depends on this?')}
                  </button>
                )}
                {workspace === 'ui-hud' && target?.kind==='section' && (
                  <button type="button" className="chat-link" onClick={()=>compose(ui('Add button "Continue"'))}>
                    {ui('Add button "Continue"')}
                  </button>
                )}
              </div>
            )}
            {!local &&
              !isolated &&
              !selection &&
              !draftingUI &&
              (restricted || installed === false || problem) && (
                <button type="button" className="chat-link" onClick={() => setProvider('local')}>
                  {ui('Try the offline planner')}
                </button>
              )}
            {local && target?.kind === 'cards' && target.cards.length === 1 ? (
              <button type="button" className="chat-link" onClick={() => compose(ui('Develop this idea'))}>
                {ui('Develop this idea')}
              </button>
            ) : (
              local &&
              project.connection?.external &&
              target?.kind !== 'board' && (
                <button
                  type="button"
                  className="chat-link"
                  onClick={() => compose(ui('Add a new scene after the player walks into the temple.'))}
                >
                  {ui('Try the temple example')}
                </button>
              )
            )}
          </div>
        )}
        {turns.map(({ job, proposal, reviewable }) => (
          <section key={job.id} className="chat-turn" data-turn={job.id} data-status={job.status}>
            <div className="ct-question">
              {job.context.files && <ChatFiles items={job.context.files} project={project.id} job={job.id} />}
              <div className="chat-user">
                {job.context.selection ? (
                  <ScopeName scope={job.context.selection} />
                ) : job.context.review ? (
                  <b className="ct-review-name">{job.context.review.title}</b>
                ) : null}
                <ChatMarkdown text={job.prompt} />
                {Array.isArray(job.context.guidance?.rules) && job.context.guidance.rules.some((r) => r?.exception) &&
                  <small>{ui('One-time exception')}</small>}
                <button
                  type="button"
                  className="ic ct-inspect"
                  aria-label={ui('View sent content')}
                  title={ui('View sent content')}
                  onClick={() => inspect(job)}
                >
                  <InfoIcon />
                </button>
              </div>
            </div>
            <div className="ct-answer">
              <div className="ct-byline">
                <ProviderIcon id={job.agent} />
                <b>{job.agent === 'local' ? ui('Local planner') : agentNames[job.agent]}</b>
                {job.generation && (
                  <small className="pc-record" title={job.reportedModel ?? job.generation.model}>
                    {generationName(job.generation, providers.rows(job.agent), ui, job.reportedModel)}
                  </small>
                )}
                {job.status !== 'answered' && !ongoing(job) && (
                  <small className="ct-status">
                    {job.status === 'waiting' && !reviewable
                      ? ui('Needs review')
                      : states[job.status] ? ui(states[job.status]) : job.status}
                  </small>
                )}
              </div>
              <ChatActivity job={job} running={ongoing(job)} />
              {job.reply && <ChatMarkdown text={job.reply} />}
            </div>
            {!job.code && job.status === 'answered' &&
              reusable(job) &&
              job.context.project &&
              project.plan.scenes.length > 0 &&
              /temple|scene|branch|神殿|場景|分支/i.test(job.prompt) && (
                <button
                  className="chat-link"
                  onClick={() =>
                    place({
                      scene: job.target?.kind === 'scene' ? job.target.id : project.plan.scenes.at(-1)!.id,
                      position: 'after',
                      title: '',
                    })
                  }
                >
                  {ui('Choose scene connection')}
                </button>
              )}
            {job.error && <p className="problem">{serviceText(job.error, language)}</p>}
            {((job.proposal && !proposal) || (job.status === 'waiting' && !reviewable)) && !job.error && (
              <p className="problem">
                {ui('This preview is incomplete. Request a new plan to review the changes.')}
              </p>
            )}
            {(job.status === 'blocked' || (job.code && job.status === 'declined')) &&
              job.context.project && !isolated && reusable(job) && (
              <button
                type="button"
                className="chat-link"
                disabled={!!draft || blocked || posting || !!running || history.loading}
                title={ui('Copy the original text into an empty draft without sending it.')}
                onClick={() => {
                  compose(job.prompt);
                  expand(true);
                  focusComposer();
                }}
              >
                {ui('Reuse prompt')}
              </button>
            )}
            {job.checks?.length ? (
              <details>
                <summary>
                  {ui('Suggested checks ·')} {job.checks.length}
                </summary>
                {job.checks.map((c, i) => (
                  <ChatMarkdown key={i} text={c} />
                ))}
              </details>
            ) : null}
            {proposal && (
              <ProjectPreview proposal={proposal} updated={job.status === 'updated'} jump={jump} />
            )}
            {reviewable && proposal?.playable && proposal.world && (
              <button
                className="sf-btn"
                disabled={!!running || posting || editor.dirty || project.revision !== job.revision}
                onClick={() =>
                  void operate(async () => {
                    const result = await api<{ plan: Project['plan'] }>(base + '/' + job.id + '/preview', {
                      revision: job.revision,
                      planHash: job.planHash,
                      world: true,
                    });
                    previewRooms({ plan: result.plan, start: proposal.world! });
                  })
                }
              >
                {ui('Try proposed rooms')}
              </button>
            )}
            {reviewable &&
              proposal?.playable &&
              !proposal.changes.every((c) => c.kind === 'feature') && (
                <button
                  className="sf-btn"
                  disabled={!!running || posting || editor.dirty || project.revision !== job.revision}
                  onClick={() => rehearse(job)}
                >
                  {ui('Rehearse before approval')}
                </button>
              )}
            <PlanPreview project={project} job={job} />
            {job.edits && <DraftPreview project={project} job={job} openScreen={openScreen} />}
            {game.result(job, posting || !!running || offline, () => command(job,'decline'))}
            {reviewable && !job.code && (
              <div className="sf-line wrap">
                <button
                  className="sf-btn primary"
                  disabled={
                    posting ||
                    !!running ||
                    offline ||
                    ((!!job.edits || !!job.proposal) && (editor.dirty || job.revision !== project.revision))
                  }
                  onClick={() => command(job, 'approve')}
                >
                  {ui(proposal?.conflicts?.length ? 'Approve one-time exception' : 'Approve plan')}
                </button>
                <button
                  className="sf-btn"
                  disabled={posting || !!running || !reusable(job)}
                  onClick={() => command(job, 'decline', true)}
                >
                  {ui(proposal?.conflicts?.length ? 'Revise to follow rules' : 'Revise plan')}
                </button>
                <button
                  className="sf-btn"
                  disabled={posting || !!running}
                  onClick={() => command(job, 'decline')}
                >
                  {ui('Cancel plan')}
                </button>
              </div>
            )}
            {(job.status === 'applied' || job.status === 'drafted' || job.status === 'updated') && (
              <button
                className="sf-btn"
                disabled={posting || !!running || offline}
                onClick={() => confirmRestore(job)}
              >
                <RotateCcw />
                {ui('Undo this change')}
              </button>
            )}
            {job.reference && (
              <button className="chat-link" onClick={() => go(job.reference!.review)}>
                {ui('Open linked review')} <ArrowRight />
              </button>
            )}
            {!ongoing(job) && (
              <div className="ct-actions" role="group" aria-label={ui('Reply actions')}>
                {job.claudeSession && (
                  <button
                    type="button"
                    className="ic"
                    aria-label={ui('Resume this Claude session')}
                    title={ui('Resume this Claude session')}
                    onClick={() => showResume(job.claudeSession)}
                  >
                    <Terminal />
                  </button>
                )}
                {job.reply && <CopyText text={job.reply} label={ui('Copy reply')} />}
                {!isGuest && !isolated && job.reply && reusable(job) && (
                  <button type="button" className="ic" title={ui('Save reply as project skill')}
                    aria-label={ui('Save reply as project skill')}
                    onClick={() => guidanceDialog({ view: 'skill', reading: job.reply })}><Library /></button>
                )}
                {reusable(job) && (
                  <button
                    type="button"
                    className="ic"
                    title={ui('Create task')}
                    aria-label={ui('Create task')}
                    onClick={() =>
                      task(
                        {
                          title:
                            job.context.selection?.title ||
                            job.context.review?.title ||
                            job.prompt.slice(0, 100),
                          note: [job.prompt, job.reply].filter(Boolean).join('\n\n'),
                          checks: job.checks,
                          target: job.reference
                            ? {
                                kind: 'review',
                                id: job.reference.review,
                                left: job.reference.left,
                                right: job.reference.right,
                                mark: job.reference.mark,
                              }
                            : undefined,
                        },
                        job.target,
                      )
                    }
                  >
                    <ListPlus />
                  </button>
                )}
                {reusable(job) && commentAction(job)}
                {job.reply && job.status === 'answered' && reusable(job) && (
                  <button
                    type="button"
                    className="ic"
                    title={ui('Save as decision')}
                    aria-label={ui('Save as decision')}
                    onClick={() =>
                      remember(
                        job.prompt.slice(0, 150),
                        job.reply!.slice(0, 1600),
                        job.target,
                        job.reference?.review,
                      )
                    }
                  >
                    <BookmarkPlus />
                  </button>
                )}
                {job.reply && !ongoing(job) && reusable(job) && (
                  <button
                    type="button"
                    className="ic"
                    title={ui('Use reply as brief')}
                    aria-label={ui('Use reply as brief')}
                    onClick={() => brief(job.reply, job.checks)}
                  >
                    <FileOutput />
                  </button>
                )}
                {!isolated && job.reply && !ongoing(job) && reusable(job) && (
                  <button
                    className="ic"
                    title={ui(follow === job.id ? 'Remove quote' : 'Quote this exchange')}
                    aria-label={ui(follow === job.id ? 'Remove quote' : 'Quote this exchange')}
                    aria-pressed={follow === job.id}
                    onClick={() => link(follow === job.id ? undefined : job)}
                  >
                    <Quote />
                  </button>
                )}
              </div>
            )}
          </section>
        ))}
      </div>
      {!isGuest && history.running.size > 0 && (
        <RunningChats jobs={history.running} current={history.id} select={selectChat}
          stop={(job) => command(job, 'cancel')} disabled={switchingDisabled || history.loading}
          offline={offline} />
      )}
      {history.newer && (
        <button
          type="button"
          className="chat-link ch-pager"
          disabled={history.loading}
          onClick={() => history.load(history.id)}
        >
          {ui('Return to latest messages')}
        </button>
      )}
      {!history.show && history.error && (
        <p role="alert" className="chat-offline problem">
          {history.error}
        </p>
      )}
      {!atBottom && !history.newer && !!jobs.length && (
        <div className="ct-jump">
          <button
            type="button"
            onClick={scrollDown}
            title={ui('Jump to latest')}
            aria-label={ui('Jump to latest')}
          >
            <ArrowDown />
          </button>
        </div>
      )}
      {offline && (
        <div className="chat-offline">
          {ui('Disconnected. Nothing was resubmitted.')}
          <button className="chat-link" onClick={() => reconnect(retries + 1)}>
            {ui('Check history')}
          </button>
        </div>
      )}
      {problem && (
        <p className="chat-offline problem" role="alert">
          {problem}
        </p>
      )}
      <div className="chat-compose">
        {drafting && game.pending && <small role="status">{ui('Apply or cancel the pending game changes first.')}</small>}
        {!drafting ? (
          <button className="sf-btn" onClick={() => { expand(true); focusComposer(); }}>
            {ui('New message')}
          </button>
        ) : (
          <>
            <div
              className="chat-input"
              onClick={(e) => {
                if ((e.target as HTMLElement).matches('.chat-input, .ct-draft, .ct-draft .ct-rich, .chat-bottom'))
                  focusComposer();
              }}
            >
              {savedDraft.note}
              {uploads.loading && <small role="status">{ui('Preparing attachments…')}</small>}
              {setup ? (
                <small className="ct-knowledge" role="status">{ui('Local preview · No model request')}</small>
              ) : knowledge && intent && (
                <button type="button" className="ct-knowledge" onClick={() => previewContext(true)} title={ui('Review message')}>
                  <Library />
                  <span>{[...knowledge.skills.map((s) => '$' + s.name),
                    ...knowledge.rules.map((r) => r.key + ' · ' + r.value)].join('  ·  ')}</span>
                </button>
              )}
              {uploads.files.length > 0 && (
                <ChatFiles
                  items={uploads.files}
                  remove={posting || uploads.loading ? undefined : uploads.remove}
                />
              )}
              {uploads.error && (
                <div role="alert" className="problem sf-line">
                  {uploads.error}
                  <button className="ic push" aria-label={ui('Dismiss')} onClick={uploads.dismiss}>
                    <X />
                  </button>
                </div>
              )}
              {!!fileError && (
                <small className="problem" role="alert">
                  {fileError}
                </small>
              )}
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
              {!!offered.length &&
                (textConnection ? (
                  <small className="ca-text-only">{ui('Text only · Images stay on the card')}</small>
                ) : (
                  <div className="ca-chips" role="group" aria-label={ui('Card references')}>
                    <button
                      type="button"
                      className="chat-link"
                      onClick={() => previewContext(true)}
                      title={ui('Review message')}
                    >
                      {ui('References')} · {chosen.length}/{maxCanvasImages}
                    </button>
                    {offered.map((pic) => {
                      const checked = chosen.includes(pic);
                      const label =
                        ui(checked ? 'Remove from message' : 'Attach to message') + ' · ' + pic.title;
                      return (
                        <button
                          type="button"
                          key={visualKey(pic)}
                          title={label}
                          aria-label={label}
                          aria-pressed={checked}
                          disabled={!checked && chosen.length >= maxCanvasImages}
                          onClick={() =>
                            setChosen(checked ? chosen.filter((v) => v !== pic) : [...chosen, pic])
                          }
                        >
                          <Picture id={project.id} blob={pic.blob} alt={pic.title} />
                          <span>{checked ? '✓' : '+'}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              {previous && (
                <div className="sf-line sf-quoted">
                  <span className="truncate">
                    {ui('Quoting ·')} {chatLabel(previous.prompt)}
                  </span>
                  <button
                    type="button"
                    className="ic push"
                    aria-label={ui('Remove quoted exchange')}
                    onClick={() => link(undefined)}
                  >
                    <X />
                  </button>
                </div>
              )}
              {includeDesign && (
                <button className="chat-link" onClick={() => setDesign(false)}>
                  {ui('Design summary ×')}
                </button>
              )}
              {canEdit && edit && (
                <button type="button" className="chat-link" onClick={() => allow(false)}>
                  {ui('Allow crate edit ×')}
                </button>
              )}
              {isolated && (
                <button type="button" className="chat-link" onClick={() => {
                  if (providers.localOnly) holdBrief(staged);
                  stage(undefined);
                }}>
                  {ui(projectAccess ? 'Brief + project ×' : 'Brief only ×')}
                </button>
              )}
              {isolated && providers.localOnly && <small>{ui('Close the brief to use Local planner. Your text will be kept here.')}</small>}
              {!isolated && heldBrief !== undefined && (
                <button
                  type="button"
                  className="chat-link"
                  onClick={() => {
                    stage(heldBrief);
                    holdBrief(undefined);
                  }}
                >
                  {ui('Resume brief')}
                </button>
              )}
              {savedDraft.pending && <span className="ct-loading" role="status">{ui('Restoring draft…')}</span>}
              {open && !savedDraft.pending && (
                <ChatComposer
                  key={JSON.stringify([draftKey, savedDraft.cleared])}
                  lastSent={lastSent}
                  ref={composer}
                  disabled={blocked || posting}
                  brief={isolated}
                  send={send}
                  placeholder={
                    local
                      ? ui('Describe a project change…')
                      : study
                        ? suggested
                        : draftingUI && !selection
                          ? ui('Describe your UI change…')
                          : selection
                            ? ui('Add a note or compare the numbered marks…')
                            : ui('Type a message…')
                  }
                  value={draft}
                  change={compose}
                />
              )}
              {provider !== 'local' &&
                !setup &&
                providers.catalog &&
                (restricted || !installed || !model) &&
                !providers.fetching.includes(provider) && (
                  <button type="button" className="ct-setup" onClick={() => providers.show(true)}>
                    <Settings2 />
                    {restricted
                      ? ui('Disabled in project')
                      : needKey
                        ? ui('Set API key')
                        : !installed
                          ? ui('Setup required')
                          : ui('Choose an available model to continue.')}
                  </button>
                )}
              {providers.connecting && (
                <small role="status" className="ct-pending">
                  {ui('Checking provider…')} {agentNames[providers.connecting]}
                </small>
              )}
              <div className="sf-line chat-bottom">
                {uploads.button}
                <ModePicker
                  askEdit={mode === 'Ask' && projectAccess === 'edit'}
                  mode={mode}
                  select={chooseMode}
                  disabled={posting || !!running}
                />
                <button
                  type="button"
                  className="ic ct-review"
                  aria-label={ui('Review message')}
                  title={
                    ui('Review message') +
                    ' · ' +
                    (projectScope ? ui('Project context') : ui('Selection only'))
                  }
                  onClick={() => previewContext(true)}
                >
                  <Ellipsis />
                </button>
                {providers.localOnly ? (
                  <small className="co-local" title={ui('The host allows Local planner only.')}>
                    {ui('Local planner only')}
                  </small>
                ) : <ChatModel
                  id={provider}
                  plan={stored.plan}
                  project={project.id}
                  isolated={isolated}
                  disabled={!!running || posting || !!providers.connecting}
                  onSwitch={resetAgentDraft}
                />}
                {running ? (
                  <button
                    type="button"
                    className="ct-send ct-stop"
                    title={ui('Stop')}
                    aria-label={ui('Stop')}
                    disabled={posting || offline}
                    onClick={() => command(running, 'cancel')}
                  >
                    <CircleStop />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ct-send"
                    aria-label={ui(readOnly ? 'Send question' : mode === 'Auto' ? 'Run Auto' : 'Send plan')}
                    title={setup ? ui('Local preview · No model request') : ui('Send') + ' · ' + agentName + ' (Enter)'}
                    disabled={setup ? !!running || posting || uploads.loading || !!uploads.error : !canSend && draft.trim() !== '/resume'}
                    onClick={send}
                  >
                    <ArrowUp />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {open && !isGuest && (
          <ChatUsage
            key={project.id + ':' + providers.keyRevision}
            agent={provider}
            project={project.id}
            plan={stored.plan}
            isolated={isolated}
            active={[...history.running.values()].some((r) => r.agent === provider && r.status === 'thinking') ? provider : undefined}
            disabled={!!running || posting || !!providers.connecting}
            onSwitch={resetAgentDraft}
          />
        )}
      </div>
      {game.modal(next => {
        setGrant(undefined);
        allow(false);
        fail('');
        setMode(next);
        expand(true);
        focusComposer();
      },sendChecked)}
      {resolveRule && conflicts.length > 0 && (
        <Dialog title={ui('Check project rule')} close={() => askRule(false)}>
          <div className="sf-stack">
            {conflicts.map((c) => <div key={c.rule.id + c.start} className="ct-rule-item">
              <b>{c.rule.key}</b>
              <span>{ui('Confirmed value')} <strong>{c.rule.value}</strong></span>
              <span>{ui('Requested')} <strong>{c.requested}</strong></span>
            </div>)}
            <small>{ui('An exception applies to this change only. The saved rule stays the same.')}</small>
            {correction && <p className="ct-correction">{correction}</p>}
            <div className="sf-line wrap">
              <button className="sf-btn" onClick={() => askRule(false)}>{ui('Cancel')}</button>
              <button className="sf-btn push" disabled={!canSend} onClick={() => submit(intent, true)}>{ui('Send as exception')}</button>
              <button className="sf-btn primary" disabled={!canSend || !correction || correction.length > 5000}
                onClick={() => correction && submit(correction, false)}>{ui('Follow rule and send')}</button>
            </div>
          </div>
        </Dialog>
      )}
      {resume !== undefined && (
        <Dialog title={ui('Resume in Claude Code')} close={() => showResume(undefined)}>
          <div className="sf-stack">
            {resumeCommand ? (
              <>
                <strong>{resume?.name}</strong>
                <p>
                  {ui(
                    'Open Claude Code in this project folder and use /resume, or run this command there. Close the other session before continuing.',
                  )}
                </p>
                <ProjectLocation id={project.id} />
                <div className="sf-line">
                  <code>{resumeCommand}</code>
                  <CopyText text={resumeCommand} label={ui('Copy resume command')} />
                </div>
                <small>
                  {ui(
                    'Claude Code keeps a separate local transcript. Terminal work does not automatically appear in Studio chat history.',
                  )}
                </small>
              </>
            ) : (
              <p>
                {ui(
                  'No native Claude session is available for this chat. Only new saved Claude Code turns can be resumed.',
                )}
              </p>
            )}
            <button type="button" className="sf-btn push" onClick={() => showResume(undefined)}>
              {ui('Done')}
            </button>
          </div>
        </Dialog>
      )}
      {showContext && (
        <Dialog title={ui('This message')} close={() => previewContext(false)} wide={!textual}>
          <div className="sf-stack">
            <div className="cp-scope sf-line wrap">
              {!isolated && !local && !edit && !game.grant && (
                <label className="sf-line">
                  {ui('Context scope')}
                  <select
                    aria-label={ui('Context scope')}
                    value={scopeMode}
                    onChange={(e) =>
                      chooseAccess(
                        e.target.value === 'project'
                          ? mode === 'Ask'
                            ? 'read'
                            : 'edit'
                          : (e.target.value as Access),
                      )
                    }
                  >
                    <option value="smart">{ui('Smart')}</option>
                    <option value="project">{ui('Project')}</option>
                    <option value="selection">{ui('Selection only')}</option>
                  </select>
                </label>
              )}
              {reviewSource &&
                <button type="button" className="sf-btn" onClick={reviewSource}>
                  {ui('Implement in game')}
                </button>}
              {!isolated && (
                <button
                  type="button"
                  className="sf-btn push"
                  onClick={() => {
                    previewContext(false);
                    brief();
                  }}
                >
                  <FileOutput />
                  {ui('Export brief')}
                </button>
              )}
            </div>
            {game.grant && <div className="vl-box">
              <b>{ui('Game files')}</b>
              {game.grant.files.map(path=><p key={path}><code>{path}</code></p>)}
            </div>}
            {!game.grant && !shared && provider === 'claude' && !isolated && scopeMode !== 'selection' && (
              <div>
                <label className="sf-line">
                  <input
                    type="checkbox"
                    checked={retainClaude}
                    onChange={(e) => {
                      retainSession(e.target.checked);
                      try {
                        localStorage.setItem(sessionKey, e.target.checked ? 'on' : 'off');
                      } catch {}
                    }}
                  />
                  {ui('Keep this chat in Claude Code')}
                </label>
                <small>
                  {ui(
                    'Future Claude turns in this chat use its native history. Selection only and isolated briefs stay separate.',
                  )}
                </small>
              </div>
            )}
            <div className="ct-message-info">
              <b>{mode}</b>
              <span>
                {projectScope
                  ? ui('Project context')
                  : guidance
                    ? ui('Selection + art')
                    : ui('Selection only')}
              </span>
              {readOnly
                ? ui('Read only. Discuss without making changes.')
                : mode !== 'Auto'
                  ? ui('Approval required')
                  : ui('Apply after checks')}
            </div>
            <ChatFiles items={uploads.files} />
            {!local && (
              <div className="sf-line">
                <b>{agentName}</b>
                <small>{generationName(selectionSettings, providers.rows(provider), ui)}</small>
              </div>
            )}
            {policy.hidden.size > 0 && !isolated && <small>{ui('Human-only items excluded')}</small>}
            {knowledge && (
              <div className="vl-box">
                <b>{ui('Skills & rules')}</b>
                {knowledge.rules.map((r) => <p key={r.id}>{r.key} · {r.value}</p>)}
                {knowledge.skills.map((s) => <details key={s.id} className="chat-context">
                  <summary>{'$' + s.name} · {ui(s.explicit ? 'By name' : 'Automatic')}</summary>
                  <p>{s.description}</p><pre>{s.body}</pre>
                  {s.truncated && <small>{ui('Excerpt only')}</small>}
                </details>)}
                {!!knowledge.omitted && <small>{ui('Additional matches omitted')} · {knowledge.omitted}</small>}
              </div>
            )}
            {scope && (
              <details className="chat-context">
                <summary>
                  <ScopeName scope={scope} />
                </summary>
                <pre>{JSON.stringify(scope, null, 2)}</pre>
              </details>
            )}
            {memories.length > 0 && !assessed && (
              <div className="vl-box">
                <label className="sf-line">
                  <input
                    type="checkbox"
                    checked={useMemory}
                    onChange={(e) => rememberForMessage(e.target.checked)}
                  />
                  {ui('Use project memory')}
                </label>
                {useMemory &&
                  memories.map((m) => (
                    <div key={m.id}>
                      <b>{m.title}</b>{' '}
                      <small>
                        v{m.revision}
                        {m.source ? ' · ' + m.source : ''}
                      </small>
                      <p>{m.note}</p>
                      {m.terms && (
                        <small>
                          {m.policy} · {m.terms}
                        </small>
                      )}
                    </div>
                  ))}
              </div>
            )}
            {guidance && (
              <details className="chat-context">
                <summary>
                  {ui('Art direction')} · {guidance.title}
                </summary>
                <p>{guidance.body}</p>
              </details>
            )}
            {index && (
              <details className="chat-context">
                <summary>
                  {ui('Project context')} · {index.rows.length}
                </summary>
                {'assessment' in index && <pre>{String(index.assessment)}</pre>}
                {index.truncated && (
                  <p>
                    {ui('Some records did not fit. Name the item or board in your request to prioritise it.')}
                  </p>
                )}
                {index.overview && (
                  <details>
                    <summary>{ui('Project overview')}</summary>
                    {Object.entries(index.overview).map(([field, value]) =>
                      value ? (
                        <p key={field}>
                          <b>{field}</b> · {String(value)}
                        </p>
                      ) : null,
                    )}
                  </details>
                )}
                {!!index.filter?.length && (
                  <p>
                    {ui('Filter by tag')} · {index.filter.map((name: string) => '#' + name).join(' ')}
                  </p>
                )}
                <details>
                  <summary>
                    {ui('Documents')} · {index.documents.length}
                  </summary>
                  <ul>
                    {index.documents.map((d) => (
                      <li key={d.id}>
                        {d.title} · {d.count}
                      </li>
                    ))}
                  </ul>
                </details>
                <div className="cp-index">
                  {index.rows.map((row) => (
                    <div key={row.id}>
                      <small>
                        {index.artDirection === row.id
                          ? ui('Art direction')
                          : row.document
                            ? (index.documents.find((d) => d.id === row.document)?.title ?? row.kind)
                            : row.kind}
                      </small>{' '}
                      <b>{row.title}</b>
                      {'via' in row && Array.isArray(row.via) && (
                        <small> · {ui('Linked through')} {row.via.map((id: string) =>
                          index.rows.find((r) => r.id === id)?.title).join(' → ')}</small>
                      )}
                      {row.tags?.length ? (
                        <small> · {row.tags.map((t: string) => '#' + t).join(' ')}</small>
                      ) : null}
                      {row.summary && <p>{row.summary}</p>}
                      {row.versions?.map(
                        (v: {
                          id: string;
                          number: number;
                          name: string;
                          format: string;
                          selected: boolean;
                        }) => (
                          <small key={v.id}>
                            v{v.number} · {v.name} · {v.format.toUpperCase()}
                            {v.selected ? ' ✓' : ''}
                            <br />
                          </small>
                        ),
                      )}
                      {row.formulas && <p>{row.formulas}</p>}
                    </div>
                  ))}
                </div>
                <details>
                  <summary>{ui('Exact context')}</summary>
                  <pre>{JSON.stringify(index, null, 2)}</pre>
                </details>
              </details>
            )}
            {tied && <h3>{tied.name}</h3>}
            {!!chosen.length && (
              <div className="compare-previews ca-preview">
                {chosen.map((v) => (
                  <figure key={visualKey(v)}>
                    <Picture id={project.id} blob={v.blob} alt={v.title} />
                    <figcaption>{v.title}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            {!textual && selection && (
              <div className="compare-previews">
                {images?.map((i) => (
                  <figure key={i.kind}>
                    <img src={i.data} alt={i.label} />
                    <figcaption>{i.label}</figcaption>
                  </figure>
                ))}
                {!hasImages && <small>{ui('Preparing images…')}</small>}
              </div>
            )}
            {!!marks.length && (
              <div className="compare-list">
                {marks.map((m) => (
                  <p key={m.id}>
                    <b>
                      {m.version === selection?.left ? 'A' : 'B'} · #{m.number}
                    </b>
                    　{m.comment || ui('Position marker')}
                  </p>
                ))}
              </div>
            )}
            <pre className="ct-prompt-source">{intent || ui('No message yet')}</pre>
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
                {ui('Use this comment as the draft')}
              </button>
            )}
            {!isolated && (
              <HelpChoice
                checked={includeDesign}
                change={setDesign}
                label={ui('Include design summary')}
                hint={
                  tied
                    ? ui(
                        'Send the pitch, audience and playtest question with up to three linked sections and three scenes. This grants no editing permission.',
                      )
                    : ui(
                        'Include the pitch, audience and playtest question. This grants no editing permission.',
                      )
                }
              />
            )}
            {includeDesign && <DesignSummary project={project} review={tied} />}
            {!local && mode !== 'Ask' && canEdit && (
              <HelpChoice
                checked={edit}
                change={allow}
                label={ui('Allow moving the ferry crate')}
                hint={ui(
                  'Only the selected decorative crate can move to the right. Plan waits for approval. Auto applies a verified change.',
                )}
              />
            )}
            <button className="sf-btn primary" onClick={() => previewContext(false)}>
              {ui('Done')}
            </button>
          </div>
        </Dialog>
      )}
      {showRequest && (
        <Dialog title={ui('Sent content')} close={() => inspect(undefined)}>
          <div className="sf-stack">
            <pre className="ct-prompt-source">{showRequest.prompt}</pre>
            {showRequest.generation && (
              <code>
                {ui('Requested model')} · {showRequest.generation.model}
              </code>
            )}
            {showRequest.reportedModel && (
              <code>
                {ui('Reported model')} · {showRequest.reportedModel}
              </code>
            )}
            <ChatFiles items={showRequest.context.files ?? []} project={project.id} job={showRequest.id} />
            {Array.isArray(showRequest.code?.files) && <div className="vl-box">
              <b>{ui('Game files')}</b>
              {showRequest.code.files.map((path,i)=>typeof path==='string' && <p key={i}><code>{path}</code></p>)}
            </div>}
            <small>
              {showRequest.mode} ·{' '}
              {showRequest.agent === 'local' ? ui('Local planner') : agentNames[showRequest.agent]}{' '}
              {showRequest.generation &&
                generationName(showRequest.generation, providers.rows(showRequest.agent), ui)}
            </small>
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
            <Info>
              {ui('Attachments are kept with this local message. Opening the record makes no model request.')}
            </Info>
          </div>
        </Dialog>
      )}
      {placing && (
        <Dialog title={ui('Choose scene connection')} close={() => place(undefined)}>
          <form
            className="sf-stack"
            onSubmit={(e) => {
              e.preventDefault();
              resolveScene();
            }}
          >
            <Field
              label={ui('New scene name')}
              value={placing.title}
              update={(title) => place({ ...placing, title })}
              focus
              max={130}
            />
            <label className="sf-field">
              {ui('Connect to')}
              <select
                aria-label={ui('Connect to')}
                value={placing.scene}
                onChange={(e) => place({ ...placing, scene: e.target.value })}
              >
                {project.plan.scenes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {s.kind}
                  </option>
                ))}
              </select>
            </label>
            <label className="sf-field">
              {ui('Connection type')}
              <select
                aria-label={ui('Connection type')}
                value={placing.position}
                onChange={(e) => place({ ...placing, position: e.target.value as typeof placing.position })}
              >
                <option value="after">{ui('Continue after this scene')}</option>
                <option value="before">{ui('Insert before this scene')}</option>
                <option
                  value="branch"
                  disabled={project.plan.scenes.find((s) => s.id === placing.scene)?.kind === 'ending'}
                >
                  {ui('Add another branch')}
                </option>
              </select>
            </label>
            {problem && <p role="alert">{problem}</p>}
            <button className="sf-btn primary" disabled={!placing.title.trim() || posting || !!running}>
              {ui('Preview locally')}
            </button>
          </form>
        </Dialog>
      )}
      {restoring && (
        <Dialog
          title={
            restoring.proposal
              ? ui('Undo the linked project changes?')
              : restoring.edits
                ? ui('Restore the previous UI draft?')
                : ui('Restore the crate position?')
          }
          close={() => confirmRestore(undefined)}
        >
          <div className="sf-stack">
            <p>
              {restoring.proposal
                ? ui(
                    'Studio will restore the affected tabs together. Later changes to those tabs are protected.',
                  )
                : restoring.edits
                  ? ui('Only this draft will be restored. Later manual changes are protected.')
                  : ui(
                      'Studio will check the current version and recapture the original view before restoring dock.scene.json. Later manual edits are protected.',
                    )}
            </p>
            <button
              className="sf-btn primary"
              disabled={posting}
              onClick={() => command(restoring, 'restore')}
            >
              {ui('Confirm restore')}
            </button>
            {problem && <p className="problem">{problem}</p>}
          </div>
        </Dialog>
      )}
      {previewWorld && (
        <Suspense fallback={null}>
          <WorldPreview id={project.id} {...previewWorld} close={() => previewRooms(undefined)} />
        </Suspense>
      )}
    </aside>
  );
  return (
    <div
      ref={panel.frame}
      className="ct-window"
      data-maximized={maximized}
      data-detached={!!popup}
      onKeyDown={maximized ? (event) => event.stopPropagation() : undefined}
    >
      {!isGuest && (maximized || history.show) && (
        <ChatHistory
          history={history}
          drafts={privateDraft ? savedDraft.browse : undefined}
          project={stored.plan.name}
          disabled={switchingDisabled}
          select={selectChat}
          sidebar={panel.sidebar}
          width={panel.rail.width}
        />
      )}
      {panel.sidebar && <ResizeHandle
        side="right"
        {...panel.rail}
        onResize={panel.resizeRail}
        onReset={panel.resetRail}
        ariaLabel={ui('Resize chat history')}
        darkMode={document.documentElement.classList.contains('studio-dark')}
      />}
      {conversation}
      {savedDraft.dialog}
    </div>
  );
}
