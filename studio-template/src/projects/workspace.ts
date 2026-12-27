import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { visibility } from '../../projects/audience.mjs';
import { paintedLayers } from '../../projects/screen-layout.mjs';
import { soundView } from '../../projects/sounds.mjs';
import {
  type Plan,
  type Project,
  type HudScreen,
  type ChatTarget,
  type SoundEvent,
  type TaskIntent,
  isGuest,
} from './api';
import { usePlan } from './usePlan';
import { useEngine } from './Engine';
import { layerIds, hudReview } from '../../projects/hud-screens.mjs';
import { screens } from './hud-layout';
import type { AttachmentSelection, Origin } from './Review';
import type { GuidanceIntent } from './ProjectGuidance';

export function useWorkspace(initial: Project) {
  const editor = usePlan(initial);
  const { project, latest, change } = editor;
  const { plan, id } = project;
  const policy = useMemo(() => visibility(plan), [plan]);
  const [hudScreen, screen] = useState<HudScreen>(() => {
    const screen = new URLSearchParams(location.search).get('screen');
    return screens.find((s) => s === screen) ?? 'title';
  });
  const [hudLayer, setHudLayer] = useState(() => new URLSearchParams(location.search).get('layer') ?? '');
  const [inGame, showInGame] = useState(false);
  const setHudScreen = (value: HudScreen) => {
    if (hudScreen !== value) setHudLayer('');
    screen(value);
  };
  const [notice, notify] = useState('');
  const [chatView, showChat] = useState<'dock' | 'panel' | false>(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const [boardFrame, frameBoard] = useState(0);
  const [imageRequest, requestImage] = useState(0);
  const [author, editObject] = useState<import('./Objects').ObjectAction>();
  const [artSetup, openArt] = useState<{ section?: string; board?: string; card?: string }>();
  const [newBoard, boardDialog] = useState<boolean | string>(false);
  const [boardPanelState, boardPanel] = useState<import('./CardActivity').PanelState>();
  const [canvasRequest, requestCanvasChat] = useState<import('./CardActivity').CanvasRequest>();
  const [cardAction, startCard] = useState<{ kind: 'idea' | 'note' | 'image'; seq: number }>();
  const [pluginsOpen, showPlugins] = useState(false);
  const [deliveryOpen, deliveryPanel] = useState(false);
  const [asset, selectAsset] = useState(() => new URLSearchParams(location.search).get('asset') ?? '');
  const [reviewAsset, reviewAssetPrompt] = useState<string>();
  const [brief, openBrief] = useState<import('./Brief').BriefStart>();
  const [implementation,implement]=useState<{section:string;prompt?:string}>();
  const [staged, stageBrief] = useState<string>();
  const [libraryChoice, showAssetLibrary] = useState<boolean | undefined>(() => (asset ? true : undefined));
  const assetLibrary =
    libraryChoice ??
    (!!plan.assets?.length || (!plan.sprites?.characters.length && !project.connection?.actors?.traveler));
  const [selectedScreen, selectScreenDesign] = useState(
    () => new URLSearchParams(location.search).get('screen') ?? '',
  );
  const interfaces = plan.sections.filter((section) => section.object?.kind === 'interface');
  const screenDesign = interfaces.find((section) => section.id === selectedScreen) ?? interfaces[0];
  const [selectedLayer, selectScreenLayer] = useState(
    () => new URLSearchParams(location.search).get('layer') ?? '',
  );
  const screenLayer = screenDesign?.layout?.layers.find((l) => l.id === selectedLayer)?.id ?? '';
  const contextPlan = useMemo(() => soundView(plan, project.connection) as Plan, [plan, project.connection]);
  const usesSoundMix = !!contextPlan.sounds;
  const [clipId, selectClip] = useState(() => new URLSearchParams(location.search).get('clip') ?? '');
  const [cueId, selectCue] = useState(() => new URLSearchParams(location.search).get('event') ?? '');
  const [clipView, showClips] = useState<boolean|undefined>(() => clipId ? true : undefined);
  const [mixView, showMixer] = useState(!!cueId);
  const usesClips = clipView ?? (!project.connection?.actors?.traveler &&
    (!!plan.creative?.clips.length || !plan.sprites?.characters.length));
  const usesMixer = !usesSoundMix && mixView;
  const clip = plan.creative?.clips.find((c) => c.id === clipId) ?? plan.creative?.clips[0];
  const cue = plan.creative?.events.find((e) => e.id === cueId) ?? plan.creative?.events[0];
  const [audioId, selectAudio] = useState(() => new URLSearchParams(location.search).get('audio') ?? '');
  const audio = plan.assets?.filter((item) => item.kind === 'audio');
  const audioAsset = audio?.find((item) => item.id === audioId) ?? audio?.[0];
  const [task, selectTask] = useState(() => new URLSearchParams(location.search).get('task') ?? '');
  const [taskIntent, startTask] = useState<TaskIntent>();
  const [resumeTask, requestStep] = useState('');
  const [sound, selectSound] = useState<SoundEvent>('talk');
  const [motion, setMotion] = useState({ clip: 0, from: 0, to: 0 });
  const [actorView, setActorView] = useState({ character: '', version: '' });
  const comparison = useRef<AttachmentSelection | undefined>(undefined);
  const [attachment, attach] = useState<AttachmentSelection>();
  const syncPair = useCallback((next: AttachmentSelection) => {
    attach((prev) =>
      !prev || (prev.review === next.review && prev.left === next.left && prev.right === next.right)
        ? prev
        : next,
    );
  }, []);
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [rule, setRule] = useState<string | null>(null);
  const view = new URLSearchParams(location.search);
  const [storyMode, setStoryMode] = useState<'mechanics' | 'story' | 'world' | 'intelligence'>(() => {
    const tab = view.get('view');
    return tab === 'world' || tab === 'intelligence' || tab === 'mechanics' ? tab : 'story';
  });
  const [roomMode, setRoomMode] = useState<'map' | 'room'>(() => (view.get('room') === '1' ? 'room' : 'map'));
  const [point, selectPoint] = useState(() => view.get('point') ?? '');
  const [insight, inspect] = useState<'checks' | 'impact' | 'decisions' | 'scope'>(() => {
    const tab = view.get('report');
    return tab === 'impact' || tab === 'decisions' || tab === 'scope' ? tab : 'checks';
  });
  const [subject, selectSubject] = useState(() => view.get('subject') ?? '');
  const [guidance, showGuidance] = useState<GuidanceIntent>();
  const [deciding, decide] = useState<{
    section?: string;
    scene?: string;
    id?: string;
    remember?: { title: string; note: string; sources: string[] };
  }>();
  const [selectedBoard, selectBoard] = useState(() => {
    const key = new URLSearchParams(location.search).get('board');
    return plan.boards.find((b) => b.id === key)?.id ?? plan.boards[0].id;
  });
  const board = plan.boards.some((b) => b.id === selectedBoard) ? selectedBoard : plan.boards[0].id;
  const [chapter, selectChapter] = useState(() => {
    const key = new URLSearchParams(location.search).get('section');
    return plan.sections.find((s) => s.id === key)?.id ?? '';
  });
  const [selectedScene, selectScene] = useState<string | null>(() => view.get('scene') ?? plan.start);
  const scene =
    selectedScene === null ? null : (plan.scenes.find((s) => s.id === selectedScene)?.id ?? plan.start);
  const [reviewId, selectReview] = useState(() => new URLSearchParams(location.search).get('review') || '');
  const [reviewOpen, review] = useState(() => new URLSearchParams(location.search).get('view') === 'reviews');
  const [overview, showOverview] = useState(
    () => new URLSearchParams(location.search).get('view') === 'overview',
  );
  const [origin, createReview] = useState<Origin>();
  const engine = useEngine(
    editor,
    (review) => {
      attach(undefined);
      showChat(false);
      openReview(review);
    },
    notify,
    () => deliveryPanel(true),
    isGuest ? undefined : (section, prompt) => implement({ section, prompt }),
  );
  // Several original tab actions (e.g. add card + wire it) dispatch multiple
  // updates in one event. Compose those changes against the newest plan.
  const edit = useCallback(
    (fn: (p: Plan) => Plan, batch?: string) => {
      change(fn(latest.current.plan), batch);
    },
    [latest, change],
  );

  function openReview(key?: string) {
    if (key) selectReview(key);
    createReview(undefined);
    review(true);
  }
  function openHudReview() {
    let current = plan.reviews.find((r) => r.hudScreen === hudScreen);
    if (!current) {
      const next = hudReview(hudScreen, 1280) as Plan['reviews'][number];
      edit((p) => ({ ...p, reviews: [...p.reviews, next] }));
      current = next;
    }
    openReview(current.id);
  }
  function compare(type: 'scene' | 'section', key: string, rid?: string, reference?: string) {
    const matches = plan.reviews.filter((r) =>
      type === 'scene' ? r.scenes.includes(key) : r.sections.includes(key),
    );
    const suitable =
      reference && !rid
        ? matches.filter((r) => r.versions.some((v) => v.id === r.target && v.blob === reference))
        : matches;
    const found = suitable.find((r) => r.id === (rid || reviewId)) ?? suitable[0];
    if (found) openReview(found.id);
    else {
      createReview({ [type]: key, reference });
      review(true);
    }
  }
  // Do not reuse a text export assembled before its sources became private.
  useEffect(() => {
    stageBrief(undefined);
    openBrief(undefined);
    requestCanvasChat(undefined);
  }, [plan.humanOnly?.join('/')]);
  return {
    policy,
    guidance,
    showGuidance,
    editor,
    engine,
    project,
    plan,
    id,
    change,
    edit,
    notice,
    notify,
    chat: !!chatView,
    chatPanel: chatView === 'panel',
    showChat,
    agentBusy,
    setAgentBusy,
    actorView,
    author,
    editObject,
    newBoard,
    boardDialog,
    artSetup,
    openArt,
    boardPanelState,
    boardPanel,
    canvasRequest,
    requestCanvasChat,
    cardAction,
    startCard,
    boardFrame,
    frameBoard,
    imageRequest,
    requestImage,
    pluginsOpen,
    showPlugins,
    deliveryOpen,
    deliveryPanel,
    asset,
    selectAsset,
    reviewAsset,
    reviewAssetPrompt,
    brief,
    openBrief,
    implementation,
    implement,
    staged,
    stageBrief,
    contextPlan,
    assetLibrary,
    interfaces,
    screenDesign,
    screenLayer,
    selectScreenLayer,
    selectScreenDesign,
    usesSoundMix,
    usesClips,
    usesMixer,
    clip,
    cue,
    selectClip,
    selectCue,
    showClips,
    showMixer,
    usesHudEditor: !isGuest && !!(plan.hud || project.connection?.hud),
    audioAsset,
    selectAudio,
    showAssetLibrary,
    task,
    selectTask,
    taskIntent,
    startTask,
    resumeTask,
    requestStep,
    sound,
    selectSound,
    motion,
    setMotion,
    setActorView,
    hudLayer,
    setHudLayer,
    inGame,
    showInGame,
    hudScreen,
    setHudScreen,
    comparison,
    syncPair,
    attachment,
    attach,
    board,
    selectBoard,
    selectedCards,
    setSelectedCards,
    rule,
    setRule,
    storyMode,
    setStoryMode,
    roomMode,
    setRoomMode,
    point,
    selectPoint,
    insight,
    inspect,
    subject,
    selectSubject,
    deciding,
    decide,
    openHudReview,
    chapter,
    selectChapter,
    scene,
    selectScene,
    overview,
    showOverview,
    reviewOpen,
    review,
    reviewId,
    selectReview,
    origin,
    createReview,
    compare,
    openReview,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
export function chatTarget(w: Workspace, tab: string): ChatTarget | undefined {
  const conn = w.project.connection;
  const review = w.reviewOpen
    ? (w.plan.reviews.find((r) => r.id === w.reviewId) ?? w.plan.reviews[0])
    : undefined;
  if (w.reviewOpen && !review?.hudScreen) return;
  if (!review && tab === 'ui-hud' && !w.usesHudEditor) {
    const screen = w.screenDesign;
    if (!screen) return;
    const layer = paintedLayers(screen.layout).find((l) => l.id === w.screenLayer);
    return { kind: 'section', id: screen.id, ...(layer ? { layer: layer.id } : {}) };
  }
  if (review?.hudScreen || tab === 'ui-hud') {
    const screen = review?.hudScreen ?? w.hudScreen;
    const view = w.inGame && !review ? 'game' : 'draft';
    const design = (view === 'draft' && w.plan.hud?.draft) || w.plan.hud?.applied || conn?.hud;
    if (!design || !conn?.build || !conn.hud) return;
    const ids = layerIds(design, screen);
    const layer = screen === w.hudScreen && ids.includes(w.hudLayer) ? w.hudLayer : ids[0];
    return { kind: 'hud', screen, view, layer, build: conn.build };
  }
  if (tab === 'bible' && w.chapter) {
    if (w.chapter === 'overview' || w.plan.documents?.some((d) => d.id === w.chapter))
      return { kind: 'document', id: w.chapter };
    return { kind: 'section', id: w.chapter };
  }
  if (tab === 'canvas') {
    const b = w.plan.boards.find((b) => b.id === w.board);
    const picked = b?.cards
      .filter((c) => w.selectedCards.includes(c.id))
      .slice(0, 12)
      .map((c) => c.id);
    return picked?.length ? { kind: 'cards', id: w.board, cards: picked } : { kind: 'board', id: w.board };
  }
  if (tab === 'systems' && w.storyMode === 'intelligence') {
    const id = w.subject;
    if (w.insight === 'checks' || !id) return;
    if (w.plan.intelligence?.decisions.some((d) => d.id === id)) return { kind: 'decision', id };
    if (w.plan.scenes.some((s) => s.room?.features.some((f) => f.id === id))) return { kind: 'feature', id };
    if (w.plan.scenes.some((s) => s.id === id)) return { kind: 'scene', id };
    if (w.plan.rules.some((r) => r.id === id)) return { kind: 'rule', id };
    if (w.plan.assets?.some((a) => a.id === id)) return { kind: 'asset', id };
    if (w.plan.sections.some((s) => s.id === id)) return { kind: 'section', id };
    if (w.plan.tasks?.some((s) => s.id === id)) return { kind: 'task', id };
    if (w.plan.boards.some((b) => b.id === id)) return { kind: 'board', id };
    const board = w.plan.boards.find((b) => b.cards.some((c) => c.id === id));
    if (board) return { kind: 'cards', id: board.id, cards: [id] };
    return;
  }
  if (tab === 'systems' && w.storyMode === 'world') {
    const s =
      w.plan.scenes.find((s) => s.id === w.scene) ??
      w.plan.scenes.find((s) => s.id === w.plan.start) ??
      w.plan.scenes[0];
    if (w.roomMode === 'room' && s?.room?.features.some((f) => f.id === w.point))
      return { kind: 'feature', id: w.point };
    return s ? { kind: 'scene', id: s.id } : undefined;
  }
  if (tab === 'systems' && w.storyMode === 'mechanics')
    return w.rule ? { kind: 'rule', id: w.rule } : undefined;
  if (tab === 'systems' && w.scene) return { kind: 'scene', id: w.scene };
  if (tab === 'kanban' && w.task) return { kind: 'task', id: w.task };
  if (tab === 'sounds') {
    if (w.usesMixer) return w.cue ? {kind:'cue', id:w.cue.id} : undefined;
    if (w.usesSoundMix) return { kind: 'sound', id: w.sound };
    return w.audioAsset ? { kind: 'asset', id: w.audioAsset.id } : undefined;
  }
  if (tab === 'anim-mocap') {
    if (w.usesClips) return w.clip ? {kind:'clip', id:w.clip.id} : undefined;
    const { actor, version } = currentActor(w);
    if (actor && version)
      return {
        kind: 'animation',
        id: version.id,
        ...w.motion,
        clip: actor.slot === 'keeper' ? 0 : w.motion.clip,
      };
  }
  if (tab === 'gallery' && w.assetLibrary) {
    const id = w.plan.assets?.find((a) => a.id === w.asset)?.id ?? w.plan.assets?.[0]?.id;
    return id ? { kind: 'asset', id } : undefined;
  }
  if (tab === 'gallery') {
    const id = w.actorView.character || w.plan.sprites?.characters[0]?.id;
    if (id) return { kind: 'character', id };
  }
}
export function currentActor(w: Workspace) {
  const list = w.plan.sprites?.characters ?? [];
  const actor = list.find((c) => c.id === w.actorView.character) ?? list[0];
  return {
    actor,
    version: actor?.versions.find((v) => v.id === w.actorView.version) ?? actor?.versions.at(-1),
  };
}
export type Editing = Pick<Workspace, 'id' | 'plan' | 'change' | 'compare'>;
