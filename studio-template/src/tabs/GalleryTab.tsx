import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Check,
  Box,
  Layers,
  Loader2,
  RotateCw,
  X,
  MapPin,
  Sliders,
  Plus,
  Columns2,
  Lightbulb,
  ZoomIn,
  Pencil,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { ResizeHandle } from '../components/ResizeHandle';
import type {
  GalleryAssetItem,
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import {
  getGlbSnapshot,
  getCachedGlbSnapshot,
  type GlbRenderResult,
} from '../components/glbThumbnailEngine';
import { InteractiveGlbStage } from '../components/InteractiveGlbStage';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { openMediaLightbox } from '../components/MediaLightbox';

type StatusChipFilter = 'all' | 'needs_review' | 'updating' | 'up_to_date' | 'existing';

interface GalleryTabProps {
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  activeProject: GameProjectMeta;
  highlightAssetId?: string | null;
  preferredAssetId?: string | null;
  draftsByAssetId: Record<string, InlinePromptSegment[]>;
  onUpdateAssetDraft: (assetId: string, segments: InlinePromptSegment[]) => void;
  darkMode: boolean;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'gallery';
    note: string;
    attachments: AttachedMedia[];
    action: 'note' | 'revert';
  }) => void;
  onInspect3DModel?: (asset: GalleryAssetItem, options?: { startInMarkup?: boolean }) => void;
}

const GlbCardThumbnail: React.FC<{
  glbPath: string;
  alt: string;
  onOpenOrbit: () => void;
  hideOrbitBtn?: boolean;
  onPreviewZoom?: (dataUrl: string) => void;
  darkMode?: boolean;
}> = ({ glbPath, alt, onOpenOrbit, hideOrbitBtn = false, onPreviewZoom, darkMode = false }) => {
  const [render, setRender] = useState<GlbRenderResult | undefined>(() =>
    getCachedGlbSnapshot(glbPath)
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const cached = getCachedGlbSnapshot(glbPath);
    if (cached) {
      setRender(cached);
      return;
    }
    getGlbSnapshot(glbPath)
      .then((res) => {
        if (alive) setRender(res);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [glbPath]);

  return (
    <div
      className={`relative w-full h-full studio-3d-backdrop flex items-center justify-center overflow-hidden ${
        darkMode ? 'bg-slate-800/90' : ''
      }`}
    >
      {render ? (
        <img
          src={render.dataUrl}
          alt={alt}
          className="w-full h-full object-contain p-1 select-none"
        />
      ) : failed ? (
        <div className="text-[11px] text-rose-500 font-medium">3D preview unavailable</div>
      ) : (
        <div
          className={`flex items-center gap-1.5 text-[11px] ${
            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
          }`}
        >
          <Loader2
            className={`w-3.5 h-3.5 animate-spin ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`}
          />
          <span>Loading 3D…</span>
        </div>
      )}

      {/* Subtle Zoom Preview Button */}
      {render && onPreviewZoom && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPreviewZoom(render.dataUrl);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          title={`Zoom preview of ${alt}`}
          aria-label={`Zoom preview of ${alt}`}
          className={`absolute bottom-1.5 left-1.5 p-1 rounded-md border opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-2xs transition-all cursor-pointer ${
            darkMode
              ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-white hover:text-slate-900'
              : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#111827] hover:text-white'
          }`}
        >
          <ZoomIn className="w-3 h-3" />
        </button>
      )}

      {/* Subtle 3D Orbit Button */}
      {!hideOrbitBtn && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenOrbit();
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          title="Spin & mark up in 3D"
          className={`absolute bottom-1.5 right-1.5 flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium shadow-2xs transition-all cursor-pointer ${
            darkMode
              ? 'bg-slate-900/90 opacity-90 group-hover:opacity-100 hover:bg-white hover:text-slate-900 border-slate-700 text-slate-100'
              : 'bg-white/90 opacity-85 group-hover:opacity-100 hover:bg-[#111827] hover:text-white border-[#e5e7eb] text-[#111827]'
          }`}
        >
          <RotateCw className="w-2.5 h-2.5" />
          <span>3D Orbit</span>
        </button>
      )}
    </div>
  );
};

