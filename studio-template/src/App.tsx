import { useText } from './language';
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, type ReactNode, type ComponentType } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { GalleryAssetItem, GameId, InlinePromptSegment } from './types/studio';
import {
  getNormalizedStudioData,
  getInitialReviewQueue,
  getInitialActiveBatch,
  type ActiveBatchItem,
  type NormalizedStudioDataset,
} from './utils/studioAdapters';
import {chatTarget, type Workspace } from './projects/workspace';
import { usePanelPreference, useRememberWorkspace } from './projects/workspaceLocation';
import { minPaneWidth } from './projects/paneLayout';
import GettingStarted,{FirstSteps} from './projects/GettingStarted';
import { WorkspaceReferences, linkSelection } from './projects/WorkspaceReferences';
import { LocalReview, Overview, ProjectPicker, SaveIssue } from './projects/ProjectTools';
import CardActivity from './projects/CardActivity';
import { DirectionDialog } from './projects/DesignAccess';
import { CanvasNav,BoardDialog,BoardActions } from './projects/CanvasHub';
import { ObjectDialog } from './projects/Objects';
import { Inspector } from './projects/Inspector';
import { checkDesign } from '../projects/intelligence.mjs';
import type { Report } from './projects/intelligence';
import './projects/planning.css';
import './projects/canvas-hub.css';
import { RecordDecision } from './projects/Decisions';
import {focusedIds} from '../projects/project-context.mjs';
import './projects/chat.css';
import Tasks,{NewTask,queueTasks,taskLink} from './projects/Tasks';
import {screens} from './projects/hud-layout';
import {events as soundEvents} from '../projects/hotaru-audio.mjs';
import { TopBar, type StudioTab } from './components/TopBar';
import type { DrawerQueueItem } from './components/ReviewQueueDrawer';
import { HelpModal, AskCodexPopover } from './components/HelpAndAskModals';
import { MediaLightbox } from './components/MediaLightbox';
import { dividerWidth, panelRange, ResizeHandle, usePanelWidth } from './components/ResizeHandle';
import { matchShortcut, type Shortcut } from './projects/shortcuts';
import { ChatSurface, useChatWindow } from './projects/ChatWindow';
import { WorkspaceGuard } from './projects/WorkspaceGuard';
import { ModuleTour } from './components/ModuleTour';
import { Settings } from './components/Settings';
import { isGuest } from './projects/api';
import { useSharing } from './projects/Sharing';
import { Collaboration } from './projects/Collaboration';
import { LivePointers } from './projects/LivePointers';
import { Providers } from './projects/Providers';
import { useProviders } from './projects/ProviderState';
import { openHotaru } from './projects/Engine';
import type { AttachedMedia } from './components/FloatingPromptBox';

// Use an idle-loaded editor immediately. For a cold open React.lazy owns
// suspension and retries, sharing the same module request with the preloader.
function editorView<P extends object>(load: () => Promise<ComponentType<P>>) {
  let ready: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;
  const preload = () => pending ??= load().then(view => (ready = view));
  const Loading = lazy(async () => ({ default: await preload() }));
  function Editor(props: P) {
    const View = ready ?? Loading;
    return <View {...props}/>;
  }
  return Object.assign(Editor, {preload});
}
const IdeasCanvasTab = editorView(() => import('./tabs/IdeasCanvasTab').then(m => m.IdeasCanvasTab));
const GameBibleTab = editorView(() => import('./tabs/GameBibleTab').then(m => m.GameBibleTab));
const SystemsStoryTab = lazy(() => import('./tabs/SystemsStoryTab').then(m => ({default:m.SystemsStoryTab})));
const Chat = editorView(() => import('./projects/Chat').then(m => m.Chat));
const ProjectGuidance = lazy(() => import('./projects/ProjectGuidance'));
const ProjectArchive = lazy(() => import('./projects/ProjectArchive'));
const KeyboardSettings = lazy(() => import('./projects/KeyboardSettings'));
const DraftManager = lazy(() => import('./projects/ChatDrafts').then(m=>({default:m.DraftManager})));
const CommandPalette = lazy(() => import('./components/CommandPalette').then(m => ({default:m.CommandPalette})));
const ReviewQueueDrawer = lazy(() => import('./components/ReviewQueueDrawer').then(m => ({default:m.ReviewQueueDrawer})));
const ResourceLibrary = lazy(() => import('./components/ResourceLibrary').then(m => ({default:m.ResourceLibrary})));
const EngineDelivery = lazy(() => import('./projects/EngineDelivery'));
const Plugins = lazy(() => import('./projects/Plugins'));
const Brief = lazy(() => import('./projects/Brief'));

// Defer these chunks until the first interaction. Closing a dock must keep
// its in-progress chat, queue state or local delivery rollback available.
function OnFirstOpen({open,children}:{open:boolean;children:ReactNode}) {
  const [started, start] = useState(open);
  useEffect(()=>{if (open) start(true)},[open]);
  return open || started ? <Suspense fallback={null}>{children}</Suspense> : null;
}

const Sounds = lazy(()=>import('./projects/Sounds'));
const Animations = lazy(()=>import('./projects/Animations'));
const Creative = lazy(()=>import('./projects/Creative'));
const WorldEditor = lazy(() => import('./projects/WorldEditor'));
const IntelligenceView = lazy(() => import('./projects/IntelligenceView'));
const AssetLibrary=lazy(()=>import('./projects/AssetLibrary'));
const Characters = lazy(() => import('./projects/Characters'));
const GalleryTab = lazy(() =>
  import('./tabs/GalleryTab').then(({ GalleryTab }) => ({ default: GalleryTab }))
);
const Model3DInspectorTab = lazy(() =>
  import('./tabs/Model3DInspectorTab').then(({ Model3DInspectorTab }) => ({ default: Model3DInspectorTab }))
);
const ScreenDesigns = lazy(()=>import('./projects/ScreenDesigns'));
const GameCode = lazy(()=>import('./projects/GameCode'));
const GameUI = lazy(() => import('./projects/GameUI'));
const UiHudPreviewTab = lazy(() =>
  import('./tabs/UiHudPreviewTab').then(({ UiHudPreviewTab }) => ({ default: UiHudPreviewTab }))
);
const AnimationMocapTab = lazy(() =>
  import('./tabs/AnimationMocapTab').then(({ AnimationMocapTab }) => ({ default: AnimationMocapTab }))
);
const KanbanOfficeTab = lazy(() =>
  import('./tabs/KanbanOfficeTab').then(({ KanbanOfficeTab }) => ({ default: KanbanOfficeTab }))
);
const SoundsLabTab = lazy(() =>
  import('./tabs/SoundsLabTab').then(({ SoundsLabTab }) => ({ default: SoundsLabTab }))
);

declare global {
  interface Window {
    __STUDIO_READY__?: boolean;
  }
}

function parseUrlParams(params = new URLSearchParams(window.location.search)): {
  game: GameId;
  tab: StudioTab;
  assetId: string | null;
  openGuide: boolean;
} {
  const rawGame = params.get('game');
  const view = params.get('view');
    const hint=params.get('tab');
  // The old systems deep links and the new Canvas views address the same editors.
  const rawTab = view && ['story','mechanics','world','intelligence'].includes(view)&&(!hint||hint==='canvas'||hint==='systems') ? 'systems':hint??view;
  const rawAsset = params.get('asset');
  const rawGuide = params.get('guide');

  const game: GameId = rawGame === 'space-hoops' || rawGame === 'last-lantern' ? rawGame : 'last-lantern';

  const openGuide = rawTab === 'welcome' || rawGuide === '1' || rawGuide === 'true';

  const tab: StudioTab =
    rawTab === 'canvas' ||
    rawTab === 'bible' ||
    rawTab === 'gallery' ||
    rawTab === '3d-inspect' ||
    rawTab === 'ui-hud' ||
    rawTab === 'systems' ||
    rawTab === 'anim-mocap' ||
    rawTab === 'kanban' ||
    rawTab === 'sounds'
      ? rawTab
      : 'canvas';

  return { game, tab, assetId: rawAsset, openGuide };
}

function buildFallbackDraftForAsset(asset: GalleryAssetItem): InlinePromptSegment[] {
  const mediaUrl =
    asset.image ||
    (asset.gameId === 'space-hoops'
      ? '/assets/space-hoops/mech-views.webp'
      : '/assets/last-lantern/concept/01-keyframe-emberfall.png');
  const mediaName = `${asset.id}.webp`;
  return [
    { type: 'text', text: 'Update ' },
    { type: 'media', mediaName, mediaSize: '112 KB', mediaUrl },
    { type: 'text', text: `: ${asset.lastPrompt}` },
  ];
}

