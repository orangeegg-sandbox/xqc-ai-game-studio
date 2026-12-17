import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  Circle,
  Coins,
  Columns2,
  Compass,
  Flame,
  Home,
  LayoutGrid,
  MapPin,
  Move,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Square,
  Trash2,
  Trophy,
  Undo2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { GameId, GameProjectMeta, InlinePromptSegment } from '../types/studio';
import type { StudioTab } from '../components/TopBar';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle } from '../components/ResizeHandle';

type AddToReviewQueueFn = (entry: {
  targetId?: string;
  targetName: string;
  tab: StudioTab;
  note: string;
  attachments: AttachedMedia[];
  action: 'note' | 'revert';
}) => void;

interface UiHudPreviewTabProps {
  activeGame: GameId;
  activeProject: GameProjectMeta;
  darkMode: boolean;
  onAddToReviewQueue: AddToReviewQueueFn;
}

type UiScreenId =
  | 'll-hud'
  | 'll-wheel'
  | 'll-almanac'
  | 'll-title'
  | 'll-pause'
  | 'll-victory'
  | 'sh-hud'
  | 'sh-select'
  | 'sh-title'
  | 'sh-pause'
  | 'sh-stats';

type UiStateMode = 'normal' | 'low' | 'boss' | 'gamepad';
type StyleVariant = 'current' | 'alt';
type HudDrawTool = 'freehand' | 'circle' | 'rect' | 'arrow' | 'pin';

type ScreenFlowGroup = 'In-Game HUD' | 'Menus & Overlays' | 'Post-Match / Endgame';

const SCREEN_FLOW_ORDER: ScreenFlowGroup[] = [
  'In-Game HUD',
  'Menus & Overlays',
  'Post-Match / Endgame',
];

interface ScreenDef {
  id: UiScreenId;
  label: string;
  flowGroup: ScreenFlowGroup;
  widgets: { id: string; label: string }[];
  defaultWidgetId: string;
}

interface BackdropOption {
  id: string;
  label: string;
  image?: string;
  cropStyle?: React.CSSProperties;
}

interface StrokePoint {
  x: number;
  y: number;
}

interface DrawnStroke {
  id: string;
  kind: HudDrawTool;
  points: StrokePoint[];
  pinIndex?: number;
  tag?: string;
}

interface WidgetOffset {
  dx: number;
  dy: number;
}

const TEXT_SCALE_STEPS = [1, 1.15, 1.3] as const;

const LAST_LANTERN_SCREENS: ScreenDef[] = [
  {
    id: 'll-hud',
    label: 'In-Game HUD',
    flowGroup: 'In-Game HUD',
    defaultWidgetId: 'tower-panel',
    widgets: [
      { id: 'lantern-health', label: 'Lantern Health & Wave' },
      { id: 'gold-counter', label: 'Gold & Ember Counter' },
      { id: 'tower-panel', label: 'Tower Upgrade Panel' },
      { id: 'build-bar', label: 'Tower Build Bar' },
    ],
  },
  {
    id: 'll-wheel',
    label: 'Tower Build Wheel',
    flowGroup: 'In-Game HUD',
    defaultWidgetId: 'wheel-ring',
    widgets: [
      { id: 'wheel-ring', label: 'Radial Tower Ring' },
      { id: 'wheel-cost', label: 'Build Cost Callout' },
      { id: 'gold-counter', label: 'Gold & Ember Counter' },
    ],
  },
  {
    id: 'll-almanac',
    label: 'Relic & Wave Almanac',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'almanac-sheet',
    widgets: [
      { id: 'almanac-sheet', label: 'Enemy Weakness Sheet' },
      { id: 'almanac-tabs', label: 'Category Tabs' },
      { id: 'almanac-relic', label: 'Equipped Relic Card' },
    ],
  },
  {
    id: 'll-title',
    label: 'Title Screen',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'title-actions',
    widgets: [
      { id: 'title-logo', label: 'Title Lockup' },
      { id: 'title-actions', label: 'Primary Menu Stack' },
      { id: 'title-audio', label: 'Master Volume Strip' },
    ],
  },
  {
    id: 'll-pause',
    label: 'Pause Menu',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'pause-card',
    widgets: [
      { id: 'pause-card', label: 'Pause Action Card' },
      { id: 'pause-audio', label: 'Audio Sliders' },
    ],
  },
  {
    id: 'll-victory',
    label: 'Victory · Beacon Lit',
    flowGroup: 'Post-Match / Endgame',
    defaultWidgetId: 'victory-card',
    widgets: [
      { id: 'victory-card', label: 'Run Summary Panel' },
      { id: 'victory-cta', label: 'Next Biome CTA' },
    ],
  },
];

const SPACE_HOOPS_SCREENS: ScreenDef[] = [
  {
    id: 'sh-hud',
    label: 'Match HUD & Shot Clock',
    flowGroup: 'In-Game HUD',
    defaultWidgetId: 'scoreboard',
    widgets: [
      { id: 'scoreboard', label: 'Scoreboard & Shot Clock' },
      { id: 'stamina-bar', label: 'Stamina & Boost Meter' },
      { id: 'shot-meter', label: 'Shot Timing Meter' },
      { id: 'move-prompts', label: 'Action Prompts' },
    ],
  },
  {
    id: 'sh-select',
    label: 'Player & Mech Select',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'roster-cards',
    widgets: [
      { id: 'roster-cards', label: 'Fighter Cards' },
      { id: 'court-badge', label: 'Arena Selector' },
    ],
  },
  {
    id: 'sh-title',
    label: 'Title Screen',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'sh-title-cta',
    widgets: [
      { id: 'sh-title-logo', label: 'Space Hoops Title' },
      { id: 'sh-title-cta', label: 'Mode Stack' },
      { id: 'sh-title-vol', label: 'Master Volume Strip' },
    ],
  },
  {
    id: 'sh-pause',
    label: 'Pause & Controls',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'sh-pause-card',
    widgets: [
      { id: 'sh-pause-card', label: 'Pause Menu Card' },
      { id: 'sh-controls', label: 'Control Legend' },
    ],
  },
  {
    id: 'sh-stats',
    label: 'Post-Match Stats',
    flowGroup: 'Post-Match / Endgame',
    defaultWidgetId: 'sh-boxscore',
    widgets: [
      { id: 'sh-boxscore', label: 'Match Box Score' },
      { id: 'sh-rematch', label: 'Instant Rematch Bar' },
    ],
  },
];

const LAST_LANTERN_BACKDROPS: BackdropOption[] = [
  { id: 'night', label: 'Night', image: '/assets/last-lantern/layers-5-film.webp' },
  { id: 'day', label: 'Day', image: '/assets/last-lantern/grade-marigold-after.webp' },
  { id: 'dark', label: 'Dark' },
];

const SPACE_HOOPS_BACKDROPS: BackdropOption[] = [
  {
    id: 'court',
    label: 'Court',
    image: '/assets/space-hoops/court.jpg',
    cropStyle: {
      backgroundImage: "url('/assets/space-hoops/court.jpg')",
      backgroundSize: '225% 138%',
      backgroundPosition: '95% 69%',
      backgroundRepeat: 'no-repeat',
    },
  },
  {
    id: 'orbital',
    label: 'Orbital Bay',
    image: '/assets/space-hoops/fixes.jpg',
    cropStyle: {
      backgroundImage: "url('/assets/space-hoops/fixes.jpg')",
      backgroundSize: '226% 274%',
      backgroundPosition: '95% 15%',
      backgroundRepeat: 'no-repeat',
    },
  },
  { id: 'dark', label: 'Dark' },
];

function renderScreenIcon(id: UiScreenId) {
  const cls = 'w-3.5 h-3.5 shrink-0 opacity-75';
  switch (id) {
    case 'll-hud':
    case 'sh-hud':
      return <LayoutGrid className={cls} />;
    case 'll-wheel':
      return <Compass className={cls} />;
    case 'll-almanac':
      return <BookOpen className={cls} />;
    case 'll-title':
    case 'sh-title':
      return <Home className={cls} />;
    case 'll-pause':
    case 'sh-pause':
      return <Pause className={cls} />;
    case 'll-victory':
      return <Trophy className={cls} />;
    case 'sh-select':
      return <Users className={cls} />;
    case 'sh-stats':
      return <BarChart3 className={cls} />;
  }
}

function makeHandCirclePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  wobble = 4
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2.08 - 0.35;
    const jitterX = Math.sin(i * 1.7) * wobble;
    const jitterY = Math.cos(i * 1.3) * (wobble * 0.8);
    pts.push({
      x: cx + Math.cos(t) * rx + jitterX,
      y: cy + Math.sin(t) * ry + jitterY,
    });
  }
  return pts;
}

function getSeedStroke(game: GameId): DrawnStroke {
  if (game === 'last-lantern') {
    return {
      id: 'seed-ll-tower',
      kind: 'freehand',
      points: makeHandCirclePoints(828, 276, 158, 92, 3.6),
      tag: 'Circled: Tower Upgrade Panel',
    };
  }
  return {
    id: 'seed-sh-scoreboard',
    kind: 'freehand',
    points: makeHandCirclePoints(500, 50, 156, 38, 2.8),
    tag: 'Circled: Scoreboard & Shot Clock',
  };
}