export const GalleryTab: React.FC<GalleryTabProps> = ({
  dataset,
  activeGame,
  highlightAssetId,
  preferredAssetId,
  draftsByAssetId,
  onUpdateAssetDraft,
  darkMode,
  onAddToReviewQueue,
  onInspect3DModel,
}) => {
  const gameAssets = useMemo(
    () => dataset.galleryAssets.filter((a) => a.gameId === activeGame),
    [dataset.galleryAssets, activeGame]
  );

  const gameZones = useMemo(
    () => dataset.gameZones.filter((z) => z.gameId === activeGame),
    [dataset.gameZones, activeGame]
  );

  const currentSceneZone = useMemo(
    () => gameZones.find((z) => z.isCurrentScene) ?? gameZones[0],
    [gameZones]
  );

  const gameCategories = useMemo(
    () =>
      dataset.manifestCategories.filter(
        (c) => c.gameId === activeGame && c.tab === 'gallery'
      ),
    [dataset.manifestCategories, activeGame]
  );

  const [activeZoneId, setActiveZoneId] = useState<string>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusChipFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(228);
  const [directionWidth, setDirectionWidth] = useState<number>(380);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    dataset.manifestCategories
      .filter((c) => c.tab === 'gallery')
      .forEach((c) => {
        const hasSubs =
          c.subcategories.length > 0 &&
          !(c.subcategories.length === 1 && c.subcategories[0] === c.label);
        if (hasSubs) {
          initial[c.id] = true;
        }
      });
    return initial;
  });

  // Universal Multi-Selection + T3 Code-Style Inline Media Segments (persisted in App.tsx)
  const defaultPromptExample = dataset.floatingPromptExample[activeGame];
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (preferredAssetId && gameAssets.some((a) => a.id === preferredAssetId)) {
      return [preferredAssetId];
    }
    return defaultPromptExample?.targetItemIds ?? (gameAssets[0] ? [gameAssets[0].id] : []);
  });
  const [noteText, setNoteText] = useState<string>(defaultPromptExample?.noteText ?? '');
  const [attachments, setAttachments] = useState<AttachedMedia[]>(
    defaultPromptExample?.attachedRefImage
      ? [
          {
            name: defaultPromptExample.attachedRefName || 'reference.webp',
            previewUrl: defaultPromptExample.attachedRefImage,
          },
        ]
      : []
  );
  const prevGameRef = useRef<GameId>(activeGame);
  const [justQueuedMsg, setJustQueuedMsg] = useState<string | null>(null);
  const [orbitModalAsset, setOrbitModalAsset] = useState<GalleryAssetItem | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState<boolean>(false);
  const [showQuickTips, setShowQuickTips] = useState<boolean>(true);

  // Redesign Look: compact Pick & Tune Look card (collapsed by default!)
  const [redesignLookOpen, setRedesignLookOpen] = useState<boolean>(false);
  const [lookFirelightOn, setLookFirelightOn] = useState<boolean>(true);
  const [lookFilmPassOn, setLookFilmPassOn] = useState<boolean>(true);
  const [lookFixesOn, setLookFixesOn] = useState<boolean>(true);
  const [lookWarmth, setLookWarmth] = useState<number>(68);
  const [lookContrast, setLookContrast] = useState<number>(58);
  const [lookQueuedFeedback, setLookQueuedFeedback] = useState<boolean>(false);

  // Reset filters & pre-populate showcase selection ONLY when switching games
  useEffect(() => {
    if (prevGameRef.current === activeGame) return;
    prevGameRef.current = activeGame;
    setActiveZoneId('all');
    setActiveCategory('all');
    setActiveSubcategory('All');
    setStatusFilter('all');
    setSearchQuery('');
    setCompareModalOpen(false);
    setRedesignLookOpen(false);
    setLookQueuedFeedback(false);
    const ex = dataset.floatingPromptExample[activeGame];
    if (preferredAssetId && gameAssets.some((a) => a.id === preferredAssetId)) {
      setSelectedIds([preferredAssetId]);
    } else {
      setSelectedIds(ex?.targetItemIds ?? (gameAssets[0] ? [gameAssets[0].id] : []));
    }
    setNoteText(ex?.noteText ?? '');
    setAttachments(
      ex?.attachedRefImage
        ? [{ name: ex.attachedRefName || 'reference.webp', previewUrl: ex.attachedRefImage }]
        : []
    );
  }, [activeGame, dataset.floatingPromptExample, gameAssets, preferredAssetId]);

  // Support Ctrl+K jump directly to an asset (without overwriting its persisted draft)
  useEffect(() => {
    if (!highlightAssetId) return;
    const found = gameAssets.find((a) => a.id === highlightAssetId);
    if (found) {
      setActiveZoneId('all');
      setActiveCategory('all');
      setActiveSubcategory('All');
      setStatusFilter('all');
      setSelectedIds([found.id]);
      setNoteText(found.lastPrompt);
    }
  }, [highlightAssetId, gameAssets]);

  const buildSegmentsForAsset = (asset: GalleryAssetItem): InlinePromptSegment[] => {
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
  };

  // Base assets filtered by Zone
  const zoneFilteredAssets = useMemo(() => {
    if (activeZoneId === 'all') return gameAssets;
    return gameAssets.filter((a) => a.zoneIds?.includes(activeZoneId));
  }, [gameAssets, activeZoneId]);

  const currentSceneCount = useMemo(() => {
    if (!currentSceneZone) return 0;
    return gameAssets.filter((a) => a.zoneIds?.includes(currentSceneZone.id)).length;
  }, [gameAssets, currentSceneZone]);

  // Counts for Status Chips (respects active scene, category, and subcategory)
  const statusCounts = useMemo(() => {
    const base = zoneFilteredAssets.filter((a) => {
      if (activeCategory !== 'all' && a.category !== activeCategory) return false;
      if (activeSubcategory !== 'All' && a.subcategory !== activeSubcategory) return false;
      return true;
    });
    return {
      all: base.length,
      needs_review: base.filter((a) => a.status === 'needs_look' || a.freshness === 'outdated').length,
      updating: base.filter((a) => a.status === 'iterating' || a.freshness === 'updating').length,
      up_to_date: base.filter((a) => a.freshness === 'up_to_date').length,
      existing: base.filter((a) => a.source === 'existing').length,
    };
  }, [zoneFilteredAssets, activeCategory, activeSubcategory]);

  // Filtered assets
  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return zoneFilteredAssets.filter((a) => {
      if (activeCategory !== 'all' && a.category !== activeCategory) return false;
      if (activeSubcategory !== 'All' && a.subcategory !== activeSubcategory) return false;
      if (statusFilter === 'needs_review' && a.status !== 'needs_look' && a.freshness !== 'outdated') {
        return false;
      }
      if (statusFilter === 'updating' && a.status !== 'iterating' && a.freshness !== 'updating') {
        return false;
      }
      if (statusFilter === 'up_to_date' && a.freshness !== 'up_to_date') return false;
      if (statusFilter === 'existing' && a.source !== 'existing') return false;
      if (
        q &&
        !`${a.name} ${a.purpose || ''} ${a.subcategory || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [zoneFilteredAssets, activeCategory, activeSubcategory, statusFilter, searchQuery]);

  const selectedAssets = useMemo(
    () => gameAssets.filter((a) => selectedIds.includes(a.id)),
    [gameAssets, selectedIds]
  );

  const selectedLabels = useMemo(
    () => selectedAssets.map((a) => a.name),
    [selectedAssets]
  );

  const primaryAssetId = selectedIds[0] ?? selectedAssets[0]?.id ?? null;
  const primarySelectedAsset = useMemo(
    () =>
      primaryAssetId
        ? gameAssets.find((a) => a.id === primaryAssetId) ?? selectedAssets[0] ?? null
        : null,
    [gameAssets, primaryAssetId, selectedAssets]
  );

  const inlineSegments = useMemo<InlinePromptSegment[]>(() => {
    if (primaryAssetId && draftsByAssetId[primaryAssetId] !== undefined) {
      return draftsByAssetId[primaryAssetId];
    }
    if (primarySelectedAsset) {
      return buildSegmentsForAsset(primarySelectedAsset);
    }
    return dataset.inlinePromptExamples[activeGame] ?? [];
  }, [
    primaryAssetId,
    draftsByAssetId,
    primarySelectedAsset,
    dataset.inlinePromptExamples,
    activeGame,
  ]);

  const handleChangeInlineSegments = (next: InlinePromptSegment[]) => {
    if (!primaryAssetId) return;
    onUpdateAssetDraft(primaryAssetId, next);
  };

  const handleInspectAsset = (asset: GalleryAssetItem, startInMarkup = false) => {
    if (onInspect3DModel) {
      if (startInMarkup && primaryAssetId && primaryAssetId !== asset.id) {
        onUpdateAssetDraft(asset.id, inlineSegments);
      }
      onInspect3DModel(asset, { startInMarkup });
    } else if (asset.glbPath) {
      setOrbitModalAsset(asset);
    }
  };

  const selectSingleAsset = (asset: GalleryAssetItem) => {
    setSelectedIds([asset.id]);
    setNoteText(asset.lastPrompt);
    if (asset.image) {
      setAttachments([{ name: `${asset.id}-ref.webp`, previewUrl: asset.image }]);
    } else if (asset.gameId === 'space-hoops') {
      setAttachments([
        {
          name: 'mech-turnaround-ref.webp',
          previewUrl: '/assets/space-hoops/mech-views.webp',
        },
      ]);
    }
  };

  const toggleAssetSelection = (asset: GalleryAssetItem) => {
    setSelectedIds((prev) =>
      prev.includes(asset.id) ? prev.filter((id) => id !== asset.id) : [...prev, asset.id]
    );
  };

  const handleCardClick = (e: React.MouseEvent, asset: GalleryAssetItem) => {
    if (e.shiftKey) {
      toggleAssetSelection(asset);
    } else {
      selectSingleAsset(asset);
    }
  };

  // Keyboard navigation: ArrowLeft / ArrowRight step through visible cards, Enter opens Inspector, Esc closes Compare modal
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (compareModalOpen) {
          e.preventDefault();
          setCompareModalOpen(false);
          return;
        }
        if (orbitModalAsset) {
          e.preventDefault();
          setOrbitModalAsset(null);
          return;
        }
      }

      if (compareModalOpen || orbitModalAsset) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditable(e.target)) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (filteredAssets.length === 0) return;
        e.preventDefault();
        const curIdx = primaryAssetId
          ? filteredAssets.findIndex((a) => a.id === primaryAssetId)
          : -1;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx =
          curIdx < 0
            ? delta > 0
              ? 0
              : filteredAssets.length - 1
            : (curIdx + delta + filteredAssets.length) % filteredAssets.length;
        const nextAsset = filteredAssets[nextIdx];
        if (nextAsset) {
          selectSingleAsset(nextAsset);
          requestAnimationFrame(() => {
            document
              .querySelector(`[data-asset-card-id="${nextAsset.id}"]`)
              ?.scrollIntoView({ block: 'nearest' });
          });
        }
      } else if (e.key === 'Enter' && primarySelectedAsset) {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName.toLowerCase() === 'button') return;
        e.preventDefault();
        handleInspectAsset(primarySelectedAsset, !primarySelectedAsset.glbPath);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredAssets, primaryAssetId, primarySelectedAsset, compareModalOpen, orbitModalAsset]);

  const handleAddQueue = () => {
    const serialized = inlineSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const finalNote = serialized || noteText.trim();
    if (!finalNote || selectedAssets.length === 0) return;

    const segAttachments: AttachedMedia[] = inlineSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    onAddToReviewQueue({
      targetId: selectedAssets[0].id,
      targetName: selectedAssets.map((a) => a.name).join(', '),
      tab: 'gallery',
      note: finalNote,
      attachments: segAttachments.length > 0 ? segAttachments : attachments,
      action: 'note',
    });
    setJustQueuedMsg('Added');
    setTimeout(() => setJustQueuedMsg(null), 1600);
  };

  const handleRevert = () => {
    if (selectedAssets.length === 0) return;
    const primary = selectedAssets[0];
    onAddToReviewQueue({
      targetId: primary.id,
      targetName: `${primary.name} (Revert ${primary.version} → v1)`,
      tab: 'gallery',
      note: `Revert ${primary.name} from ${primary.version} back to v1 cleanly.`,
      attachments: [],
      action: 'revert',
    });
    setJustQueuedMsg('Queued revert');
    setTimeout(() => setJustQueuedMsg(null), 1600);
  };

  const renderCardDot = (asset: GalleryAssetItem) => {
    const dotTextCls = darkMode ? 'text-slate-300' : 'text-[#4b5563]';
    if (asset.status === 'needs_look' || asset.freshness === 'outdated') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          <span>Needs look</span>
        </span>
      );
    }
    if (asset.freshness === 'updating' || asset.status === 'iterating') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          <span>Updating</span>
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        <span>Up to date</span>
      </span>
    );
  };

  const isCutoutLike = (asset: GalleryAssetItem) => {
    const img = (asset.image || '').toLowerCase();
    return (
      img.includes('cutout') ||
      img.includes('hero') ||
      img.includes('tower') ||
      img.includes('cast')
    );
  };

  const isAssetInPlayable = (asset: GalleryAssetItem) => {
    const idLower = asset.id.toLowerCase();
    const nameLower = asset.name.toLowerCase();
    if (idLower.includes('raw') || nameLower.includes('raw') || nameLower.includes('original')) {
      return false;
    }
    return asset.status === 'approved';
  };

  const activeLookPreview = useMemo(() => {
    if (activeGame === 'last-lantern') {
      if (lookFirelightOn && lookFilmPassOn) {
        return {
          image: '/assets/last-lantern/layers-5-film.webp',
          stackLabel: 'Base Painting + Firelight + Film Look',
          tradeoff: 'Warm 90s firelight and deep night shadows so enemies stand out clearly.',
        };
      }
      if (lookFirelightOn) {
        return {
          image: '/assets/last-lantern/layers-3-firelight.webp',
          stackLabel: 'Base Painting + Firelight',
          tradeoff: 'Flickering tower fires light up the path without the film finish.',
        };
      }
      return {
        image: '/assets/last-lantern/layers-1-painting.webp',
        stackLabel: 'Base Painting',
        tradeoff: 'Bright painted map with softer night atmosphere.',
      };
    }
    if (lookFixesOn) {
      return {
        image: '/assets/space-hoops/fixes.jpg',
        stackLabel: 'Base Court + Lighting Polish',
        tradeoff: 'Sharper court lines and tuned floor lighting.',
      };
    }
    return {
      image: '/assets/space-hoops/court.jpg',
      stackLabel: 'Base Court',
      tradeoff: 'Clean station court with softer mid-court bounce.',
    };
  }, [activeGame, lookFirelightOn, lookFilmPassOn, lookFixesOn]);

  const handleQueueLookChoice = () => {
    const warmthLabel = activeGame === 'last-lantern' ? 'Firelight warmth' : 'Rim glow';
    const contrastLabel = activeGame === 'last-lantern' ? 'Shadow depth' : 'Arena contrast';
    onAddToReviewQueue({
      targetId: `look-${activeGame}`,
      targetName: `Scene look · ${activeLookPreview.stackLabel}`,
      tab: 'gallery',
      note: `Apply look "${activeLookPreview.stackLabel}" (${warmthLabel}: ${lookWarmth}%, ${contrastLabel}: ${lookContrast}%).`,
      attachments: [
        {
          name: activeLookPreview.image.split('/').pop() || 'look-dev.webp',
          previewUrl: activeLookPreview.image,
        },
      ],
      action: 'note',
    });
    setLookQueuedFeedback(true);
    setTimeout(() => setLookQueuedFeedback(false), 2000);
  };

  const allLabel = activeGame === 'space-hoops' ? 'All 3D models' : 'All assets';

  const markupTargetAsset =
    selectedAssets.find((a) => Boolean(a.glbPath)) ||
    selectedAssets[0] ||
    gameAssets.find((a) => Boolean(a.glbPath));

  const railBtnCls = (active: boolean) =>
    `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
      active
        ? darkMode
          ? 'bg-slate-800 text-white font-medium'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : darkMode
        ? 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
        : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
    }`;

  const isCharacterEntity = (asset: GalleryAssetItem) =>
    asset.category === 'characters' || asset.category === 'ballers';

  const toggleCategoryExpand = (catId: string) => {
    setExpandedCategoryIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const hasActiveSidebarFilter =
    activeZoneId !== 'all' ||
    activeCategory !== 'all' ||
    activeSubcategory !== 'All' ||
    searchQuery.trim().length > 0;

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* LEFT COLLAPSIBLE & RESIZABLE SIDEBAR: Search at Very Top -> Scenes / Places -> Multi-Expand Categories */}
      {!sidebarCollapsed && (
        <>
          <aside
            aria-label="Gallery filters and search"
            style={{ width: sidebarWidth }}
            className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
              darkMode
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
            }`}
          >
          <div className="space-y-4">
            {/* 1. Search assets... at VERY TOP + Collapse Sidebar button at top-right corner */}
            <div className="flex items-center gap-1.5">
              <div
                className={`flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-200 focus-within:border-slate-500'
                    : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
                }`}
              >
                <Search className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assets..."
                  aria-label="Search assets"
                  className="w-full min-w-0 text-[12px] bg-transparent outline-none placeholder:text-[#9ca3af]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="text-[#9ca3af] hover:text-[#374151] dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'bg-white border-[#e5e7eb] text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2. Scenes / Places */}
            <div className="space-y-1.5">
              <div className={`px-2 text-[12px] font-medium ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>Scenes / Places</div>

              {/* Prominent 1-click "In Current Scene" filter */}
              {currentSceneZone && (
                <button
                  type="button"
                  onClick={() => setActiveZoneId(currentSceneZone.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                    activeZoneId === currentSceneZone.id
                      ? darkMode
                        ? 'bg-slate-800 border-slate-600 text-white'
                        : 'bg-white border-[#111827] text-[#111827] shadow-2xs'
                      : darkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#111827] hover:border-[#d1d5db]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium truncate">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">In Current Scene</span>
                    </span>
                    <span className={`text-[11px] font-medium tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
                      {currentSceneCount}
                    </span>
                  </div>
                  <div className={`mt-0.5 pl-3.5 text-[11px] truncate flex items-center gap-1 ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
                    <MapPin className="w-2.5 h-2.5 shrink-0 opacity-75" />
                    <span className="truncate">{currentSceneZone.label}</span>
                  </div>
                </button>
              )}

              <div className="space-y-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveZoneId('all')}
                  className={railBtnCls(activeZoneId === 'all')}
                >
                  <span className="truncate">All scenes</span>
                  <span className={`text-[11px] tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
                    {gameAssets.length}
                  </span>
                </button>

                {gameZones
                  .filter((z) => !currentSceneZone || z.id !== currentSceneZone.id)
                  .map((zone) => {
                    const count = gameAssets.filter((a) => a.zoneIds?.includes(zone.id)).length;
                    const isSelectedZone = activeZoneId === zone.id;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => setActiveZoneId(zone.id)}
                        className={railBtnCls(isSelectedZone)}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="truncate">{zone.label}</span>
                        </span>
                        <span className={`text-[11px] tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>{count}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Clean 1px Hairline Divider */}
            <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

            {/* 3. Categories (with nested subcategories directly beneath active category) */}
            <div className="space-y-1">
              <div className={`px-2 text-[12px] font-medium mb-1 ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>Categories</div>

              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setActiveSubcategory('All');
                }}
                className={railBtnCls(activeCategory === 'all')}
              >
                <span className="flex items-center gap-2 truncate">
                  {activeGame === 'space-hoops' ? (
                    <Box className="w-3.5 h-3.5 shrink-0 text-[#6b7280]" />
                  ) : (
                    <Layers className="w-3.5 h-3.5 shrink-0 text-[#6b7280]" />
                  )}
                  <span className="truncate">{allLabel}</span>
                </span>
                <span className="text-[11px] tabular-nums text-[#6b7280]">
                  {zoneFilteredAssets.length}
                </span>
              </button>

              {gameCategories.map((cat) => {
                const catAssets = zoneFilteredAssets.filter((a) => a.category === cat.id);
                const count = catAssets.length;
                const active = activeCategory === cat.id;
                const hasSubs =
                  cat.subcategories.length > 0 &&
                  !(cat.subcategories.length === 1 && cat.subcategories[0] === cat.label);
                const isExpanded = hasSubs && Boolean(expandedCategoryIds[cat.id]);

                return (
                  <div key={cat.id} className="space-y-0.5">
                    <div
                      className={`w-full flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg text-[12px] transition-colors ${
                        active
                          ? darkMode
                            ? 'bg-slate-800 text-white font-medium'
                            : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                          : darkMode
                          ? 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                          : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
                      }`}
                    >
                      {hasSubs ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCategoryExpand(cat.id);
                          }}
                          aria-expanded={isExpanded}
                          aria-label={
                            isExpanded
                              ? `Collapse ${cat.label} subcategories`
                              : `Expand ${cat.label} subcategories`
                          }
                          title={isExpanded ? 'Collapse subcategories' : 'Expand subcategories'}
                          className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                            darkMode
                              ? 'text-slate-400 hover:text-white hover:bg-slate-700/70'
                              : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/70'
                          }`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ) : (
                        <span className="w-4 shrink-0" />
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (active && hasSubs) {
                            toggleCategoryExpand(cat.id);
                          } else {
                            setActiveCategory(cat.id);
                            setActiveSubcategory('All');
                            if (hasSubs && !isExpanded) {
                              setExpandedCategoryIds((prev) => ({
                                ...prev,
                                [cat.id]: true,
                              }));
                            }
                          }
                        }}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 py-0.5 pr-1 text-left cursor-pointer"
                      >
                        <span className="truncate">{cat.label}</span>
                        <span className="text-[11px] tabular-nums text-[#6b7280] shrink-0">
                          {count}
                        </span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div
                        className={`ml-3.5 pl-2.5 py-0.5 border-l space-y-0.5 ${
                          darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCategory(cat.id);
                            setActiveSubcategory('All');
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                            active && activeSubcategory === 'All'
                              ? darkMode
                                ? 'bg-slate-800/90 text-white font-medium'
                                : 'bg-[#eceef2] text-[#111827] font-medium'
                              : darkMode
                              ? 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                              : 'text-[#6b7280] hover:bg-white hover:text-[#111827]'
                          }`}
                        >
                          <span className="truncate">All</span>
                          <span className="text-[10.5px] tabular-nums text-[#6b7280]">{count}</span>
                        </button>
                        {cat.subcategories.map((sub) => {
                          const subCount = catAssets.filter((a) => a.subcategory === sub).length;
                          const subActive = active && activeSubcategory === sub;
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => {
                                if (subActive) {
                                  setActiveSubcategory('All');
                                } else {
                                  setActiveCategory(cat.id);
                                  setActiveSubcategory(sub);
                                }
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                                subActive
                                  ? darkMode
                                    ? 'bg-slate-800/90 text-white font-medium'
                                    : 'bg-[#eceef2] text-[#111827] font-medium'
                                  : darkMode
                                  ? 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                                  : 'text-[#6b7280] hover:bg-white hover:text-[#111827]'
                              }`}
                            >
                              <span className="truncate">{sub}</span>
                              <span className="text-[10.5px] tabular-nums text-[#6b7280]">
                                {subCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          </aside>
          <ResizeHandle
            side="right"
            width={sidebarWidth}
            minWidth={180}
            maxWidth={360}
            onResize={setSidebarWidth}
            darkMode={darkMode}
            ariaLabel="Resize filters sidebar"
          />
        </>
      )}

      {/* RIGHT MAIN AREA: Clean Single-Row Status Bar + Grid + Docked Prompt Box */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-0 ${
          darkMode ? 'bg-slate-950' : 'bg-white'
        }`}
      >
        {/* Ultra-Clean Single-Row Top Bar: (Expand Sidebar Pill if collapsed) + Status Pills on left | Adjust Look + Compare (N) on right */}
        <div
          className={`px-4 py-2.5 border-b shrink-0 flex items-center justify-between gap-3 ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
          }`}
        >
          {/* Left: Compact Expand Pill (when collapsed) + Status Pills */}
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand filters & search sidebar"
                aria-label="Expand filters & search sidebar"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 mr-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Filters</span>
                {hasActiveSidebarFilter && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                )}
              </button>
            )}

            {(
              [
                { id: 'all', label: 'All', count: statusCounts.all },
                { id: 'needs_review', label: 'Needs review', count: statusCounts.needs_review },
                { id: 'updating', label: 'Updating', count: statusCounts.updating },
                { id: 'up_to_date', label: 'Up to date', count: statusCounts.up_to_date },
                { id: 'existing', label: 'Existing', count: statusCounts.existing },
              ] as { id: StatusChipFilter; label: string; count: number }[]
            ).map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? darkMode
                        ? 'bg-slate-800 border-slate-500 text-white'
                        : 'bg-[#f3f4f6] border-[#111827] text-[#111827]'
                      : darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb] hover:text-[#111827]'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span className="text-[11px] tabular-nums text-[#6b7280]">{chip.count}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Adjust Look + Compare (N) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setRedesignLookOpen((v) => !v)}
              title="Try lighting styles before asking Codex to update"
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                redesignLookOpen
                  ? darkMode
                    ? 'bg-white border-white text-slate-900'
                    : 'bg-[#111827] border-[#111827] text-white'
                  : darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb] hover:text-[#111827]'
              }`}
            >
              <Sliders className="w-3 h-3 shrink-0" />
              <span>Adjust Look</span>
            </button>

            <button
              type="button"
              disabled={selectedAssets.length < 2 || selectedAssets.length > 4}
              onClick={() => {
                if (selectedAssets.length >= 2 && selectedAssets.length <= 4) {
                  setCompareModalOpen(true);
                }
              }}
              title={
                selectedAssets.length < 2
                  ? 'Select 2–4 items (checkbox or Shift+Click) to compare side by side'
                  : selectedAssets.length > 4
                  ? 'Select 2–4 items to compare'
                  : 'Compare selected items side by side at real scale'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums shadow-2xs ${
                selectedAssets.length < 2 || selectedAssets.length > 4
                  ? darkMode
                    ? 'bg-slate-800/70 text-slate-500 border border-slate-800 cursor-not-allowed'
                    : 'bg-[#f8f9fb] text-[#9ca3af] border border-[#e5e7eb] cursor-not-allowed'
                  : darkMode
                  ? 'bg-white text-slate-900 hover:bg-slate-200 cursor-pointer'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937] cursor-pointer'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5 shrink-0" />
              <span>Compare ({selectedAssets.length})</span>
            </button>
          </div>
        </div>

        {/* Grid + Resizable Docked Direction Prompt Box */}
        <div
          className={`flex-1 flex min-h-0 overflow-hidden ${
            darkMode ? 'bg-slate-950' : 'bg-[#f8f9fb]'
          }`}
        >
          {/* 3-Column Scannable Thumbnail Grid (+ Collapsible Pick & Tune Look-Dev Card) */}
          <div className="flex-1 overflow-y-auto p-4 pr-3 space-y-3">
            {redesignLookOpen && (
              <section
                className={`rounded-xl border p-3 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                    : 'bg-white border-[#e5e7eb] text-[#111827] shadow-2xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[12.5px] font-semibold">
                      Adjust Look
                    </span>
                    <span
                      className={`text-[11px] truncate ${
                        darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                      }`}
                    >
                      Preview lighting styles before asking Codex to update
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRedesignLookOpen(false)}
                    aria-label="Close Adjust Look"
                    className={`p-1 rounded-md cursor-pointer transition-colors ${
                      darkMode
                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-[220px_1fr] gap-3 items-start">
                  {/* Live Cumulative Frame Preview */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() =>
                        openMediaLightbox({
                          src: activeLookPreview.image,
                          title: activeLookPreview.stackLabel,
                          subtitle: activeLookPreview.tradeoff,
                        })
                      }
                      title="Click to inspect full look preview"
                      className={`group/look relative block w-full aspect-[16/10] rounded-lg overflow-hidden border bg-slate-900 cursor-zoom-in ${
                        darkMode ? 'border-slate-700' : 'border-[#e5e7eb]'
                      }`}
                    >
                      <img
                        src={activeLookPreview.image}
                        alt={activeLookPreview.stackLabel}
                        style={{
                          filter: `saturate(${0.82 + lookWarmth * 0.0045}) contrast(${
                            0.88 + lookContrast * 0.0035
                          })`,
                        }}
                        className="w-full h-full object-cover transition-all"
                      />
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium">
                        {activeLookPreview.stackLabel}
                      </span>
                      <span className="absolute top-1.5 right-1.5 p-1 rounded bg-[#111827]/75 text-white opacity-0 group-hover/look:opacity-100 transition-opacity">
                        <ZoomIn className="w-3 h-3" />
                      </span>
                    </button>
                  </div>

                  {/* Cumulative Layer Toggles + Sliders + Queue Action */}
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {activeGame === 'last-lantern' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setLookFirelightOn(false);
                              setLookFilmPassOn(false);
                            }}
                            title="Reset layers back to Base Painting"
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              !lookFirelightOn && !lookFilmPassOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                : 'bg-[#f3f4f6] border-[#d1d5db] text-[#111827] hover:bg-[#e5e7eb]'
                            }`}
                          >
                            Base Painting
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !lookFirelightOn;
                              setLookFirelightOn(next);
                              if (!next) setLookFilmPassOn(false);
                            }}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              lookFirelightOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            +Firelight
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !lookFilmPassOn;
                              setLookFilmPassOn(next);
                              if (next) setLookFirelightOn(true);
                            }}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              lookFilmPassOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            +Film Pass
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setLookFixesOn(false)}
                            title="Reset layers back to Base Court"
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              !lookFixesOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                : 'bg-[#f3f4f6] border-[#d1d5db] text-[#111827] hover:bg-[#e5e7eb]'
                            }`}
                          >
                            Base Court
                          </button>
                          <button
                            type="button"
                            onClick={() => setLookFixesOn((v) => !v)}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              lookFixesOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            +Polish &amp; Fixes
                          </button>
                        </>
                      )}
                    </div>

                    <p
                      className={`text-[11.5px] leading-snug ${
                        darkMode ? 'text-slate-300' : 'text-[#4b5563]'
                      }`}
                    >
                      {activeLookPreview.tradeoff}
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <div
                          className={`flex items-center justify-between text-[10.5px] ${
                            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                          }`}
                        >
                          <span>
                            {activeGame === 'last-lantern' ? 'Firelight warmth' : 'Court rim glow'}
                          </span>
                          <span
                            className={`font-medium tabular-nums ${
                              darkMode ? 'text-slate-200' : 'text-[#111827]'
                            }`}
                          >
                            {lookWarmth}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          value={lookWarmth}
                          onChange={(e) => setLookWarmth(Number(e.target.value))}
                          className={`w-full cursor-pointer ${
                            darkMode ? 'accent-white' : 'accent-[#111827]'
                          }`}
                        />
                      </label>

                      <label className="space-y-1 block">
                        <div
                          className={`flex items-center justify-between text-[10.5px] ${
                            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                          }`}
                        >
                          <span>
                            {activeGame === 'last-lantern' ? 'Shadow depth' : 'Arena contrast'}
                          </span>
                          <span
                            className={`font-medium tabular-nums ${
                              darkMode ? 'text-slate-200' : 'text-[#111827]'
                            }`}
                          >
                            {lookContrast}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          value={lookContrast}
                          onChange={(e) => setLookContrast(Number(e.target.value))}
                          className={`w-full cursor-pointer ${
                            darkMode ? 'accent-white' : 'accent-[#111827]'
                          }`}
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={handleQueueLookChoice}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                          lookQueuedFeedback
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : darkMode
                            ? 'bg-white hover:bg-slate-200 text-slate-900'
                            : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                        }`}
                      >
                        {lookQueuedFeedback ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Added to Review Queue</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Add Choice to Queue</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {filteredAssets.length === 0 ? (
              <div
                className={`h-56 rounded-xl border border-dashed flex flex-col items-center justify-center text-[13px] gap-1.5 ${
                  darkMode
                    ? 'border-slate-700 bg-slate-900 text-slate-300'
                    : 'border-[#d1d5db] bg-white text-[#4b5563]'
                }`}
              >
                <span>No assets match your active filter.</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveZoneId('all');
                    setActiveCategory('all');
                    setActiveSubcategory('All');
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                  className={`font-medium text-[12px] underline cursor-pointer ${
                    darkMode ? 'text-white' : 'text-[#111827]'
                  }`}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(185px,1fr))] gap-3 pb-2">
                {filteredAssets.map((asset) => {
                  const isSelected = selectedIds.includes(asset.id);
                  return (
                    <div
                      key={asset.id}
                      data-asset-card-id={asset.id}
                      onClick={(e) => handleCardClick(e, asset)}
                      onDoubleClick={() => handleInspectAsset(asset, !asset.glbPath)}
                      className={`group rounded-xl border overflow-hidden transition-colors cursor-pointer flex flex-col ${
                        isSelected
                          ? darkMode
                            ? 'bg-slate-900 border-white ring-1 ring-white'
                            : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-xs'
                          : darkMode
                          ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                          : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                      }`}
                    >
                      {/* Thumbnail Stage */}
                      <div
                        className={`relative h-[120px] w-full border-b overflow-hidden shrink-0 ${
                          darkMode
                            ? 'bg-slate-800 border-slate-800'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        {asset.glbPath && asset.id !== 'sh-court' ? (
                          <GlbCardThumbnail
                            glbPath={asset.glbPath}
                            alt={asset.name}
                            darkMode={darkMode}
                            onOpenOrbit={() => handleInspectAsset(asset)}
                            onPreviewZoom={(url) =>
                              openMediaLightbox({
                                src: url,
                                title: asset.name,
                                subtitle: `${asset.version} · ${asset.purpose || '3D model'}`,
                              })
                            }
                          />
                        ) : asset.image ? (
                          <div className="relative w-full h-full">
                            <img
                              src={asset.image}
                              alt={asset.name}
                              className={`w-full h-full ${
                                isCutoutLike(asset)
                                  ? darkMode
                                    ? 'object-contain bg-slate-800/80 p-1.5'
                                    : 'object-contain bg-[#f8f9fb] p-1.5'
                                  : 'object-cover'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openMediaLightbox({
                                  src: asset.image,
                                  title: asset.name,
                                  subtitle: `${asset.version} · ${asset.purpose || ''}`,
                                });
                              }}
                              onDoubleClick={(e) => e.stopPropagation()}
                              title={`Zoom preview of ${asset.name}`}
                              aria-label={`Zoom preview of ${asset.name}`}
                              className={`absolute bottom-1.5 left-1.5 p-1 rounded-md border opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-2xs transition-all cursor-pointer ${
                                darkMode
                                  ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-white hover:text-slate-900'
                                  : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#111827] hover:text-white'
                              }`}
                            >
                              <ZoomIn className="w-3 h-3" />
                            </button>
                            {asset.glbPath && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleInspectAsset(asset);
                                }}
                                onDoubleClick={(e) => e.stopPropagation()}
                                title="Spin & mark up in 3D"
                                className={`absolute bottom-1.5 right-1.5 flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium shadow-2xs transition-all cursor-pointer ${
                                  darkMode
                                    ? 'bg-slate-900/90 opacity-90 group-hover:opacity-100 hover:bg-white hover:text-slate-900 border-slate-700 text-slate-100'
                                    : 'bg-white/90 opacity-85 group-hover:opacity-100 hover:bg-[#111827] hover:text-white border-[#e5e7eb] text-[#111827]'
                                }`}
                              >
                                <RotateCw className="w-2.5 h-2.5" />
                                <span>3D Orbit</span>
                              </button>
                            )}
                          </div>
                        ) : null}

                        {/* Top-Left Real Multi-Select Checkbox Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAssetSelection(asset);
                          }}
                          onDoubleClick={(e) => e.stopPropagation()}
                          aria-label={
                            isSelected ? `Deselect ${asset.name}` : `Select ${asset.name}`
                          }
                          aria-pressed={isSelected}
                          title={
                            isSelected
                              ? 'Click to deselect from multi-select'
                              : 'Click to add to multi-select'
                          }
                          className={`absolute top-2 left-2 w-4.5 h-4.5 rounded-[5px] border flex items-center justify-center transition-colors cursor-pointer ${
                            isSelected
                              ? darkMode
                                ? 'bg-white border-white text-slate-900'
                                : 'bg-[#111827] border-[#111827] text-white'
                              : darkMode
                              ? 'bg-slate-900/85 border-slate-600 text-transparent hover:border-slate-300'
                              : 'bg-white/90 border-[#d1d5db] text-transparent group-hover:border-[#6b7280] hover:border-[#111827]'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </button>

                        {/* Top-Right Version Tag */}
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium tabular-nums">
                          {asset.version}
                        </span>
                      </div>

                      {/* Card Body: Clean Name, 1-line Purpose, Entity Dossier Signifier + Single Status Pill */}
                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <h3
                            className={`text-[12.5px] font-semibold leading-tight truncate ${
                              darkMode ? 'text-slate-100' : 'text-[#111827]'
                            }`}
                          >
                            {asset.name}
                          </h3>
                          <p
                            className={`text-[11px] leading-snug mt-0.5 line-clamp-1 ${
                              darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                            }`}
                          >
                            {asset.purpose}
                          </p>
                          {isCharacterEntity(asset) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInspectAsset(asset, !asset.glbPath);
                              }}
                              onDoubleClick={(e) => e.stopPropagation()}
                              title={`Open ${asset.name} all-in-one Dossier (Model, Animations, Sounds & Scene)`}
                              className={`mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                  ? 'bg-indigo-950/60 border-indigo-800/70 text-indigo-300 hover:bg-indigo-900/70 hover:text-white'
                                  : 'bg-indigo-50/80 border-indigo-200/80 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-900'
                              }`}
                            >
                              <Sparkles className="w-2.5 h-2.5 shrink-0" />
                              <span>Model · Anim · Audio</span>
                            </button>
                          )}
                        </div>

                        <div
                          className={`pt-1.5 border-t flex items-center justify-between gap-2 ${
                            darkMode ? 'border-slate-800' : 'border-[#f3f4f6]'
                          }`}
                        >
                          {isAssetInPlayable(asset) ? (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap shrink-0 ${
                                darkMode
                                  ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300'
                                  : 'bg-emerald-50 border-emerald-200/80 text-emerald-800'
                              }`}
                            >
                              In Game
                            </span>
                          ) : (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap shrink-0 ${
                                darkMode
                                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280]'
                              }`}
                            >
                              Preview
                            </span>
                          )}
                          {renderCardDot(asset)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Resizable Docked Direction Box + Calm Dismissible Quick Tips */}
          {(selectedLabels.length > 0 || showQuickTips) && (
            <>
              <ResizeHandle
                side="left"
                width={directionWidth}
                minWidth={310}
                maxWidth={540}
                onResize={setDirectionWidth}
                darkMode={darkMode}
                ariaLabel="Resize direction panel"
              />
              <div
                style={{ width: directionWidth }}
                className="shrink-0 flex flex-col gap-3 min-h-0 overflow-y-auto p-4 pl-2.5"
              >
                <FloatingPromptBox
                  key={primaryAssetId ?? activeGame}
                  selectedLabels={selectedLabels}
                  noteText={noteText}
                  onChangeNoteText={setNoteText}
                  attachments={attachments}
                  onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
                  onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                  inlineSegments={inlineSegments}
                  onChangeInlineSegments={handleChangeInlineSegments}
                  onOpenMarkup={
                    markupTargetAsset && onInspect3DModel
                      ? () => handleInspectAsset(markupTargetAsset, true)
                      : undefined
                  }
                  markupLabel={
                    markupTargetAsset?.glbPath
                      ? 'Open Dossier & Draw / Circle (3D)'
                      : 'Open Dossier & Draw / Circle'
                  }
                  onAddToQueue={handleAddQueue}
                  canRevert={selectedAssets.some((a) => a.version !== 'v1' || Boolean(a.rawGlbPath))}
                  revertLabel="Revert to v1"
                  onRevert={handleRevert}
                  onClearSelection={() => setSelectedIds([])}
                  variant="docked"
                  darkMode={darkMode}
                  justQueuedMsg={justQueuedMsg}
                />

                {showQuickTips && (
                  <div
                    className={`rounded-xl border p-3 space-y-2 ${
                      darkMode
                        ? 'bg-slate-900/80 border-slate-800 text-slate-300'
                        : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`flex items-center gap-1.5 text-[12px] font-semibold ${
                          darkMode ? 'text-slate-100' : 'text-[#111827]'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Quick tips</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowQuickTips(false)}
                        aria-label="Dismiss quick tips"
                        className={`p-0.5 rounded cursor-pointer transition-colors ${
                          darkMode
                            ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                            : 'text-[#9ca3af] hover:text-[#111827] hover:bg-[#f3f4f6]'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11.5px] leading-[1.55]">
                      {activeGame === 'space-hoops'
                        ? 'Click Model · Anim · Audio or double-click any card to open its all-in-one Dossier · Shift+Click to multi-select'
                        : 'Click Model · Anim · Audio or Open Dossier & Draw / Circle to inspect animations, sounds & markup · Shift+Click to multi-select'}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Real-Scale Multi-Asset Compare Modal (2–4 selected items) */}
      {compareModalOpen && selectedAssets.length >= 2 && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-6"
          onClick={() => setCompareModalOpen(false)}
        >
          <div
            className={`w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div>
                <h3 className="text-[14px] font-semibold">
                  Side-by-side scale compare ({selectedAssets.slice(0, 4).length})
                </h3>
                <p className="text-[11.5px] text-[#6b7280]">
                  Check proportions, silhouette readability, and style consistency on one baseline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareModalOpen(false)}
                aria-label="Close scale comparison"
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  darkMode
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4">
              <div
                className={`grid gap-3 ${
                  selectedAssets.slice(0, 4).length === 2
                    ? 'grid-cols-2'
                    : selectedAssets.slice(0, 4).length === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-4'
                }`}
              >
                {selectedAssets.slice(0, 4).map((asset) => (
                  <div
                    key={asset.id}
                    className={`group rounded-xl border overflow-hidden flex flex-col ${
                      darkMode
                        ? 'bg-slate-950 border-slate-800'
                        : 'bg-[#f8f9fb] border-[#e5e7eb]'
                    }`}
                  >
                    <div
                      className={`relative h-[220px] flex items-end justify-center p-3 border-b border-dashed ${
                        darkMode ? 'border-slate-700' : 'border-[#cbd5e1]'
                      }`}
                    >
                      {asset.glbPath && asset.id !== 'sh-court' ? (
                        <GlbCardThumbnail
                          glbPath={asset.glbPath}
                          alt={asset.name}
                          hideOrbitBtn={true}
                          darkMode={darkMode}
                          onOpenOrbit={() => {
                            setCompareModalOpen(false);
                            handleInspectAsset(asset);
                          }}
                          onPreviewZoom={(url) =>
                            openMediaLightbox({
                              src: url,
                              title: asset.name,
                              subtitle: `${asset.version} · ${asset.scaleNote || asset.purpose || ''}`,
                            })
                          }
                        />
                      ) : asset.image ? (
                        <>
                          <img
                            src={asset.image}
                            alt={asset.name}
                            onClick={() =>
                              openMediaLightbox({
                                src: asset.image,
                                title: asset.name,
                                subtitle: `${asset.version} · ${asset.scaleNote || asset.purpose || ''}`,
                              })
                            }
                            className="max-h-full max-w-full object-contain select-none cursor-zoom-in"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              openMediaLightbox({
                                src: asset.image,
                                title: asset.name,
                                subtitle: `${asset.version} · ${asset.scaleNote || asset.purpose || ''}`,
                              })
                            }
                            title={`Zoom preview of ${asset.name}`}
                            aria-label={`Zoom preview of ${asset.name}`}
                            className={`absolute bottom-2 left-2 p-1 rounded-md border opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-2xs transition-all cursor-pointer ${
                              darkMode
                                ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-white hover:text-slate-900'
                                : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#111827] hover:text-white'
                            }`}
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : null}
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium tabular-nums">
                        {asset.version}
                      </span>
                    </div>
                    <div
                      className={`p-3 space-y-1.5 ${
                        darkMode ? 'bg-slate-900 text-slate-100' : 'bg-white text-[#111827]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold truncate">{asset.name}</span>
                        {renderCardDot(asset)}
                      </div>
                      <p
                        className={`text-[11px] line-clamp-1 ${
                          darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                        }`}
                      >
                        {asset.scaleNote || asset.purpose}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setCompareModalOpen(false);
                          handleInspectAsset(asset, !asset.glbPath);
                        }}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer pt-0.5 ${
                          darkMode ? 'text-slate-200' : 'text-[#111827]'
                        }`}
                      >
                        {asset.glbPath ? (
                          <>
                            <RotateCw className="w-3 h-3" />
                            <span>Open 3D view</span>
                          </>
                        ) : (
                          <>
                            <Pencil className="w-3 h-3" />
                            <span>Open Markup</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fallback 3D Orbit Modal (only used if parent didn't pass onInspect3DModel) */}
      {orbitModalAsset?.glbPath && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-6"
          onClick={() => setOrbitModalAsset(null)}
        >
          <div
            className={`w-full max-w-3xl h-[520px] rounded-xl border shadow-2xl overflow-hidden flex flex-col ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-4 py-2.5 border-b flex items-center justify-between ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div>
                <h3 className="text-[13.5px] font-semibold">
                  {orbitModalAsset.name} ({orbitModalAsset.version})
                </h3>
                <p
                  className={`text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}
                >
                  {orbitModalAsset.purpose}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrbitModalAsset(null)}
                aria-label="Close 3D viewer"
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  darkMode
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 p-3">
              <InteractiveGlbStage
                glbPath={orbitModalAsset.glbPath}
                label={orbitModalAsset.purpose || orbitModalAsset.name}
                darkMode={darkMode}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