function buildInitialDraftsByAssetId(
  dataset: NormalizedStudioDataset,
  startIn3DInspect: boolean
): Record<string, InlinePromptSegment[]> {
  const drafts: Record<string, InlinePromptSegment[]> = {};
  const lanternPrimaryId =
    dataset.floatingPromptExample['last-lantern']?.targetItemIds?.[0] ?? 'll-marigold-grade';
  const hoopsPrimaryId = dataset.floatingPromptExample['space-hoops']?.targetItemIds?.[0] ?? 'sh-mech-v2';

  for (const asset of dataset.galleryAssets) {
    if (asset.id === 'sh-mech-v2') {
      const seeded =
        startIn3DInspect && dataset.inlinePromptExamples['3d-inspect']?.length
          ? dataset.inlinePromptExamples['3d-inspect']
          : dataset.inlinePromptExamples['space-hoops'];
      drafts[asset.id] = seeded?.length
        ? seeded.map((seg) => ({ ...seg }))
        : buildFallbackDraftForAsset(asset);
    } else if (asset.id === hoopsPrimaryId && dataset.inlinePromptExamples['space-hoops']?.length) {
      drafts[asset.id] = dataset.inlinePromptExamples['space-hoops'].map((seg) => ({ ...seg }));
    } else if (asset.id === lanternPrimaryId && dataset.inlinePromptExamples['last-lantern']?.length) {
      drafts[asset.id] = dataset.inlinePromptExamples['last-lantern'].map((seg) => ({ ...seg }));
    } else {
      drafts[asset.id] = buildFallbackDraftForAsset(asset);
    }
  }

  return drafts;
}

interface UndoToastState {
  id: number;
  message: string;
  undo: () => void;
}

