import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Layers,
  BookOpen,
  Box,
  Kanban,
  Flame,
  Orbit,
  Sun,
  Moon,
  MessageSquarePlus,
  ListChecks,
  Music,
  Compass,
  LayoutGrid,
  GitBranch,
  Film,
  ChevronDown,
  Play,
  Square,
  Sparkles,
  Library,
  Plus,
  Columns2,
  FolderOpen,
  Download,
} from 'lucide-react';
import type { GameId, GameProjectMeta } from '../types/studio';

export type StudioTab =
  | 'canvas'
  | 'bible'
  | 'gallery'
  | '3d-inspect'
  | 'ui-hud'
  | 'systems'
  | 'anim-mocap'
  | 'kanban'
  | 'sounds';

import type { Workspace } from '../projects/workspace';
import { message } from '../projects/api';

interface TopBarProps {
  local?:Workspace;
  onProjects:()=>void;
  projects: GameProjectMeta[];
  activeGame: GameId;
  onSelectGame: (game: GameId) => void;
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  onOpenSearch: () => void;
  onOpenLibrary: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  masterMuted?: boolean;
  onToggleMasterMute?: () => void;
  smoothPlay: boolean;
  onToggleSmoothPlay: () => void;
  askCodexOpen: boolean;
  onToggleAskCodex: () => void;
  reviewQueueCount: number;
  queueOpen?: boolean;
  onOpenReviewQueue: () => void;
  bibleDrawerOpen?: boolean;
  onToggleBibleDrawer?: () => void;
  onOpenModuleTour?: () => void;
  onNotifyPlaytest?: (message: string) => void;
  galleryNeedsLookCount: number;
  kanbanReviewCount: number;
}

const GAME_ACTIVITY_META: Record<
  GameId,
  { count: number; dotCls: string; tooltip: string; buildNumber: number }
