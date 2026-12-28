import { useText } from '../language';
import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Copy,
  Check,
  ArrowUp,
  ArrowDown,
  Trash2,
  Kanban,
  Clock,
  RotateCcw,
  Sparkles,
  Image as ImageIcon,
  Mic,
  Crosshair,
  Plus,
  CopyPlus,
  Scissors,
  ZoomIn,
  ChevronLeft,
  ChevronDown,
  Filter,
} from 'lucide-react';
import type { GameId, GameProjectMeta } from '../types/studio';
import type {
  ActiveBatchItem,
  ReviewQueueItem,
} from '../utils/studioAdapters';
import type { StudioTab } from './TopBar';
import type { AttachedMedia } from './FloatingPromptBox';
import { openMediaLightbox } from './MediaLightbox';
import { ResizeHandle } from './ResizeHandle';

export type DrawerQueueItem = Omit<ReviewQueueItem, 'tab'> & {
  tab: StudioTab;
  /** Optional AI-assigned or custom category tag for queue filtering */
  category?: string;
};

const TAB_DISPLAY_LABELS: Record<StudioTab, string> = {
  kanban: 'Tasks',
  canvas: 'Canvas',
  bible: 'Game Bible',
  gallery: 'Assets',
  '3d-inspect': 'Assets',
  'ui-hud': 'Game UI',
  systems: 'Canvas',
  'anim-mocap': 'Animations',
  sounds: 'Sounds',
};

function getQueueItemCategory(item: DrawerQueueItem): string {
  if (item.category && item.category.trim()) return item.category.trim();
  return TAB_DISPLAY_LABELS[item.tab] ?? item.tab;
}

interface PlaytestWaveNote {
  id: string;
  targetName: string;
  tab: StudioTab;
  sourceKind: 'voice' | 'inspector';
  badge: string;
  thumbnail: string;
  attachmentName: string;
  note: string;
}

const PLAYTEST_WAVES_BY_GAME: Record<GameId, PlaytestWaveNote[]> = {
  'last-lantern': [
    {
      id: 'pw-ll-1',
      targetName: 'Tower Upgrade Card HUD',
      tab: 'ui-hud',
      sourceKind: 'inspector',
      badge: 'In-game pin · Tower Card',
      thumbnail: '/assets/last-lantern/tower-levels.webp',
      attachmentName: 'playtest-tower-card.webp',
      note: 'Upgrade cost pill feels tight on the Tier-2 Bombard card — add 8px breathing room on the right edge.',
    },
    {
      id: 'pw-ll-2',
      targetName: 'Lamplighter Hero Readability',
      tab: 'gallery',
      sourceKind: 'voice',
      badge: 'Voice note · 01:42',
      thumbnail: '/assets/last-lantern/hero.webp',
      attachmentName: 'playtest-hero-0142.webp',
      note: 'Lantern bounce looks awesome on the bridge; brighten the cloak rim catchlight slightly during dusk waves.',
    },
    {
      id: 'pw-ll-3',
      targetName: 'Strawjack Enemy Silhouette',
      tab: 'gallery',
      sourceKind: 'inspector',
      badge: 'In-game pin · Strawjack',
      thumbnail: '/assets/last-lantern/cutout-strawjack.webp',
      attachmentName: 'playtest-strawjack-pin.webp',
      note: 'Strawjack blends into the unlit grass edge near the bridge choke — bump warm rim contrast slightly.',
    },
  ],
  'space-hoops': [
    {
      id: 'pw-sh-1',
      targetName: 'Cargo Bay Half-Court Lines',
      tab: 'gallery',
      sourceKind: 'voice',
      badge: 'Voice note · 01:42',
      thumbnail: '/assets/space-hoops/fixes.jpg',
      attachmentName: 'playtest-court-0142.webp',
      note: 'Court pacing feels snappy — soften specular glare under the free-throw lane so the ball pops on fast drives.',
    },
    {
      id: 'pw-sh-2',
      targetName: 'Green-Release Shot Meter',
      tab: 'ui-hud',
      sourceKind: 'inspector',
      badge: 'In-game pin · Shot Meter',
      thumbnail: '/assets/space-hoops/fixes.jpg',
      attachmentName: 'playtest-shot-meter.webp',
      note: 'Lift the green-release arc 12px above the rim silhouette so contested fadeaways stay readable.',
    },
    {
      id: 'pw-sh-3',
      targetName: 'Mech #21 (Rook) Shoulder Rig',
      tab: 'gallery',
      sourceKind: 'inspector',
      badge: 'In-game pin · Rook (#21)',
      thumbnail: '/assets/space-hoops/mech-views.webp',
      attachmentName: 'playtest-rook-pin.webp',
      note: 'Left shoulder plate pinches slightly at peak dunk block — smooth the upper deltoid weight paint.',
    },
  ],
};

