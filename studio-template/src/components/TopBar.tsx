import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Layers,
  BookOpenText,
  PanelRightOpen,
  PanelRightClose,
  Settings as SettingsIcon,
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
  Activity,
  PanelRight,
  Film,
  ChevronDown,
  Play,
  Sparkles,
  Library,
  Plus,
  Columns2,
  FolderOpen,
  Download,
  FileOutput,
  Users,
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
import { isGuest, message } from '../projects/api';
import { useSharing } from '../projects/Sharing';
import { useText } from '../language';
import { useShortcuts, keyboardTitle, ariaKeys } from '../projects/shortcuts';
import { launchHotaru } from '../projects/Engine';

interface TopBarProps {
  local?: Workspace;
  onBrief?: () => void;
  onInspect?: () => void;
  onAnalyze?: () => void;
  inspecting?: boolean;
  issues?: number;
  onProjects: () => void;
  projects: GameProjectMeta[];
  activeGame: GameId;
  onSelectGame: (game: GameId) => void;
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  onOpenSearch: () => void;
  onSettings: () => void;
  onOpenLibrary: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  masterMuted?: boolean;
  onToggleMasterMute?: () => void;
  askCodexOpen: boolean;
  onToggleAskCodex: (panel: boolean) => void;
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
  { count: number; dotCls: string; tooltip: string }
> = {
  'last-lantern': {
    count: 4,
    dotCls: 'bg-emerald-500',
    tooltip: '4 active tasks · 2 ready',
  },
  'space-hoops': {
    count: 2,
    dotCls: 'bg-blue-500',
    tooltip: '2 active tasks · 1 ready',
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  projects,
  local,
  onProjects,onBrief,onInspect,onAnalyze,inspecting,issues,
  activeGame,
  onSelectGame,
  activeTab,
  onSelectTab,
  onOpenSearch,
  onSettings,
  onOpenLibrary,
  darkMode,
  onToggleDarkMode,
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
  const ui = useText();
  const keys=useShortcuts();
  const sharing = useSharing();
  const [launching,setLaunching]=useState(false);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    // An unconditional scroll forces layout of the incoming workspace,
    // even on a wide monitor where all the tabs are already in view.
    const nav = navRef.current;
    const active = nav?.querySelector('button[aria-pressed="true"]');
    if (!nav || !active) return;
    // Observe the available width too, so shrinking a window reveals the
    // active tab without pulling the user back during a manual scroll.
    const observer = new ResizeObserver(() => {
      if (nav.scrollWidth <= nav.clientWidth || !active.matches('[aria-pressed="true"]')) return;
      const rail = nav.getBoundingClientRect(), tab = active.getBoundingClientRect();
      if (tab.left < rail.left || tab.right > rail.right)
        active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    observer.observe(nav);
    observer.observe(active);
    return () => observer.disconnect();
  }, [activeTab]);

  const tabs: {
    id: StudioTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    tooltip?: string;
  }[] = [
    {
      id: 'canvas',
      label: ui('Canvas'),
      icon: <Layers className="w-3.5 h-3.5" />,
      tooltip: ui('Ideas Canvas · Brainstorm boards & iterate with AI'),
    },
    {
      id: 'gallery',
      label: ui('Assets'),
      icon: <Box className="w-3 h-3" />,
      badge: galleryNeedsLookCount > 0 ? galleryNeedsLookCount : undefined,
      tooltip: local ? ui('Asset library') : ui('Assets, Characters & 3D/2D Dossier'),
    },
    {
      id: 'ui-hud',
      label: ui('Game UI'),
      icon: <LayoutGrid className="w-3 h-3" />,
      tooltip: local
        ? ui(local.usesHudEditor ? 'Game UI screens and element layers' : 'Interface designs from Game Bible')
        : ui('Game UI & HUD Previewer'),
    },
    {
      id: 'anim-mocap',
      label: ui('Animations'),
      icon: <Film className="w-3 h-3" />,
      tooltip: local ? ui('Sprite animation') : ui('Character Animations & Webcam Mocap'),
    },
    {
      id: 'sounds',
      label: ui('Sounds'),
      icon: <Music className="w-3 h-3" />,
      tooltip: local
        ? ui(local.usesSoundMix ? 'Mix, audition and export game sounds' : 'Project audio')
        : ui('Sounds, Music & Voice Lab'),
    },
    {
      id: 'kanban',
      label: ui('Tasks'),
      icon: <Kanban className="w-3 h-3" />,
      badge: kanbanReviewCount || undefined,
      tooltip: ui('Tasks, linked reviews and acceptance criteria'),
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
      inert={local?.chatPanel}
      data-sample={!local || undefined}
      className={`studio-top h-[48px] shrink-0 border-b px-2 flex items-center justify-between gap-1 z-30 select-none overflow-hidden ${surfaceCls}`}
    >
      {/* Left: Brand + Game Switcher */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <button
          className="flex items-center gap-1 shrink-0 cursor-pointer"
          type="button"
          onClick={isGuest ? () => sharing.show(true) : onProjects}
          title={ui(isGuest ? 'Shared workspace' : 'Projects · Create, open or import a backup')}
          aria-label={ui(isGuest ? 'Shared workspace' : 'My projects')}
          disabled={!isGuest && local?.agentBusy}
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

        {sharing.room && (
          <button type="button" className="co-top" aria-label={ui('Participants')} title={ui('Collaboration') + ' · ' + sharing.room.name}
            onClick={() => sharing.show(true)}>
            <Users />{sharing.room.members.length}
          </button>
        )}
        {!isGuest && <button
          type="button"
          onClick={onOpenLibrary}
          title={ui('Offline resources & skill guides')}
          aria-label={ui('Library')}
          className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${darkMode ? 'bg-indigo-950 text-indigo-200 hover:bg-indigo-900' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}
        >
          <Library className="h-3.5 w-3.5" />
          <span className="hidden min-[1740px]:inline">{ui('Library')}</span>
        </button>}

        <div className={`h-4 w-px shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e7eb]'}`} />

        {local ? (
          <>
            <div className={`flex items-center gap-1 p-0.5 rounded-lg border ${railBg}`}>
              <button
                type="button"
                onClick={() => local.showOverview(true)}
                className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer shadow-2xs ${darkMode ? 'bg-slate-700' : 'bg-white ring-1 ring-[#e5e7eb]'}`}
                title={local.plan.name + ui(' · Project overview')}
                aria-label={ui('Overview')}
              >
                <FolderOpen className="w-3 h-3 text-indigo-500" />
                <span className="truncate max-w-[clamp(68px,9vw,172px)]">{local.plan.name || ui('Untitled')}</span>
                <span
                  title={local.editor.error ? ui('Unsaved') : local.editor.dirty ? ui('Saving') : ui('Saved')}
                  className={`sf-save text-[10px] ${local.editor.error ? 'text-red-500' : local.editor.dirty ? 'text-amber-600' : 'text-emerald-600'}`}
                  role="status"
                >
                  <span className="inline-block rounded-full w-1.5 h-1.5 bg-current mr-0.5" />
                  <span className={local.editor.error ? '' : 'max-[1549px]:sr-only'}>
                    {local.editor.error ? ui('Unsaved') : local.editor.dirty ? ui('Saving') : ui('Saved')}
                  </span>
                </span>
              </button>
              <button className="p-1 cursor-pointer" aria-label={ui('Export brief')} title={ui('Export brief')} onClick={onBrief} onMouseDown={e=>e.preventDefault()} type="button"><FileOutput className="h-3.5 w-3.5"/></button>
              <button
                className="p-1 cursor-pointer"
                type="button"
                onClick={() => void local.editor.exportDraft().catch((e) => local.notify(message(e)))}
                title={ui('Export backup')}
                aria-label={ui('Export backup')}
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              title={ui('Visual Review · Compare the concept with gameplay')}
              aria-label={ui('Visual Review')}
              aria-pressed={local.reviewOpen}
              onClick={() => local.reviewOpen ? local.review(false) : activeTab==='ui-hud' && local.project.connection?.hud ? local.openHudReview() : local.openReview()}
              className={`flex items-center gap-1 border rounded-lg py-1 px-1.5 text-[10.5px] font-medium cursor-pointer ${local.reviewOpen ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200' : utilBtnCls}`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden min-[1320px]:inline">{ui('Compare')}</span>
            </button>
            <button type="button" aria-pressed={activeTab==='systems'&&local.storyMode==='intelligence'} aria-label={ui('Project Intelligence')}
              onClick={onAnalyze} title={ui('Project Intelligence')} className="cx-top-tool">
              <Activity/>{!!issues&&<span>{issues}</span>}
            </button>
            <button type="button" aria-label={ui('Inspector')} aria-pressed={!!inspecting}
              onClick={onInspect} title={ui('Inspector')} className="cx-top-tool"><PanelRight/></button>
          </>
        ) : (
          <>
            {/* Game Switcher with calm per-game activity dot + count */}
            <div
              className={`flex items-center p-0.5 rounded-lg border shrink-0 ${railBg}`}
              role="tablist"
              aria-label={ui('Game switcher')}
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
                      data-activity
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
              title={ui('Create or open a project')}
              aria-label={ui('New or existing project')}
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] cursor-pointer ${utilBtnCls}`}
              onClick={onProjects}
            >
              <Plus className="w-3 h-3" />
              <span className="hidden min-[1740px]:inline">{ui('Project')}</span>
            </button>
            <span className="text-[9px] uppercase tracking-wide text-slate-500 dark:text-slate-400 ml-1">
              {ui('Demo')}
            </span>
          </>
        )}
      </div>

      {/* Game Bible and Canvas are the two design workspaces. */}
      <nav
        className={`flex items-center gap-0.5 p-0.5 rounded-lg border min-w-0 overflow-x-auto ${railBg}`}
        aria-label={ui('Primary workspace views')}
        ref={navRef}
      >
        <div className="bible-switch">
          <button type="button" className="bible-main" data-reference-tab="bible" aria-pressed={activeTab === 'bible' && !local?.reviewOpen}
            title={ui('Open Game Bible editor')} onClick={() => onSelectTab('bible')}>
            <BookOpenText aria-hidden="true" />Game Bible
          </button>
          {activeTab !== 'bible' && onToggleBibleDrawer && (
            <button type="button" className="bible-split" aria-expanded={bibleDrawerOpen}
              title={bibleDrawerOpen ? ui('Close side view') : ui('Open Game Bible alongside')}
              aria-label={bibleDrawerOpen ? ui('Close side view') : ui('Open Game Bible alongside')}
              onClick={onToggleBibleDrawer}>
              {bibleDrawerOpen ? <PanelRightClose/> : <PanelRightOpen/>}
            </button>
          )}
        </div>
        {tabs.map((tab) => {
          const isActive =
            !local?.reviewOpen &&
            (activeTab === tab.id ||
              (tab.id === 'canvas' && activeTab === 'systems' && local?.storyMode !== 'intelligence') ||
              (tab.id === 'gallery' && activeTab === '3d-inspect'));
          return (
            <button
              key={tab.id}
              data-reference-tab={tab.id}
              type="button"
              title={tab.tooltip}
              aria-pressed={isActive}
              onClick={() => onSelectTab(tab.id)}
              className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? darkMode
                    ? 'bg-slate-700 text-white shadow-2xs font-medium'
                    : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb] font-medium'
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
                      : 'text-[#9ca3af]'
                }
              >
                {tab.icon}
              </span>
              <span>{tab.label}</span>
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
        {isGuest && local ? (
          <button type="button" className={`rounded-lg border px-2 py-1 text-[10.5px] cursor-pointer ${utilBtnCls}`}
            onClick={() => local.deliveryPanel(true)}>{ui(local.plan.start ? 'Preview' : 'Engine files')}</button>
        ) : local ? (
          <div className={`flex items-stretch rounded-lg border text-[10.5px] font-medium ${utilBtnCls}`}>
            <button
              type="button"
              className="px-2 py-1 flex items-center gap-1.5 cursor-pointer"
              title={local.engine.linked ? ui(local.engine.canPlay ? 'Run & compare' : 'Inspect scenes') : local.engine.enabled ? ui('Play Three.js') : local.plan.start?ui('Play story preview'):ui('Project connections')}
              onClick={() =>
                !local.engine.name&&local.plan.start?local.deliveryPanel(true):local.engine.play(
                  local.reviewOpen ? local.plan.reviews.find((r) => r.id === local.reviewId) : undefined
                )
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${local.engine.name ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              {local.engine.linked ? ui(local.engine.canPlay ? 'Play' : 'Inspect') : local.engine.enabled ? ui('Play') : local.plan.start?ui('Preview'):ui('Connect')}
            </button>
            <button
              type="button"
              aria-label={ui('Project connections')}
              title={ui('Connections')}
              onClick={local.engine.connect}
              className="px-1.5 border-l border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <ChevronDown className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <button
            type="button" className={`flex items-center gap-1.5 border rounded-lg px-2 py-1 font-medium text-[10.5px] whitespace-nowrap cursor-pointer ${utilBtnCls}`}
            title={ui('Play Hotaru Crossing and compare the game with the concept in Studio')}
            aria-label={ui('Play · Hotaru Crossing')} disabled={launching}
            onClick={async()=>{
              setLaunching(true);
              try{await launchHotaru()}catch(e){onNotifyPlaytest?.(message(e))}
              finally{setLaunching(false)}
            }}>
            <Play className="w-3 h-3 text-emerald-500 fill-current"/>
            <span className="hidden min-[1380px]:inline">{launching?ui('Opening…'):ui('Play · Hotaru Crossing')}</span>
            <span className="min-[1380px]:hidden">{launching?ui('Opening…'):ui('Play')}</span>
          </button>
        )}
        {/* Global Ctrl+K Quick-Jump */}
        <button
          type="button"
          onClick={onOpenSearch}
          title={[ui('Search Studio'),keyboardTitle(keys.search)].filter(Boolean).join(' · ')}
          aria-label={ui('Search Studio')}
          aria-keyshortcuts={ariaKeys(keys.search)}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${utilBtnCls}`}
        >
          <Search className={`w-3 h-3 ${darkMode ? 'text-slate-300' : 'text-[#9ca3af]'}`} />
          <kbd
            className={`text-[9.5px] font-medium tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}
          >
            {keyboardTitle(keys.search)}
          </kbd>
        </button>

        <button type="button" onClick={onSettings} title={ui('Studio settings')} aria-label={ui('Settings')}
          className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${utilBtnCls}`}>
          <SettingsIcon className="w-3.5 h-3.5" />
        </button>
        {/* Light / Dark Toggle */}
        <button
          type="button"
          onClick={onToggleDarkMode}
          title={darkMode ? ui('Switch to light mode') : ui('Switch to dark mode')}
          aria-label={ui('Toggle light or dark mode')}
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
              !local && activeTab === 'canvas'
                ? ui('Open Thariq Canvas walkthrough')
                : ui('Open quick walkthrough for this workspace')
            }
            aria-label={!local && activeTab === 'canvas' ? ui('Thariq Canvas Tour') : ui('Module Tour')}
            className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shadow-2xs shrink-0 ${utilBtnCls}`}
          >
            <Sparkles className="w-3 h-3 text-indigo-500 shrink-0" />
            <span>{ui('Tour')}</span>
          </button>
        )}

        {/* Ask Codex (Clean Neutral Raised Surface) */}
        <button
          type="button"
          id={local ? 'studio-chat-toggle' : undefined}
          aria-controls={local ? 'studio-chat' : undefined}
          aria-keyshortcuts={local ? ariaKeys(keys.focus) : undefined}
          onClick={(event) => onToggleAskCodex(!!local && event.shiftKey)}
          title={local ? [ui('Focus chat'),keyboardTitle(keys.focus)].filter(Boolean).join(' · ')+'\n'+ui('Shift-click to maximize chat') : ui('Draft a question for the local review queue')}
          aria-label={local ? ui('Studio chat') : ui('Draft')}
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
          <span>{local ? (local.agentBusy ? ui('Working…') : ui('Chat')) : ui('Draft')}</span>
        </button>

        {/* Primary CTA: Docked Review Queue Toggle */}
        <button
          type="button"
          onClick={onOpenReviewQueue}
          aria-pressed={queueOpen}
          title={queueOpen ? ui('Close docked Review Queue') : ui('Open docked Review Queue beside workspace')}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            queueOpen
              ? 'bg-[#c2255c] hover:bg-[#a61e4d] text-white'
              : darkMode
                ? 'bg-white hover:bg-slate-200 text-slate-900'
                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
          }`}
        >
          <ListChecks className="w-3 h-3 shrink-0 opacity-90" />
          <span>{ui('Queue')}</span>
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