export default function App({local,startupError}:{local?:Workspace; startupError?:string}) {
  const ui = useText();
  const sharing = useSharing();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reading, setReading] = useState(() => {
    try {
      const saved = localStorage.getItem('studio:reading');
      return saved === 'large' || saved === 'larger' ? saved : 'normal';
    } catch { return 'normal'; }
  });
  useLayoutEffect(()=>{
    document.documentElement.dataset.reading=reading;
    try {localStorage.setItem('studio:reading',reading);} catch {}
  },[reading]);
  const [keyboard, configureKeys] = useState(false);
  const [showDrafts, manageDrafts] = useState(false);
  const [actionSearch, actionsOnly] = useState(false);
  const [firstSteps, offerSteps] = useState(()=>!!local && !isGuest && new URLSearchParams(location.search).get('start')==='1');
  const [gettingStarted, startGuide] = useState(false);
  const providers = useProviders();
  const [bibleTarget, setBibleTarget] = useState(() => ({ id: local?.chapter || '' }));
  const [projectsOpen, setProjectsOpen] = useState(
    () => !isGuest && (!!startupError || new URLSearchParams(location.search).get('projects') === '1')
  );
  const dataset = useMemo(() => getNormalizedStudioData(), []);
  const initial = useMemo(() => parseUrlParams(local?.locationState.query), []);

  const [activeGame, setActiveGame] = useState<GameId>(initial.game);
  // A Canvas URL may also identify the section being read beside the board.
  const [activeTab, setActiveTab] = useState<StudioTab>(() =>
    local && initial.tab === '3d-inspect' ? 'gallery' :
    initial.tab === 'canvas' && local?.locationState.beside && local.chapter && window.innerWidth < 960 ? 'bible' : initial.tab
  );
  // In a saved design these are the common next views. Fetch their local
  // modules after the first paint without mounting editors or opening Chat.
  useEffect(() => {
    if (!local?.id || !window.requestIdleCallback) return;
    const next = [GameBibleTab.preload, IdeasCanvasTab.preload, Chat.preload];
    let handle = 0, stopped = false;
    const warm = () => {
      if (stopped || !next.length) return;
      handle = window.requestIdleCallback(() => {
        const load = next.shift();
        if (load && !document.hidden) void load().catch(() => {}).finally(warm);
      });
    };
    const frame = requestAnimationFrame(warm);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      window.cancelIdleCallback(handle);
    };
  }, [local?.id]);
  const [inspected3DAssetId, setInspected3DAssetId] = useState<string>(
    initial.assetId || 'sh-mech-v2'
  );
  const [inspectStartInMarkup, setInspectStartInMarkup] = useState<boolean>(true);
  const [openingUI,setOpeningUI]=useState(false);
  const [referenceArt, setReferenceArt] = useState<string>();
  const [returnToGalleryAssetId, setReturnToGalleryAssetId] = useState<string | null>(null);
  const [draftsByAssetId, setDraftsByAssetId] = useState<Record<string, InlinePromptSegment[]>>(
    () => buildInitialDraftsByAssetId(dataset, initial.tab === '3d-inspect')
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('studio:darkMode') === '1';
    } catch {
      return false;
    }
  });
  const [masterMuted, setMasterMuted] = useState<boolean>(false);

  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(initial.openGuide);
  const [askCodexOpen, setAskCodexOpen] = useState<boolean>(false);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState<boolean>(false);
  const [libraryOpen, setLibraryOpen] = useState(() => !isGuest && new URLSearchParams(location.search).get('library') === '1');
  useEffect(() => {
    if (sharing.room && local?.id === sharing.room.project)
      sharing.setView(local.chat ? 'chat' : local.reviewOpen ? 'review' : activeTab);
  }, [sharing.room?.project, activeTab, local?.chat, local?.reviewOpen]);
  const [bibleDrawerOpen, setBibleDrawerOpen] = useState(() =>
    activeTab === 'canvas' && !!local?.locationState.beside && !!local.chapter && !local.reviewOpen
  );
  const [chatWidth,setChatWidth]=useState(local?.locationState.width ?? 372);
  useRememberWorkspace(local, activeTab, bibleDrawerOpen, chatWidth);
  const returnToChatButton = useRef(false);
  useLayoutEffect(() => {
    if (local?.chat || !returnToChatButton.current) return;
    returnToChatButton.current = false;
    document.getElementById('studio-chat-toggle')?.focus({ preventScroll: true });
  }, [local?.chat]);
  const [bibleDrawerWidth, setBibleDrawerWidth, resetBibleDrawer] = usePanelPreference(local?.id, 'bible', 500);
  const [queueWidth, setQueueWidth, resetQueue] = usePanelPreference(local?.id, 'queue', 420);
  const [tourOpenNonce, setTourOpenNonce] = useState<number>(0);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const infoTimerRef = useRef<number | null>(null);
  const prevTabBeforeWelcomeRef = useRef<StudioTab>(initial.tab);

  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [pendingGlbs, setPendingGlbs] = useState(0);

  // Each demo project owns its local review notes.
  const [queuesByGame, setQueuesByGame] = useState<Record<GameId, DrawerQueueItem[]>>(() => ({
    'last-lantern': local ? [] : getInitialReviewQueue('last-lantern'),
    'space-hoops': local ? [] : getInitialReviewQueue('space-hoops'),
  }));
  const [activeBatch] = useState<ActiveBatchItem[]>(() => local ? [] : getInitialActiveBatch());

  const activeProject = useMemo(
    () => dataset.projects.find((p) => p.id === activeGame) ?? dataset.projects[0],
    [dataset.projects, activeGame]
  );

  const projectMeta = local
    ? {
        ...activeProject,
        name: local.plan.name,
        tagline: local.plan.pitch,
        engine: local.engine.name ?? 'Planning',
        status: 'Local',
        aiSummary: '',
      }
    : activeProject;
  const reviewing = local?.reviewOpen;
  // A saved project always owns its tabs. Only the separate demo workspace
  // can render sample galleries, screens, mocap, office or audio tracks.
  const spritesOpen = !!local && activeTab === 'gallery';
  const uiOpen = !!local && activeTab === 'ui-hud';
  const liveLayout = local?.usesHudEditor;
  const motionOpen = !!local && activeTab === 'anim-mocap';
  const soundsOpen = !!local && activeTab === 'sounds';
  const tasksOpen = !!local && activeTab === 'kanban';
  const [mainRef, mainWidth] = usePanelWidth();
  const [inspecting, showInspector] = useState(false);
  const [inspectorWidth, setInspectorWidth, resetInspector] = usePanelPreference(local?.id, 'inspector', 314);
  const [assessment, assess] = useState<Report>();
  const fullReport = !!local && activeTab === 'systems' && local.storyMode === 'intelligence' && !reviewing;
  const returnView = useRef<{tab: StudioTab; mode?: string; review?: string}>({tab: 'canvas'});
  useEffect(() => {
    if (local && !fullReport) {
      returnView.current = {
        tab: activeTab,
        mode: activeTab === 'systems' ? local.storyMode : undefined,
        review: reviewing ? local.reviewId : undefined,
      };
    }
  }, [activeTab, fullReport, local?.storyMode, reviewing, local?.reviewId]);
  useEffect(() => {
    if (!local) return;
    // Avoid running the full route analysis on every pointer move during a drag.
    const tick = window.setTimeout(() => {
      assess(checkDesign(local.contextPlan, local.project.connection?.hud) as Report);
    }, 220);
    return () => window.clearTimeout(tick);
  }, [local?.contextPlan, local?.project.connection?.hud]);
  const docked = bibleDrawerOpen || queueDrawerOpen || !!local?.chat || inspecting;
  // Inspectors in the remaining sample tabs own their internal layout. Keep
  // them at their natural width behind the active drawer on smaller screens.
  const planning =
    activeTab === 'systems' && (local?.storyMode === 'world' || local?.storyMode === 'intelligence');
  // The project library and screen editor can reflow their inspectors below
  // the work surface. Keep them usable beside Chat on laptop-sized windows.
  const compactEditor = local && ((uiOpen && !liveLayout) || (spritesOpen && local.assetLibrary) ||
    (soundsOpen && !local.usesSoundMix) || (motionOpen && local.usesClips));
  const needsRoom = !reviewing && (planning || ['gallery', '3d-inspect', 'anim-mocap', 'sounds', 'ui-hud'].includes(activeTab));
  const editorMin = !needsRoom ? minPaneWidth : compactEditor ? 520 : uiOpen || motionOpen || soundsOpen || planning ? 740 : 1050;
  const dockMin = inspecting ? 250 : bibleDrawerOpen ? 380 : queueDrawerOpen ? 340 : 306;
  // The viewport determines when a panel must overlay the workspace. A drag
  // should never make the editor disappear halfway through the gesture.
  const focusDrawer = docked && (mainWidth <= 690 || mainWidth < editorMin + dividerWidth + dockMin);
  const preferred = inspecting ? inspectorWidth : bibleDrawerOpen ? bibleDrawerWidth : queueDrawerOpen ? queueWidth : chatWidth;
  const dock = panelRange(preferred, dockMin, mainWidth - dividerWidth - (focusDrawer ? 24 : editorMin));
  const dockSize = dividerWidth + dock.width;
  const closeDocks = () => {
    showInspector(false);
    setBibleDrawerOpen(false);
    setQueueDrawerOpen(false);
    local?.showChat(false);
  };
  const separate = useChatWindow(local?.plan.name ?? '', () => {
    closeDocks();
    local?.showChat('dock');
  });
  const detachChat = () => {
    if (!isGuest && local && separate.detach()) local.showChat(false);
  };
  const chatVisible = !!local?.chat || !!separate.popup;
  async function openHotaruUI() {
    if (openingUI || local?.agentBusy) return;
    setOpeningUI(true);
    try {
      await local?.editor.flush();
      const item = await openHotaru();
      if (!item.connection?.hud) throw Error(ui('UI edition required'));
      location.assign('/?project=' + item.id + '&view=ui-hud&tab=ui-hud');
    } catch (error) {
      triggerInfoToast(error instanceof Error ? error.message : ui('This game preview could not start.'));
      setOpeningUI(false);
    }
  }
  const toggleQueue = () => {
    closeDocks();
    setQueueDrawerOpen(!queueDrawerOpen);
  };
  function openBibleBeside(section?: string, writing = false) {
    closeDocks();
    local?.review(false);
    if (writing || (section && mainWidth && mainWidth < 960)) {
      navigate('bible', section);
      return;
    }
    setBibleTarget({ id: section || local?.chapter || '' });
    setBibleDrawerOpen(true);
  }
  const toggleBible = () => {
    if (bibleDrawerOpen) setBibleDrawerOpen(false);
    else openBibleBeside();
  };
  const openChat = (withCurrent=false, panel=false) => {
    if (separate.popup) {
      if(withCurrent&&local?.reviewOpen&&local.comparison.current)local.attach(local.comparison.current);
      separate.popup.focus();
      return;
    }
    if (local?.chat && panel) {
      local.showChat('panel');
      return;
    }
    closeDocks();
    if(withCurrent&&local?.reviewOpen&&local.comparison.current)local.attach(local.comparison.current);
    if(withCurrent&&!local?.reviewOpen&&!uiOpen)local?.attach(undefined);
    local?.showChat(panel ? 'panel' : 'dock');
  };
  const navigate = (tab: StudioTab, target?: string | null) => {
    if (local?.chatPanel) closeDocks();
    if(local && tab==='3d-inspect') tab='gallery';
    local?.attach(undefined);
    if(tab==='kanban'){
      if(target) {closeDocks();local?.selectTask(target);}
    }
    if (tab === 'sounds') {
      if(local&&!local.usesSoundMix&&target){
        const event=local.plan.creative?.events.find(e=>e.id===target);
        local.showMixer(!!event);
        if(event)local.selectCue(target);else local.selectAudio(target);
      }
      else {const id=soundEvents.find(key=>key===target);if(id)local?.selectSound(id);}
    }
    if(local&&target&&tab==='gallery'&&local.plan.assets?.some(a=>a.id===target)){
      local.showAssetLibrary(true);local.selectAsset(target);
    }
    if(local&&target&&(tab==='gallery'||tab==='anim-mocap')){
      const actor=local.plan.sprites?.characters.find(c=>c.id===target);
      if(actor){local.showClips(false);local.showAssetLibrary(false);local.setActorView({character:actor.id,version:''});local.setMotion({clip:0,from:0,to:0});}
      if(tab==='anim-mocap'&&local.plan.creative?.clips.some(c=>c.id===target)){
        local.showClips(true);local.selectClip(target);
      }
    }
    if (tab === 'ui-hud') {
      if(local && !liveLayout && target) local.selectScreenDesign(target);
      const screen = screens.find(s=>s===target)??(reviewing && local?.plan.reviews.find(r=>r.id===local.reviewId)?.hudScreen);
      if (screen) {local?.setHudScreen(screen);local?.showInGame(false);}
    }
    local?.review(false);
    if (tab === 'bible') {
      if (!local?.chat || target || local.chatPanel || mainWidth <= 690) closeDocks();
      setBibleTarget({ id: target || local?.chapter || '' });
    }
    if (local && tab === 'systems' && target) {
      const owner = local.plan.scenes.find((s) => s.room?.features.some((f) => f.id === target));
      if (target === 'world' || target === 'intelligence' || target === 'story' || target === 'mechanics') {
        local.setStoryMode(target);
        target = null;
      } else if (owner) {
        local.setStoryMode('world');
        local.setRoomMode('room');
        local.selectScene(owner.id);
        local.selectPoint(target);
      } else if (local.plan.intelligence?.decisions.some((d) => d.id === target)) {
        local.setStoryMode('intelligence');
        local.inspect('decisions');
        local.selectSubject(target);
      } else if (local.plan.rules.some((rule) => rule.id === target)) {
        local.setStoryMode('mechanics');
        local.setRule(target);
      } else {
        local.setStoryMode('story');
        local.selectScene(target);
      }
    }
    if (local && tab === 'canvas' && target) {
      const owner = local.editor.latest.current.plan.boards.find((b) => b.cards.some((c) => c.id === target));
      if (owner) {
        local.selectBoard(owner.id);
        local.setSelectedCards([target]);
      }
    }
    if (local && tab === 'canvas' && target && local.editor.latest.current.plan.boards.some((b) => b.id === target)) {
      setBibleDrawerOpen(false);
      local.selectBoard(target);
      local.setSelectedCards([]);
      target = null;
    }
    setActiveTab(tab);
    setHighlightId(target ?? null);
  };
  useEffect(() => {
    if (reviewing) {
      showInspector(false);
      setBibleDrawerOpen(false);
      setQueueDrawerOpen(false);
    }
  }, [reviewing]);
  useEffect(() => {
    const req = local?.canvasRequest;
    if (!req || !local) return;
    if (activeTab !== 'canvas' || local.board !== req.board) navigate('canvas', req.board);
    local.setSelectedCards(req.cards);
    openChat();
  }, [local?.canvasRequest?.token]);
  const analyze=(key?:string)=>{
    if(!local)return;
    closeDocks();
    if(fullReport&&!key){
      const last=returnView.current;
      navigate(last.tab,last.mode);if(last.review)local.openReview(last.review);
    }else{
      local.inspect(key?'impact':'checks');
      local.selectSubject(key??'');navigate('systems','intelligence');
    }
  };
  const inspected3DAsset = useMemo<GalleryAssetItem>(() => {
    const exact = dataset.galleryAssets.find((a) => a.id === inspected3DAssetId);
    if (exact) {
      return exact;
    }
    const gameAsset = dataset.galleryAssets.find((a) => a.gameId === activeGame);
    if (gameAsset) return gameAsset;
    const mechDefault = dataset.galleryAssets.find((a) => a.id === 'sh-mech-v2');
    return mechDefault ?? dataset.galleryAssets[0];
  }, [dataset.galleryAssets, inspected3DAssetId, activeGame]);

  const triggerInfoToast = useCallback((message: string) => {
    if (infoTimerRef.current) window.clearTimeout(infoTimerRef.current);
    setInfoToast(message);
    infoTimerRef.current = window.setTimeout(() => {
      setInfoToast(null);
      infoTimerRef.current = null;
    }, 3200);
  }, []);

  const triggerUndoToast = useCallback((message: string, undo: () => void) => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    const id = Date.now();
    setUndoToast({ id, message, undo });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast((cur) => (cur?.id === id ? null : cur));
      undoTimerRef.current = null;
    }, 5000);
  }, []);

  const handleRunUndo = useCallback(() => {
    if (!undoToast) return;
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const fn = undoToast.undo;
    setUndoToast(null);
    fn();
  }, [undoToast]);

  const handleDismissUndo = useCallback(() => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
      if (infoTimerRef.current) {
        window.clearTimeout(infoTimerRef.current);
      }
    };
  }, []);

  // Sync URL query params cleanly on switch
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!projectsOpen) url.searchParams.delete('projects');
    if (local) {
      url.searchParams.delete('game');
      url.searchParams.delete('start');
      if(spritesOpen&&!reviewing&&local.assetLibrary)url.searchParams.set('asset',local.asset||local.plan.assets?.[0]?.id||'library');
      else url.searchParams.delete('asset');
      if(soundsOpen&&!reviewing&&!local.usesMixer&&!local.usesSoundMix&&local.audioAsset)url.searchParams.set('audio',local.audioAsset.id);
      else url.searchParams.delete('audio');
      if(tasksOpen&&!reviewing&&local.plan.tasks?.some(t=>t.id===local.task))url.searchParams.set('task',local.task);
      else url.searchParams.delete('task');
      if(uiOpen&&!reviewing&&(liveLayout||local.screenDesign))url.searchParams.set('screen',liveLayout?local.hudScreen:local.screenDesign!.id);
      else url.searchParams.delete('screen');
      const layer = liveLayout ? local.hudLayer : local.screenLayer;
      if(uiOpen && !reviewing && layer) url.searchParams.set('layer',layer);
      else url.searchParams.delete('layer');
      if (activeTab === 'canvas' && local.board) url.searchParams.set('board', local.board);
      else url.searchParams.delete('board');
      const showingBible = activeTab === 'bible' || (activeTab === 'canvas' && bibleDrawerOpen);
      if (!reviewing && showingBible && local.plan.sections.some((s) => s.id === local.chapter))
        url.searchParams.set('section', local.chapter);
      else url.searchParams.delete('section');
      const view = reviewing ? 'reviews' : activeTab === 'systems' ? local.storyMode : activeTab;
      url.searchParams.set('view', view);
      const attr = (key: string, value?: string | null | false) => {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      };
      attr('scene', (view === 'world' || view === 'story') && local.scene);
      attr('room', view === 'world' && local.roomMode === 'room' && '1');
      attr('point', view === 'world' && local.roomMode === 'room' && local.point);
      attr('report', view === 'intelligence' && local.insight);
      attr('subject', view === 'intelligence' && local.subject);
      attr('clip', view === 'anim-mocap' && local.usesClips && (local.clip?.id || 'clips'));
      attr('event', view === 'sounds' && local.usesMixer && (local.cue?.id || 'mixer'));
      if (reviewing && local.reviewId) url.searchParams.set('review', local.reviewId);
      else url.searchParams.delete('review');
    } else {
      url.searchParams.delete('project');
      url.searchParams.delete('view');
      url.searchParams.delete('review');
      url.searchParams.set('game', activeGame);
    }
    if (helpOpen && url.searchParams.get('tab') === 'welcome') {
      // Preserve ?tab=welcome while the Welcome Guide is open
    } else {
      url.searchParams.set('tab', local&&activeTab==='systems'?'canvas':activeTab);
    }
    if (!helpOpen) {
      url.searchParams.delete('guide');
    }
    window.history.replaceState({}, '', url.toString());
  }, [
    activeGame, activeTab, helpOpen, local?.reviewId, local?.board, local?.chapter, bibleDrawerOpen,
    reviewing, projectsOpen, uiOpen,liveLayout,local?.screenDesign?.id,local?.screenLayer,local?.audioAsset?.id,local?.hudScreen, local?.hudLayer, tasksOpen, local?.task,
    spritesOpen, local?.asset, local?.assetLibrary, local?.storyMode, local?.scene, local?.roomMode,
    local?.point, local?.insight, local?.subject,
    local?.clip?.id, local?.cue?.id, local?.usesClips, local?.usesMixer,
  ]);

  // Apply Light/Dark class & persist to localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('studio-dark', darkMode);
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('studio:darkMode', darkMode ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  const palette = (actions = false) => {
    actionsOnly(actions);
    setSearchOpen(true);
  };
  const commands: Partial<Record<Shortcut,()=>void>> = {
    search:()=>palette(), actions:()=>palette(true),
    settings:()=>setSettingsOpen(true), keyboard:()=>configureKeys(true),
  };
  if (local) {
    for (const tab of ['bible','canvas','gallery','ui-hud','anim-mocap','sounds','kanban'] as const)
      commands[tab]=()=>navigate(tab);
    commands.intelligence=()=>navigate('systems','intelligence');
    commands.compare=()=>{closeDocks();local.openReview()};
    commands.focus=()=>openChat(true);
    commands.maximize=()=>openChat(true,true);
    if(!isGuest) {
      commands.drafts=()=>manageDrafts(true);
      commands.guide=()=>startGuide(true);
      commands.archive=()=>local.showArchive(true);
      commands.skills=()=>local.showGuidance({});
      commands.detach=()=>{if(!separate.popup) openChat(true,true);detachChat()};
    }
  }
  if (!isGuest) commands.projects=()=>setProjectsOpen(true);
  const target=local && chatTarget(local,activeTab);
  const canLink=target && (target.kind==='section'||target.kind==='document'||target.kind==='asset'||
    (target.kind==='cards' && target.cards.length===1));
  // Commands are opt-in. Never intercept text entry, IME composition, or
  // shortcuts that belong to a dialog or to a popover in this window.
  useEffect(()=>{
    const shortcut=(e:KeyboardEvent)=>{
      if(e.defaultPrevented || helpOpen || libraryOpen || searchOpen)return;
      const command=matchShortcut(e);
      if(!command || !commands[command] || document.querySelector('dialog[open], :popover-open, [aria-modal=true]'))return;
      if(command==='maximize' && (local?.chat || separate.popup))return;
      if(command==='focus' && local?.chat)return;
      if(command==='search' && (e.target as HTMLElement)?.closest?.('[contenteditable="true"]') &&
        e.key.toLowerCase()==='k' && !e.shiftKey && !e.altKey)return;
      e.preventDefault();
      e.stopPropagation();
      if(!e.repeat) commands[command]!();
    };
    window.addEventListener('keydown',shortcut,true);
    return ()=>window.removeEventListener('keydown',shortcut,true);
  });

  // Global undo and Escape. Text editors retain their own undo stacks.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || (e.target as HTMLElement).closest?.('dialog')) return;
      if (
        local &&
        !queueDrawerOpen &&
        !searchOpen &&
        !helpOpen &&
        (e.ctrlKey || e.metaKey) &&
        ['z', 'y'].includes(e.key.toLowerCase()) &&
        !(e.target as HTMLElement).closest?.('input,select,textarea,[contenteditable]')
      ) {
        e.preventDefault();
        local.editor.step(!e.shiftKey && e.key.toLowerCase() === 'z');
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (!local || queueDrawerOpen) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z' &&
        undoToast
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable = tag === 'input' || tag === 'textarea' || Boolean(target?.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          handleRunUndo();
        }
      } else if (e.key === 'Escape') {
        if(focusDrawer && !searchOpen && !helpOpen && !libraryOpen && !askCodexOpen) closeDocks();
        setSearchOpen(false);
        if (helpOpen) {
          setHelpOpen(false);
          setActiveTab(prevTabBeforeWelcomeRef.current);
        }
        setAskCodexOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoToast, handleRunUndo, helpOpen, local, queueDrawerOpen, searchOpen, focusDrawer, libraryOpen, askCodexOpen]);

  // Keep Three.js out of the planning workspace until a 3D demo is opened.
  const watchModels = !local && !reviewing && ['gallery', '3d-inspect', 'anim-mocap'].includes(activeTab);
  useEffect(() => {
    if (!watchModels) return;
    let closed = false;
    let unsubscribe: (() => void) | undefined;
    void import('./components/glbThumbnailEngine').then((queue) => {
      if (closed) return;
      const update = () => setPendingGlbs(queue.getPendingGlbCount());
      unsubscribe = queue.subscribeGlbQueue(update);
      update();
    });
    return () => {
      closed = true;
      unsubscribe?.();
    };
  }, [watchModels]);

  // Wait for fonts + all DOM <img> elements + zero pending Three.js GLB renders (+ 3D inspector ready)!
  useEffect(() => {
    let cancelled = false;
    window.__STUDIO_READY__ = false;

    const checkReady = async () => {
      try {
        await document.fonts.ready;
      } catch {
        // Ignore font readiness failure
      }
      if (cancelled) return;

      const waitImages = () =>
        new Promise<void>((resolve) => {
          const imgs = Array.from(document.querySelectorAll('img'));
          const pending = imgs.filter((img) => !img.complete);
          if (pending.length === 0) {
            resolve();
            return;
          }
          let left = pending.length;
          const done = () => {
            left -= 1;
            if (left <= 0) resolve();
          };
          pending.forEach((img) => {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
          setTimeout(resolve, 4500);
        });

      // Give React frames to mount tab content & kick off GLB loads
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (cancelled) return;

      while(document.querySelector('[data-loading-workspace]')){
        await new Promise(r=>requestAnimationFrame(r));
        if(cancelled)return;
      }
      if(watchModels && pendingGlbs>0)return;
      // If on live 3D Inspector or Animation/Mocap tab, wait for [data-3d-ready="true"]
      if (watchModels && (activeTab === '3d-inspect' || activeTab === 'anim-mocap')) {
        const inspectStart = Date.now();
        while (
          !document.querySelector('[data-3d-ready="true"]') &&
          Date.now() - inspectStart < 15000
        ) {
          await new Promise((r) => setTimeout(r, 100));
          if (cancelled) return;
        }
      }

      // Wait for all <img> (including newly stamped GLB dataUrls)
      await waitImages();
      if (cancelled) return;

      // Final paint tick
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!cancelled) {
        window.__STUDIO_READY__ = true;
      }
    };

    checkReady();
    return () => {
      cancelled = true;
    };
  }, [activeGame, activeTab, inspected3DAssetId, pendingGlbs, helpOpen,watchModels,reviewing]);

  const currentQueue = queuesByGame[activeGame] || [];
  const saveQueue=()=>{
    if(!local||!currentQueue.length)return;
    const rows=queueTasks(currentQueue,local.plan);
    if(rows.length+(local.plan.tasks?.length??0)>500){local.notify(ui('This many notes would exceed 500 tasks.'));return;}
    if(rows.some(t=>t.note.length>12000)){local.notify(ui('Shorten notes to 12,000 characters before saving.'));return;}
    local.edit(p=>({...p,tasks:[...rows,...(p.tasks??[])]}));
    setUndoToast(null);
    navigate('kanban',rows[0].id);
  };

  const handleUpdateAssetDraft = useCallback(
    (assetId: string, segments: InlinePromptSegment[]) => {
      setDraftsByAssetId((prev) => ({
        ...prev,
        [assetId]: segments,
      }));
    },
    []
  );

  const handleAddToReviewQueue = useCallback(
    (entry: {
      targetId?: string;
      targetName: string;
      tab: StudioTab;
      note: string;
      attachments?: AttachedMedia[];
      action?: 'note' | 'revert';
    }) => {
      const newItem: DrawerQueueItem = {
        itemId: `rq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: entry.targetId,
        targetName: entry.targetName,
        tab: entry.tab,
        note: entry.note,
        attachments: entry.attachments ?? [],
        action: entry.action ?? 'note',
        createdAt: 'Just now',
      };
      setQueuesByGame((prev) => ({
        ...prev,
        [activeGame]: [newItem, ...(prev[activeGame] || [])],
      }));
      const gameSnapshot = activeGame;
      const actionLabel =
        entry.action === 'revert'
          ? `Queued revert for ${entry.targetName}`
          : `Added ${entry.targetName} to Queue`;
      triggerUndoToast(actionLabel, () => {
        setQueuesByGame((prev) => ({
          ...prev,
          [gameSnapshot]: (prev[gameSnapshot] || []).filter(
            (item) => item.itemId !== newItem.itemId
          ),
        }));
      });
    },
    [activeGame, triggerUndoToast]
  );

  const handleAddBatchToReviewQueue = useCallback(
    (
      entries: {
        targetId?: string;
        targetName: string;
        tab: StudioTab;
        note: string;
        attachments?: AttachedMedia[];
        action?: 'note' | 'revert';
      }[],
      summaryMessage: string
    ) => {
      if (entries.length === 0) return;
      const now = Date.now();
      const newItems: DrawerQueueItem[] = entries.map((entry, idx) => ({
        itemId: `rq-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: entry.targetId,
        targetName: entry.targetName,
        tab: entry.tab,
        note: entry.note,
        attachments: entry.attachments ?? [],
        action: entry.action ?? 'note',
        createdAt: 'Just now',
      }));
      const gameSnapshot = activeGame;
      setQueuesByGame((prev) => ({
        ...prev,
        [gameSnapshot]: [...newItems, ...(prev[gameSnapshot] || [])],
      }));
      const addedIds = new Set(newItems.map((x) => x.itemId));
      triggerUndoToast(summaryMessage, () => {
        setQueuesByGame((prev) => ({
          ...prev,
          [gameSnapshot]: (prev[gameSnapshot] || []).filter((item) => !addedIds.has(item.itemId)),
        }));
      });
    },
    [activeGame, triggerUndoToast]
  );

  const handleDuplicateQueueItem = (itemId: string) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      const idx = list.findIndex((x) => x.itemId === itemId);
      if (idx < 0) return prev;
      const orig = list[idx];
      const copy: DrawerQueueItem = {
        ...orig,
        itemId: `rq-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetName: `${orig.targetName} (copy)`,
        createdAt: 'Just now',
      };
      list.splice(idx + 1, 0, copy);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleSplitQueueItem = (itemId: string) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      const idx = list.findIndex((x) => x.itemId === itemId);
      if (idx < 0) return prev;
      const orig = list[idx];
      const parts = orig.note.split(/(?<=[.!?])\s+/).filter(Boolean);
      if (parts.length < 2) return prev;
      const firstNote = parts[0];
      const restNote = parts.slice(1).join(' ');
      const updatedFirst: DrawerQueueItem = { ...orig, note: firstNote };
      const splitSecond: DrawerQueueItem = {
        ...orig,
        itemId: `rq-split-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetName: `${orig.targetName} (part 2)`,
        note: restNote,
        createdAt: 'Just now',
      };
      list.splice(idx, 1, updatedFirst, splitSecond);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleUpdateQueueNote = (itemId: string, note: string) => {
    setQueuesByGame((prev) => ({
      ...prev,
      [activeGame]: (prev[activeGame] || []).map((item) =>
        item.itemId === itemId ? { ...item, note } : item
      ),
    }));
  };

  const handleMoveQueueItem = (index: number, direction: -1 | 1) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= list.length) return prev;
      const [moved] = list.splice(index, 1);
      list.splice(targetIdx, 0, moved);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleRemoveQueueItem = (itemId: string) => {
    const gameSnapshot = activeGame;
    const prevList = queuesByGame[gameSnapshot] || [];
    const removedIdx = prevList.findIndex((item) => item.itemId === itemId);
    const removedItem = removedIdx >= 0 ? prevList[removedIdx] : null;
    setQueuesByGame((prev) => ({
      ...prev,
      [gameSnapshot]: (prev[gameSnapshot] || []).filter((item) => item.itemId !== itemId),
    }));
    if (removedItem) {
      triggerUndoToast(`Removed ${removedItem.targetName}`, () => {
        setQueuesByGame((prev) => {
          const list = [...(prev[gameSnapshot] || [])];
          if (list.some((x) => x.itemId === removedItem.itemId)) return prev;
          const insertAt = Math.min(removedIdx, list.length);
          list.splice(insertAt, 0, removedItem);
          return { ...prev, [gameSnapshot]: list };
        });
      });
    }
  };

  const galleryNeedsLookCount = useMemo(
    () =>
      dataset.galleryAssets.filter(
        (a) =>
          a.gameId === activeGame &&
          (a.status === 'needs_look' || a.freshness === 'outdated')
      ).length,
    [dataset.galleryAssets, activeGame]
  );

  const kanbanReviewCount = useMemo(
    () =>
      dataset.tasks.filter(
        (t) => t.gameId === activeGame && t.column === 'review'
      ).length,
    [dataset.tasks, activeGame]
  );

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]'
      }`}
    >
      {/* Top Studio Header Bar */}
      <TopBar
        inspecting={inspecting}
        issues={assessment?.issues.filter(i=>i.level!=='note').length}
        onInspect={()=>{closeDocks();showInspector(!inspecting)}}
        onAnalyze={()=>analyze()}
        onBrief={()=>{
          if(!local)return;
          const range=window.getSelection();
          const main = document.querySelector('main');
          const inside = range?.rangeCount && main?.contains(range.anchorNode) && main.contains(range.focusNode);
          const protectedText = inside && main && Array.from(main.querySelectorAll('[data-human-only="true"], .group:has(> [data-human-only="true"])'))
            .some((el) => range.getRangeAt(0).intersectsNode(el));
          const source = document.activeElement;
          const isSource = source instanceof HTMLTextAreaElement && source.hasAttribute('data-markdown-source');
          const passage = isSource
            ? source.closest('[data-human-only="true"]') ? '' : source.value.slice(source.selectionStart, source.selectionEnd).trim()
            : inside && !protectedText ? range.toString().trim() : '';
          const review=local.reviewOpen?local.plan.reviews.find(r=>r.id===local.reviewId)??local.plan.reviews[0]:undefined;
          local.openBrief({ids:focusedIds(chatTarget(local,activeTab),review),passage});
        }}
        local={local}
        onProjects={() => setProjectsOpen(true)}
        projects={dataset.projects}
        activeGame={activeGame}
        onSelectGame={(game) => {
          setActiveGame(game);
          setHighlightId(null);
          setReturnToGalleryAssetId(null);
          if (activeTab === '3d-inspect') {
            setActiveTab('gallery');
          }
        }}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setHelpOpen(false);
          prevTabBeforeWelcomeRef.current = tab;
          navigate(tab);
        }}
        onSettings={() => setSettingsOpen(true)}
        onOpenSearch={() => palette()}
        onOpenLibrary={() => setLibraryOpen(true)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        masterMuted={masterMuted}
        onToggleMasterMute={() => setMasterMuted((v) => !v)}
        askCodexOpen={local ? chatVisible : askCodexOpen}
        onToggleAskCodex={(panel) => {
          if (local) {
            if (local.chat && !panel) local.showChat(false);
            else openChat(true, panel);
          } else setAskCodexOpen((v) => !v);
        }}
        reviewQueueCount={currentQueue.length}
        queueOpen={queueDrawerOpen}
        onOpenReviewQueue={toggleQueue}
        bibleDrawerOpen={bibleDrawerOpen && activeTab !== 'bible'}
        onToggleBibleDrawer={toggleBible}
        onOpenModuleTour={() => setTourOpenNonce((n) => n + 1)}
        onNotifyPlaytest={triggerInfoToast}
        galleryNeedsLookCount={local ? 0 : galleryNeedsLookCount}
        kanbanReviewCount={local ? local.plan.tasks?.filter(t=>t.status==='review').length??0 : kanbanReviewCount}
      />

      {local && !isGuest && firstSteps && !local.chatPanel && <FirstSteps start={()=>startGuide(true)} close={()=>offerSteps(false)}/>}
      {local && !isGuest && gettingStarted && <GettingStarted w={local}
        close={()=>{offerSteps(false);startGuide(false)}}
        go={tab=>{closeDocks();navigate(tab)}}
        keys={()=>configureKeys(true)}/>}
      {providers.open && <Providers w={local} back={()=>{providers.show(false);setSettingsOpen(true)}}/>}
      {settingsOpen && (
        <Settings guidance={local && !isGuest ? () => local.showGuidance({}) : undefined}
          reading={reading} setReading={setReading}
          keyboard={()=>configureKeys(true)}
          drafts={local && !isGuest ? ()=>manageDrafts(true) : undefined}
          plugins={local ? () => local.showPlugins(true) : undefined} dark={darkMode} toggle={() => setDarkMode(v => !v)} close={() => setSettingsOpen(false)} />
      )}
      {keyboard && <Suspense fallback={null}><KeyboardSettings close={()=>configureKeys(false)}
        back={()=>{configureKeys(false);setSettingsOpen(true)}}/></Suspense>}
      {showDrafts && local && !isGuest && <Suspense fallback={null}>
        <DraftManager project={local.id} close={()=>manageDrafts(false)}/>
      </Suspense>}
      {sharing.open && <Collaboration w={local} />}
      {local && sharing.room?.project === local.id &&
        sharing.room.members.filter((m) => m.online && (m.role === 'host' || m.role === 'editor')).length > 1 &&
        <LivePointers room={sharing.room.id} project={local.id} share={sharing.shareCursor} />}
      {projectsOpen && !isGuest && (
        <ProjectPicker local={local} close={() => setProjectsOpen(false)} startupError={startupError} />
      )}
      {local && (
        <>
          <SaveIssue local={local} />
          <WorkspaceReferences w={local} navigate={navigate} />
          {local.archive && !isGuest && <Suspense fallback={null}><ProjectArchive w={local}/></Suspense>}
          {local.guidance && !isGuest && <Suspense fallback={null}>
            <ProjectGuidance w={local} intent={local.guidance} go={(id) => navigate('bible', id)} />
          </Suspense>}
          {local.artSetup && <DirectionDialog w={local} navigate={navigate} />}
          {local.boardPanelState && (
            <CardActivity key={JSON.stringify(local.boardPanelState)} w={local} navigate={navigate} />
          )}
          {local.newBoard&&<BoardDialog w={local} navigate={navigate}/>}
          {local.author&&<ObjectDialog w={local} navigate={navigate}/>}

          <OnFirstOpen open={local.deliveryOpen}><EngineDelivery w={local}/></OnFirstOpen>
          {local.pluginsOpen && <Suspense fallback={null}><Plugins w={local}/></Suspense>}
          {local.deciding && (
            <RecordDecision
              w={local}
              show={(id) => {
                closeDocks();
                local.selectSubject(id);
                local.inspect('decisions');
                navigate('systems', 'intelligence');
              }}
            />
          )}
          {local.brief&&<Suspense fallback={null}><Brief plan={local.contextPlan} hud={local.project.connection?.hud} initial={local.brief}
            close={()=>local.openBrief(undefined)} stage={text=>{local.openBrief(undefined);local.attach(undefined);local.stageBrief(text);openChat()}}/></Suspense>}
          {local.implementation && !isGuest && <Suspense fallback={null}>
            <GameCode w={local} initial={local.implementation} close={()=>local.implement(undefined)}/>
          </Suspense>}
          {local.taskIntent&&<NewTask w={local} intent={local.taskIntent} show={id=>navigate('kanban',id)}/>}
          {local.overview && (
            <Overview
              openPlanning={mode=>{local.showOverview(false);closeDocks();navigate('systems',mode)}}
              local={local}
              close={() => local.showOverview(false)}
              openProjects={() => {
                local.showOverview(false);
                setProjectsOpen(true);
              }}
            />
          )}
          {local.engine.panel}
        </>
      )}
      {!local && activeTab === 'gallery' && (
        <div className="studio-demo-notice">
          <b>{ui('Assets · Demo')}</b>
          <span>{ui('Open a local project to create character sprites')}</span>
          <button type="button" onClick={() => setProjectsOpen(true)}>{ui('Open project')}</button>
        </div>
      )}
      {!local && activeTab === 'ui-hud' && (
        <div className="studio-demo-notice">
          <b>{ui('UI demo')}</b>
          <button type="button" disabled={openingUI} onClick={openHotaruUI}>
            {openingUI ? ui('Opening…') : ui('Open Hotaru Crossing in Game UI')}
          </button>
        </div>
      )}
      {/* Main Active Studio Workspace + Docked Push-Aside Review Queue */}
      <main ref={mainRef} data-chat-panel={local?.chatPanel || undefined} className="relative isolate flex-1 flex min-h-0 overflow-hidden">
        <WorkspaceGuard w={local} view={reviewing?'reviews':activeTab}>
        {local && reviewing ? (
          <LocalReview
            local={local}
            back={() => local.review(false)}
            openHud={(screen) => {closeDocks();navigate('ui-hud',screen)}}
            jump={(type, key) => navigate(type === 'section' ? 'bible' : 'systems', key)}
            character={(blob) => {
              closeDocks();
              local.showAssetLibrary(false);
              setReferenceArt(blob);
              navigate('gallery');
            }}
            attach={openChat}
          />
        ) : (
          <div data-workspace-view inert={focusDrawer || local?.chatPanel} className={`flex-1 flex min-w-0 min-h-0 overflow-hidden ${focusDrawer ? 'absolute inset-0 -z-10' : ''}`}>
            <Suspense
              fallback={
                <div role="status" data-loading-workspace className="m-auto text-xs text-slate-500">
                  {ui('Opening workspace…')}
                </div>
              }
            >
              {local && (activeTab === 'canvas' || (activeTab === 'systems' && !fullReport)) && (
                <CanvasNav
                  w={local}
                  cards={activeTab === 'canvas'}
                  navigate={navigate}
                  dark={darkMode}
                  width={mainWidth - (docked && !focusDrawer ? dockSize : 0)}
                />
              )}
              {activeTab === 'canvas' && <div className="cx-surface">
                {local&&<BoardActions w={local} navigate={navigate} inspect={()=>{closeDocks();showInspector(true)}}/>}
                <IdeasCanvasTab
                  onDemoFlow={()=>navigate('systems')}
                  onOpenSource={(kind,id)=>navigate(kind==='section'?'bible':kind==='asset'?'gallery':'systems',id)}
                  local={local}
                  dataset={dataset}
                  activeProject={projectMeta}
                  highlightNodeId={highlightId}
                  masterMuted={masterMuted}
                  darkMode={darkMode}
                  reviewQueueCount={currentQueue.length}
                  onAddToReviewQueue={handleAddToReviewQueue}
                  onOpenReviewQueue={() => {
                    closeDocks();
                    setQueueDrawerOpen(true);
                  }}
                  onOpenGameBible={openBibleBeside}
                />
              </div>}

              {activeTab === 'bible' && (
                <GameBibleTab
                  hideDirection={queueDrawerOpen}
                  local={local}
                  dataset={dataset}
                  activeGame={activeGame}
                  currentTab={activeTab}
                  darkMode={darkMode}
                  masterMuted={masterMuted}
                  onPlacement={key=>{closeDocks();navigate('systems',key)}}
                  onScreen={key=>{closeDocks();navigate('ui-hud',key)}}
                  onJumpToCanvasNode={(nodeId) => {
                    navigate('canvas', nodeId);
                  }}
                  onAddToReviewQueue={handleAddToReviewQueue}
                  sectionTarget={bibleTarget}
                />
              )}

              {local && spritesOpen && local.assetLibrary && <AssetLibrary w={local} darkMode={darkMode}/>}
              {local && spritesOpen && !local.assetLibrary && (
                <Characters
                  local={local}
                  reference={referenceArt}
                  clearReference={() => setReferenceArt(undefined)}
                />
              )}
              {!local && activeTab === 'gallery' && (
                <GalleryTab
                  dataset={dataset}
                  activeGame={activeGame}
                  activeProject={activeProject}
                  highlightAssetId={highlightId}
                  preferredAssetId={returnToGalleryAssetId}
                  draftsByAssetId={draftsByAssetId}
                  onUpdateAssetDraft={handleUpdateAssetDraft}
                  darkMode={darkMode}
                  onAddToReviewQueue={handleAddToReviewQueue}
                  onInspect3DModel={(asset, options) => {
                    setInspected3DAssetId(asset.id);
                    setInspectStartInMarkup(options?.startInMarkup ?? true);
                    setActiveTab('3d-inspect');
                  }}
                />
              )}

              {!local && activeTab === '3d-inspect' && inspected3DAsset && (
                <Model3DInspectorTab
                  dataset={dataset}
                  asset={inspected3DAsset}
                  draftsByAssetId={draftsByAssetId}
                  onUpdateAssetDraft={handleUpdateAssetDraft}
                  initialMarkupMode={inspectStartInMarkup}
                  darkMode={darkMode}
                  onBackToGallery={() => {
                    if (inspected3DAsset.gameId !== activeGame) {
                      setActiveGame(inspected3DAsset.gameId);
                    }
                    setReturnToGalleryAssetId(inspected3DAsset.id);
                    setActiveTab('gallery');
                  }}
                  onAddToReviewQueue={handleAddToReviewQueue}
                />
              )}

              {uiOpen && local && (liveLayout
                ? <GameUI local={local} darkMode={darkMode} />
                : <ScreenDesigns w={local} openBible={id=>navigate('bible',id)} />
              )}
              {!local && activeTab === 'ui-hud' && (
                <UiHudPreviewTab
                  activeGame={activeGame}
                  activeProject={activeProject}
                  darkMode={darkMode}
                  onAddToReviewQueue={handleAddToReviewQueue}
                />
              )}

              {local && planning && (
                local.storyMode === 'world'
                  ? <WorldEditor w={local} navigate={navigate} chat={() => openChat()} />
                  : <IntelligenceView back={()=>analyze()} w={local} navigate={navigate} chat={() => openChat()} />
              )}
              {activeTab === 'systems' && !planning && (
                <SystemsStoryTab
                  local={local}
                  activeGame={activeGame}
                  activeProject={projectMeta}
                  darkMode={darkMode}
                  masterMuted={masterMuted}
                  onAddToReviewQueue={handleAddToReviewQueue}
                />
              )}

              {motionOpen && local && (local.usesClips
                ? <Creative w={local} mode="clip" go={navigate}/>
                : <Animations local={local} darkMode={darkMode} assets={()=>{local.showAssetLibrary(false);navigate('gallery')}}/>
              )}
              {!local && activeTab === 'anim-mocap' && (
                <AnimationMocapTab
                  activeGame={activeGame}
                  activeProject={activeProject}
                  darkMode={darkMode}
                  onAddToReviewQueue={handleAddToReviewQueue}
                />
              )}

              {tasksOpen&&local&&<Tasks w={local} darkMode={darkMode} dock={docked} closeDocks={closeDocks} navigate={navigate} discuss={()=>openChat()}/>}
              {!local && activeTab === 'kanban' && (
                <KanbanOfficeTab
                  docked={docked}
                  showTask={closeDocks}
                  dataset={dataset}
                  activeGame={activeGame}
                  highlightTaskId={highlightId}
                  darkMode={darkMode}
                  onAddToReviewQueue={handleAddToReviewQueue}
                  onTriggerUndoToast={triggerUndoToast}
                  onJumpToResult={(tab, targetId) => {
                    navigate(tab, targetId);
                  }}
                />
              )}

              {soundsOpen && local && (local.usesMixer
                ? <Creative w={local} mode="cue" go={navigate}/>
                : local.usesSoundMix
                ? <Sounds local={local} darkMode={darkMode}/>
                : <AssetLibrary w={local} darkMode={darkMode} audioOnly />
              )}
              {!local && activeTab === 'sounds' && (
                <SoundsLabTab
                  dataset={dataset}
                  activeGame={activeGame}
                  activeProject={activeProject}
                  highlightSoundId={highlightId}
                  masterMuted={masterMuted}
                  onToggleMasterMute={() => setMasterMuted((v) => !v)}
                  darkMode={darkMode}
                  onAddToReviewQueue={handleAddToReviewQueue}
                />
              )}
            </Suspense>
          </div>
        )}

        </WorkspaceGuard>
        {focusDrawer && !local?.chatPanel && (
          <button type="button" aria-label={ui('Return to the workspace')} title="Esc"
            className="flex-1 cursor-pointer bg-slate-950/55" onClick={closeDocks} />
        )}
        {local && (
          <>
            {inspecting && <>
              <ResizeHandle side="left" {...dock} onResize={setInspectorWidth} onReset={resetInspector}
                darkMode={darkMode} ariaLabel={ui('Resize selection inspector')} />
              <Inspector width={dock.width} w={local} tab={activeTab} report={assessment} navigate={navigate}
                close={() => showInspector(false)} analyze={analyze} chat={() => openChat(true)} />
            </>}
            {local.chat && !local.chatPanel && (
              <ResizeHandle
                side="left"
                {...dock}
                onResize={setChatWidth}
                onReset={() => setChatWidth(372)}
                darkMode={darkMode}
                ariaLabel={ui('Resize Studio chat')}
              />
            )}
            <ChatSurface popup={separate.popup} visible={chatVisible} width={dock.width}>
              <WorkspaceGuard w={local} view={!chatVisible?'closed':local.chatPanel||separate.popup?'panel':'dock'}
                close={()=>{if(separate.popup)separate.restore();local.showChat(false)}}>
              <OnFirstOpen open={chatVisible}>
              <Chat
                popup={separate.popup}
                popupBlocked={separate.blocked}
                dismissBlocked={separate.dismiss}
                detachChat={detachChat}
                guidanceDialog={intent=>{window.focus();local.showGuidance(intent)}}
                resumeTask={local.resumeTask}
                clearStep={local.requestStep}
                workspace={reviewing ? 'review' : activeTab}
                canvasRequest={local.canvasRequest}
                clearCanvasRequest={() => local.requestCanvasChat(undefined)}
                remember={(title,note,subject,review)=>{
                  const first=subject?.kind==='cards'&&subject.cards.length===1?local.plan.boards.find(b=>b.id===subject.id)?.cards.find(c=>c.id===subject.cards[0]):undefined;
                  const section=subject?.kind==='section'?subject.id:local.plan.sections.find(s=>s.id===first?.reference)?.id;
                  const sources=subject?.kind==='cards'?subject.cards:subject&&['board','asset','task'].includes(subject.kind)&&'id' in subject?[subject.id]:[];
                  local.decide({section,scene:subject?.kind==='scene'?subject.id:undefined,remember:{title,note,sources:review?[...sources,review]:sources}});
                }}
                staged={local.staged}
                stage={local.stageBrief}
                brief={(reply,checks)=>local.openBrief(reply?{ids:[],passage:reply,criteria:checks?.join('\n')}:{ids:focusedIds(chatTarget(local,activeTab),local.reviewOpen?local.plan.reviews.find(r=>r.id===local.reviewId):undefined)})}
                editor={local.editor}
                open={chatVisible}
                maximized={local.chatPanel || !!separate.popup}
                showChat={separate.popup ? separate.restore : local.showChat}
                close={() => {
                  if (separate.popup) { separate.restore(); return; }
                  returnToChatButton.current = true;
                  local.showChat(false);
                }}
                target={target}
                task={(intent,target)=>local.startTask({
                  ...intent,target:intent.target??taskLink(target),
                  sourceCards:target?.kind==='cards'?target.cards:undefined
                })}
                selection={reviewing || (uiOpen && local.plan.reviews.some(r=>r.id===local.attachment?.review&&r.hudScreen===local.hudScreen))?local.attachment:undefined}
                jump={change=>{
                  closeDocks();
                  if(change.kind==='overview'){local.showOverview(true);return;}
                  if(change.kind==='asset') local.reviewAssetPrompt(change.action==='prompt'?change.id:undefined);
                  if(change.kind==='animation'){
                    const c=local.plan.sprites?.characters.find(c=>c.versions.some(v=>v.id===change.id));
                    if(c){local.showClips(false);local.setActorView({character:c.id,version:change.id});}
                  }
                  navigate(change.tab,change.id);
                }}
                openScreen={(screen,layer)=>{navigate('ui-hud');local.setHudScreen(screen);local.setHudLayer(layer);local.showInGame(false);}}
                implement={isGuest ? undefined : (section,prompt)=>local.implement({section,prompt})}
                engine={local.engine}
                setSelection={local.attach}
                busy={local.setAgentBusy}
                go={id => {
                  if (local.chatPanel) closeDocks();
                  local.openReview(id);
                }}
              />
              </OnFirstOpen>
              </WorkspaceGuard>
            </ChatSurface>
          </>
        )}

        {/* Docked Slide-Over Game Bible Drawer (Right-to-Left beside any workspace!) */}
        {bibleDrawerOpen && activeTab !== 'bible' && (
          <div className="flex h-full shrink-0">
            <ResizeHandle
              side="left"
              {...dock}
              onResize={setBibleDrawerWidth}
              onReset={resetBibleDrawer}
              darkMode={darkMode}
              ariaLabel={ui('Resize Game Bible drawer')}
            />
            <div
              style={{ width: dock.width }}
              className={`shrink-0 h-full flex flex-col border-l shadow-xl overflow-hidden ${
                darkMode ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-200'
              }`}
            >
              <Suspense fallback={null}><GameBibleTab
                local={local}
                dataset={dataset}
                activeGame={activeGame}
                currentTab={activeTab}
                darkMode={darkMode}
                masterMuted={masterMuted}
                dockedMode
                onCloseDocked={() => setBibleDrawerOpen(false)}
                onExpandFullPage={() => {
                  setBibleDrawerOpen(false);
                  navigate('bible');
                }}
                onPlacement={key=>{closeDocks();navigate('systems',key)}}
                onScreen={key=>{closeDocks();navigate('ui-hud',key)}}
                  onJumpToCanvasNode={(nodeId) => {
                  navigate('canvas', nodeId);
                }}
                onAddToReviewQueue={handleAddToReviewQueue}
                sectionTarget={bibleTarget}
              /></Suspense>
            </div>
          </div>
        )}

        {/* Docked Push-Aside Review Queue Panel (No Backdrop Blur!) */}
        <OnFirstOpen open={queueDrawerOpen}>
        <ReviewQueueDrawer
          panel={dock}
          onResize={setQueueWidth}
          onReset={resetQueue}
          privateProject={!!local}
          saveTasks={local?saveQueue:undefined}
          open={queueDrawerOpen}
          onClose={() => setQueueDrawerOpen(false)}
          activeProject={projectMeta}
          items={currentQueue}
          activeBatch={activeBatch}
          onUpdateNote={handleUpdateQueueNote}
          onMoveItem={handleMoveQueueItem}
          onRemoveItem={handleRemoveQueueItem}
          onDuplicateItem={handleDuplicateQueueItem}
          onSplitItem={handleSplitQueueItem}
          onJumpToKanban={(taskId) => {
            setActiveTab('kanban');
            if (taskId) setHighlightId(taskId);
          }}
          onAddToReviewQueue={handleAddToReviewQueue}
          onAddBatchToReviewQueue={handleAddBatchToReviewQueue}
          darkMode={darkMode}
        />
        </OnFirstOpen>
      </main>

      {/* Global Ctrl+K Quick-Jump Palette */}
      {searchOpen && <Suspense fallback={null}><CommandPalette
        commands={commands}
        actionsOnly={actionSearch}
        link={canLink ? ()=>linkSelection(target) : undefined}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        dataset={dataset}
        activeGame={activeGame}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        local={local}
        onToggleQueue={toggleQueue}
        onOpenWelcome={() => {
          if(local && !isGuest){startGuide(true);return}
          prevTabBeforeWelcomeRef.current = activeTab;
          setHelpOpen(true);
        }}
        onNavigate={({ game, tab, selectId }) => {
          if (game && !local) setActiveGame(game);
          navigate(tab,selectId);
        }}
      /></Suspense>}

      {/* Start Here · Studio & Proven Method Modal */}
      <HelpModal
        open={helpOpen}
        onClose={() => {
          setHelpOpen(false);
          setActiveTab(prevTabBeforeWelcomeRef.current);
        }}
        onSelectTab={(tab) => {
          prevTabBeforeWelcomeRef.current = tab;
          navigate(tab);
        }}
        darkMode={darkMode}
      />

      {libraryOpen && <Suspense fallback={null}><ResourceLibrary dark={darkMode} close={() => setLibraryOpen(false)} /></Suspense>}

      {/* Clickable Ask Codex Anything Micro-Popover */}
      <AskCodexPopover
        open={askCodexOpen}
        onClose={() => setAskCodexOpen(false)}
        activeProject={activeProject}
        darkMode={darkMode}
        onQueueQuestion={(q) =>
          handleAddToReviewQueue({
            targetName: 'Ask Codex Question',
            tab: activeTab,
            note: q,
            attachments: [],
            action: 'note',
          })
        }
      />

      {/* Global Click-to-Preview Lightbox for Images & Attached Files */}
      <MediaLightbox />

      {/* Per-Module First-Visit Product Tour (reopen pill lives cleanly in TopBar) */}
      <ModuleTour
        local={local}
        tab={activeTab}
        darkMode={darkMode}
        manualOpenNonce={tourOpenNonce}
        hideFloatingReopen
        autoShowOnFirstVisit={false}
      />

      {/* Top-Center Playtest Info Toast (Never covers bottom toolbars!) */}
      {infoToast && !undoToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-xl border shadow-xl text-[12px] ${
            darkMode
              ? 'bg-emerald-950 border-emerald-700 text-emerald-100'
              : 'bg-[#111827] border-slate-800 text-white'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="font-medium">{infoToast}</span>
        </div>
      )}

      {/* 5-Second Undo (Ctrl+Z) Toast — Anchored Top-Center (Zero Toolbar Overlap!) */}
      {undoToast && (
        <div
          key={undoToast.id}
          role="status"
          aria-live="polite"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-3.5 py-2 rounded-xl border shadow-xl text-[12px] ${
            darkMode
              ? 'bg-white border-slate-200 text-[#111827]'
              : 'bg-[#111827] border-slate-800 text-white'
          }`}
        >
          <span className="font-medium max-w-[300px] truncate">{undoToast.message}</span>
          <button
            type="button"
            onClick={handleRunUndo}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'bg-[#111827] text-white hover:bg-[#1f2937]'
                : 'bg-white text-[#111827] hover:bg-slate-100'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{ui('Undo (Ctrl+Z)')}</span>
          </button>
          <button
            type="button"
            onClick={handleDismissUndo}
            aria-label={ui('Dismiss notification')}
            className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'text-slate-500 hover:text-slate-900'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