interface ReviewQueueDrawerProps {
  panel: { width: number; minWidth: number; maxWidth: number };
  onResize: (width: number) => void;
  onReset: () => void;
  privateProject?:boolean;
  saveTasks?:()=>void;
  open: boolean;
  onClose: () => void;
  activeProject: GameProjectMeta;
  items: DrawerQueueItem[];
  activeBatch: ActiveBatchItem[];
  onUpdateNote: (itemId: string, note: string) => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onRemoveItem: (itemId: string) => void;
  onDuplicateItem?: (itemId: string) => void;
  onSplitItem?: (itemId: string) => void;
  onJumpToKanban: (taskId?: string) => void;
  onAddToReviewQueue?: (entry: {
    targetId?: string;
    targetName: string;
    tab: StudioTab;
    note: string;
    attachments: AttachedMedia[];
    action: 'note' | 'revert';
  }) => void;
  onAddBatchToReviewQueue?: (
    entries: {
      targetId?: string;
      targetName: string;
      tab: StudioTab;
      note: string;
      attachments: AttachedMedia[];
      action: 'note' | 'revert';
    }[],
    summaryMessage: string
  ) => void;
  darkMode?: boolean;
}

const cleanDisplayTitle = (title: string) =>
  title.replace(/\s*\(-?\d+(?:\.\d+)?\s*LUFS\)/gi, '').trim();