> = {
  'last-lantern': {
    count: 4,
    dotCls: 'bg-emerald-500',
    tooltip: '4 active tasks · 2 ready',
    buildNumber: 14,
  },
  'space-hoops': {
    count: 2,
    dotCls: 'bg-blue-500',
    tooltip: '2 active tasks · 1 ready',
    buildNumber: 14,
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  projects,
  local,
  onProjects,
  activeGame,
  onSelectGame,
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenLibrary,
  darkMode,
  onToggleDarkMode,
  smoothPlay,
  onToggleSmoothPlay,
  askCodexOpen,
  onToggleAskCodex,
  reviewQueueCount,
  queueOpen = false,
  onOpenReviewQueue,
  bibleDrawerOpen = false,
  onToggleBibleDrawer,
  onOpenModuleTour,
  onNotifyPlaytest,
  galleryNeedsLookCount,
  kanbanReviewCount,
}) => {
  const [gameRunning, setGameRunning] = useState(false);
  const [playMenuOpen, setPlayMenuOpen] = useState(false);
  const [playMenuPos, setPlayMenuPos] = useState<{ top: number; right: number } | null>(null);
  const playGroupRef = useRef<HTMLDivElement | null>(null);
  const playMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setGameRunning(false);
    setPlayMenuOpen(false);
  }, [activeGame]);

  useEffect(() => {
    if (!playMenuOpen) return;

    const updatePos = () => {
      const rect = playGroupRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPlayMenuPos({
        top: Math.round(rect.bottom + 6),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };

    updatePos();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        playGroupRef.current?.contains(target) ||
        playMenuRef.current?.contains(target)
      ) {
        return;
      }
      setPlayMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlayMenuOpen(false);
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePos);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePos);
    };
  }, [playMenuOpen]);

  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current
      ?.querySelector('button[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);
  const activeBuild = GAME_ACTIVITY_META[activeGame]?.buildNumber ?? 14;

  const tabs: {
    id: StudioTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    tooltip?: string;
  }[] = [
    {
      id: 'kanban',
      label: 'Tasks',
      icon: <Kanban className="w-3 h-3" />,
      badge: kanbanReviewCount > 0 ? kanbanReviewCount : undefined,
      tooltip: 'Tasks & Pixel Studio Floor',
    },
    {
      id: 'canvas',
      label: 'Canvas',
      icon: <Layers className="w-3 h-3" />,
      tooltip: 'Ideas Canvas · Brainstorm boards & iterate with AI',
    },
    {
      id: 'bible',
      label: 'Game Bible',
      icon: <BookOpen className="w-3 h-3" />,
      tooltip:
        activeTab === 'bible'
          ? 'Living Game Bible (Full Page)'
          : 'Peek & cite your Game Bible beside your workspace',
    },
    {
      id: 'gallery',
      label: 'Assets',
      icon: <Box className="w-3 h-3" />,
      badge: galleryNeedsLookCount > 0 ? galleryNeedsLookCount : undefined,
      tooltip: 'Assets, Characters & 3D/2D Dossier',
    },
    {
      id: 'ui-hud',
      label: 'Game UI',
      icon: <LayoutGrid className="w-3 h-3" />,
      tooltip: 'Game UI & HUD Previewer',
    },
    {
      id: 'systems',
      label: 'Story & Rules',
      icon: <GitBranch className="w-3 h-3" />,
      tooltip: 'Story Flow & Combat/Hit-Juice Rules',
    },
    {
      id: 'anim-mocap',
      label: 'Animations',
      icon: <Film className="w-3 h-3" />,
      tooltip: 'Character Animations & Webcam Mocap',
    },
    {
      id: 'sounds',
      label: 'Sounds',
      icon: <Music className="w-3 h-3" />,
      tooltip: 'Sounds, Music & Voice Lab',
    },
  ];

  const surfaceCls = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-[#e5e7eb] text-[#111827]';

  const railBg = darkMode
    ? 'bg-slate-800/80 border-slate-700'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';

  const utilBtnCls = darkMode
    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
    : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:bg-[#f8f9fb] hover:text-[#111827]';

  return (
    <header
      className={`studio-top h-[48px] shrink-0 border-b px-2 flex items-center justify-between gap-1 z-30 select-none overflow-hidden ${surfaceCls}`}
    >
      {/* Left: Brand + Game Switcher */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <button
          className="flex items-center gap-1 shrink-0 cursor-pointer"
          type="button"
          onClick={onProjects}
          title="Projects · 新增、開啟、匯入備份"
          aria-label="我的專案"
          disabled={local?.agentBusy}
        >
          <div
            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
              darkMode ? 'bg-slate-100 text-slate-900' : 'bg-[#111827] text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-[11px] tracking-[-0.015em] whitespace-nowrap">Studio</span>
          <ChevronDown className="w-3 h-3 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onOpenLibrary}
          title="Offline resources & skill guides"
          aria-label="Library"
          className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${darkMode ? 'bg-indigo-950 text-indigo-200 hover:bg-indigo-900' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}
        >
          <Library className="h-3.5 w-3.5" />
          <span className="hidden min-[1550px]:inline">Library</span>
        </button>

        <div className={`h-4 w-px shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e7eb]'}`} />

        {local ? (
          <>
            <div className={`flex items-center gap-1 p-0.5 rounded-lg border ${railBg}`}>
              <button
                type="button"
                onClick={() => local.showOverview(true)}
                className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer shadow-2xs ${darkMode ? 'bg-slate-700' : 'bg-white ring-1 ring-[#e5e7eb]'}`}
                title={local.plan.name + ' · Project overview'}
                aria-label="Overview"
              >
                <FolderOpen className="w-3 h-3 text-indigo-500" />
                <span className="truncate max-w-[clamp(68px,9vw,172px)]">{local.plan.name || '未命名'}</span>
                <span
                  title={local.editor.error ? '未儲存' : local.editor.dirty ? '儲存中' : '已儲存'}
                  className={`sf-save text-[10px] ${local.editor.error ? 'text-red-500' : local.editor.dirty ? 'text-amber-600' : 'text-emerald-600'}`}
                  role="status"
                >
                  <span className="inline-block rounded-full w-1.5 h-1.5 bg-current mr-0.5" />
                  <span className={local.editor.error ? '' : 'max-[1549px]:sr-only'}>
                    {local.editor.error ? '未儲存' : local.editor.dirty ? '儲存中' : '已儲存'}
                  </span>
                </span>
              </button>
              <button
                className="p-1 cursor-pointer"
                type="button"
                onClick={() => void local.editor.exportDraft().catch((e) => local.notify(message(e)))}
                title="匯出備份"
                aria-label="匯出備份"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              title="Visual Review · 概念圖與實機對照"
              aria-label="Visual Review"
              aria-pressed={local.reviewOpen}
              onClick={() => (local.reviewOpen ? local.review(false) : local.openReview())}
              className={`flex items-center gap-1 border rounded-lg py-1 px-1.5 text-[10.5px] font-medium cursor-pointer ${local.reviewOpen ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200' : utilBtnCls}`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden min-[1320px]:inline">Compare</span>
            </button>
          </>
        ) : (
          <>
            {/* Game Switcher with calm per-game activity dot + count */}
            <div
              className={`flex items-center p-0.5 rounded-lg border shrink-0 ${railBg}`}
              role="tablist"
              aria-label="Game switcher"
            >
              {projects.map((project) => {
                const isActive = project.id === activeGame;
                const isLantern = project.id === 'last-lantern';
                const meta = GAME_ACTIVITY_META[project.id];
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectGame(project.id)}
                    title={`${project.name} · ${meta.tooltip}`}
                    className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10.5px] transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? darkMode
                          ? 'bg-slate-700 text-white font-medium shadow-2xs'
                          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                        : darkMode
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-[#6b7280] hover:text-[#111827]'
                    }`}
                  >
                    {isLantern ? (
                      <Flame className={`w-3 h-3 shrink-0 ${isActive ? 'text-amber-600' : 'text-[#9ca3af]'}`} />
                    ) : (
                      <Orbit
                        className={`w-3 h-3 shrink-0 ${
                          isActive ? 'text-slate-700 dark:text-slate-200' : 'text-[#9ca3af]'
                        }`}
                      />
                    )}
                    <span>{isLantern ? 'Last Lantern' : 'Space Hoops'}</span>
                    <span
                      title={meta.tooltip}
                      className={`inline-flex items-center gap-1 px-1 py-0.5 rounded text-[9.5px] font-medium tabular-nums leading-none ${
                        isActive
                          ? darkMode
                            ? 'bg-slate-800/80 text-slate-200'
                            : 'bg-[#f3f4f6] text-[#374151]'
                          : darkMode
                            ? 'text-slate-400'
                            : 'text-[#6b7280]'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotCls}`} />
                      <span>{meta.count}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              title="新增專案或打開已有企劃"
              aria-label="新增或開啟專案"
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] cursor-pointer ${utilBtnCls}`}
              onClick={onProjects}
            >
              <Plus className="w-3 h-3" />
              <span className="hidden min-[1580px]:inline">Project</span>
            </button>
            <span className="text-[9px] uppercase tracking-wide text-slate-500 dark:text-slate-400 ml-1">
              Demo
            </span>
          </>
        )}
      </div>

      {/* Center: 8 Crisp Scannable Primary Tabs */}
      <nav
        className={`flex items-center gap-0.5 p-0.5 rounded-lg border min-w-0 overflow-x-auto ${railBg}`}
        aria-label="Primary workspace views"
        ref={navRef}
      >
        {tabs.map((tab) => {
          const isBibleDocked = tab.id === 'bible' && bibleDrawerOpen && activeTab !== 'bible';
          const isActive =
            !local?.reviewOpen &&
            (activeTab === tab.id || (tab.id === 'gallery' && activeTab === '3d-inspect'));
          return (
            <button
              key={tab.id}
              type="button"
              title={tab.tooltip}
              aria-pressed={isActive || isBibleDocked}
              onClick={() => {
                if (tab.id === 'bible' && activeTab !== 'bible' && onToggleBibleDrawer) {
                  onToggleBibleDrawer();
                } else {
                  onSelectTab(tab.id);
                }
              }}
              className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? darkMode
                    ? 'bg-slate-700 text-white shadow-2xs font-medium'
                    : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb] font-medium'
                  : isBibleDocked
                    ? darkMode
                      ? 'bg-indigo-950/80 text-indigo-200 ring-1 ring-indigo-500/60 font-medium'
                      : 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-300 font-medium'
                    : darkMode
                      ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-700/50'
                      : 'text-[#4b5563] hover:text-[#111827] hover:bg-white/60'
              }`}
            >
              <span
                className={
                  isActive
                    ? darkMode
                      ? 'text-white'
                      : 'text-[#111827]'
                    : isBibleDocked
                      ? darkMode
                        ? 'text-indigo-300'
                        : 'text-indigo-600'
                      : 'text-[#9ca3af]'
                }
              >
                {tab.icon}
              </span>
              <span>{tab.label}</span>
              {isBibleDocked && (
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" aria-hidden="true" />
              )}
              {tab.badge !== undefined && (
                <span
                  className={`text-[9px] font-medium tabular-nums px-1 py-0.5 rounded-full leading-none ${
                    isActive
                      ? darkMode
                        ? 'bg-slate-600 text-slate-100'
                        : 'bg-[#f3f4f6] text-[#111827]'
                      : darkMode
                        ? 'bg-slate-700 text-slate-300'
                        : 'bg-[#e5e7eb]/75 text-[#4b5563]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Play Latest Split Pill + Compact Utility Controls + Tour + Ask + Queue */}
      <div className="flex items-center gap-1 shrink-0">
        {local ? (
          <div className={`flex items-stretch rounded-lg border text-[10.5px] font-medium ${utilBtnCls}`}>
            <button
              type="button"
              className="px-2 py-1 flex items-center gap-1.5 cursor-pointer"
              title={local.engine.enabled ? '試玩 Three.js' : '專案連接'}
              onClick={() =>
                local.engine.play(
                  local.reviewOpen ? local.plan.reviews.find((r) => r.id === local.reviewId) : undefined
                )
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${local.engine.enabled ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              {local.engine.enabled ? 'Play' : 'Connect'}
            </button>
            <button
              type="button"
              aria-label="專案連接"
              title="Connections"
              onClick={local.engine.connect}
              className="px-1.5 border-l border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <ChevronDown className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <>
            {/* Build Status / Play Latest Split Pill + Options Popover */}
            <div
              ref={playGroupRef}
              className={`inline-flex items-stretch rounded-lg border transition-colors shrink-0 ${
                gameRunning
                  ? darkMode
                    ? 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-100'
                    : 'border-[#e5e7eb] bg-white text-[#111827] shadow-2xs'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  const next = !gameRunning;
                  setGameRunning(next);
                  onNotifyPlaytest?.(
                    next
                      ? `Playtest Build #${activeBuild} launched${smoothPlay ? ' · Smooth Play ON' : ''}`
                      : `Playtest Build #${activeBuild} stopped`
                  );
                }}
                title={
                  gameRunning
                    ? `Build #${activeBuild} Running · Click to stop or switch focus`
                    : `Build #${activeBuild} Ready to Play · Click to launch playtest`
                }
                className={`flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-l-lg text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  gameRunning
                    ? darkMode
                      ? 'hover:bg-emerald-900/70'
                      : 'hover:bg-emerald-100/80'
                    : darkMode
                      ? 'hover:bg-slate-700'
                      : 'hover:bg-[#f8f9fb]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 bg-emerald-500 ${
                    gameRunning ? 'animate-pulse' : ''
                  }`}
                />
                <span>{gameRunning ? `Playing v${activeBuild}` : `Play v${activeBuild}`}</span>
              </button>

              <button
                type="button"
                onClick={() => setPlayMenuOpen((v) => !v)}
                title={
                  smoothPlay
                    ? 'Play options · Pause heavy builds while playing is ON'
                    : 'Play options · Launch playtest & smooth play settings'
                }
                aria-label="Playtest options"
                aria-haspopup="menu"
                aria-expanded={playMenuOpen}
                className={`relative flex items-center justify-center px-1.5 rounded-r-lg border-l transition-colors cursor-pointer ${
                  gameRunning
                    ? darkMode
                      ? 'border-emerald-700/60 hover:bg-emerald-900/70'
                      : 'border-emerald-200 hover:bg-emerald-100/80'
                    : darkMode
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
                      : 'border-[#e5e7eb] text-[#6b7280] hover:bg-[#f8f9fb] hover:text-[#111827]'
                }`}
              >
                <ChevronDown className={`w-3 h-3 transition-transform ${playMenuOpen ? 'rotate-180' : ''}`} />
                {smoothPlay && (
                  <span
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>

            {/* Playtest Options Popover (fixed-positioned so header stays overflow-safe) */}
            {playMenuOpen && playMenuPos && (
              <div
                ref={playMenuRef}
                role="menu"
                aria-label="Playtest options"
                style={{ top: playMenuPos.top, right: playMenuPos.right }}
                className={`fixed z-50 w-[264px] rounded-xl border shadow-xl p-1.5 select-none ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                    : 'bg-white border-[#e5e7eb] text-[#111827]'
                }`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const next = !gameRunning;
                    setGameRunning(next);
                    setPlayMenuOpen(false);
                    onNotifyPlaytest?.(
                      next
                        ? `Playtest Build #${activeBuild} launched${smoothPlay ? ' · Smooth Play ON' : ''}`
                        : `Playtest Build #${activeBuild} stopped`
                    );
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode ? 'hover:bg-slate-800 text-slate-100' : 'hover:bg-[#f8f9fb] text-[#111827]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                        gameRunning
                          ? darkMode
                            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : darkMode
                            ? 'bg-slate-800 text-slate-200 border border-slate-700'
                            : 'bg-[#f8f9fb] text-[#111827] border border-[#e5e7eb]'
                      }`}
                    >
                      {gameRunning ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      )}
                    </span>
                    <span className="truncate">
                      {gameRunning
                        ? `Stop Playtest (Build #${activeBuild})`
                        : `Launch Playtest (Build #${activeBuild})`}
                    </span>
                  </span>
                </button>

                <div className={`my-1 border-t ${darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'}`} />

                <button
                  type="button"
                  role="switch"
                  aria-checked={smoothPlay}
                  onClick={onToggleSmoothPlay}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f8f9fb]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium leading-snug">
                      Pause heavy builds while playing
                    </div>
                    <div className="text-[10.5px] text-[#6b7280] leading-tight mt-0.5">
                      Smooth Play · keeps frame rate steady
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        smoothPlay
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : darkMode
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {smoothPlay ? 'On' : 'Off'}
                    </span>
                    <span
                      className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
                        smoothPlay ? 'bg-emerald-600' : darkMode ? 'bg-slate-700' : 'bg-[#d1d5db]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-2xs transition-transform ${
                          smoothPlay ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                  </div>
                </button>
              </div>
            )}
          </>
        )}
        {/* Global Ctrl+K Quick-Jump */}
        <button
          type="button"
          onClick={onOpenSearch}
          title="Quick jump to any asset, sound, canvas zone, or task (Ctrl+K)"
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${utilBtnCls}`}
        >
          <Search className={`w-3 h-3 ${darkMode ? 'text-slate-300' : 'text-[#9ca3af]'}`} />
          <kbd
            className={`text-[9.5px] font-medium tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}
          >
            Ctrl+K
          </kbd>
        </button>

        {/* Light / Dark Toggle */}
        <button
          type="button"
          onClick={onToggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Toggle light or dark mode"
          className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${utilBtnCls}`}
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {/* Compact Module Tour trigger (lives in TopBar so it never covers any sidebar!) */}
        {onOpenModuleTour && activeTab !== '3d-inspect' && (
          <button
            type="button"
            onClick={onOpenModuleTour}
            title={
              activeTab === 'canvas'
                ? 'Open Thariq Canvas walkthrough'
                : 'Open quick walkthrough for this workspace'
            }
            aria-label={activeTab === 'canvas' ? 'Thariq Canvas Tour' : 'Module Tour'}
            className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shadow-2xs shrink-0 ${utilBtnCls}`}
          >
            <Sparkles className="w-3 h-3 text-indigo-500 shrink-0" />
            <span>Tour</span>
          </button>
        )}

        {/* Ask Codex (Clean Neutral Raised Surface) */}
        <button
          type="button"
          onClick={onToggleAskCodex}
          title={local ? 'Studio chat · Codex' : 'Draft a question for the local review queue'}
          aria-label={local ? 'Studio chat' : 'Draft'}
          aria-pressed={askCodexOpen}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shadow-2xs shrink-0 ${
            askCodexOpen
              ? darkMode
                ? 'border-slate-500 bg-slate-700 text-white'
                : 'border-[#111827] bg-[#f8f9fb] text-[#111827]'
              : darkMode
                ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fb] text-[#111827]'
          }`}
        >
          <MessageSquarePlus className={`w-3 h-3 shrink-0 ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`} />
          <span>{local ? (local.agentBusy ? '處理中…' : 'Chat') : 'Draft'}</span>
        </button>

        {/* Primary CTA: Docked Review Queue Toggle */}
        <button
          type="button"
          onClick={onOpenReviewQueue}
          aria-pressed={queueOpen}
          title={queueOpen ? 'Close docked Review Queue' : 'Open docked Review Queue beside workspace'}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            queueOpen
              ? 'bg-[#c2255c] hover:bg-[#a61e4d] text-white'
              : darkMode
                ? 'bg-white hover:bg-slate-200 text-slate-900'
                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
          }`}
        >
          <ListChecks className="w-3 h-3 shrink-0 opacity-90" />
          <span>Queue</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[9px] font-medium tabular-nums leading-none ${
              queueOpen
                ? 'bg-white/20 text-white'
                : darkMode
                  ? 'bg-slate-900/15 text-slate-900'
                  : 'bg-white/15 text-white'
            }`}
          >
            {reviewQueueCount}
          </span>
        </button>
      </div>
    </header>
  );
};