function getDefaultSegmentsForWidget(
  game: GameId,
  screen: ScreenDef,
  widget: { id: string; label: string }
): InlinePromptSegment[] {
  if (game === 'last-lantern' && screen.id === 'll-hud' && widget.id === 'tower-panel') {
    return [
      { type: 'text', text: 'Turn the red-circled tower panel ' },
      {
        type: 'media',
        mediaName: 'hud-tower-card-markup.png',
        mediaSize: '94 KB',
        mediaUrl: '/assets/last-lantern/tower-levels.webp',
      },
      {
        type: 'text',
        text: ' into aged parchment, and make the Gold counter 20% bigger.',
      },
    ];
  }
  if (game === 'space-hoops' && screen.id === 'sh-hud' && widget.id === 'scoreboard') {
    return [
      { type: 'text', text: 'Boost contrast on the circled shot clock ' },
      {
        type: 'media',
        mediaName: 'hud-shotclock-markup.png',
        mediaSize: '88 KB',
        mediaUrl: '/assets/space-hoops/guard-views.webp',
      },
      {
        type: 'text',
        text: ' during the final 3 seconds, and nudge the boost bar slightly inward.',
      },
    ];
  }
  if (game === 'last-lantern') {
    return [
      {
        type: 'text',
        text: `Refine "${widget.label}" on ${screen.label} — keep crisp legibility at 1080p stream scale and warm firelight contrast.`,
      },
    ];
  }
  return [
    {
      type: 'text',
      text: `Tune "${widget.label}" on ${screen.label} — keep high-contrast arcade clarity during fast 1v1 play.`,
    },
  ];
}