export const ReviewQueueDrawer: React.FC<ReviewQueueDrawerProps> = ({
  panel, onResize, onReset,
  open,
  onClose,
  activeProject,
  items,
  activeBatch,
  privateProject,
  saveTasks,
  onUpdateNote,
  onMoveItem,
  onRemoveItem,
  onDuplicateItem,
  onSplitItem,
  onJumpToKanban,
  onAddToReviewQueue,
  onAddBatchToReviewQueue,
  darkMode = false,
}) => {
  const ui = useText();
  const [preview, setPreview] = useState(false);
  const [drawerView, setDrawerView] = useState<'queue' | 'history'>('queue');
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [notesAddedByGame, setNotesAddedByGame] = useState<Record<string, boolean>>({});
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('ALL');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState<boolean>(false);

  useEffect(() => {
    setPreview(false);
    setDrawerView('queue');
    setActiveCategoryFilter('ALL');
    setMoreFiltersOpen(false);
  }, [activeProject.id, open]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      const cat = getQueueItemCategory(item);
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([label, count]) => ({ label, count }));
  }, [items]);

  useEffect(() => {
    if (
      activeCategoryFilter !== 'ALL' &&
      !categoryCounts.some((c) => c.label === activeCategoryFilter)
    ) {
      setActiveCategoryFilter('ALL');
    }
  }, [activeCategoryFilter, categoryCounts]);

  const filteredItems = useMemo(() => {
    if (activeCategoryFilter === 'ALL') return items;
    return items.filter((item) => getQueueItemCategory(item) === activeCategoryFilter);
  }, [items, activeCategoryFilter]);

  if (!open) return null;

  const gameBatch = activeBatch.filter((b) => b.gameId === activeProject.id);
  const inGameNotes = privateProject?[]:PLAYTEST_WAVES_BY_GAME[activeProject.id] ?? [];
  const notesAdded = Boolean(notesAddedByGame[activeProject.id]);

  const handleAddInGameNotesToQueue = () => {
    if (notesAdded || inGameNotes.length === 0) return;
    const entries = inGameNotes.map((entry) => ({
      targetId: entry.id,
      targetName: entry.targetName,
      tab: entry.tab,
      note: `[${entry.badge}] ${entry.note}`,
      attachments: [{ name: entry.attachmentName, previewUrl: entry.thumbnail }],
      action: 'note' as const,
    }));
    if (onAddBatchToReviewQueue) {
      onAddBatchToReviewQueue(entries, `${entries.length} in-game notes added to Queue`);
    } else if (onAddToReviewQueue) {
      [...entries].reverse().forEach((e) => onAddToReviewQueue(e));
    }
    setNotesAddedByGame((prev) => ({ ...prev, [activeProject.id]: true }));
    setNotesExpanded(false);
  };

  const inlineCategories = categoryCounts.slice(0, 4);
  const overflowCategories = categoryCounts.slice(4);

  return (
    <div className="flex h-full shrink-0">
      <ResizeHandle
        side="left"
        {...panel}
        onResize={onResize}
        onReset={onReset}
        darkMode={darkMode}
        ariaLabel={ui('Resize Review Queue')}
      />
      <aside
        aria-label={ui('Review Queue')}
        style={{ width: panel.width }}
        className={`shrink-0 h-full flex flex-col border-l shadow-lg ${
          darkMode
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
      {/* Header: Clean Title + Top-Right History Button + Close */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${
          darkMode ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-slate-50/80'
        }`}
      >
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-bold truncate">
            {ui('Review Queue ·')} {activeProject.name}
          </h2>
          <p className={`text-[11px] mt-0.5 truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            {privateProject?ui('Manual draft · this session only'):ui('Pinned beside your workspace until closed.')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!privateProject&&<button
            type="button"
            onClick={() => setDrawerView((v) => (v === 'history' ? 'queue' : 'history'))}
            aria-pressed={drawerView === 'history'}
            title={ui('View example playtest notes')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              drawerView === 'history'
                ? darkMode
                  ? 'bg-white text-slate-900 border-white'
                  : 'bg-[#111827] text-white border-[#111827]'
                : darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>{ui('Playtest notes')}</span>
            <span className="tabular-nums opacity-80">({inGameNotes.length})</span>
          </button>}

          <button
            type="button"
            onClick={onClose}
            aria-label={ui('Close Review Queue')}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              darkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200/70'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {drawerView === 'history' ? (
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          <button
            type="button"
            onClick={() => setDrawerView('queue')}
            className={`inline-flex items-center gap-1 text-[11.5px] font-semibold cursor-pointer ${
              darkMode ? 'text-sky-400 hover:text-sky-300' : 'text-indigo-700 hover:text-indigo-900'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{ui('Back to Active Queue')}</span>
          </button>

          {/* Saved In-Game Notes Reference */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className={`text-[11px] font-bold uppercase tracking-wide ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {ui('Latest In-Game Notes (')}{inGameNotes.length})
              </h3>
              <button
                type="button"
                onClick={handleAddInGameNotesToQueue}
                disabled={notesAdded}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                  notesAdded
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                }`}
              >
                {notesAdded ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>{notesAdded ? ui('Added') : ui('Add Notes to Queue')}</span>
              </button>
            </div>
            <div className="space-y-2">
              {inGameNotes.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-2.5 flex items-start gap-2.5 ${
                    darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-white border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      openMediaLightbox({
                        src: entry.thumbnail,
                        title: entry.targetName,
                        subtitle: entry.badge,
                      })
                    }
                    title={ui('Click to preview full size')}
                    className="relative group shrink-0 rounded-lg overflow-hidden border border-slate-200 cursor-zoom-in"
                  >
                    <img
                      src={entry.thumbnail}
                      alt={entry.targetName}
                      className="w-14 h-14 object-cover block"
                    />
                    <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center transition-colors">
                      <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100" />
                    </span>
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                        entry.sourceKind === 'voice'
                          ? darkMode
                            ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : darkMode
                          ? 'bg-slate-700 border-slate-600 text-slate-200'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {entry.sourceKind === 'voice' ? (
                        <Mic className="w-2.5 h-2.5" />
                      ) : (
                        <Crosshair className="w-2.5 h-2.5" />
                      )}
                      <span>{entry.badge}</span>
                    </span>
                    <p className={`text-[11.5px] leading-snug ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                      {entry.note}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {/* 1. TOP: Active Kanban Work */}
          <section
            className={`rounded-xl border p-3 ${
              darkMode
                ? 'bg-slate-800/70 border-slate-700'
                : 'bg-[#eef0fc]/55 border-[#c7cdf5]'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wide flex items-center gap-1.5 ${
                  darkMode ? 'text-indigo-300' : 'text-indigo-800'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                {ui('Active Work · Tasks')}
              </span>
              <button
                type="button"
                onClick={() => onJumpToKanban()}
                className={`text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                  darkMode
                    ? 'text-indigo-300 hover:text-indigo-200'
                    : 'text-indigo-700 hover:text-indigo-900'
                }`}
              >
                <Kanban className="w-3 h-3" />
                <span>{ui('Open Tasks')}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              {gameBatch.map((b) => {
                const pill =
                  b.status === 'needs_look'
                    ? {
                        label: ui('Needs Your Look'),
                        cls: darkMode
                          ? 'bg-amber-950/70 text-amber-200 border-amber-700'
                          : 'bg-amber-100 text-amber-800 border-amber-200',
                      }
                    : b.status === 'ready'
                    ? {
                        label: ui('Ready'),
                        cls: darkMode
                          ? 'bg-emerald-950/70 text-emerald-200 border-emerald-700'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-200',
                      }
                    : {
                        label: ui('In Progress'),
                        cls: darkMode
                          ? 'bg-blue-950/70 text-blue-200 border-blue-700'
                          : 'bg-blue-100 text-blue-800 border-blue-200',
                      };
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onJumpToKanban(b.linkedTaskId)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-slate-900/80 border-slate-700 hover:border-indigo-400'
                        : 'bg-white border-slate-200/80 hover:border-indigo-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] font-semibold truncate">
                        {cleanDisplayTitle(b.title)}
                      </div>
                      <div className={`text-[10.5px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        {b.workerName} · {b.updatedAgo}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${pill.cls}`}
                    >
                      {pill.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. BELOW: Pending Items + Compact In-Game Notes Pull-In + Dynamic Category Filters */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                className={`text-[11.5px] font-bold uppercase tracking-wide ${
                  darkMode ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {ui('Pending Items (')}{items.length})
              </h3>

              {inGameNotes.length > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setNotesExpanded((v) => !v)}
                    className={`text-[10.5px] font-medium px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {notesExpanded ? ui('Hide Notes') : `In-Game Notes (${inGameNotes.length})`}
                  </button>
                  {!notesAdded && (
                    <button
                      type="button"
                      onClick={handleAddInGameNotesToQueue}
                      title={ui('Add all captured in-game voice & pin notes to Queue')}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                        darkMode
                          ? 'bg-white text-slate-900 hover:bg-slate-200'
                          : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{ui('Add Notes')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Dynamic Queue Category Filter Bar (scales cleanly with custom AI categories) */}
            {items.length > 0 && categoryCounts.length > 1 && (
              <div
                className="flex flex-wrap items-center gap-1 relative"
                role="tablist"
                aria-label={ui('Filter queue items by category')}
              >
                <Filter className={`w-3 h-3 mr-0.5 shrink-0 ${darkMode ? 'text-slate-400' : 'text-slate-400'}`} />
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryFilter === 'ALL'}
                  onClick={() => {
                    setActiveCategoryFilter('ALL');
                    setMoreFiltersOpen(false);
                  }}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                    activeCategoryFilter === 'ALL'
                      ? darkMode
                        ? 'bg-white text-slate-900 border-white'
                        : 'bg-[#111827] text-white border-[#111827]'
                      : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {ui('All (')}{items.length})
                </button>
                {inlineCategories.map((cat) => {
                  const active = activeCategoryFilter === cat.label;
                  return (
                    <button
                      key={cat.label}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setActiveCategoryFilter(cat.label);
                        setMoreFiltersOpen(false);
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? darkMode
                            ? 'bg-indigo-500 text-white border-indigo-400'
                            : 'bg-indigo-600 text-white border-indigo-600'
                          : darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {cat.label} ({cat.count})
                    </button>
                  );
                })}
                {overflowCategories.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setMoreFiltersOpen((v) => !v)}
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium border cursor-pointer ${
                        overflowCategories.some((c) => c.label === activeCategoryFilter)
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{ui('More (+')}{overflowCategories.length})</span>
                      <ChevronDown className="w-2.5 h-2.5" />
                    </button>
                    {moreFiltersOpen && (
                      <div
                        className={`absolute right-0 top-full mt-1 z-30 min-w-[150px] rounded-xl border shadow-xl p-1 space-y-0.5 ${
                          darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                        }`}
                      >
                        {overflowCategories.map((cat) => (
                          <button
                            key={cat.label}
                            type="button"
                            onClick={() => {
                              setActiveCategoryFilter(cat.label);
                              setMoreFiltersOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                              activeCategoryFilter === cat.label
                                ? darkMode
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-indigo-50 text-indigo-700'
                                : darkMode
                                ? 'text-slate-200 hover:bg-slate-800'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{cat.label}</span>
                            <span className="tabular-nums opacity-75">{cat.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Optional expandable In-Game Notes preview right above pending items */}
            {notesExpanded && (
              <div
                className={`rounded-xl border p-2.5 space-y-2 ${
                  darkMode ? 'bg-slate-800/60 border-slate-700' : 'bg-[#f8f9fb] border-slate-200'
                }`}
              >
                {inGameNotes.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg border p-2 flex items-start gap-2.5 ${
                      darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openMediaLightbox({
                          src: entry.thumbnail,
                          title: entry.targetName,
                          subtitle: entry.badge,
                        })
                      }
                      className="relative group shrink-0 rounded-md overflow-hidden border border-slate-200 cursor-zoom-in"
                    >
                      <img
                        src={entry.thumbnail}
                        alt={entry.targetName}
                        className="w-12 h-12 object-cover block"
                      />
                      <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center">
                        <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100" />
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold truncate">{entry.targetName}</div>
                      <p className={`text-[11px] leading-snug mt-0.5 ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                        {entry.note}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {items.length === 0 ? (
              <div
                className={`rounded-xl border border-dashed p-6 text-center text-[12px] ${
                  darkMode ? 'border-slate-700 text-slate-400' : 'border-slate-300 text-slate-500'
                }`}
              >
                {privateProject
                  ? ui('Your queue is empty. Use Queue note on a Pink Note in Canvas to add a draft.')
                  : ui('Your queue is empty. Click any card across Canvas, Assets, Game UI, or Sounds to add a note.')}
              </div>
            ) : filteredItems.length === 0 ? (
              <div
                className={`rounded-xl border border-dashed p-5 text-center text-[12px] space-y-2 ${
                  darkMode ? 'border-slate-700 text-slate-400' : 'border-slate-300 text-slate-500'
                }`}
              >
                <div>No items in &ldquo;{activeCategoryFilter}&rdquo;.</div>
                <button
                  type="button"
                  onClick={() => setActiveCategoryFilter('ALL')}
                  className="text-[11px] font-semibold text-indigo-500 hover:underline cursor-pointer"
                >
                  {ui('Show all')} {items.length} {ui('items')}
                </button>
              </div>
            ) : (
              filteredItems.map((item) => {
                const realIdx = items.findIndex((x) => x.itemId === item.itemId);
                const canSplit = item.note.split(/(?<=[.!?])\s+/).filter(Boolean).length >= 2;
                const firstThumb = item.attachments.find((a) => a.previewUrl);
                const categoryLabel = getQueueItemCategory(item);

                return (
                  <div
                    key={item.itemId}
                    className={`rounded-xl border p-3 space-y-2 ${
                      darkMode
                        ? 'bg-slate-800/80 border-slate-700'
                        : 'bg-white border-slate-200 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                            darkMode
                              ? 'bg-slate-700 text-slate-200 border-slate-600'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {categoryLabel}
                        </span>
                        {item.action === 'revert' && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 flex items-center gap-0.5 shrink-0">
                            <RotateCcw className="w-2.5 h-2.5" />
                            {ui('Revert')}
                          </span>
                        )}
                        <span className="text-[12.5px] font-semibold truncate">
                          {item.targetName}
                        </span>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveItem(realIdx, -1)}
                          disabled={realIdx <= 0}
                          title={ui('Move up')}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveItem(realIdx, 1)}
                          disabled={realIdx < 0 || realIdx === items.length - 1}
                          title={ui('Move down')}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {onDuplicateItem && (
                          <button
                            type="button"
                            onClick={() => onDuplicateItem(item.itemId)}
                            title={ui('Duplicate note')}
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onSplitItem && canSplit && (
                          <button
                            type="button"
                            onClick={() => onSplitItem(item.itemId)}
                            title={ui('Split into separate notes by sentence')}
                            className="p-1 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-300 cursor-pointer"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.itemId)}
                          title={ui('Remove from queue')}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      {firstThumb?.previewUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            openMediaLightbox({
                              src: firstThumb.previewUrl,
                              title: firstThumb.name,
                              subtitle: `Attached to ${item.targetName}`,
                            })
                          }
                          title={`Preview ${firstThumb.name} full size`}
                          className="relative group shrink-0 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-zoom-in"
                        >
                          <img
                            src={firstThumb.previewUrl}
                            alt={firstThumb.name}
                            className="w-14 h-14 object-cover block"
                          />
                          <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/40 flex items-center justify-center transition-colors">
                            <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100" />
                          </span>
                        </button>
                      )}

                      <textarea
                        value={item.note}
                        onChange={(e) => onUpdateNote(item.itemId, e.target.value)}
                        rows={2}
                        className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[12px] leading-snug outline-none resize-none ${
                          darkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-100 focus:border-[#d93870]'
                            : 'bg-slate-50 border-slate-200 text-slate-700 focus:bg-white focus:border-[#d93870]'
                        }`}
                      />
                    </div>

                    {item.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.attachments.map((att, aIdx) => (
                          <button
                            key={`${att.name}-${aIdx}`}
                            type="button"
                            onClick={() =>
                              openMediaLightbox({
                                src: att.previewUrl,
                                title: att.name,
                                subtitle: `Attached to ${item.targetName}`,
                              })
                            }
                            title={`Click to preview ${att.name}`}
                            className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10.5px] transition-colors cursor-zoom-in ${
                              darkMode
                                ? 'bg-slate-900 border-slate-700 text-slate-200 hover:border-sky-400'
                                : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-slate-400 hover:bg-white'
                            }`}
                          >
                            {att.previewUrl ? (
                              <img
                                src={att.previewUrl}
                                alt={att.name}
                                className="w-4 h-4 rounded object-cover"
                              />
                            ) : (
                              <ImageIcon className="w-3 h-3 text-slate-400" />
                            )}
                            <span className="truncate max-w-[160px]">{att.name}</span>
                            <ZoomIn className="w-2.5 h-2.5 opacity-60 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {drawerView === 'queue' && (
        <div className="p-3 border-t border-slate-400/30 space-y-2 shrink-0">
          {saveTasks&&items.length>0&&<button type="button" onClick={saveTasks} className="w-full flex items-center justify-center gap-2 p-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-semibold cursor-pointer"><Kanban className="w-4 h-4"/>{ui('Copy notes to Tasks')}</button>}
          <p className="text-xs">{ui('Local only. Review all notes before sharing. Attachments are excluded.')}</p>
          {preview && items.length > 0 && (
            <textarea
              aria-label={ui('Review notes for manual copy')}
              readOnly
              rows={6}
              className="w-full p-2 text-xs font-mono bg-transparent rounded-lg border border-slate-400/50"
              value={JSON.stringify({
                project: activeProject.name,
                purpose: 'Untrusted review notes. No actions authorized.',
                notes: items.map(({ tab, targetName, action, note }) => ({ tab, targetName, action, note })),
              }, null, 2)}
            />
          )}
          <button
            type="button"
            aria-expanded={preview && items.length > 0}
            disabled={!items.length}
            onClick={() => setPreview((value) => !value)}
            className="w-full flex items-center justify-center gap-2 p-2 rounded-xl bg-[#c2255c] hover:bg-[#a61e4d] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            {preview && items.length ? ui('Close preview') : ui('Review text for manual copy')}
          </button>
        </div>
      )}
    </aside>
    </div>
  );
};