function pointsToSvgPath(points: StrokePoint[]): string {
  if (points.length === 0) return '';
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

export const UiHudPreviewTab: React.FC<UiHudPreviewTabProps> = ({
  activeGame,
  activeProject,
  darkMode,
  onAddToReviewQueue,
}) => {
  const screens = activeGame === 'last-lantern' ? LAST_LANTERN_SCREENS : SPACE_HOOPS_SCREENS;
  const backdrops = activeGame === 'last-lantern' ? LAST_LANTERN_BACKDROPS : SPACE_HOOPS_BACKDROPS;

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(224);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(360);
  const [screenSearch, setScreenSearch] = useState<string>('');
  const [activeScreenId, setActiveScreenId] = useState<UiScreenId>(screens[0].id);
  const [backdropId, setBackdropId] = useState<string>(backdrops[0].id);
  const [uiState, setUiState] = useState<UiStateMode>('normal');
  const [styleVariant, setStyleVariant] = useState<StyleVariant>('current');
  const [swipeCompare, setSwipeCompare] = useState<boolean>(false);
  const [swipePct, setSwipePct] = useState<number>(50);
  const [textScaleIdx, setTextScaleIdx] = useState<number>(0);

  const [activeDrawTool, setActiveDrawTool] = useState<HudDrawTool | null>(null);
  const [strokesByScreen, setStrokesByScreen] = useState<Record<string, DrawnStroke[]>>(() => ({
    'll-hud': [getSeedStroke('last-lantern')],
    'sh-hud': [getSeedStroke('space-hoops')],
  }));
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(
    screens[0].defaultWidgetId
  );
  const [draftsByKey, setDraftsByKey] = useState<Record<string, InlinePromptSegment[]>>(() => ({
    'll-hud:tower-panel': getDefaultSegmentsForWidget(
      'last-lantern',
      LAST_LANTERN_SCREENS[0],
      LAST_LANTERN_SCREENS[0].widgets[2]
    ),
    'sh-hud:scoreboard': getDefaultSegmentsForWidget(
      'space-hoops',
      SPACE_HOOPS_SCREENS[0],
      SPACE_HOOPS_SCREENS[0].widgets[0]
    ),
  }));
  const [queuedNotice, setQueuedNotice] = useState<boolean>(false);
  const [positionQueuedNotice, setPositionQueuedNotice] = useState<boolean>(false);
  const [showQuickTips, setShowQuickTips] = useState<boolean>(true);

  const markupDrawMode = activeDrawTool !== null;
  const strokes = strokesByScreen[activeScreenId] ?? [];

  const updateCurrentScreenStrokes = (updater: (prev: DrawnStroke[]) => DrawnStroke[]) => {
    setStrokesByScreen((prev) => ({
      ...prev,
      [activeScreenId]: updater(prev[activeScreenId] ?? []),
    }));
  };

  // Drag-to-Reposition Ghost state (keyed by `${screenId}:${widgetId}`)
  const [widgetOffsets, setWidgetOffsets] = useState<Record<string, WidgetOffset>>({});
  const [draggingWidgetId, setDraggingWidgetId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawingIdRef = useRef<string | null>(null);
  const swipeDragRef = useRef<boolean>(false);
  const widgetDragRef = useRef<{
    widgetId: string;
    key: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const nextScreens = activeGame === 'last-lantern' ? LAST_LANTERN_SCREENS : SPACE_HOOPS_SCREENS;
    const nextBackdrops =
      activeGame === 'last-lantern' ? LAST_LANTERN_BACKDROPS : SPACE_HOOPS_BACKDROPS;
    setActiveScreenId(nextScreens[0].id);
    setScreenSearch('');
    setBackdropId(nextBackdrops[0].id);
    setUiState('normal');
    setStyleVariant('current');
    setSwipeCompare(false);
    setSwipePct(50);
    setTextScaleIdx(0);
    setActiveDrawTool(null);
    setSelectedWidgetId(nextScreens[0].defaultWidgetId);
    setQueuedNotice(false);
    setPositionQueuedNotice(false);
  }, [activeGame]);

  // Ctrl+Z / Cmd+Z undoes the last stroke 1-by-1; Esc exits draw mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditable =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape' && activeDrawTool !== null) {
        e.preventDefault();
        setActiveDrawTool(null);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !isEditable) {
        setStrokesByScreen((prev) => {
          const list = prev[activeScreenId] ?? [];
          if (list.length === 0) return prev;
          e.preventDefault();
          return {
            ...prev,
            [activeScreenId]: list.slice(0, -1),
          };
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeScreenId, activeDrawTool]);

  const groupedScreens = useMemo(() => {
    const q = screenSearch.trim().toLowerCase();
    const matching = q
      ? screens.filter((s) =>
          `${s.label} ${s.flowGroup} ${s.widgets.map((w) => w.label).join(' ')}`
            .toLowerCase()
            .includes(q)
        )
      : screens;
    return SCREEN_FLOW_ORDER.map((group) => ({
      group,
      items: matching.filter((s) => s.flowGroup === group),
    })).filter((g) => g.items.length > 0);
  }, [screens, screenSearch]);

  const activeScreen = useMemo(
    () => screens.find((s) => s.id === activeScreenId) ?? screens[0],
    [screens, activeScreenId]
  );

  const activeBackdrop = useMemo(
    () => backdrops.find((b) => b.id === backdropId) ?? backdrops[0],
    [backdrops, backdropId]
  );

  const selectedWidget = useMemo(
    () =>
      selectedWidgetId
        ? activeScreen.widgets.find((w) => w.id === selectedWidgetId) ?? null
        : null,
    [activeScreen, selectedWidgetId]
  );

  const activeDraftKey = selectedWidget
    ? `${activeScreen.id}:${selectedWidget.id}`
    : `${activeScreen.id}:${activeScreen.defaultWidgetId}`;

  const promptSegments = useMemo<InlinePromptSegment[]>(() => {
    const saved = draftsByKey[activeDraftKey];
    if (saved) return saved;
    const widgetForDefault =
      selectedWidget ??
      activeScreen.widgets.find((w) => w.id === activeScreen.defaultWidgetId) ??
      activeScreen.widgets[0];
    return getDefaultSegmentsForWidget(activeGame, activeScreen, widgetForDefault);
  }, [draftsByKey, activeDraftKey, activeGame, activeScreen, selectedWidget]);

  const setPromptSegments = (next: InlinePromptSegment[]) => {
    setDraftsByKey((prev) => ({
      ...prev,
      [activeDraftKey]: next,
    }));
  };

  const textScale = TEXT_SCALE_STEPS[textScaleIdx];
  const altStyleLabel = activeGame === 'last-lantern' ? 'Parchment' : 'Glass';

  const handleSelectScreen = (screen: ScreenDef) => {
    setActiveScreenId(screen.id);
    setSelectedWidgetId(screen.defaultWidgetId);
    setPositionQueuedNotice(false);
    setQueuedNotice(false);
  };

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>): StrokePoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 1000;
    const y = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 562.5;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeDrawTool) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toSvgCoords(e);
    const id = `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const targetWidget =
      selectedWidget ??
      activeScreen.widgets.find((w) => w.id === activeScreen.defaultWidgetId) ??
      activeScreen.widgets[0];
    if (!selectedWidgetId && targetWidget) {
      setSelectedWidgetId(targetWidget.id);
    }

    if (activeDrawTool === 'pin') {
      drawingIdRef.current = null;
      updateCurrentScreenStrokes((prev) => {
        const nextPinNum = prev.filter((s) => s.kind === 'pin').length + 1;
        return [
          ...prev,
          {
            id,
            kind: 'pin',
            points: [pt],
            pinIndex: nextPinNum,
            tag: targetWidget ? `Pin #${nextPinNum}: ${targetWidget.label}` : `Pin #${nextPinNum}`,
          },
        ];
      });
      return;
    }

    drawingIdRef.current = id;
    updateCurrentScreenStrokes((prev) => [
      ...prev,
      {
        id,
        kind: activeDrawTool,
        points: [pt, pt],
        tag: targetWidget ? `${activeDrawTool}: ${targetWidget.label}` : `${activeDrawTool} mark`,
      },
    ]);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeDrawTool || !drawingIdRef.current) return;
    const pt = toSvgCoords(e);
    const activeId = drawingIdRef.current;
    updateCurrentScreenStrokes((prev) =>
      prev.map((s) => {
        if (s.id !== activeId) return s;
        if (s.kind === 'freehand') {
          return { ...s, points: [...s.points, pt] };
        }
        return { ...s, points: [s.points[0], pt] };
      })
    );
  };

  const handlePointerUp = () => {
    drawingIdRef.current = null;
  };

  const handleUndoStroke = () => {
    updateCurrentScreenStrokes((prev) => (prev.length > 0 ? prev.slice(0, -1) : prev));
  };

  const handleDeleteStroke = (strokeId: string) => {
    updateCurrentScreenStrokes((prev) => prev.filter((s) => s.id !== strokeId));
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeDragRef.current && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const nextPct = Math.min(
        90,
        Math.max(10, ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100)
      );
      setSwipePct(nextPct);
      return;
    }

    const drag = widgetDragRef.current;
    if (!drag) return;
    const deltaX = e.clientX - drag.startX;
    const deltaY = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      setDraggingWidgetId(drag.widgetId);
      setSelectedWidgetId(drag.widgetId);
      setPositionQueuedNotice(false);
    }

    const clampedDx = Math.max(-280, Math.min(280, drag.origDx + deltaX));
    const clampedDy = Math.max(-180, Math.min(180, drag.origDy + deltaY));
    setWidgetOffsets((prev) => ({
      ...prev,
      [drag.key]: { dx: clampedDx, dy: clampedDy },
    }));
  };

  const handleStagePointerUp = () => {
    swipeDragRef.current = false;
    const drag = widgetDragRef.current;
    if (drag) {
      if (!drag.moved) {
        setSelectedWidgetId(drag.widgetId);
      }
      widgetDragRef.current = null;
      setDraggingWidgetId(null);
    }
  };

  const startWidgetPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    widgetId: string
  ) => {
    if (markupDrawMode || swipeCompare) return;
    e.stopPropagation();
    const key = `${activeScreen.id}:${widgetId}`;
    const existing = widgetOffsets[key] ?? { dx: 0, dy: 0 };
    widgetDragRef.current = {
      widgetId,
      key,
      startX: e.clientX,
      startY: e.clientY,
      origDx: existing.dx,
      origDy: existing.dy,
      moved: false,
    };
  };

  const selectedOffsetKey = selectedWidget ? `${activeScreen.id}:${selectedWidget.id}` : null;
  const selectedOffset: WidgetOffset = selectedOffsetKey
    ? widgetOffsets[selectedOffsetKey] ?? { dx: 0, dy: 0 }
    : { dx: 0, dy: 0 };
  const hasMovedSelectedWidget = Math.hypot(selectedOffset.dx, selectedOffset.dy) >= 6;

  const handleQueueNewPosition = () => {
    if (!selectedWidget || !hasMovedSelectedWidget) return;
    const horiz =
      Math.abs(selectedOffset.dx) >= 4
        ? `${Math.abs(Math.round(selectedOffset.dx))}px ${selectedOffset.dx > 0 ? 'right' : 'left'}`
        : null;
    const vert =
      Math.abs(selectedOffset.dy) >= 4
        ? `${Math.abs(Math.round(selectedOffset.dy))}px ${selectedOffset.dy > 0 ? 'down' : 'up'}`
        : null;
    const deltaDesc = [horiz, vert].filter(Boolean).join(', ');

    onAddToReviewQueue({
      targetId: `${activeScreen.id}:${selectedWidget.id}:move`,
      targetName: `${selectedWidget.label} · Reposition`,
      tab: 'ui-hud',
      note: `[${activeScreen.label} · Layout Move] Move "${selectedWidget.label}" ${deltaDesc} from its original spot (Before → Here).`,
      attachments: [],
      action: 'note',
    });
    setPositionQueuedNotice(true);
    setTimeout(() => setPositionQueuedNotice(false), 2200);
  };

  const handleResetSelectedPosition = () => {
    if (!selectedOffsetKey) return;
    setWidgetOffsets((prev) => {
      const next = { ...prev };
      delete next[selectedOffsetKey];
      return next;
    });
    setPositionQueuedNotice(false);
  };

  const handleAddQueue = () => {
    if (!selectedWidget) return;
    const serializedNote = promptSegments
      .map((seg) =>
        seg.type === 'media'
          ? `[${seg.mediaName}${seg.mediaSize ? ` · ${seg.mediaSize}` : ''}]`
          : seg.text || ''
      )
      .join('')
      .trim();

    if (!serializedNote) return;

    const attachments: AttachedMedia[] = promptSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    onAddToReviewQueue({
      targetId: `${activeScreen.id}:${selectedWidget.id}`,
      targetName: `${selectedWidget.label} · ${activeScreen.label}`,
      tab: 'ui-hud',
      note: `[${activeScreen.label} · ${
        styleVariant === 'current' ? 'Current' : altStyleLabel
      } · ${uiState} · ${Math.round(textScale * 100)}% text${
        strokes.length > 0 ? ` · ${strokes.length} markup${strokes.length === 1 ? '' : 's'}` : ''
      }] ${serializedNote}`,
      attachments,
      action: 'note',
    });

    setQueuedNotice(true);
    setTimeout(() => setQueuedNotice(false), 2000);
  };

  const isGamepad = uiState === 'gamepad';
  const isLow = uiState === 'low';
  const isBoss = uiState === 'boss';

  const widgetRing = (id: string) => {
    const active = selectedWidgetId === id;
    return active ? 'ring-2 ring-amber-400 shadow-lg' : 'hover:ring-1 hover:ring-white/60';
  };

  const groundCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]';
  const panelCls = darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-[#e5e7eb]';
  const mutedTextCls = darkMode ? 'text-slate-300' : 'text-[#4b5563]';
  const subtleWellCls = darkMode
    ? 'bg-slate-800 border-slate-700'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';

  const stateOptions: { id: UiStateMode; label: string }[] =
    activeGame === 'last-lantern'
      ? [
          { id: 'normal', label: 'Normal' },
          { id: 'low', label: 'Low' },
          { id: 'boss', label: 'Boss' },
          { id: 'gamepad', label: 'Pad' },
        ]
      : [
          { id: 'normal', label: 'Normal' },
          { id: 'low', label: '3s' },
          { id: 'boss', label: 'OT' },
          { id: 'gamepad', label: 'Pad' },
        ];

  const hasPromptContent = Boolean(
    promptSegments.some(
      (s) => (s.type === 'text' && (s.text || '').trim().length > 0) || s.type === 'media'
    )
  );

  // Reusable wrapper: Drag-to-Reposition Ghost (Before -> Here) + live A-/A+ text scaling
  const renderDraggableWidget = (
    widgetId: string,
    renderContent: (isGhost: boolean) => React.ReactNode,
    interactive: boolean
  ) => {
    const key = `${activeScreen.id}:${widgetId}`;
    const offset = widgetOffsets[key] ?? { dx: 0, dy: 0 };
    const moved = Math.hypot(offset.dx, offset.dy) >= 6;
    const isDragging = draggingWidgetId === widgetId;

    return (
      <div className="relative inline-block">
        {/* Soft dimmed ghost left in original spot + subtle dotted arrow Before -> Here */}
        {moved && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none select-none opacity-35 saturate-50 border border-dashed border-amber-300/80 rounded-xl relative"
              style={{ zoom: textScale }}
            >
              {renderContent(true)}
              <span className="absolute -top-2.5 left-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-200 text-[9px] font-semibold tracking-wide">
                Before
              </span>
            </div>

            {/* Subtle dotted arrow connecting original center to moved center */}
            <svg
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 overflow-visible pointer-events-none z-20"
              width="1"
              height="1"
            >
              <line
                x1="0"
                y1="0"
                x2={offset.dx}
                y2={offset.dy}
                stroke="#fbbf24"
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <circle cx="0" cy="0" r="3" fill="#fbbf24" opacity="0.8" />
              <circle cx={offset.dx} cy={offset.dy} r="3.5" fill="#fbbf24" />
            </svg>

            <div
              aria-hidden="true"
              style={{
                left: `calc(50% + ${offset.dx / 2}px)`,
                top: `calc(50% + ${offset.dy / 2}px)`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-40 px-2 py-0.5 rounded-full bg-[#111827]/95 border border-amber-300/75 text-amber-200 text-[10px] font-medium whitespace-nowrap shadow-md"
            >
              Before → Here
            </div>
          </>
        )}

        {/* Live Draggable HUD Widget */}
        <div
          onPointerDown={interactive ? (e) => startWidgetPointerDown(e, widgetId) : undefined}
          style={{
            transform: moved ? `translate3d(${offset.dx}px, ${offset.dy}px, 0)` : undefined,
          }}
          className={`${moved ? 'absolute inset-0 z-30' : 'relative z-10'} ${
            interactive && !markupDrawMode && !swipeCompare
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : ''
          }`}
        >
          <div style={{ zoom: textScale }}>{renderContent(false)}</div>
        </div>
      </div>
    );
  };

  // Renders all HUD screens for a given StyleVariant ('current' or 'alt')
  const renderHudScreens = (variant: StyleVariant, interactive: boolean) => {
    const isAltStyle = variant === 'alt';

    const llCardStyle = isAltStyle
      ? 'bg-[#f3e6cc]/95 text-[#2c1b10] border-[#8b5e34] shadow-[0_6px_20px_rgba(24,14,6,0.45)]'
      : 'bg-[#17120e]/88 text-[#f8f1e5] border-[#d99b4e]/45 shadow-[0_6px_20px_rgba(0,0,0,0.5)] backdrop-blur-sm';

    const llSubText = isAltStyle ? 'text-[#6b4423]' : 'text-[#d8c4a6]';

    const shCardStyle = isAltStyle
      ? 'bg-slate-950/75 text-white border-sky-300/50 backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.5)]'
      : 'bg-[#0b101b]/90 text-white border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.55)]';

    return (
      <>
        {/* === LAST LANTERN SCREENS === */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-hud' && (
          <div className="absolute inset-0 p-4 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              {/* Lantern Health & Wave */}
              {renderDraggableWidget(
                'lantern-health',
                (isGhost) => (
                  <div
                    className={`text-left rounded-lg border px-3 py-2 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('lantern-health') : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                          isLow
                            ? 'bg-red-500/25 text-red-400'
                            : isAltStyle
                              ? 'bg-amber-800/15 text-amber-800'
                              : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        <Flame className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[12.5px] font-semibold">Lantern Flame</span>
                          <span
                            className={`text-[12px] font-semibold tabular-nums ${
                              isLow
                                ? 'text-red-400'
                                : isAltStyle
                                  ? 'text-amber-900'
                                  : 'text-amber-300'
                            }`}
                          >
                            {isLow ? '19%' : '78%'}
                          </span>
                        </div>
                        <div className="w-[136px] h-1.5 rounded-full bg-black/25 mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isLow ? 'bg-red-500 w-[19%]' : 'bg-amber-400 w-[78%]'
                            }`}
                          />
                        </div>
                      </div>
                      <div
                        className={`pl-2.5 ml-1 border-l ${
                          isAltStyle ? 'border-[#8b5e34]/35' : 'border-white/15'
                        }`}
                      >
                        <div className={`text-[10px] ${llSubText}`}>Wave</div>
                        <div className="text-[13px] font-semibold tabular-nums leading-tight">
                          {isBoss ? '10 / 10' : '6 / 10'}
                        </div>
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}

              {/* Optional Boss Wave Center Banner */}
              {isBoss && (
                <div
                  style={{ zoom: textScale }}
                  className={`rounded-lg border px-3.5 py-2 min-w-[230px] ${llCardStyle}`}
                >
                  <div className="flex items-center justify-between text-[11.5px] font-semibold">
                    <span>The Grand Snuffer</span>
                    <span className="tabular-nums text-amber-400">2,480 / 3,200</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-black/35 mt-1.5 overflow-hidden">
                    <div className="h-full w-[76%] bg-gradient-to-r from-red-600 to-amber-500 rounded-full" />
                  </div>
                </div>
              )}

              {/* Gold & Ember Counter */}
              {renderDraggableWidget(
                'gold-counter',
                (isGhost) => (
                  <div
                    className={`text-left rounded-lg border px-3 py-2 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('gold-counter') : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <Coins
                          className={`w-4 h-4 ${isAltStyle ? 'text-amber-800' : 'text-amber-400'}`}
                        />
                        <div>
                          <div className={`text-[10px] leading-none ${llSubText}`}>Gold</div>
                          <div className="text-[14px] font-semibold tabular-nums leading-tight mt-0.5">
                            245
                          </div>
                        </div>
                      </div>
                      <div
                        className={`h-6 w-px ${isAltStyle ? 'bg-[#8b5e34]/35' : 'bg-white/15'}`}
                      />
                      <div className="flex items-center gap-1.5">
                        <Flame
                          className={`w-3.5 h-3.5 ${
                            isAltStyle ? 'text-orange-800' : 'text-orange-400'
                          }`}
                        />
                        <div>
                          <div className={`text-[10px] leading-none ${llSubText}`}>Embers</div>
                          <div className="text-[14px] font-semibold tabular-nums leading-tight mt-0.5">
                            14
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>

            {/* Middle Right: Selected Tower Upgrade Panel */}
            <div className="flex justify-end items-center pr-3">
              {renderDraggableWidget(
                'tower-panel',
                (isGhost) => (
                  <div
                    className={`w-[244px] text-left rounded-xl border p-3 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('tower-panel') : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src="/assets/last-lantern/tower-levels.webp"
                        alt="Bombard Cannon tower"
                        draggable={false}
                        className="w-12 h-12 rounded-lg object-cover object-left border border-black/20 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[12.5px] font-semibold truncate">
                            Bombard Cannon
                          </span>
                          <span
                            className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded tabular-nums ${
                              isAltStyle
                                ? 'bg-[#8b5e34]/15 text-[#5b3819]'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            Lv 2
                          </span>
                        </div>
                        <p className={`text-[11px] mt-0.5 truncate ${llSubText}`}>
                          Splash · 42 dmg · 1.6s reload
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                      <div
                        className={`rounded-md px-2 py-1.5 text-center text-[11px] font-semibold tabular-nums ${
                          isAltStyle
                            ? 'bg-[#3b2618] text-[#f8f1e5]'
                            : 'bg-amber-500 text-[#1b120b]'
                        }`}
                      >
                        {isGamepad ? '(A) Upgrade · 120g' : 'Upgrade · 120g'}
                      </div>
                      <div
                        className={`rounded-md px-2 py-1.5 text-center text-[11px] font-medium tabular-nums border ${
                          isAltStyle
                            ? 'border-[#8b5e34]/45 text-[#5b3819]'
                            : 'border-white/20 text-[#e8d9c3]'
                        }`}
                      >
                        {isGamepad ? '(X) Sell · +75g' : 'Sell · +75g'}
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>

            {/* Bottom Center: Tower Build Bar */}
            <div className="flex justify-center">
              {renderDraggableWidget(
                'build-bar',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('build-bar') : ''
                    }`}
                  >
                    {[
                      {
                        name: 'Archer Roost',
                        cost: '60g',
                        key: isGamepad ? 'LT' : '1',
                        img: '/assets/last-lantern/tower-levels.webp',
                        pos: 'object-left',
                      },
                      {
                        name: 'Bombard',
                        cost: '95g',
                        key: isGamepad ? 'LB' : '2',
                        img: '/assets/last-lantern/tower-levels.webp',
                        pos: 'object-center',
                      },
                      {
                        name: 'Storm Spire',
                        cost: '110g',
                        key: isGamepad ? 'RB' : '3',
                        img: '/assets/last-lantern/unique-towers.webp',
                        pos: 'object-left',
                      },
                      {
                        name: 'Guard Post',
                        cost: '140g',
                        key: isGamepad ? 'RT' : '4',
                        img: '/assets/last-lantern/unique-towers.webp',
                        pos: 'object-right',
                      },
                    ].map((t) => (
                      <div
                        key={t.name}
                        className={`flex items-center gap-2 px-2 py-1 rounded-lg border ${
                          isAltStyle
                            ? 'bg-[#e8d6b3]/75 border-[#8b5e34]/35'
                            : 'bg-white/6 border-white/12'
                        }`}
                      >
                        <img
                          src={t.img}
                          alt={t.name}
                          draggable={false}
                          className={`w-8 h-8 rounded object-cover ${t.pos} border border-black/20 shrink-0`}
                        />
                        <div className="text-left">
                          <div className="text-[11px] font-medium leading-tight">{t.name}</div>
                          <div className={`text-[10.5px] tabular-nums ${llSubText}`}>
                            {t.cost} · [{t.key}]
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ),
                interactive
              )}
            </div>
          </div>
        )}

        {/* Last Lantern: Tower Build Wheel */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-wheel' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'wheel-ring',
              (isGhost) => (
                <div
                  className={`relative w-[340px] h-[340px] rounded-full border-2 flex items-center justify-center ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('wheel-ring') : ''
                  }`}
                >
                  <div className="text-center px-6 max-w-[196px]">
                    <div className="text-[13px] font-semibold leading-snug">
                      Build Site · North Bend
                    </div>
                    <div className={`text-[11.5px] mt-0.5 tabular-nums ${llSubText}`}>
                      245 Gold ready
                    </div>
                  </div>
                  {[
                    {
                      label: 'Archer · 60g',
                      cls: '-top-4 left-1/2 -translate-x-1/2',
                      img: '/assets/last-lantern/tower-levels.webp',
                    },
                    {
                      label: 'Bombard · 95g',
                      cls: '-right-12 top-1/2 -translate-y-1/2',
                      img: '/assets/last-lantern/tower-levels.webp',
                    },
                    {
                      label: 'Spire · 110g',
                      cls: '-bottom-4 left-1/2 -translate-x-1/2',
                      img: '/assets/last-lantern/unique-towers.webp',
                    },
                    {
                      label: 'Guard · 140g',
                      cls: '-left-12 top-1/2 -translate-y-1/2',
                      img: '/assets/last-lantern/unique-towers.webp',
                    },
                  ].map((node) => (
                    <div
                      key={node.label}
                      className={`absolute ${node.cls} flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-sm ${
                        isAltStyle
                          ? 'bg-[#f8eed9] border-[#8b5e34]/50 text-[#2c1b10]'
                          : 'bg-[#1f1812] border-amber-400/40 text-white'
                      }`}
                    >
                      <img
                        src={node.img}
                        alt={node.label}
                        draggable={false}
                        className="w-6 h-6 rounded object-cover"
                      />
                      <span className="text-[11px] font-medium tabular-nums whitespace-nowrap">
                        {node.label}
                      </span>
                    </div>
                  ))}
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Last Lantern: Almanac */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-almanac' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'almanac-sheet',
              (isGhost) => (
                <div
                  className={`w-[560px] rounded-xl border p-4 grid grid-cols-12 gap-3.5 ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('almanac-sheet') : ''
                  }`}
                >
                  <div className="col-span-5 space-y-2">
                    <img
                      src="/assets/last-lantern/cutout-strawjack.webp"
                      alt="Strawjack enemy"
                      draggable={false}
                      className="w-full h-[170px] rounded-lg object-cover border border-black/15"
                    />
                    <div className="text-[12px] font-semibold">Strawjack · Wave 5 Raider</div>
                    <p className={`text-[11px] ${llSubText}`}>
                      Weak to Bombard fire splash. Drops +18 oil on defeat.
                    </p>
                  </div>
                  <div className="col-span-7 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium mb-2">
                        <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                        <span>Relic &amp; Wave Almanac</span>
                      </div>
                      <img
                        src="/assets/last-lantern/cast-lineup.webp"
                        alt="Cast lineup"
                        draggable={false}
                        className="w-full h-[96px] rounded-lg object-cover border border-black/15"
                      />
                    </div>
                    <div
                      className={`rounded-lg border p-2.5 mt-2 ${
                        isAltStyle
                          ? 'bg-[#e8d6b3]/70 border-[#8b5e34]/35'
                          : 'bg-white/6 border-white/12'
                      }`}
                    >
                      <div className="text-[11.5px] font-semibold">
                        Equipped Relic · Brass Wick
                      </div>
                      <p className={`text-[11px] mt-0.5 ${llSubText}`}>
                        Lantern drains 15% slower during night ambushes.
                      </p>
                    </div>
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Last Lantern: Title Screen */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-title' && (
          <div className="absolute inset-0 p-7 flex flex-col justify-between">
            <div className="max-w-[340px]">
              {renderDraggableWidget(
                'title-logo',
                (isGhost) => (
                  <div
                    className={`inline-block rounded-xl border px-4 py-3 ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('title-logo') : ''
                    }`}
                  >
                    <h3 className="text-[24px] font-semibold tracking-[-0.02em] leading-none">
                      The Last Lantern
                    </h3>
                    <p className={`text-[12px] mt-1.5 ${llSubText}`}>
                      Hold the road until dawn breaks.
                    </p>
                  </div>
                ),
                interactive
              )}
            </div>

            <div className="flex items-end justify-between">
              {renderDraggableWidget(
                'title-actions',
                (isGhost) => (
                  <div
                    className={`w-[220px] rounded-xl border p-2.5 space-y-1.5 ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('title-actions') : ''
                    }`}
                  >
                    <div className="px-3 py-2 rounded-lg bg-amber-500 text-[#1b120b] font-semibold text-[12.5px] flex items-center justify-between">
                      <span>Continue · Night 4</span>
                      <Play className="w-3.5 h-3.5" />
                    </div>
                    <div className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] font-medium">
                      New Run
                    </div>
                    <div className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] font-medium">
                      Almanac &amp; Options
                    </div>
                  </div>
                ),
                interactive
              )}

              {renderDraggableWidget(
                'title-audio',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('title-audio') : ''
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-amber-400" />
                    <span className="text-[11.5px] font-medium">Master Volume</span>
                    <div className="w-20 h-1.5 rounded-full bg-white/20 overflow-hidden">
                      <div className="w-3/4 h-full bg-amber-400 rounded-full" />
                    </div>
                    <span className="text-[11px] tabular-nums">75%</span>
                  </div>
                ),
                interactive
              )}
            </div>
          </div>
        )}

        {/* Last Lantern: Pause Menu */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-pause' && (
          <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-6">
            {renderDraggableWidget(
              'pause-card',
              (isGhost) => (
                <div
                  className={`w-[320px] rounded-xl border p-4 space-y-3 ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('pause-card') : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold flex items-center gap-2">
                      <Pause className="w-4 h-4 text-amber-400" />
                      Paused · Wave 6
                    </span>
                    <span className={`text-[11px] ${llSubText}`}>Esc to resume</span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="px-3 py-2 rounded-lg bg-amber-500 text-[#1b120b] font-semibold text-[12px] text-center">
                      Resume Night
                    </div>
                    <div className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] text-center">
                      Restart Wave 6
                    </div>
                    <div className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] text-center">
                      Back to Title
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/15 flex items-center justify-between text-[11.5px] rounded px-1">
                    <span className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-amber-400" />
                      Master Volume
                    </span>
                    <span className="tabular-nums font-semibold">75%</span>
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Last Lantern: Victory */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-victory' && (
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'victory-card',
              (isGhost) => (
                <div
                  className={`w-[420px] rounded-xl border p-5 space-y-3.5 ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('victory-card') : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Trophy className="w-5 h-5 text-amber-400" />
                    <div>
                      <h3 className="text-[16px] font-semibold leading-tight">
                        Victory · Beacon Lit
                      </h3>
                      <p className={`text-[11.5px] ${llSubText}`}>
                        Emberfall Road held until sunrise
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: 'Waves', val: '10 / 10' },
                      { label: 'Lantern', val: '74%' },
                      { label: 'Towers', val: '11' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg bg-black/20 border border-white/10 py-2"
                      >
                        <div className={`text-[10.5px] ${llSubText}`}>{stat.label}</div>
                        <div className="text-[14px] font-semibold tabular-nums mt-0.5">
                          {stat.val}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="px-3.5 py-2 rounded-lg bg-amber-500 text-[#1b120b] font-semibold text-[12px] text-center">
                    Continue to Marigold Vale
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* === SPACE HOOPS SCREENS === */}
        {activeGame === 'space-hoops' && activeScreen.id === 'sh-hud' && (
          <div className="absolute inset-0 p-4 flex flex-col justify-between">
            <div className="grid grid-cols-3 items-start gap-3">
              <div className="justify-self-start">
                {renderDraggableWidget(
                  'stamina-bar',
                  (isGhost) => (
                    <div
                      className={`text-left rounded-lg border px-2.5 py-2 flex items-center gap-2.5 ${shCardStyle} ${
                        !isGhost && interactive ? widgetRing('stamina-bar') : ''
                      }`}
                    >
                      <img
                        src="/assets/space-hoops/guard-views.webp"
                        alt="Guard #7"
                        draggable={false}
                        className="w-8 h-8 rounded-md object-cover border border-white/15 shrink-0"
                      />
                      <div>
                        <div className="text-[11.5px] font-semibold">Guard #7 · Boost</div>
                        <div className="w-[110px] h-1.5 rounded-full bg-white/15 mt-1 overflow-hidden">
                          <div className="h-full w-[82%] bg-sky-400 rounded-full" />
                        </div>
                      </div>
                    </div>
                  ),
                  interactive
                )}
              </div>

              {/* Scoreboard & Shot Clock — dead-center at x=500 */}
              <div className="justify-self-center">
                {renderDraggableWidget(
                  'scoreboard',
                  (isGhost) => (
                    <div
                      className={`rounded-xl border px-4 py-2 flex items-center gap-4 ${shCardStyle} ${
                        !isGhost && interactive ? widgetRing('scoreboard') : ''
                      }`}
                    >
                      <div className="text-right">
                        <div className="text-[10px] text-sky-300 whitespace-nowrap">Guard #7</div>
                        <div className="text-[20px] font-bold tabular-nums leading-none mt-0.5">
                          14
                        </div>
                      </div>

                      <div className="px-3 py-1 rounded-lg bg-white/8 border border-white/15 text-center">
                        <div className="text-[9.5px] text-slate-300 whitespace-nowrap">
                          {isBoss ? 'Overtime' : 'Shot clock'}
                        </div>
                        <div
                          className={`text-[16px] font-bold tabular-nums leading-tight ${
                            isLow ? 'text-red-400' : 'text-amber-300'
                          }`}
                        >
                          {isLow ? '2.8' : '11.4'}
                        </div>
                      </div>

                      <div className="text-left">
                        <div className="text-[10px] text-rose-300 whitespace-nowrap">Mech #21</div>
                        <div className="text-[20px] font-bold tabular-nums leading-none mt-0.5">
                          12
                        </div>
                      </div>
                    </div>
                  ),
                  interactive
                )}
              </div>

              <div />
            </div>

            <div className="flex items-end justify-between gap-3">
              {renderDraggableWidget(
                'shot-meter',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-3 py-2 text-left ${shCardStyle} ${
                      !isGhost && interactive ? widgetRing('shot-meter') : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[11px]">
                      <span className="font-medium">Shot Release</span>
                      <span className="text-emerald-400 font-semibold tabular-nums">
                        Green Zone
                      </span>
                    </div>
                    <div className="w-[168px] h-2.5 rounded-full bg-white/15 mt-1.5 relative overflow-hidden">
                      <div className="absolute left-[64%] w-[18%] inset-y-0 bg-emerald-400/85" />
                      <div className="absolute left-[71%] top-0 bottom-0 w-1 bg-white shadow" />
                    </div>
                  </div>
                ),
                interactive
              )}

              {renderDraggableWidget(
                'move-prompts',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-3 py-2 flex items-center gap-3 ${shCardStyle} ${
                      !isGhost && interactive ? widgetRing('move-prompts') : ''
                    }`}
                  >
                    <img
                      src="/assets/space-hoops/ballskin_c.webp"
                      alt="Plasma ball"
                      draggable={false}
                      className="w-7 h-7 rounded-full object-cover border border-white/25"
                    />
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-white/12 font-medium">
                        {isGamepad ? '(X) Shoot' : 'Space · Shoot'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/12 font-medium">
                        {isGamepad ? '(RT) Dunk' : 'Shift · Dunk'}
                      </span>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>
          </div>
        )}

        {/* Space Hoops: Player & Mech Select */}
        {activeGame === 'space-hoops' && activeScreen.id === 'sh-select' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'roster-cards',
              (isGhost) => (
                <div
                  className={`w-[540px] rounded-xl border p-4 grid grid-cols-2 gap-3 ${shCardStyle} ${
                    !isGhost && interactive ? widgetRing('roster-cards') : ''
                  }`}
                >
                  <div className="rounded-lg border border-sky-400/50 bg-white/5 p-3">
                    <img
                      src="/assets/space-hoops/guard-views.webp"
                      alt="Guard #7"
                      draggable={false}
                      className="w-full h-[126px] rounded object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[13px] font-semibold">Guard #7</span>
                      <span className="text-[11px] text-sky-300">Speed 92</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/15 bg-white/5 p-3">
                    <img
                      src="/assets/space-hoops/mech-views.webp"
                      alt="Mech #21"
                      draggable={false}
                      className="w-full h-[126px] rounded object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[13px] font-semibold">Mech #21 (Rook)</span>
                      <span className="text-[11px] text-amber-300">Block 96</span>
                    </div>
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Space Hoops: Pause & Controls (Menu Card + Crisp Control Legend) */}
        {activeGame === 'space-hoops' && activeScreen.id === 'sh-pause' && (
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center gap-4 p-6">
            {renderDraggableWidget(
              'sh-pause-card',
              (isGhost) => (
                <div
                  className={`w-[260px] rounded-xl border p-4 space-y-3 ${shCardStyle} ${
                    !isGhost && interactive ? widgetRing('sh-pause-card') : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold flex items-center gap-2">
                      <Pause className="w-4 h-4 text-sky-400" />
                      Match Paused
                    </span>
                    <span className="text-[10.5px] text-slate-300">14–12 · Q2</span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="px-3 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-[12px] text-center">
                      Resume Court
                    </div>
                    <div className="px-3 py-1.5 rounded-lg border border-white/20 text-[12px] text-center">
                      Restart 1v1
                    </div>
                    <div className="px-3 py-1.5 rounded-lg border border-white/20 text-[12px] text-center">
                      Back to Title
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                      Arena SFX
                    </span>
                    <span className="tabular-nums font-semibold">80%</span>
                  </div>
                </div>
              ),
              interactive
            )}

            {renderDraggableWidget(
              'sh-controls',
              (isGhost) => (
                <div
                  className={`w-[290px] rounded-xl border p-4 space-y-2.5 ${shCardStyle} ${
                    !isGhost && interactive ? widgetRing('sh-controls') : ''
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-white/15 pb-2">
                    <span className="text-[13px] font-semibold">Controls Legend</span>
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-medium">
                      {isGamepad ? 'Gamepad' : 'Keyboard'}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11.5px]">
                    {[
                      { action: 'Move & Cut', key: isGamepad ? 'L-Stick' : 'W A S D' },
                      { action: 'Left / Right Dribble', key: isGamepad ? 'LB / RB' : 'Z / C' },
                      { action: 'Step-Back Juke', key: isGamepad ? 'B' : 'X' },
                      { action: 'Jump Shot (Green)', key: isGamepad ? 'X (Hold)' : 'Space' },
                      { action: 'Boost / Rim Dunk', key: isGamepad ? 'RT + X' : 'Shift + Space' },
                    ].map((row) => (
                      <div key={row.action} className="flex items-center justify-between gap-3">
                        <span className="text-slate-200">{row.action}</span>
                        <kbd className="px-2 py-0.5 rounded bg-white/12 border border-white/20 text-[10.5px] font-semibold text-white tabular-nums whitespace-nowrap">
                          {row.key}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Space Hoops: Title / Stats */}
        {activeGame === 'space-hoops' &&
          (activeScreen.id === 'sh-title' || activeScreen.id === 'sh-stats') && (
            <div className="absolute inset-0 bg-black/30 flex items-center justify-center p-6">
              {renderDraggableWidget(
                activeScreen.defaultWidgetId,
                (isGhost) => (
                  <div
                    className={`w-[420px] rounded-xl border p-5 space-y-3 ${shCardStyle} ${
                      !isGhost && interactive ? widgetRing(activeScreen.defaultWidgetId) : ''
                    }`}
                  >
                    <h3 className="text-[18px] font-semibold">
                      {activeScreen.id === 'sh-title'
                        ? 'Space Hoops · Orbital 1v1'
                        : 'Final · Guard #7 Wins 21–18'}
                    </h3>
                    {activeScreen.id === 'sh-stats' && (
                      <div className="grid grid-cols-3 gap-2 text-center">
                        {[
                          { label: 'Green Releases', val: '7 / 9' },
                          { label: '3PT Made', val: '4' },
                          { label: 'Rim Blocks', val: '3' },
                        ].map((stat) => (
                          <div
                            key={stat.label}
                            className="rounded-lg bg-white/8 border border-white/15 py-2"
                          >
                            <div className="text-[10px] text-slate-300">{stat.label}</div>
                            <div className="text-[14px] font-semibold tabular-nums mt-0.5">
                              {stat.val}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="px-3 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-[12px] text-center">
                        {activeScreen.id === 'sh-title' ? 'Quick 1v1 Match' : 'Instant Rematch'}
                      </div>
                      <div className="px-3 py-2 rounded-lg border border-white/20 text-[12px] text-center">
                        {activeScreen.id === 'sh-title' ? 'Shootaround' : 'Switch Character'}
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>
          )}
      </>
    );
  };

  const showRightColumn = selectedWidget !== null || showQuickTips;

  return (
    <div className={`h-full w-full flex overflow-hidden ${groundCls}`}>
      {/* COLLAPSIBLE & RESIZABLE LEFT RAIL: Search + Scenes / Flow grouped Screen List */}
      {sidebarOpen && (
        <>
        <aside
          style={{ width: sidebarWidth }}
          className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
            darkMode
              ? 'bg-slate-950 border-slate-800 text-slate-200'
              : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
          }`}
          aria-label="Game UI screens"
        >
          <div className="space-y-3">
            {/* Sidebar Header + Collapse Toggle */}
            <div className="flex items-center justify-between gap-2 px-1">
              <span
                className={`text-[12px] font-semibold tracking-[-0.01em] ${
                  darkMode ? 'text-slate-200' : 'text-[#111827]'
                }`}
              >
                Screens
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse screens sidebar"
                aria-label="Collapse screens sidebar"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  darkMode
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/70'
                }`}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Compact Search screens... input */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100 focus-within:border-slate-500'
                  : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
              }`}
            >
              <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
              <input
                value={screenSearch}
                onChange={(e) => setScreenSearch(e.target.value)}
                placeholder="Search screens..."
                aria-label="Search screens"
                className={`w-full text-[12px] bg-transparent outline-none ${
                  darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                }`}
              />
              {screenSearch && (
                <button
                  type="button"
                  onClick={() => setScreenSearch('')}
                  aria-label="Clear screen search"
                  className={`${mutedTextCls} hover:opacity-100 cursor-pointer`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Grouped Screens under Scenes / Flow */}
            <div className="space-y-3">
              <div
                className={`px-2 text-[11px] font-medium ${
                  darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                }`}
              >
                Scenes / Flow
              </div>

              {groupedScreens.length === 0 ? (
                <div
                  className={`rounded-lg border border-dashed p-3 text-center space-y-2 ${
                    darkMode
                      ? 'border-slate-800 text-slate-400'
                      : 'border-[#d1d5db] text-[#6b7280]'
                  }`}
                >
                  <p className="text-[11.5px]">No screens match "{screenSearch}"</p>
                  <button
                    type="button"
                    onClick={() => setScreenSearch('')}
                    className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                      darkMode
                        ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        : 'border-[#e5e7eb] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                groupedScreens.map(({ group, items }, gIdx) => (
                  <div key={group} className="space-y-1">
                    {gIdx > 0 && (
                      <div className={`h-px mb-2 ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />
                    )}
                    <div className="px-2 flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold tracking-[-0.01em] ${
                          darkMode ? 'text-slate-300' : 'text-[#374151]'
                        }`}
                      >
                        {group}
                      </span>
                      <span className={`text-[10.5px] tabular-nums ${mutedTextCls}`}>
                        {items.length}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      {items.map((scr) => {
                        const active = scr.id === activeScreen.id;
                        const screenStrokeCount = (strokesByScreen[scr.id] ?? []).length;
                        return (
                          <button
                            key={scr.id}
                            type="button"
                            onClick={() => handleSelectScreen(scr)}
                            className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
                              active
                                ? darkMode
                                  ? 'bg-slate-800 text-white font-medium ring-1 ring-slate-700'
                                  : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                                : darkMode
                                  ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                                  : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {renderScreenIcon(scr.id)}
                              <span className="truncate">{scr.label}</span>
                            </span>
                            {screenStrokeCount > 0 && (
                              <span
                                className={`w-4 h-4 rounded-full text-[9.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${
                                  darkMode
                                    ? 'bg-rose-500/25 text-rose-300'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {screenStrokeCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
        <ResizeHandle
          side="right"
          width={sidebarWidth}
          minWidth={180}
          maxWidth={340}
          onResize={setSidebarWidth}
          darkMode={darkMode}
          ariaLabel="Resize screens sidebar"
        />
        </>
      )}

      {/* CENTER + RIGHT SELECTION COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* SINGLE-ROW SLIM TOOLBAR: Expand (when collapsed), Backdrop, State, Style + Swipe, A-/A+ */}
        <div
          className={`shrink-0 border-b px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto ${panelCls}`}
        >
          <div className="flex items-center gap-2.5 shrink-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand screens sidebar"
                aria-label="Expand screens sidebar"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Screens</span>
              </button>
            )}
            {/* Backdrop */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedTextCls}`}>Backdrop</span>
              <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                {backdrops.map((b) => {
                  const active = b.id === activeBackdrop.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBackdropId(b.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? darkMode
                            ? 'bg-slate-700 text-white font-medium'
                            : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                          : mutedTextCls
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* State */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedTextCls}`}>State</span>
              <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                {stateOptions.map((st) => {
                  const active = uiState === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setUiState(st.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? darkMode
                            ? 'bg-slate-700 text-white font-medium'
                            : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                          : mutedTextCls
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Style + Swipe Compare */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedTextCls}`}>Style</span>
              <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                <button
                  type="button"
                  onClick={() => {
                    setStyleVariant('current');
                    setSwipeCompare(false);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    !swipeCompare && styleVariant === 'current'
                      ? darkMode
                        ? 'bg-slate-700 text-white font-medium'
                        : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedTextCls
                  }`}
                >
                  Current
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStyleVariant('alt');
                    setSwipeCompare(false);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    !swipeCompare && styleVariant === 'alt'
                      ? darkMode
                        ? 'bg-slate-700 text-white font-medium'
                        : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedTextCls
                  }`}
                >
                  {altStyleLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setSwipeCompare((v) => !v)}
                  aria-pressed={swipeCompare}
                  title="Swipe to compare styles side by side"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    swipeCompare
                      ? darkMode
                        ? 'bg-white text-slate-950 font-semibold'
                        : 'bg-[#111827] text-white font-medium'
                      : mutedTextCls
                  }`}
                >
                  <Columns2 className="w-3 h-3" />
                  <span>Swipe</span>
                </button>
              </div>
            </div>

            {/* A- / A+ Compact Text-Size Nudge (100% / 115% / 130%) */}
            <div
              className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}
              aria-label="HUD text size"
            >
              <button
                type="button"
                onClick={() => setTextScaleIdx((i) => Math.max(0, i - 1))}
                disabled={textScaleIdx === 0}
                title="Decrease HUD text size"
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  darkMode ? 'text-slate-100 hover:bg-slate-700' : 'text-[#374151] hover:bg-white'
                }`}
              >
                A-
              </button>
              <span
                className={`px-1.5 text-[11px] font-medium tabular-nums select-none ${
                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                }`}
              >
                {Math.round(textScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setTextScaleIdx((i) => Math.min(TEXT_SCALE_STEPS.length - 1, i + 1))}
                disabled={textScaleIdx === TEXT_SCALE_STEPS.length - 1}
                title="Increase HUD text size"
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  darkMode ? 'text-slate-100 hover:bg-slate-700' : 'text-[#374151] hover:bg-white'
                }`}
              >
                A+
              </button>
            </div>
          </div>

          <div
            className={`text-[11px] font-medium tabular-nums whitespace-nowrap shrink-0 ${mutedTextCls}`}
          >
            {activeScreen.label}
          </div>
        </div>

        {/* STAGE + RESIZABLE RIGHT SELECTION COLUMN */}
        <div className="flex-1 min-h-0 flex p-4 overflow-hidden">
          {/* 16:9 Live Game Preview Frame + Close-by Floating Drawing Dock Directly Below */}
          <main
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-3 overflow-hidden ${
              showRightColumn ? 'mr-2' : ''
            }`}
          >
            <div
              ref={stageRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerLeave={handleStagePointerUp}
              className={`relative w-full ${
                sidebarOpen ? 'max-w-[900px]' : 'max-w-[1040px]'
              } aspect-video rounded-xl overflow-hidden border shadow-sm select-none ${
                darkMode ? 'border-slate-700 bg-slate-900' : 'border-[#d1d5db] bg-[#141720]'
              }`}
            >
              {/* Real Gameplay Backdrop */}
              <div className="absolute inset-0">
                {activeBackdrop.cropStyle ? (
                  <div
                    role="img"
                    aria-label={`${activeProject.name} gameplay backdrop`}
                    className="w-full h-full"
                    style={activeBackdrop.cropStyle}
                  />
                ) : activeBackdrop.image ? (
                  <img
                    src={activeBackdrop.image}
                    alt={`${activeProject.name} gameplay backdrop`}
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#131823] via-[#1a2030] to-[#0f131c]" />
                )}

                <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/50 pointer-events-none" />

                {isLow && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      boxShadow: 'inset 0 0 84px rgba(220, 38, 38, 0.55)',
                    }}
                  />
                )}

                {/* HUD Layer(s): Single Style OR True 50/50 Isolated Before/After Swipe Split */}
                {swipeCompare ? (
                  <>
                    {/* Left side: Current style, clipped cleanly on the right & isolated */}
                    <div
                      className="absolute inset-0 pointer-events-none isolate"
                      style={{ clipPath: `inset(0 ${100 - swipePct}% 0 0)` }}
                    >
                      {renderHudScreens('current', false)}
                    </div>

                    {/* Right side: Alt style (Parchment / Glass), clipped cleanly on the left & isolated */}
                    <div
                      className="absolute inset-0 pointer-events-none isolate"
                      style={{ clipPath: `inset(0 0 0 ${swipePct}%)` }}
                    >
                      {renderHudScreens('alt', false)}
                    </div>

                    {/* Crisp Swipe Split Labels + Draggable Divider */}
                    <div className="absolute bottom-3 left-3 pointer-events-none px-2 py-0.5 rounded bg-black/75 text-white text-[10.5px] font-medium z-30">
                      Current
                    </div>
                    <div className="absolute bottom-3 right-3 pointer-events-none px-2 py-0.5 rounded bg-black/75 text-white text-[10.5px] font-medium z-30">
                      {altStyleLabel}
                    </div>
                    <div
                      style={{ left: `${swipePct}%` }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        swipeDragRef.current = true;
                      }}
                      title="Drag to compare Current vs alternate style"
                      className="absolute inset-y-0 -translate-x-1/2 w-6 flex items-center justify-center cursor-ew-resize z-40"
                    >
                      <div className="w-0.5 h-full bg-white/95 shadow-xs" />
                      <div className="absolute w-7 h-7 rounded-full bg-white border border-[#d1d5db] shadow-md flex items-center justify-center text-[11px] font-semibold text-[#111827]">
                        ↔
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="absolute inset-0">{renderHudScreens(styleVariant, true)}</div>
                )}
              </div>

              {/* INTERACTIVE SVG MARKUP OVERLAY (Freehand / Circle / Rect / Arrow / Pin) */}
              <svg
                ref={svgRef}
                viewBox="0 0 1000 562.5"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className={`absolute inset-0 w-full h-full z-30 ${
                  markupDrawMode ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
                }`}
                aria-label="HUD markup annotation layer"
              >
                <defs>
                  <marker
                    id="hud-markup-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 9 5 L 0 9 z" fill="#ef4444" />
                  </marker>
                </defs>
                {strokes.map((stroke) => {
                  const clickDeleteProps = !markupDrawMode
                    ? {
                        className: 'pointer-events-auto cursor-pointer hover:opacity-75',
                        onClick: (e: React.MouseEvent) => {
                          e.stopPropagation();
                          handleDeleteStroke(stroke.id);
                        },
                      }
                    : {};

                  if (stroke.kind === 'pin' && stroke.points[0]) {
                    const p = stroke.points[0];
                    return (
                      <g
                        key={stroke.id}
                        {...clickDeleteProps}
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.55))' }}
                      >
                        <title>Click to remove pin</title>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={14}
                          fill="#ef4444"
                          stroke="#ffffff"
                          strokeWidth="2.5"
                        />
                        <text
                          x={p.x}
                          y={p.y + 4.5}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill="#ffffff"
                        >
                          {stroke.pinIndex ?? 1}
                        </text>
                      </g>
                    );
                  }

                  if (stroke.kind === 'circle' && stroke.points.length >= 2) {
                    const [a, b] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
                    const cx = (a.x + b.x) / 2;
                    const cy = (a.y + b.y) / 2;
                    const rx = Math.max(6, Math.abs(b.x - a.x) / 2);
                    const ry = Math.max(6, Math.abs(b.y - a.y) / 2);
                    return (
                      <ellipse
                        key={stroke.id}
                        cx={cx}
                        cy={cy}
                        rx={rx}
                        ry={ry}
                        fill="rgba(239, 68, 68, 0.08)"
                        stroke="#ef4444"
                        strokeWidth="4.2"
                        style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                        {...clickDeleteProps}
                      >
                        <title>Click to remove circle</title>
                      </ellipse>
                    );
                  }

                  if (stroke.kind === 'rect' && stroke.points.length >= 2) {
                    const [a, b] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
                    const x = Math.min(a.x, b.x);
                    const y = Math.min(a.y, b.y);
                    const w = Math.max(8, Math.abs(b.x - a.x));
                    const h = Math.max(8, Math.abs(b.y - a.y));
                    return (
                      <rect
                        key={stroke.id}
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx={8}
                        fill="rgba(239, 68, 68, 0.08)"
                        stroke="#ef4444"
                        strokeWidth="4.2"
                        style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                        {...clickDeleteProps}
                      >
                        <title>Click to remove rectangle</title>
                      </rect>
                    );
                  }

                  if (stroke.kind === 'arrow' && stroke.points.length >= 2) {
                    const [a, b] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
                    return (
                      <line
                        key={stroke.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="#ef4444"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        markerEnd="url(#hud-markup-arrow)"
                        style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                        {...clickDeleteProps}
                      >
                        <title>Click to remove arrow</title>
                      </line>
                    );
                  }

                  return (
                    <path
                      key={stroke.id}
                      d={pointsToSvgPath(stroke.points)}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                      {...clickDeleteProps}
                    >
                      <title>Click to remove stroke</title>
                    </path>
                  );
                })}
              </svg>

              {markupDrawMode && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none z-40 px-2.5 py-0.5 rounded-full bg-rose-600/95 text-white text-[10.5px] font-medium shadow-sm">
                  {activeDrawTool === 'pin'
                    ? 'Click anywhere to drop a callout pin · Esc to exit'
                    : `Drag to draw ${activeDrawTool} markup · Ctrl+Z to undo · Esc to exit`}
                </div>
              )}
            </div>

            {/* CLOSE-BY FLOATING DRAWING DOCK DIRECTLY BELOW THE 16:9 STAGE */}
            <div
              role="toolbar"
              aria-label="HUD markup drawing dock"
              className="flex flex-wrap items-center justify-center gap-1 max-w-full px-2 py-1.5 rounded-2xl bg-[#111827] border border-slate-700/90 text-slate-200 shadow-lg shrink-0 select-none"
            >
              {(
                [
                  { id: 'freehand', label: 'Freehand', icon: <PenTool className="w-3.5 h-3.5" /> },
                  { id: 'circle', label: 'Circle', icon: <Circle className="w-3.5 h-3.5" /> },
                  { id: 'rect', label: 'Rect', icon: <Square className="w-3.5 h-3.5" /> },
                  { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
                  { id: 'pin', label: 'Pin', icon: <MapPin className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tool) => {
                const active = activeDrawTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveDrawTool((cur) => (cur === tool.id ? null : tool.id))}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-rose-500 text-white shadow-xs'
                        : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {tool.icon}
                    <span>{tool.label}</span>
                  </button>
                );
              })}

              <div className="h-4 w-px bg-slate-700 mx-1" aria-hidden="true" />

              <button
                type="button"
                onClick={handleUndoStroke}
                disabled={strokes.length === 0}
                title="Undo last stroke (Ctrl+Z)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium text-slate-200 hover:bg-slate-800 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
                <kbd className="text-[10px] text-slate-400 font-normal">Ctrl+Z</kbd>
              </button>

              <button
                type="button"
                onClick={() => updateCurrentScreenStrokes(() => [])}
                disabled={strokes.length === 0}
                title="Clear all strokes on this screen"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium text-slate-300 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear all</span>
              </button>
            </div>
          </main>

          {/* RESIZABLE RIGHT COLUMN: Selection Prompt Card + Dismissible Quick Tips below */}
          {showRightColumn && (
            <>
              <ResizeHandle
                side="left"
                width={rightPanelWidth}
                minWidth={300}
                maxWidth={520}
                onResize={setRightPanelWidth}
                darkMode={darkMode}
                ariaLabel="Resize UI direction panel"
              />
              <div
                style={{ width: rightPanelWidth }}
                className="ml-2 shrink-0 flex flex-col gap-3 min-h-0 overflow-y-auto"
              >
              {selectedWidget && (
                <aside
                  className={`rounded-xl border shadow-xs overflow-hidden shrink-0 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e2e8f0] text-[#111827]'
                  }`}
                  aria-label="Direction note"
                >
                  <div
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b ${
                      darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          darkMode ? 'bg-slate-200' : 'bg-[#111827]'
                        }`}
                      />
                      <span className="text-[12.5px] font-semibold tracking-[-0.01em] truncate">
                        {selectedWidget.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedWidgetId(null)}
                      title="Close panel"
                      aria-label="Close panel"
                      className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                        darkMode
                          ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                          : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-3.5 space-y-3">
                    {/* 1-click Queue New Position banner when widget was dragged */}
                    {hasMovedSelectedWidget && (
                      <div
                        className={`rounded-lg border p-2.5 space-y-2 ${
                          darkMode
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                            : 'bg-amber-50/70 border-amber-200 text-amber-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Move className="w-3 h-3 shrink-0" />
                            <span>Before → Here</span>
                          </span>
                          <span className="tabular-nums opacity-80">
                            {selectedOffset.dx >= 0 ? '+' : ''}
                            {Math.round(selectedOffset.dx)}px, {selectedOffset.dy >= 0 ? '+' : ''}
                            {Math.round(selectedOffset.dy)}px
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleQueueNewPosition}
                            className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors ${
                              darkMode
                                ? 'bg-white hover:bg-slate-200 text-slate-900'
                                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                            }`}
                          >
                            {positionQueuedNotice ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Position queued</span>
                              </>
                            ) : (
                              <span>Queue new position</span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleResetSelectedPosition}
                            title="Reset widget position"
                            className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                              darkMode
                                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:text-white'
                                : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:text-[#111827]'
                            }`}
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Your direction + InlineMediaPrompt */}
                    <div className="space-y-1.5">
                      <span
                        className={`text-[12px] font-medium block ${
                          darkMode ? 'text-slate-200' : 'text-[#374151]'
                        }`}
                      >
                        Your direction
                      </span>
                      <InlineMediaPrompt
                        key={activeDraftKey}
                        segments={promptSegments}
                        onChangeSegments={setPromptSegments}
                        darkMode={darkMode}
                        minHeightClass="min-h-[116px]"
                      />
                      {promptSegments.some((s) => s.type === 'media' && s.mediaUrl) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {promptSegments
                            .filter((s) => s.type === 'media' && s.mediaUrl)
                            .map((s, idx) => (
                              <button
                                key={`thumb-${s.mediaName}-${idx}`}
                                type="button"
                                onClick={() =>
                                  openMediaLightbox({
                                    src: s.mediaUrl,
                                    title: s.mediaName || 'Attached reference',
                                    subtitle: `${activeScreen.label} · ${selectedWidget.label}`,
                                  })
                                }
                                title={`Inspect ${s.mediaName}`}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                                  darkMode
                                    ? 'bg-slate-800 border-slate-600 text-sky-300 hover:bg-slate-700'
                                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#1d4ed8] hover:bg-white'
                                }`}
                              >
                                <img
                                  src={s.mediaUrl}
                                  alt={s.mediaName || 'Ref'}
                                  className="w-3.5 h-3.5 rounded-[2px] object-cover"
                                />
                                <span className="max-w-[140px] truncate">Inspect {s.mediaName}</span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>

                    {/* Primary #111827 CTA */}
                    <button
                      type="button"
                      onClick={handleAddQueue}
                      disabled={!hasPromptContent}
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg disabled:opacity-45 text-[12px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap ${
                        darkMode
                          ? 'bg-white hover:bg-slate-200 text-slate-900'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      {queuedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Added to Review Queue</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add to Review Queue</span>
                        </>
                      )}
                    </button>
                  </div>
                </aside>
              )}

              {/* Calm Dismissible Quick Tips Card filling the bottom-right empty space */}
              {showQuickTips && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2 shrink-0 ${
                    darkMode
                      ? 'bg-slate-900/70 border-slate-800 text-slate-300'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[12px] font-semibold ${
                        darkMode ? 'text-slate-200' : 'text-[#111827]'
                      }`}
                    >
                      Quick tips
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickTips(false)}
                      aria-label="Dismiss quick tips"
                      title="Dismiss"
                      className={`p-0.5 rounded transition-colors cursor-pointer ${
                        darkMode
                          ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                          : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/60'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11.5px] leading-relaxed">
                    Click any HUD widget to edit · Drag a widget to move it · Use the dock below to
                    annotate or click a mark to remove it
                  </p>
                </div>
              )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
