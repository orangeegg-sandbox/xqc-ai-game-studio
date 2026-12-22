import { useText } from '../language';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Users,
  X,
  CheckCircle2,
  Circle,
  Flame,
  RotateCcw,
  Plus,
  Pencil,
  SmilePlus,
  Maximize2,
  Minimize2,
  Columns2,
  SlidersHorizontal,
  AlertCircle,
  Check,
  Clock,
  Eye,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Play,
  Pause,
  Volume2,
  Music,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  History,
  GitCompare,
} from 'lucide-react';
import type {
  AbDivergenceCheck,
  GameId,
  InlinePromptSegment,
  KanbanTask,
  OfficeWorker,
  SessionRecapData,
  SoundAssetItem,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import type { StudioTab } from '../components/TopBar';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle,usePanelWidth } from '../components/ResizeHandle';
import { getOriginBadgeMeta, resolveTaskOrigin } from '../utils/originBadges';

interface KanbanOfficeTabProps {
  docked:boolean;
  showTask:()=>void;
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  highlightTaskId?: string | null;
  darkMode: boolean;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'kanban';
    note: string;
    attachments: AttachedMedia[];
    action: 'note' | 'revert';
  }) => void;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
  onJumpToResult?: (tab: StudioTab, targetId?: string) => void;
}

const COLUMNS: { id: KanbanTask['column']; label: string; dot: string }[] = [
  { id: 'queued', label: 'Queued', dot: 'bg-slate-400' },
  { id: 'in_progress', label: 'In progress', dot: 'bg-blue-500' },
  { id: 'review', label: 'Ready for review', dot: 'bg-amber-500' },
  { id: 'done', label: 'Done', dot: 'bg-emerald-500' },
];

/** Strip technical loudness jargon such as "(-14 LUFS)" from any displayed label or bubble. */
function stripAudioJargon(text: string): string {
  return text
    .replace(/\s*\([^)]*LUFS[^)]*\)/gi, '')
    .replace(/\s*-?\d+(?:\.\d+)?\s*LUFS\b/gi, '')
    .replace(/\s*·\s*-?\d+(?:\.\d+)?\s*dB(?:\s*peak)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

interface DiffZone {
  id: string;
  xPct: number;
  yPct: number;
  rPct: number;
  tone: 'amber' | 'emerald';
  label: string;
}

const FALLBACK_DIFF_ZONES: DiffZone[] = [
  { id: 'z1', xPct: 36, yPct: 44, rPct: 16, tone: 'amber', label: 'Warm lift' },
  { id: 'z2', xPct: 68, yPct: 56, rPct: 14, tone: 'emerald', label: 'Contrast' },
];

/**
 * Live luminance-difference mask + glowing amber/emerald focus rings over changed regions,
 * scaling dynamically with the intensity slider (10..100).
 */
const DiffHeatmapOverlay: React.FC<{
  beforeSrc: string;
  afterSrc: string;
  intensity: number;
}> = ({ beforeSrc, afterSrc, intensity }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zones, setZones] = useState<DiffZone[]>(FALLBACK_DIFF_ZONES);

  useEffect(() => {
    let cancelled = false;
    const imgA = new Image();
    const imgB = new Image();
    imgA.crossOrigin = 'anonymous';
    imgB.crossOrigin = 'anonymous';

    let loaded = 0;
    const onLoad = () => {
      loaded += 1;
      if (loaded < 2 || cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = 320;
      const h = Math.max(
        120,
        Math.round((imgA.naturalHeight / Math.max(1, imgA.naturalWidth)) * w)
      );
      canvas.width = w;
      canvas.height = h;

      const tmpA = document.createElement('canvas');
      tmpA.width = w;
      tmpA.height = h;
      const ctxA = tmpA.getContext('2d');
      ctxA?.drawImage(imgA, 0, 0, w, h);

      const tmpB = document.createElement('canvas');
      tmpB.width = w;
      tmpB.height = h;
      const ctxB = tmpB.getContext('2d');
      ctxB?.drawImage(imgB, 0, 0, w, h);

      if (!ctxA || !ctxB) return;

      try {
        const dataA = ctxA.getImageData(0, 0, w, h).data;
        const dataB = ctxB.getImageData(0, 0, w, h).data;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const out = ctx.createImageData(w, h);

        // Scale threshold & alpha smoothly with intensity (10..100)
        const factor = Math.max(0.1, Math.min(1, intensity / 100));
        const threshold = Math.round(34 - factor * 24); // 32 down to 10

        // Coarse 6x4 grid to detect top changed callout zones
        const cols = 6;
        const rows = 4;
        const cellDiff = new Float32Array(cols * rows);
        const cellWarm = new Float32Array(cols * rows);
        const cellCount = new Float32Array(cols * rows);

        for (let y = 0; y < h; y++) {
          const gy = Math.min(rows - 1, Math.floor((y / h) * rows));
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const dR = dataB[idx] - dataA[idx];
            const dG = dataB[idx + 1] - dataA[idx + 1];
            const dB = dataB[idx + 2] - dataA[idx + 2];
            const lumA = 0.299 * dataA[idx] + 0.587 * dataA[idx + 1] + 0.114 * dataA[idx + 2];
            const lumB = 0.299 * dataB[idx] + 0.587 * dataB[idx + 1] + 0.114 * dataB[idx + 2];
            const diff = (Math.abs(dR) + Math.abs(dG) + Math.abs(dB)) / 3 + Math.abs(lumB - lumA) * 0.45;

            const gx = Math.min(cols - 1, Math.floor((x / w) * cols));
            const cellIdx = gy * cols + gx;
            cellDiff[cellIdx] += diff;
            cellWarm[cellIdx] += dR - dB;
            cellCount[cellIdx] += 1;

            if (diff > threshold) {
              const norm = Math.min(1, (diff - threshold) / 68);
              const isWarmShift = dR >= dB;
              if (isWarmShift) {
                // Crisp amber luminance highlight
                out.data[idx] = 245;
                out.data[idx + 1] = Math.round(158 + (1 - norm) * 45);
                out.data[idx + 2] = 11;
              } else {
                // Crisp emerald contrast shift
                out.data[idx] = 16;
                out.data[idx + 1] = 185;
                out.data[idx + 2] = 129;
              }
              out.data[idx + 3] = Math.min(235, Math.round((55 + norm * 165) * factor));
            } else {
              // Subtle dim veil on unchanged pixels when intensity is high
              out.data[idx] = 15;
              out.data[idx + 1] = 23;
              out.data[idx + 2] = 42;
              out.data[idx + 3] = Math.round(40 * factor);
            }
          }
        }
        ctx.putImageData(out, 0, 0);

        const ranked: { gx: number; gy: number; score: number; warm: number }[] = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const ci = r * cols + c;
            const avg = cellDiff[ci] / Math.max(1, cellCount[ci]);
            if (avg > 8) {
              ranked.push({
                gx: c,
                gy: r,
                score: avg,
                warm: cellWarm[ci] / Math.max(1, cellCount[ci]),
              });
            }
          }
        }
        ranked.sort((a, b) => b.score - a.score);

        const picked: typeof ranked = [];
        for (const item of ranked) {
          if (picked.length >= 3) break;
          const tooClose = picked.some(
            (p) => Math.abs(p.gx - item.gx) <= 1 && Math.abs(p.gy - item.gy) <= 1
          );
          if (!tooClose) picked.push(item);
        }

        if (picked.length > 0 && !cancelled) {
          setZones(
            picked.map((p, i) => ({
              id: `dz-${i}`,
              xPct: Math.round(((p.gx + 0.5) / cols) * 100),
              yPct: Math.round(((p.gy + 0.5) / rows) * 100),
              rPct: i === 0 ? 17 : 13,
              tone: p.warm >= 0 ? 'amber' : 'emerald',
              label: p.warm >= 0 ? 'Warm shift' : 'Contrast',
            }))
          );
        }
      } catch {
        // Fallback if canvas tainted
        if (!cancelled) setZones(FALLBACK_DIFF_ZONES);
      }
    };

    imgA.onload = onLoad;
    imgB.onload = onLoad;
    imgA.src = beforeSrc;
    imgB.src = afterSrc;

    return () => {
      cancelled = true;
    };
  }, [beforeSrc, afterSrc, intensity]);

  const opacityFactor = Math.max(0.25, Math.min(1, intensity / 100));
  const ringScale = 0.85 + (intensity / 100) * 0.25;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <canvas
        ref={canvasRef}
        style={{ opacity: opacityFactor }}
        className="absolute inset-0 w-full h-full object-contain mix-blend-screen"
      />
      {/* Glowing amber & emerald focus rings + callout markers over changed regions */}
      {zones.map((z, idx) => {
        const isAmber = z.tone === 'amber';
        return (
          <div
            key={z.id}
            style={{
              left: `${z.xPct}%`,
              top: `${z.yPct}%`,
              width: `${z.rPct * 2}%`,
              height: `${z.rPct * 2.4}%`,
              opacity: opacityFactor,
              transform: `translate(-50%, -50%) scale(${ringScale})`,
            }}
            className={`absolute rounded-full border-2 transition-all duration-150 ${
              isAmber
                ? 'border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.85),inset_0_0_10px_rgba(251,191,36,0.35)]'
                : 'border-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.85),inset_0_0_10px_rgba(52,211,153,0.35)]'
            }`}
          >
            <span
              className={`absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded text-[8.5px] font-bold tracking-tight whitespace-nowrap shadow-sm ${
                isAmber
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-emerald-400 text-slate-950'
              }`}
            >
              {idx + 1} · {z.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};

interface DerivedWorkerView {
  worker: OfficeWorker;
  bubble: string;
  status: OfficeWorker['status'];
  taskId?: string;
}

/**
 * Derive 100% per-game isolated worker speech bubbles and task links directly from the active game's tasks.
 * Never leaks Last Lantern bubbles into Space Hoops (or vice versa).
 */
function buildPerGameWorkerViews(
  workers: OfficeWorker[],
  gameTasks: KanbanTask[],
  activeGame: GameId
): DerivedWorkerView[] {
  const reviewTask = gameTasks.find((t) => t.column === 'review');
  const inProgressTasks = gameTasks.filter((t) => t.column === 'in_progress');
  const queuedTask = gameTasks.find((t) => t.column === 'queued');
  const doneTasks = gameTasks.filter((t) => t.column === 'done');

  const spaceHoopsIdleBubbles = [
    'Reviewing Mech #21 joints...',
    'Polishing Cargo Bay Court...',
    'Tuning dunk rim bounce...',
    'Balancing 1v1 shot arc...',
    '! Mech #21 ready for look',
    'Coffee break · court lights next',
    'Playtesting 1v1 jump blocks...',
    'Checking buzzer & swish SFX...',
  ];

  const lastLanternFallbackBubbles = [
    'Reviewing active build...',
    'Polishing world lighting...',
    'Refining character motion...',
    'Softening shadow pass...',
    'Waiting on boss check...',
    'Coffee break · next task queued',
    'Playtesting wave balance...',
    'Checking game audio mix...',
  ];

  return workers.map((w, idx) => {
    // 1. Find a task in the active game explicitly assigned to this bot (by prefix e.g. "Bot-04")
    const botToken = w.name.split('·')[0].trim().toLowerCase();
    const matchedTask = gameTasks.find((t) =>
      t.agents.some((a) => botToken.includes(a.name.toLowerCase()) || a.name.toLowerCase().includes(botToken))
    );

    // 2. CEO / Boss slot always reflects the top review item or top active item of the active game
    if (w.room === 'ceo') {
      const focusTask = reviewTask ?? inProgressTasks[0] ?? doneTasks[0];
      const bubble = focusTask
        ? focusTask.column === 'review'
          ? `Reviewing ${stripAudioJargon(focusTask.title)}...`
          : `Checking ${stripAudioJargon(focusTask.title)}...`
        : activeGame === 'space-hoops'
          ? 'Reviewing Space Hoops court...'
          : 'Reviewing studio board...';
      return {
        worker: w,
        bubble: stripAudioJargon(bubble),
        status: reviewTask ? 'working' : 'idle',
        taskId: focusTask?.id,
      };
    }

    // 3. If the worker is directly assigned to an active-game task, build bubble directly from that task
    if (matchedTask) {
      const cleanTitle = stripAudioJargon(matchedTask.title);
      if (matchedTask.column === 'review') {
        return {
          worker: w,
          bubble: `! ${cleanTitle} ready`,
          status: 'needs_boss',
          taskId: matchedTask.id,
        };
      }
      if (matchedTask.column === 'in_progress') {
        return {
          worker: w,
          bubble: `Working on ${cleanTitle}...`,
          status: 'working',
          taskId: matchedTask.id,
        };
      }
      if (matchedTask.column === 'queued') {
        return {
          worker: w,
          bubble: `Up next · ${cleanTitle}`,
          status: 'idle',
          taskId: matchedTask.id,
        };
      }
      return {
        worker: w,
        bubble: `Verified ${cleanTitle}`,
        status: w.room === 'qa' ? 'qa' : 'working',
        taskId: matchedTask.id,
      };
    }

    // 4. Lounge worker reflects queued task for this game if one exists
    if (w.room === 'lounge') {
      if (queuedTask) {
        return {
          worker: w,
          bubble: `Coffee break · ${stripAudioJargon(queuedTask.title)}`,
          status: 'idle',
          taskId: queuedTask.id,
        };
      }
      return {
        worker: w,
        bubble:
          activeGame === 'space-hoops'
            ? 'Coffee break · next court prop'
            : 'Coffee break · ready for queue',
        status: 'idle',
        taskId: doneTasks[0]?.id,
      };
    }

    // 5. Fallback strictly scoped to activeGame — NEVER uses w.bubble directly from Last Lantern when on Space Hoops
    const taskFallback =
      gameTasks[idx % Math.max(1, gameTasks.length)] ?? reviewTask ?? doneTasks[0];
    const fallbackBubble =
      activeGame === 'space-hoops'
        ? spaceHoopsIdleBubbles[idx % spaceHoopsIdleBubbles.length]
        : taskFallback
          ? `${w.room === 'qa' ? 'Testing' : 'Polishing'} ${stripAudioJargon(taskFallback.title)}...`
          : lastLanternFallbackBubbles[idx % lastLanternFallbackBubbles.length];

    return {
      worker: w,
      bubble: stripAudioJargon(fallbackBubble),
      status: w.room === 'qa' ? 'qa' : 'working',
      taskId: taskFallback?.id,
    };
  });
}

const AUDIO_PREVIEW_BARS = [34, 62, 86, 48, 92, 68, 80, 52, 74, 90, 58, 42];

interface TaskResultTarget {
  kind: 'audio' | 'visual';
  tab: StudioTab;
  targetId?: string;
  ctaLabel: string;
  previewImage?: string;
  previewCaption: string;
}

function resolveTaskResultTarget(
  task: KanbanTask,
  dataset: NormalizedStudioDataset
): TaskResultTarget {
  const haystack = `${task.id} ${task.title} ${task.agents.map((a) => a.role).join(' ')}`.toLowerCase();
  const gameAssets = dataset.galleryAssets.filter((a) => a.gameId === task.gameId);

  const findAsset = (matcher: (a: (typeof gameAssets)[number]) => boolean) =>
    gameAssets.find(matcher);

  if (
    haystack.includes('audio') ||
    haystack.includes('music') ||
    haystack.includes('sfx') ||
    haystack.includes('sound') ||
    haystack.includes('voice')
  ) {
    return {
      kind: 'audio',
      tab: 'sounds',
      ctaLabel: 'Open in Sounds Lab →',
      previewCaption: 'Play finished tracks right here or open Sounds Lab for full mix controls.',
    };
  }

  if (
    haystack.includes('shot-meter') ||
    haystack.includes('shot meter') ||
    haystack.includes('hud') ||
    haystack.includes('game ui')
  ) {
    return {
      kind: 'visual',
      tab: 'ui-hud',
      targetId: task.id,
      ctaLabel: 'Open in Game UI →',
      previewImage: task.thumbnail || gameAssets[0]?.image,
      previewCaption: 'Interactive HUD & shot-meter overlay preview.',
    };
  }

  if (
    haystack.includes('walk') ||
    haystack.includes('crossover') ||
    haystack.includes('anim') ||
    haystack.includes('mocap') ||
    haystack.includes('cycle')
  ) {
    const matched =
      findAsset((a) => haystack.includes('strawjack') && a.id.includes('strawjack')) ??
      findAsset((a) => haystack.includes('guard') && a.id.includes('guard')) ??
      findAsset((a) => haystack.includes('mech') && a.id.includes('mech'));
    return {
      kind: 'visual',
      tab: 'anim-mocap',
      targetId: matched?.id ?? task.id,
      ctaLabel: 'Open in Animations →',
      previewImage: task.thumbnail || matched?.image,
      previewCaption: 'Inspect motion timing, foot-locking, and live loop playback.',
    };
  }

  if (
    haystack.includes('canvas') ||
    haystack.includes('sketch') ||
    haystack.includes('moodboard') ||
    haystack.includes('concept')
  ) {
    return {
      kind: 'visual',
      tab: 'canvas',
      targetId: task.id,
      ctaLabel: 'View on Canvas →',
      previewImage: task.thumbnail || gameAssets[0]?.image,
      previewCaption: 'View concept spread and annotations on the Ideas Canvas.',
    };
  }

  const matchedAsset =
    findAsset((a) => haystack.includes('marigold') && a.id.includes('marigold')) ??
    findAsset((a) => (haystack.includes('firelight') || haystack.includes('film')) && a.id.includes('keyframe')) ??
    findAsset((a) => haystack.includes('emberfall-map') && a.id.includes('map')) ??
    findAsset((a) => haystack.includes('map') && a.id.includes('map')) ??
    findAsset((a) => haystack.includes('unique') && a.id.includes('unique')) ??
    findAsset((a) => haystack.includes('tower') && a.category === 'towers') ??
    findAsset((a) => (haystack.includes('mech') || haystack.includes('rook')) && a.id === 'sh-mech-v2') ??
    findAsset((a) => haystack.includes('court') && a.id === 'sh-court') ??
    findAsset((a) => haystack.includes('guard') && a.id === 'sh-guard-v2') ??
    findAsset((a) => haystack.includes('ball') && a.id === 'sh-ball') ??
    gameAssets[0];

  return {
    kind: 'visual',
    tab: 'gallery',
    targetId: matchedAsset?.id,
    ctaLabel: 'Inspect in Assets →',
    previewImage: task.proof?.afterImage || task.thumbnail || matchedAsset?.image,
    previewCaption:
      matchedAsset?.purpose || 'Inspect full resolution artwork, versions, and 3D turnaround.',
  };
}

function synthesizeTrackFallback(
  ctx: AudioContext,
  track: SoundAssetItem
): { durationMs: number; stop: () => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.24, now);
  master.connect(ctx.destination);

  const stopFns: (() => void)[] = [];
  const lower = `${track.name} ${track.category} ${track.purpose}`.toLowerCase();

  const playTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    offset: number,
    dur: number,
    gain: number
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + offset + dur);
    g.gain.setValueAtTime(0.001, now + offset);
    g.gain.linearRampToValueAtTime(gain, now + offset + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
    stopFns.push(() => {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    });
  };

  let durationMs = 1200;
  if (lower.includes('cannon') || lower.includes('horn') || lower.includes('buzzer')) {
    playTone('triangle', 150, 42, 0, 0.48, 0.9);
    playTone('sawtooth', 98, 38, 0.02, 0.36, 0.35);
    durationMs = 900;
  } else if (lower.includes('ice') || lower.includes('swish')) {
    playTone('sine', 780, 1320, 0, 0.22, 0.45);
    playTone('triangle', 1180, 1680, 0.14, 0.26, 0.35);
    durationMs = 850;
  } else if (track.category === 'Music') {
    [261.6, 329.6, 392.0, 493.9, 523.2].forEach((freq, i) => {
      playTone('triangle', freq, freq, i * 0.2, 0.32, 0.32);
    });
    durationMs = 1500;
  } else {
    playTone('sine', 136, 152, 0, 1.05, 0.3);
    playTone('triangle', 272, 258, 0.12, 0.85, 0.16);
    durationMs = 1300;
  }

  return {
    durationMs,
    stop: () => {
      stopFns.forEach((fn) => fn());
      try {
        master.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

export const KanbanOfficeTab: React.FC<KanbanOfficeTabProps> = ({
  docked,showTask,
  dataset,
  activeGame,
  highlightTaskId,
  darkMode,
  onAddToReviewQueue,
  onTriggerUndoToast,
  onJumpToResult,
}) => {
  const ui = useText();
  const [tasks, setTasks] = useState<KanbanTask[]>(dataset.tasks);
  const [workers, setWorkers] = useState<OfficeWorker[]>(dataset.officeWorkers);

  const gameTasks = useMemo(
    () => tasks.filter((t) => t.gameId === activeGame),
    [tasks, activeGame]
  );

  const getDefaultTaskId = (g: GameId, list: KanbanTask[]) => {
    const filtered = list.filter((t) => t.gameId === g);
    const marigold = filtered.find((t) => t.title.toLowerCase().includes('marigold'));
    if (marigold) return marigold.id;
    const rev = filtered.find((t) => t.column === 'review');
    return rev?.id ?? filtered[0]?.id ?? null;
  };

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(() =>
    getDefaultTaskId(activeGame, dataset.tasks)
  );
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [drawerWidth, setDrawerWidth] = useState<number>(420);
  const [boardHeightPct, setBoardHeightPct] = useState<number>(52);
  const stackRef = useRef<HTMLDivElement | null>(null);

  // Inline audio preview playback state for audio tasks inside Detail Drawer
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeHtmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeSynthStopRef = useRef<(() => void) | null>(null);
  const audioEndTimerRef = useRef<number | null>(null);

  const stopPreviewAudio = useCallback(() => {
    if (audioEndTimerRef.current !== null) {
      window.clearTimeout(audioEndTimerRef.current);
      audioEndTimerRef.current = null;
    }
    if (activeHtmlAudioRef.current) {
      activeHtmlAudioRef.current.pause();
      activeHtmlAudioRef.current.currentTime = 0;
      activeHtmlAudioRef.current = null;
    }
    if (activeSynthStopRef.current) {
      activeSynthStopRef.current();
      activeSynthStopRef.current = null;
    }
    setPlayingTrackId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPreviewAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopPreviewAudio]);

  const handleToggleTrackPlay = useCallback(
    (track: SoundAssetItem) => {
      if (playingTrackId === track.id) {
        stopPreviewAudio();
        return;
      }
      stopPreviewAudio();

      const playSynthFallback = () => {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) {
            setPlayingTrackId(null);
            return;
          }
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtx();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const synth = synthesizeTrackFallback(ctx, track);
          activeSynthStopRef.current = synth.stop;
          setPlayingTrackId(track.id);
          audioEndTimerRef.current = window.setTimeout(() => {
            stopPreviewAudio();
          }, synth.durationMs);
        } catch {
          setPlayingTrackId(null);
        }
      };

      if (track.audioPath) {
        const audio = new Audio(track.audioPath);
        activeHtmlAudioRef.current = audio;
        setPlayingTrackId(track.id);
        audio.onended = () => stopPreviewAudio();
        audio.onerror = () => {
          activeHtmlAudioRef.current = null;
          playSynthFallback();
        };
        audio.play().catch(() => {
          activeHtmlAudioRef.current = null;
          playSynthFallback();
        });
      } else {
        playSynthFallback();
      }
    },
    [playingTrackId, stopPreviewAudio]
  );

  // Visual Forensics state inside Detail Drawer
  const [compareMode, setCompareMode] = useState<'side_by_side' | 'slider'>('side_by_side');
  const [sliderPct, setSliderPct] = useState<number>(52);
  const [highlightChanges, setHighlightChanges] = useState<boolean>(false);
  const [diffIntensity, setDiffIntensity] = useState<number>(78);

  // Per-task isolated follow-up drafts keyed strictly by task.id (zero bleed between cards!)
  const [draftsByTaskId, setDraftsByTaskId] = useState<Record<string, InlinePromptSegment[]>>({});
  const [confirmingRevert, setConfirmingRevert] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Review Inbox Stepper overlay state
  const [inboxOpen, setInboxOpen] = useState<boolean>(false);
  const [inboxIndex, setInboxIndex] = useState<number>(0);
  const [inboxTweakOpen, setInboxTweakOpen] = useState<boolean>(false);
  const [inboxTweakText, setInboxTweakText] = useState<string>('');

  // Collapsible Last Session Recap (strictly non-intrusive: collapsed by default)
  const [sessionRecapOpen, setSessionRecapOpen] = useState<boolean>(false);

  // Pixel Office interactive controls
  const [officeExpanded,setOfficeExpanded]=useState(false);
  const [officeHidden,hideOffice]=useState(false);
  const [panelRef,panelWidth]=usePanelWidth();
  const inspector = !docked && !!selectedTaskId;
  const drawerSize=Math.min(drawerWidth,Math.max(312,panelWidth*.36));
  const boardWidth=panelWidth-(inspector?drawerSize+6:0);
  const compact=boardWidth<795;
  const floorVisible=!docked&&(officeExpanded||(!officeHidden&&!compact));
  const fullOffice=officeExpanded&&!docked;
  function inspectTask(id:string){
    showTask();setSelectedTaskId(id);
  }
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(
    dataset.officeWorkers[4]?.id ?? dataset.officeWorkers[0]?.id ?? ''
  );
  const [renamingWorker, setRenamingWorker] = useState<boolean>(false);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [emotePanelOpen, setEmotePanelOpen] = useState<boolean>(false);
  const [workerEmotes, setWorkerEmotes] = useState<Record<string, string>>({});

  useEffect(() => {
    setSelectedTaskId(getDefaultTaskId(activeGame, tasks));
    setHighlightChanges(false);
    setConfirmingRevert(false);
    setInboxOpen(false);
    setInboxIndex(0);
    setInboxTweakOpen(false);
    setInboxTweakText('');
  }, [activeGame]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (highlightTaskId) {
      setSelectedTaskId(highlightTaskId);
    }
  }, [highlightTaskId]);

  const selectedTask = useMemo(
    () => gameTasks.find((t) => t.id === selectedTaskId) ?? null,
    [gameTasks, selectedTaskId]
  );

  // Cleanly reset transient UI confirmation/copy states on every task switch
  useEffect(() => {
    setConfirmingRevert(false);
    setActionFeedback(null);
    stopPreviewAudio();
  }, [selectedTask?.id, stopPreviewAudio]);

  const selectedTaskResult = useMemo(
    () => (selectedTask ? resolveTaskResultTarget(selectedTask, dataset) : null),
    [selectedTask, dataset]
  );

  const gameAudioTracks = useMemo(
    () => dataset.sounds.filter((s) => s.gameId === activeGame).slice(0, 4),
    [dataset.sounds, activeGame]
  );

  const activeFollowUpSegments: InlinePromptSegment[] = selectedTask
    ? draftsByTaskId[selectedTask.id] ?? []
    : [];

  const handleChangeFollowUpSegments = (next: InlinePromptSegment[]) => {
    if (!selectedTask) return;
    setDraftsByTaskId((prev) => ({
      ...prev,
      [selectedTask.id]: next,
    }));
  };

  const inProgressTasks = useMemo(
    () => gameTasks.filter((t) => t.column === 'in_progress'),
    [gameTasks]
  );

  const getTaskElapsedMinutes = (task: KanbanTask): number | null => {
    if (task.column !== 'in_progress') return null;
    if (task.id === 'task-emberfall-firelight') return 18;
    if (inProgressTasks[0]?.id === task.id) return 18;
    return null;
  };

  const hasFirstFrameWip = (task: KanbanTask): boolean => {
    if (task.column !== 'in_progress') return false;
    if (task.id === 'task-strawjack-walk') return true;
    const lower = task.title.toLowerCase();
    if (lower.includes('walk') || lower.includes('cycle') || lower.includes('sprite')) {
      return true;
    }
    return inProgressTasks.length > 1 && inProgressTasks[1]?.id === task.id;
  };

  const reviewInboxTasks = useMemo(
    () => gameTasks.filter((t) => t.column === 'review'),
    [gameTasks]
  );

  const safeInboxIndex =
    reviewInboxTasks.length > 0 ? Math.min(inboxIndex, reviewInboxTasks.length - 1) : 0;
  const activeInboxTask = reviewInboxTasks[safeInboxIndex] ?? null;

  useEffect(() => {
    if (!inboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') {
        if (e.key === 'Escape') {
          setInboxTweakOpen(false);
        }
        return;
      }
      if (e.key === 'Escape') {
        setInboxOpen(false);
      } else if (e.key === 'ArrowRight' && reviewInboxTasks.length > 1) {
        e.preventDefault();
        setInboxIndex((i) => (i + 1) % reviewInboxTasks.length);
        setInboxTweakOpen(false);
        setInboxTweakText('');
      } else if (e.key === 'ArrowLeft' && reviewInboxTasks.length > 1) {
        e.preventDefault();
        setInboxIndex((i) => (i - 1 + reviewInboxTasks.length) % reviewInboxTasks.length);
        setInboxTweakOpen(false);
        setInboxTweakText('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inboxOpen, reviewInboxTasks.length]);

  const selectedWorker = useMemo(
    () => workers.find((w) => w.id === selectedWorkerId) ?? workers[0],
    [workers, selectedWorkerId]
  );

  const workerViews = useMemo(
    () => buildPerGameWorkerViews(workers, gameTasks, activeGame),
    [workers, gameTasks, activeGame]
  );

  const handleApproveTask = (task: KanbanTask) => {
    if (task.column === 'queued' || task.column === 'in_progress') return;
    const prevSnapshot: KanbanTask = {
      ...task,
      steps: task.steps.map((s) => ({ ...s })),
    };
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              column: 'done',
              statusBadge: 'Approved',
              statusTone: 'emerald',
              steps: t.steps.map((s) => ({ ...s, done: true, active: false })),
            }
          : t
      )
    );
    setActionFeedback('Approved and moved to Done');
    setTimeout(() => setActionFeedback(null), 2200);
    onTriggerUndoToast?.(`Approved "${stripAudioJargon(task.title)}"`, () => {
      setTasks((prev) => prev.map((t) => (t.id === prevSnapshot.id ? prevSnapshot : t)));
    });
  };

  const handleSubmitInboxTweak = (task: KanbanTask) => {
    const note = inboxTweakText.trim();
    if (!note) return;
    onAddToReviewQueue({
      targetId: task.id,
      targetName: stripAudioJargon(task.title),
      tab: 'kanban',
      note,
      attachments: task.proof?.afterImage
        ? [{ name: `${task.id}-proof.webp`, previewUrl: task.proof.afterImage }]
        : [],
      action: 'note',
    });
    setInboxTweakText('');
    setInboxTweakOpen(false);
  };

  const hasFollowUpContent = activeFollowUpSegments.some(
    (s) => (s.type === 'text' && (s.text || '').trim().length > 0) || s.type === 'media'
  );

  const handleQueueFollowUp = (task: KanbanTask, isRevert = false) => {
    const taskSegments = draftsByTaskId[task.id] ?? [];
    const serialized = taskSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const cleanTitle = stripAudioJargon(task.title);
    const note = isRevert
      ? `Revert "${cleanTitle}" back to the Before version.`
      : serialized || `Follow up on "${cleanTitle}"`;
    const segAttachments: AttachedMedia[] = taskSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    onAddToReviewQueue({
      targetId: task.id,
      targetName: isRevert ? `${cleanTitle} (Revert)` : cleanTitle,
      tab: 'kanban',
      note,
      attachments:
        segAttachments.length > 0
          ? segAttachments
          : task.proof?.afterImage
            ? [{ name: `${task.id}-proof.webp`, previewUrl: task.proof.afterImage }]
            : [],
      action: isRevert ? 'revert' : 'note',
    });
    setDraftsByTaskId((prev) => ({ ...prev, [task.id]: [] }));
    setConfirmingRevert(false);
    setActionFeedback(isRevert ? 'Revert queued' : 'Added to Review Queue');
    setTimeout(() => setActionFeedback(null), 2200);
  };

  const handleDropEmoteOnWorker = (workerId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setWorkerEmotes((prev) => ({ ...prev, [workerId]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed && selectedWorker) {
      setWorkers((prev) =>
        prev.map((w) => (w.id === selectedWorker.id ? { ...w, name: trimmed } : w))
      );
    }
    setRenamingWorker(false);
  };

  const getStatusDotCls = (tone: KanbanTask['statusTone']) => {
    switch (tone) {
      case 'amber':
        return 'bg-amber-500';
      case 'blue':
        return 'bg-blue-500';
      case 'emerald':
        return 'bg-emerald-500';
      default:
        return 'bg-slate-400';
    }
  };

  const presetEmotes =
    activeGame === 'space-hoops'
      ? [
          { label: 'Mech #21', img: '/assets/space-hoops/mech-views.webp' },
          { label: 'Guard #7', img: '/assets/space-hoops/guard-views.webp' },
          { label: 'Court', img: '/assets/space-hoops/court.jpg' },
        ]
      : [
          { label: 'Hero', img: '/assets/last-lantern/hero.webp' },
          { label: 'Strawjack', img: '/assets/last-lantern/cutout-strawjack.webp' },
          { label: 'Archer', img: '/assets/last-lantern/cutout-archer.webp' },
        ];

  const secondaryBtnCls = darkMode
    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
    : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fb] text-[#374151]';

  const mutedTextCls = darkMode ? 'text-slate-300' : 'text-[#525c6b]';

  const isNotReadyForApproval = Boolean(
    selectedTask && (selectedTask.column === 'queued' || selectedTask.column === 'in_progress')
  );

  const activeSessionRecap: SessionRecapData = useMemo(() => {
    const configured = dataset.sessionRecap?.[activeGame];
    if (configured) return configured;
    const latestDone = gameTasks.find((t) => t.column === 'done');
    const latestReview = gameTasks.find((t) => t.column === 'review');
    const latestWip = gameTasks.find((t) => t.column === 'in_progress');
    return {
      lastVerifiedAction: latestDone
        ? `Verified "${stripAudioJargon(latestDone.title)}" in playable build`
        : 'Initial studio slice verified in-engine',
      knownIssue: latestWip
        ? `"${stripAudioJargon(latestWip.title)}" still finishing verification`
        : 'No blocking defects logged',
      nextSingleChange: latestReview
        ? `Review & approve "${stripAudioJargon(latestReview.title)}" before starting next slice`
        : 'Pick the next queued card to start',
    };
  }, [dataset.sessionRecap, activeGame, gameTasks]);

  const renderOriginPill = (task: KanbanTask) => {
    const meta = getOriginBadgeMeta(resolveTaskOrigin(task));
    return (
      <span
        title={meta.tooltip}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap shrink-0 ${
          darkMode ? meta.darkCls : meta.lightCls
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotCls}`} />
        <span>{meta.label}</span>
      </span>
    );
  };

  const getTaskAbCheck = (task: KanbanTask): AbDivergenceCheck | null => {
    if (task.column !== 'done') return null;
    return task.proof?.abCheck ?? task.abCheck ?? null;
  };

  const renderAbCheckRow = (ab: AbDivergenceCheck) => (
    <div
      className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
        darkMode
          ? 'bg-slate-950/70 border-slate-700/80 text-slate-200'
          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
          <GitCompare className="w-3 h-3 text-emerald-500 shrink-0" />
          <span>{ui('A/B Check')}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold tabular-nums ${
            ab.passed
              ? darkMode
                ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : darkMode
                ? 'bg-amber-950/70 border-amber-700/70 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              ab.passed ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span>{ab.divergence}</span>
        </span>
      </div>
      <div className="grid grid-cols-1 gap-1 text-[11px] leading-snug">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
              darkMode ? 'text-emerald-300' : 'text-emerald-800'
            }`}
          >
            {ui('Run A')}
          </span>
          <span className={`truncate ${darkMode ? 'text-slate-300' : 'text-[#374151]'}`}>
            {ab.runA}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
              darkMode ? 'text-sky-300' : 'text-sky-800'
            }`}
          >
            {ui('Run B')}
          </span>
          <span className={`truncate ${darkMode ? 'text-slate-300' : 'text-[#374151]'}`}>
            {ab.runB}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div ref={panelRef} className="flex-1 min-w-0 flex min-h-0 overflow-hidden">
      {/* LEFT / CENTER STACK: Resizable Top Kanban + Bottom Pixel Office */}
      <div ref={stackRef} className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        {/* TOP: Clean 4-Column Kanban */}
        {!fullOffice && (
          <section
            style={{height:floorVisible?`${boardHeightPct}%`:'100%'}}
            className={`shrink-0 p-3 flex flex-col min-h-0 ${
              darkMode
                ? 'bg-slate-950'
                : 'bg-[#f8f9fb]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2 px-0.5 shrink-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <h2
                  className={`text-[13px] font-semibold shrink-0 ${
                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                  }`}
                >
                  {ui('Studio task board')}
                </h2>
                {!compact&&!docked&&<span className={`text-[11.5px] truncate ${mutedTextCls}`}>{ui('Click a card for details')}</span>}
              </div>

              {!docked&&<button type="button" className="studio-mini ml-auto" aria-label={floorVisible?ui('Collapse Pixel Studio'):ui('Show Pixel Studio')}
                onClick={()=>{if(compact)setOfficeExpanded(true);else hideOffice(!officeHidden)}}>
                {floorVisible?<ChevronDown className="w-3 h-3"/>:<ChevronUp className="w-3 h-3"/>} {ui('Pixel Studio')}
              </button>}
              <button
                type="button"
                onClick={() => setSessionRecapOpen((v) => !v)}
                aria-expanded={sessionRecapOpen}
                title={ui('Toggle Last Session Recap (Last Verified Action, Known Issue, Next Single Change)')}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                  sessionRecapOpen
                    ? darkMode
                      ? 'bg-slate-800 border-slate-500 text-white'
                      : 'bg-white border-[#111827] text-[#111827] shadow-2xs'
                    : secondaryBtnCls
                }`}
              >
                <History className="w-3 h-3 opacity-80 shrink-0" />
                <span>{ui('Last Session Recap')}</span>
                {sessionRecapOpen ? (
                  <ChevronUp className="w-3 h-3 opacity-75 shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
                )}
              </button>
            </div>

            {sessionRecapOpen && (
              <div
                className={`mb-2 px-2.5 py-2 rounded-lg border grid grid-cols-1 md:grid-cols-3 gap-2.5 shrink-0 ${
                  darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                    : 'bg-white border-[#e5e7eb] text-[#111827] shadow-2xs'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className={darkMode ? 'text-emerald-300' : 'text-emerald-800'}>
                      {ui('Last Verified Action')}
                    </span>
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${mutedTextCls}`}>
                    {activeSessionRecap.lastVerifiedAction}
                  </p>
                </div>

                <div
                  className={`min-w-0 space-y-0.5 md:pl-2.5 md:border-l ${
                    darkMode ? 'md:border-slate-800' : 'md:border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span className={darkMode ? 'text-amber-300' : 'text-amber-900'}>
                      {ui('Known Issue')}
                    </span>
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${mutedTextCls}`}>
                    {activeSessionRecap.knownIssue}
                  </p>
                </div>

                <div
                  className={`min-w-0 space-y-0.5 md:pl-2.5 md:border-l ${
                    darkMode ? 'md:border-slate-800' : 'md:border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                    <span className={darkMode ? 'text-sky-300' : 'text-sky-800'}>
                      {ui('Next Single Change')}
                    </span>
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${mutedTextCls}`}>
                    {activeSessionRecap.nextSingleChange}
                  </p>
                </div>
              </div>
            )}

            <div data-task-grid className={'flex-1 grid gap-2.5 min-h-0 '+(compact?'grid-cols-2 grid-rows-2':'grid-cols-4')}>
              {COLUMNS.map((col) => {
                const colTasks = gameTasks.filter((t) => t.column === col.id);
                return (
                  <div
                    key={col.id}
                    className={`rounded-xl border flex flex-col min-h-0 overflow-hidden ${
                      darkMode
                        ? 'bg-slate-900/70 border-slate-800'
                        : 'bg-[#f3f4f6]/65 border-[#e5e7eb]'
                    }`}
                  >
                    <div
                      className={`px-2.5 py-2 flex items-center justify-between border-b shrink-0 ${
                        darkMode ? 'border-slate-800' : 'border-[#e5e7eb]/80'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${col.dot}`} />
                        <span className="text-[12px] font-semibold truncate">{col.label}</span>
                      </div>
                      <span className={`text-[11px] font-medium tabular-nums ${mutedTextCls}`}>
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-2">
                      {colTasks.map((task) => {
                        const isSelected = !docked&&task.id === selectedTaskId;
                        const elapsedMin = getTaskElapsedMinutes(task);
                        const isFirstFrame = hasFirstFrameWip(task);
                        const cleanTitle = stripAudioJargon(task.title);
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => inspectTask(task.id)}
                            onMouseEnter={() => setHoveredTaskId(task.id)}
                            onMouseLeave={() => setHoveredTaskId(null)}
                            className={`w-full text-left rounded-lg border p-2.5 transition-colors cursor-pointer space-y-2 ${
                              isSelected
                                ? darkMode
                                  ? 'bg-slate-800 border-white ring-1 ring-white'
                                  : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-2xs'
                                : darkMode
                                  ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                                  : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div
                                className={`text-[12px] font-semibold leading-snug line-clamp-2 ${
                                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                                }`}
                              >
                                {cleanTitle}
                              </div>
                              {elapsedMin !== null && elapsedMin > 15 && (
                                <span
                                  title={`Running for ${elapsedMin} minutes · Open drawer to copy "Wrap up & checkpoint"`}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-medium tabular-nums shrink-0 ${
                                    darkMode
                                      ? 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                                      : 'bg-amber-50 border-amber-200 text-amber-800'
                                  }`}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  <span>{elapsedMin}m</span>
                                </span>
                              )}
                            </div>

                            {isFirstFrame && (
                              <div className="flex items-center">
                                <span
                                  title={ui('Early verified preview published while the full batch finishes')}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${
                                    darkMode
                                      ? 'bg-slate-800 border-slate-700 text-emerald-300'
                                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                                  }`}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                  <Eye className={`w-2.5 h-2.5 shrink-0 ${mutedTextCls}`} />
                                  <span>{ui('Early preview')}</span>
                                </span>
                              </div>
                            )}

                            <div className="flex items-center gap-1 flex-wrap">
                              {renderOriginPill(task)}
                              {(() => {
                                const ab = getTaskAbCheck(task);
                                if (!ab) return null;
                                return (
                                  <span
                                    title={`A/B Check — Run A: ${ab.runA} | Run B: ${ab.runB}`}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-medium whitespace-nowrap ${
                                      ab.passed
                                        ? darkMode
                                          ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-200'
                                          : 'bg-emerald-50 border-emerald-200/90 text-emerald-800'
                                        : darkMode
                                          ? 'bg-amber-950/60 border-amber-800/70 text-amber-200'
                                          : 'bg-amber-50 border-amber-200/90 text-amber-900'
                                    }`}
                                  >
                                    <GitCompare className="w-2.5 h-2.5 shrink-0" />
                                    <span>A/B · {ab.divergence}</span>
                                  </span>
                                );
                              })()}
                            </div>

                            <div
                              className={`flex items-center justify-between gap-1.5 text-[11px] ${
                                darkMode ? 'text-slate-300' : 'text-[#4b5563]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 truncate">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDotCls(
                                    task.statusTone
                                  )}`}
                                />
                                <span className="truncate">{stripAudioJargon(task.statusBadge)}</span>
                              </span>
                              <span className={`inline-flex items-center gap-1 shrink-0 tabular-nums ${mutedTextCls}`}>
                                <Users className="w-3 h-3" />
                                <span>{task.agents.length}</span>
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {!fullOffice&&floorVisible && (
          <ResizeHandle
            orientation="vertical"
            edge="bottom"
            height={boardHeightPct}
            minHeight={22}
            maxHeight={78}
            scalePxToValue={() =>
              stackRef.current?.clientHeight ? 100 / stackRef.current.clientHeight : 0.14
            }
            onResize={setBoardHeightPct}
            darkMode={darkMode}
            ariaLabel={ui('Resize task board and Pixel Studio Floor')}
          />
        )}

        {/* BOTTOM (or 100% expanded): Pixel Studio Floor Office */}
        {floorVisible&&<section data-pixel-office
          className={`flex-1 flex flex-col min-h-0 overflow-hidden ${
            darkMode ? 'bg-slate-900' : 'bg-white'
          }`}
        >
          {/* Office Control Header */}
          <div
            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 flex-wrap ${
              darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-semibold">{ui('Pixel Studio Floor')}</span>
              <span className={`text-[11px] ${mutedTextCls}`}>{ui('Live studio team')}</span>
              {selectedWorker && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                    darkMode
                      ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span>{ui('Selected:')} {selectedWorker.name}</span>
                </span>
              )}
              {reviewInboxTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInboxIndex(0);
                    setInboxTweakOpen(false);
                    setInboxTweakText('');
                    setInboxOpen(true);
                  }}
                  title={ui('Open Review Inbox to approve or tweak waiting items')}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-700/70 text-amber-200'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-200 hover:border-amber-300 text-amber-900'
                  }`}
                >
                  <AlertCircle className="w-3 h-3 text-amber-500" />
                  <span>{reviewInboxTasks.length} {ui('waiting')}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Rename Worker */}
              {renamingWorker ? (
                <div
                  className={`flex items-center gap-1 border rounded-lg px-1.5 py-0.5 ${
                    darkMode
                      ? 'bg-slate-800 border-slate-600'
                      : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveRename();
                      if (e.key === 'Escape') setRenamingWorker(false);
                    }}
                    aria-label={ui('Worker display name')}
                    className={`w-32 text-[11px] px-1.5 py-0.5 rounded border outline-none ${
                      darkMode
                        ? 'bg-slate-900 border-slate-600 text-slate-100'
                        : 'bg-white border-[#d1d5db] text-[#111827]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveRename}
                    aria-label={ui('Save worker name')}
                    className={`p-0.5 rounded cursor-pointer ${
                      darkMode ? 'bg-white text-slate-900' : 'bg-[#111827] text-white'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(selectedWorker?.name ?? '');
                    setRenamingWorker(true);
                  }}
                  title={`Rename selected worker (${selectedWorker?.name ?? 'Worker'})`}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                >
                  <Pencil className="w-3 h-3 opacity-75" />
                  <span>{ui('Rename worker')}</span>
                </button>
              )}

              {/* Drop Emote on Face */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setEmotePanelOpen((v) => !v)}
                  title={ui('Drop any emote or image onto a robot worker\'s face screen')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    emotePanelOpen
                      ? darkMode
                        ? 'border-white bg-white text-slate-900'
                        : 'border-[#111827] bg-[#111827] text-white'
                      : secondaryBtnCls
                  }`}
                >
                  <SmilePlus className="w-3 h-3" />
                  <span>{ui('Drop emote on face')}</span>
                </button>

                {emotePanelOpen && selectedWorker && (
                  <div
                    className={`absolute right-0 top-8 z-30 w-56 rounded-xl border shadow-xl p-2.5 space-y-2 text-[11.5px] ${
                      darkMode
                        ? 'bg-slate-900 border-slate-700 text-slate-100'
                        : 'bg-white border-[#e5e7eb] text-[#111827]'
                    }`}
                  >
                    <div className="font-semibold">{ui('Face screen ·')} {selectedWorker.name}</div>
                    <p className={`text-[11px] ${mutedTextCls}`}>
                      {ui('Drag an image onto any worker below, or pick one:')}
                    </p>
                    <div className="flex gap-1.5">
                      {presetEmotes.map((em) => (
                        <button
                          key={em.label}
                          type="button"
                          onClick={() => {
                            setWorkerEmotes((prev) => ({
                              ...prev,
                              [selectedWorker.id]: em.img,
                            }));
                            setEmotePanelOpen(false);
                          }}
                          className={`flex-1 flex flex-col items-center gap-1 p-1 rounded-lg border cursor-pointer ${
                            darkMode
                              ? 'border-slate-700 hover:border-white bg-slate-800'
                              : 'border-[#e5e7eb] hover:border-[#111827]'
                          }`}
                        >
                          <img
                            src={em.img}
                            alt={em.label}
                            className="w-7 h-7 rounded object-contain bg-slate-900/10"
                          />
                          <span className="text-[10px] truncate max-w-full">{em.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Honest Expand / Collapse Label */}
              <button
                type="button"
                onClick={() => setOfficeExpanded((v) => !v)}
                title={
                  officeExpanded
                    ? ui('Collapse office back to split Kanban view')
                    : ui('Expand office to full view')
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
              >
                {officeExpanded ? (
                  <>
                    <Minimize2 className="w-3 h-3 opacity-75" />
                    <span>{ui('Collapse')}</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3 opacity-75" />
                    <span>{ui('Expand')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Pixel-Art Office Stage with 8 Zero-Overlap Per-Game Room-Mapped Worker Bubbles */}
          <div className="flex-1 min-h-0 bg-[#191f28] flex items-center justify-center p-2 overflow-hidden">
            <div className="relative h-full max-w-full aspect-[16/9] rounded-xl overflow-hidden shadow-inner border border-slate-700/60 select-none">
              <img
                src="/assets/studio-office.jpg"
                alt={ui('Pixel-Art Studio Floor Office')}
                className="w-full h-full object-cover block"
              />

              {/* Zero-Overlap Worker Status Bubbles (100% Per-Game Isolated + Visible Selected Worker Ring) */}
              {(() => {
                const roomSlots: Record<OfficeWorker['room'], { x: number; y: number }[]> = {
                  ceo: [{ x: 20, y: 18 }],
                  engineering: [
                    { x: 64, y: 15 },
                    { x: 87, y: 15 },
                    { x: 64, y: 46 },
                    { x: 87, y: 46 },
                  ],
                  lounge: [{ x: 20, y: 84 }],
                  qa: [
                    { x: 64, y: 85 },
                    { x: 87, y: 85 },
                  ],
                };
                const roomIdx: Record<OfficeWorker['room'], number> = {
                  ceo: 0,
                  engineering: 0,
                  lounge: 0,
                  qa: 0,
                };

                const placed = workerViews.map((view) => {
                  const w = view.worker;
                  const slots = roomSlots[w.room] || [];
                  const idx = roomIdx[w.room] || 0;
                  roomIdx[w.room] = idx + 1;
                  const slot = slots[idx] || {
                    x: Math.min(Math.max(w.xPct, 14), 86),
                    y: Math.min(Math.max(w.yPct, 14), 86),
                  };
                  return { view, x: slot.x, y: slot.y };
                });

                return placed.map(({ view, x, y }) => {
                  const { worker: w, bubble, status, taskId } = view;
                  const isHighlighted =
                    (hoveredTaskId && taskId === hoveredTaskId) ||
                    (selectedTaskId && taskId === selectedTaskId);
                  const isSelectedWorker = w.id === selectedWorkerId;
                  const customEmote = workerEmotes[w.id];

                  return (
                    <div
                      key={w.id}
                      style={{ left: `${x}%`, top: `${y}%` }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropEmoteOnWorker(w.id, e.dataTransfer.files);
                      }}
                      onClick={() => {
                        setSelectedWorkerId(w.id);
                        if (taskId && gameTasks.some((t) => t.id === taskId)) {
                          inspectTask(taskId);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelectedWorker}
                      aria-label={`${w.name}: ${bubble}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedWorkerId(w.id);
                        }
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-all ${
                        isSelectedWorker
                          ? 'z-30 scale-[1.06]'
                          : isHighlighted
                            ? 'z-20 scale-[1.03]'
                            : 'z-10 hover:z-20'
                      }`}
                    >
                      {/* Bright Glowing Selection Ring + Name Badge when Selected */}
                      {isSelectedWorker && (
                        <div className="absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full bg-amber-400 text-slate-950 text-[8.5px] font-bold tracking-tight whitespace-nowrap shadow-md pointer-events-none flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse" />
                          <span>{w.name}</span>
                        </div>
                      )}

                      <div
                        className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg border shadow-md backdrop-blur-sm max-w-[148px] transition-shadow ${
                          isSelectedWorker
                            ? 'bg-white border-amber-400 text-[#111827] ring-2 ring-amber-400 shadow-[0_0_0_4px_rgba(251,191,36,0.35),0_0_20px_rgba(251,191,36,0.65)]'
                            : status === 'needs_boss'
                              ? 'bg-amber-50/96 border-amber-400 text-amber-950 ring-2 ring-amber-400/40'
                              : isHighlighted
                                ? 'bg-white/98 border-slate-500 text-[#111827] ring-2 ring-slate-400/35'
                                : 'bg-white/94 border-slate-300/90 text-slate-800'
                        }`}
                      >
                        {customEmote ? (
                          <img
                            src={customEmote}
                            alt={w.name}
                            className="w-4.5 h-4.5 rounded object-cover border border-slate-300 shrink-0"
                          />
                        ) : (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              status === 'needs_boss'
                                ? 'bg-amber-500'
                                : status === 'qa'
                                  ? 'bg-emerald-500'
                                  : status === 'idle'
                                    ? 'bg-slate-400'
                                    : 'bg-blue-500'
                            }`}
                          />
                        )}
                        <div className="min-w-0 leading-tight">
                          <div className="text-[9px] font-semibold truncate">{w.name}</div>
                          <div className="text-[8.5px] opacity-85 truncate">{bubble}</div>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </section>}
      </div>

      {/* RESIZABLE RIGHT SLIDE-OVER DETAIL DRAWER */}
      {selectedTask && inspector && (
        <>
          <ResizeHandle
            side="left"
            width={drawerSize}
            minWidth={340}
            maxWidth={600}
            onResize={setDrawerWidth}
            darkMode={darkMode}
            ariaLabel={ui('Resize task detail drawer')}
          />
          <aside
            style={{width:drawerSize}}
            className={`shrink-0 h-full border-l flex flex-col min-h-0 z-20 ${
              darkMode
                ? 'bg-slate-900 border-slate-800 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
          >
          {/* Drawer Header */}
          <div
            className={`px-4 py-3 border-b flex items-start justify-between gap-2 shrink-0 ${
              darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
            }`}
          >
            <div className="min-w-0">
              <div className={`flex items-center gap-2 mb-1 text-[11.5px] ${mutedTextCls}`}>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${getStatusDotCls(selectedTask.statusTone)}`}
                  />
                  <span>{stripAudioJargon(selectedTask.statusBadge)}</span>
                </span>
                <span className="opacity-60">·</span>
                <span className="tabular-nums">
                  {selectedTask.agents.length}{' '}
                  {selectedTask.agents.length === 1 ? ui('worker') : ui('workers')}
                </span>
                {(() => {
                  const elapsed = getTaskElapsedMinutes(selectedTask);
                  if (!elapsed || elapsed <= 15) return null;
                  return (
                    <>
                      <span className="opacity-60">·</span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium tabular-nums ${
                          darkMode
                            ? 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        <span>{elapsed}m</span>
                      </span>
                    </>
                  );
                })()}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] leading-snug">
                  {stripAudioJargon(selectedTask.title)}
                </h3>
                {renderOriginPill(selectedTask)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTaskId(null)}
              title={ui('Close detail drawer')}
              aria-label={ui('Close detail drawer')}
              className={`p-1 rounded-md cursor-pointer shrink-0 transition-colors ${
                darkMode
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
            {/* Active Workers Row */}
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px]">
              {selectedTask.agents.map((ag) => {
                const statusLabel = ag.pct >= 100 ? 'Done' : ag.pct >= 30 ? 'Working' : 'Queued';
                const dotCls =
                  ag.pct >= 100 ? 'bg-emerald-500' : ag.pct >= 30 ? 'bg-blue-500' : 'bg-slate-400';
                return (
                  <div key={ag.name} className="inline-flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
                    <span
                      className={`font-medium ${darkMode ? 'text-slate-100' : 'text-[#111827]'}`}
                    >
                      {ag.name}
                    </span>
                    <span className="opacity-50">·</span>
                    <span className={darkMode ? 'text-slate-300' : 'text-[#4b5563]'}>
                      {ag.role}
                    </span>
                    <span className="opacity-50">·</span>
                    <span className={`font-medium ${mutedTextCls}`}>{statusLabel}</span>
                  </div>
                );
              })}
            </div>

            {/* Long-Running Task Elapsed Heads-Up (>15m) + Clean Wrapping Wrap Up & Checkpoint Row */}
            {(() => {
              const elapsed = getTaskElapsedMinutes(selectedTask);
              if (!elapsed || elapsed <= 15) return null;
              return (
                <div
                  className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${
                    darkMode
                      ? 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                      : 'bg-amber-50/75 border-amber-200/90 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11.5px] leading-snug">
                    <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>
                      {ui('Running')} <strong className="tabular-nums font-semibold">{elapsed}m</strong> {ui('· checkpoint ready')}
                    </span>
                  </div>
                  <details className="w-full text-xs">
                    <summary className="cursor-pointer">{ui('Review checkpoint note')}</summary>
                    <p className="select-text mt-2">
                      {ui('Checkpoint for')} {stripAudioJargon(selectedTask.title)}{ui('. Verify current progress and list what remains.')}
                    </p>
                  </details>
                </div>
              );
            })()}

            {/* First-Frame WIP Verified Early Preview */}
            {hasFirstFrameWip(selectedTask) && selectedTask.thumbnail && (
              <div
                className={`rounded-lg border p-2.5 flex items-center gap-3 ${
                  darkMode
                    ? 'bg-slate-800/70 border-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    openMediaLightbox({
                      src: selectedTask.thumbnail,
                      title: `${stripAudioJargon(selectedTask.title)} · Early preview`,
                      subtitle: 'First verified frame while full batch finishes',
                    })
                  }
                  className={`relative w-16 h-12 rounded-md overflow-hidden border shrink-0 cursor-zoom-in group ${
                    darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-[#e5e7eb]'
                  }`}
                >
                  <img
                    src={selectedTask.thumbnail}
                    alt={`${selectedTask.title} early preview`}
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition-colors">
                    <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100" />
                  </span>
                </button>
                <div className="min-w-0 space-y-0.5">
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>{ui('Early preview ready')}</span>
                  </div>
                  <p className={`text-[11px] leading-snug ${mutedTextCls}`}>
                    {ui('First look is ready while the rest of the walk cycle finishes.')}
                  </p>
                </div>
              </div>
            )}

            {/* Streamer Note */}
            <div
              className={`rounded-lg border px-3 py-2.5 ${
                darkMode
                  ? 'bg-slate-800/70 border-slate-700'
                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
              }`}
            >
              <div className={`text-[12px] font-medium mb-1 ${mutedTextCls}`}>{ui('Streamer note')}</div>
              <p
                className={`text-[12.5px] leading-[1.5] ${
                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                }`}
              >
                {stripAudioJargon(selectedTask.userPromptQuote)}
              </p>
            </div>

            {/* Before & After Proof */}
            {selectedTask.proof && (
              <div
                className={`pt-3.5 border-t space-y-2.5 ${
                  darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <h4
                    className={`text-[12.5px] font-semibold whitespace-nowrap ${
                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                    }`}
                  >
                    {ui('Before & after proof')}
                  </h4>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setHighlightChanges((v) => !v)}
                      aria-pressed={highlightChanges}
                      title={ui('Highlight what changed between Before and After')}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        highlightChanges
                          ? darkMode
                            ? 'bg-amber-400 border-amber-400 text-slate-950'
                            : 'bg-[#111827] border-[#111827] text-white'
                          : secondaryBtnCls
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      <span>{ui('Highlight changes')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setCompareMode((m) => (m === 'side_by_side' ? 'slider' : 'side_by_side'))
                      }
                      title={ui('Switch between side-by-side and split slider')}
                      aria-label={ui('Toggle compare layout')}
                      className={`p-1 rounded-md border cursor-pointer transition-colors ${secondaryBtnCls}`}
                    >
                      {compareMode === 'side_by_side' ? (
                        <SlidersHorizontal className="w-3 h-3" />
                      ) : (
                        <Columns2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {compareMode === 'side_by_side' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          openMediaLightbox({
                            src: selectedTask.proof!.beforeImage,
                            title: `${stripAudioJargon(selectedTask.title)} · Before`,
                            subtitle: selectedTask.proof!.beforeLabel || 'Before update',
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openMediaLightbox({
                              src: selectedTask.proof!.beforeImage,
                              title: `${stripAudioJargon(selectedTask.title)} · Before`,
                              subtitle: selectedTask.proof!.beforeLabel || 'Before update',
                            });
                          }
                        }}
                        title={ui('Click to zoom Before image')}
                        className={`relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 border cursor-zoom-in group ${
                          darkMode ? 'border-slate-700' : 'border-[#e5e7eb]'
                        }`}
                      >
                        <img
                          src={selectedTask.proof.beforeImage}
                          alt={ui('Before')}
                          className="w-full h-full object-contain"
                        />
                        <span className="absolute bottom-1.5 right-1.5 p-1 rounded bg-slate-950/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                        </span>
                      </div>
                      <div className={`text-[11px] font-medium ${mutedTextCls}`}>{ui('Before')}</div>
                    </div>

                    <div className="space-y-1">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          openMediaLightbox({
                            src: selectedTask.proof!.afterImage,
                            title: `${stripAudioJargon(selectedTask.title)} · After`,
                            subtitle: selectedTask.proof!.summary,
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openMediaLightbox({
                              src: selectedTask.proof!.afterImage,
                              title: `${stripAudioJargon(selectedTask.title)} · After`,
                              subtitle: selectedTask.proof!.summary,
                            });
                          }
                        }}
                        title={ui('Click to zoom After image')}
                        className={`relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 border cursor-zoom-in group ${
                          highlightChanges
                            ? 'border-amber-400 ring-1 ring-amber-400/50'
                            : darkMode
                              ? 'border-slate-600'
                              : 'border-[#111827]/30'
                        }`}
                      >
                        <img
                          src={selectedTask.proof.afterImage}
                          alt={ui('After')}
                          className="w-full h-full object-contain"
                        />
                        {highlightChanges && (
                          <DiffHeatmapOverlay
                            beforeSrc={selectedTask.proof.beforeImage}
                            afterSrc={selectedTask.proof.afterImage}
                            intensity={diffIntensity}
                          />
                        )}
                        <span className="absolute bottom-1.5 right-1.5 p-1 rounded bg-slate-950/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          darkMode ? 'text-slate-100' : 'text-[#111827]'
                        }`}
                      >
                        {ui('After')}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        openMediaLightbox({
                          src: selectedTask.proof!.afterImage,
                          title: `${stripAudioJargon(selectedTask.title)} · After`,
                          subtitle: selectedTask.proof!.summary,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openMediaLightbox({
                            src: selectedTask.proof!.afterImage,
                            title: `${stripAudioJargon(selectedTask.title)} · After`,
                            subtitle: selectedTask.proof!.summary,
                          });
                        }
                      }}
                      title={ui('Click to open full-size preview')}
                      className={`relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 border cursor-zoom-in group ${
                        highlightChanges
                          ? 'border-amber-400 ring-1 ring-amber-400/50'
                          : darkMode
                            ? 'border-slate-700'
                            : 'border-[#e5e7eb]'
                      }`}
                    >
                      <img
                        src={selectedTask.proof.afterImage}
                        alt={ui('After')}
                        className="w-full h-full object-contain"
                      />
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                      >
                        <img
                          src={selectedTask.proof.beforeImage}
                          alt={ui('Before')}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      {highlightChanges && (
                        <DiffHeatmapOverlay
                          beforeSrc={selectedTask.proof.beforeImage}
                          afterSrc={selectedTask.proof.afterImage}
                          intensity={diffIntensity}
                        />
                      )}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                        style={{ left: `${sliderPct}%` }}
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#111827]/85 text-white text-[10px] font-medium">
                        {ui('Before')}
                      </span>
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-700/90 text-white text-[10px] font-medium">
                        {ui('After')}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={sliderPct}
                      aria-label={ui('Before and after split position')}
                      onChange={(e) => setSliderPct(Number(e.target.value))}
                      className={`w-full cursor-pointer ${
                        darkMode ? 'accent-white' : 'accent-[#111827]'
                      }`}
                    />
                  </div>
                )}

                {highlightChanges && (
                  <div
                    className={`px-2.5 py-2 rounded-lg border space-y-1.5 text-[11px] ${
                      darkMode
                        ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{ui('Highlight intensity')}</span>
                      <span className="tabular-nums font-semibold">{diffIntensity}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={diffIntensity}
                      aria-label={ui('Highlight changes intensity')}
                      onChange={(e) => setDiffIntensity(Number(e.target.value))}
                      className="w-full h-1.5 accent-amber-500 cursor-pointer"
                    />
                    <div className={`flex items-center gap-3 text-[10.5px] ${mutedTextCls}`}>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        {ui('Warm lift')}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        {ui('Contrast shift')}
                      </span>
                    </div>
                  </div>
                )}

                {/* Plain Human Outcome Pills (Max 2) + Compact 1-Click Inspect Result Link */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTask.proof.metrics.slice(0, 2).map((m) => (
                      <span
                        key={m}
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-200'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                        }`}
                      >
                        {stripAudioJargon(m)}
                      </span>
                    ))}
                  </div>
                  {selectedTaskResult && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToResult?.(selectedTaskResult.tab, selectedTaskResult.targetId)
                      }
                      title={selectedTaskResult.ctaLabel}
                      className={`inline-flex items-center gap-1 text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap hover:underline ${
                        darkMode
                          ? 'text-indigo-300 hover:text-indigo-200'
                          : 'text-indigo-600 hover:text-indigo-800'
                      }`}
                    >
                      <span>{ui('Inspect result →')}</span>
                    </button>
                  )}
                </div>

                {(() => {
                  const ab = getTaskAbCheck(selectedTask);
                  return ab ? renderAbCheckRow(ab) : null;
                })()}
              </div>
            )}

            {/* Direct Result Preview + 1-Click Jump whenever a task has NO Before/After proof */}
            {!selectedTask.proof && selectedTaskResult && (
              <div
                className={`pt-3.5 border-t space-y-2.5 ${
                  darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4
                    className={`text-[12.5px] font-semibold ${
                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                    }`}
                  >
                    {ui('What was created · Inspect result')}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap ${
                      selectedTask.column === 'done'
                        ? darkMode
                          ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-300'
                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    {selectedTask.column === 'done' ? ui('Finished result') : ui('Live preview')}
                  </span>
                </div>

                {selectedTaskResult.kind === 'audio' ? (
                  <div className="space-y-2">
                    <div className="space-y-1.5">
                      {gameAudioTracks.map((track) => {
                        const isPlaying = playingTrackId === track.id;
                        return (
                          <div
                            key={track.id}
                            className={`rounded-lg border px-2.5 py-2 flex items-center gap-2.5 transition-colors ${
                              isPlaying
                                ? darkMode
                                  ? 'bg-slate-800 border-emerald-500/70'
                                  : 'bg-emerald-50/50 border-emerald-400'
                                : darkMode
                                  ? 'bg-slate-800/60 border-slate-700/80'
                                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleTrackPlay(track)}
                              aria-label={isPlaying ? `Pause ${track.name}` : `Play ${track.name}`}
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                isPlaying
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : darkMode
                                    ? 'bg-white text-slate-900 hover:bg-slate-200'
                                    : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                              }`}
                            >
                              {isPlaying ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-[12px] font-semibold truncate ${
                                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                                  }`}
                                >
                                  {track.name}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-medium shrink-0 ${
                                    darkMode
                                      ? 'bg-slate-900 text-slate-300 border border-slate-700'
                                      : 'bg-white text-[#4b5563] border border-[#e5e7eb]'
                                  }`}
                                >
                                  {track.category === 'Music' ? (
                                    <Music className="w-2.5 h-2.5" />
                                  ) : (
                                    <Volume2 className="w-2.5 h-2.5" />
                                  )}
                                  <span>{track.category}</span>
                                </span>
                              </div>
                              <div className={`text-[10.5px] truncate ${mutedTextCls}`}>
                                {stripAudioJargon(track.purpose)}
                              </div>
                            </div>

                            <div className="flex items-end gap-[2px] h-4 w-12 shrink-0">
                              {AUDIO_PREVIEW_BARS.map((h, i) => (
                                <span
                                  key={i}
                                  style={{
                                    height: `${Math.max(22, isPlaying ? ((h + i * 19) % 100) : h)}%`,
                                  }}
                                  className={`flex-1 rounded-full transition-all duration-150 ${
                                    isPlaying
                                      ? 'bg-emerald-500 animate-pulse'
                                      : darkMode
                                        ? 'bg-slate-600'
                                        : 'bg-[#cbd5e1]'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => onJumpToResult?.('sounds')}
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer shadow-2xs ${
                        darkMode
                          ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{ui('Open in Sounds Lab →')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedTaskResult.previewImage && (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          openMediaLightbox({
                            src: selectedTaskResult.previewImage!,
                            title: stripAudioJargon(selectedTask.title),
                            subtitle: stripAudioJargon(selectedTask.codexReplySummary),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openMediaLightbox({
                              src: selectedTaskResult.previewImage!,
                              title: stripAudioJargon(selectedTask.title),
                              subtitle: stripAudioJargon(selectedTask.codexReplySummary),
                            });
                          }
                        }}
                        title={ui('Click to zoom full result preview')}
                        className={`relative aspect-[16/10] w-full rounded-lg overflow-hidden border cursor-zoom-in group ${
                          darkMode
                            ? 'bg-slate-950 border-slate-700'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        <img
                          src={selectedTaskResult.previewImage}
                          alt={stripAudioJargon(selectedTask.title)}
                          className="w-full h-full object-contain"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10.5px] font-medium opacity-85 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                          <span>{ui('Zoom')}</span>
                        </span>
                      </div>
                    )}

                    <p className={`text-[11.5px] leading-snug ${mutedTextCls}`}>
                      {selectedTaskResult.previewCaption}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        onJumpToResult?.(selectedTaskResult.tab, selectedTaskResult.targetId)
                      }
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer shadow-2xs ${
                        darkMode
                          ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <span>{selectedTaskResult.ctaLabel}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                )}

                {(() => {
                  const ab = getTaskAbCheck(selectedTask);
                  return ab ? renderAbCheckRow(ab) : null;
                })()}
              </div>
            )}

            {/* What Codex did */}
            <div
              className={`pt-3.5 border-t space-y-2 ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <h4
                className={`text-[13px] font-semibold ${
                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                }`}
              >
                {ui('What Codex did')}
              </h4>
              <p
                className={`text-[12.5px] leading-[1.5] ${
                  darkMode ? 'text-slate-300' : 'text-[#4b5563]'
                }`}
              >
                {stripAudioJargon(selectedTask.codexReplySummary)}
              </p>
              <div className="space-y-1.5 pt-0.5">
                {selectedTask.steps.slice(0, 2).map((step, i) => (
                  <div key={i} className="flex items-start gap-2 text-[12px] leading-snug">
                    {step.done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <Circle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          step.active ? 'text-amber-500' : 'text-slate-400'
                        }`}
                      />
                    )}
                    <span
                      className={
                        step.done
                          ? mutedTextCls
                          : darkMode
                            ? 'font-medium text-slate-100'
                            : 'font-medium text-[#111827]'
                      }
                    >
                      {stripAudioJargon(step.label)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Drawer Sticky Footer: Keyed Inline Media Prompt + State-Honest Actions + Inline Revert Confirmation */}
          <div
            className={`p-3.5 border-t space-y-2.5 shrink-0 ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
            }`}
          >
            {actionFeedback && (
              <div
                className={`px-2.5 py-1 rounded-md border text-[11.5px] font-medium text-center ${
                  darkMode
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {actionFeedback}
              </div>
            )}

            <InlineMediaPrompt
              key={selectedTask.id}
              segments={activeFollowUpSegments}
              onChangeSegments={handleChangeFollowUpSegments}
              placeholder={`Add a note for "${stripAudioJargon(selectedTask.title)}" or drop an image, video, GIF, or file...`}
              darkMode={darkMode}
              minHeightClass="min-h-[68px]"
            />

            {/* Inline Revert Confirmation Bar */}
            {confirmingRevert ? (
              <div
                role="alertdialog"
                aria-label={ui('Confirm revert to Before')}
                className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                  darkMode
                    ? 'bg-rose-950/50 border-rose-700/70 text-rose-100'
                    : 'bg-rose-50 border-rose-200 text-rose-950'
                }`}
              >
                <span className="text-[12px] font-semibold">{ui('Revert to Before?')}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQueueFollowUp(selectedTask, true)}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
                  >
                    {ui('Yes, queue revert')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingRevert(false)}
                    className={`px-2.5 py-1 rounded-md border text-[11.5px] font-medium cursor-pointer transition-colors ${secondaryBtnCls}`}
                  >
                    {ui('Cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {isNotReadyForApproval ? (
                  <>
                    {/* For queued/in_progress tasks: Promote Queue note as PRIMARY */}
                    <button
                      type="button"
                      onClick={() => handleQueueFollowUp(selectedTask, false)}
                      disabled={!hasFollowUpContent}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                        darkMode
                          ? 'bg-white hover:bg-slate-200 text-slate-900'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{ui('Queue note')}</span>
                    </button>

                    {/* DISABLED Approve with explicit honest tooltip */}
                    <button
                      type="button"
                      disabled
                      title={ui('Not ready for approval yet')}
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium opacity-45 cursor-not-allowed whitespace-nowrap ${
                        darkMode
                          ? 'border-slate-700 bg-slate-800 text-slate-400'
                          : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#6b7280]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{ui('Approve')}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApproveTask(selectedTask)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-white hover:bg-slate-200 text-slate-900'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{ui('Approve')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQueueFollowUp(selectedTask, false)}
                      disabled={!hasFollowUpContent}
                      className={`flex items-center justify-center gap-1 px-3 py-2 rounded-lg border disabled:opacity-40 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${secondaryBtnCls}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{ui('Queue note')}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmingRevert(true)}
                  title={ui('Revert back to Before version')}
                  className={`flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${secondaryBtnCls}`}
                >
                  <RotateCcw className="w-3.5 h-3.5 opacity-75" />
                  <span>{ui('Revert')}</span>
                </button>
              </div>
            )}
          </div>
          </aside>
        </>
      )}

      {/* Focused Review Inbox Stepper Overlay (Approve · Tweak · Inspect · Next →) */}
      {inboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setInboxOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={ui('Review Inbox')}
            className={`w-full max-w-[680px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Stepper Header */}
            <div
              className={`px-5 py-3 border-b flex items-center justify-between gap-3 ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <h3 className="text-[14px] font-semibold tracking-[-0.015em]">{ui('Review Inbox')}</h3>
                {reviewInboxTasks.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-medium tabular-nums ${
                      darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                    }`}
                  >
                    {safeInboxIndex + 1} {ui('of')} {reviewInboxTasks.length} {ui('Ready')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {reviewInboxTasks.length > 1 && (
                  <div className="flex items-center gap-1 mr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setInboxIndex(
                          (i) => (i - 1 + reviewInboxTasks.length) % reviewInboxTasks.length
                        );
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      title={ui('Previous item (←)')}
                      aria-label={ui('Previous waiting item')}
                      className={`p-1 rounded-md border transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInboxIndex((i) => (i + 1) % reviewInboxTasks.length);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      title={ui('Next item (→)')}
                      aria-label={ui('Next waiting item')}
                      className={`p-1 rounded-md border transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setInboxOpen(false)}
                  aria-label={ui('Close Review Inbox')}
                  className={`p-1 rounded-md cursor-pointer transition-colors ${
                    darkMode
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                      : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Stepper Content */}
            {activeInboxTask ? (
              <>
                <div className="p-5 space-y-4 overflow-y-auto max-h-[70vh]">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-[16px] font-semibold tracking-[-0.015em]">
                        {stripAudioJargon(activeInboxTask.title)}
                      </h4>
                      {renderOriginPill(activeInboxTask)}
                    </div>
                    <p className={`text-[12px] mt-0.5 ${mutedTextCls}`}>
                      {stripAudioJargon(activeInboxTask.codexReplySummary)}
                    </p>
                  </div>

                  {activeInboxTask.proof ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            openMediaLightbox({
                              src: activeInboxTask.proof!.beforeImage,
                              title: `${stripAudioJargon(activeInboxTask.title)} · Before`,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openMediaLightbox({
                                src: activeInboxTask.proof!.beforeImage,
                                title: `${stripAudioJargon(activeInboxTask.title)} · Before`,
                              });
                            }
                          }}
                          className="relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 border border-slate-700/50 cursor-zoom-in"
                        >
                          <img
                            src={activeInboxTask.proof.beforeImage}
                            alt={ui('Before')}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className={`text-[11px] font-medium ${mutedTextCls}`}>{ui('Before')}</div>
                      </div>
                      <div className="space-y-1">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            openMediaLightbox({
                              src: activeInboxTask.proof!.afterImage,
                              title: `${stripAudioJargon(activeInboxTask.title)} · After`,
                              subtitle: activeInboxTask.proof!.summary,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openMediaLightbox({
                                src: activeInboxTask.proof!.afterImage,
                                title: `${stripAudioJargon(activeInboxTask.title)} · After`,
                                subtitle: activeInboxTask.proof!.summary,
                              });
                            }
                          }}
                          className="relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 border border-slate-600 cursor-zoom-in"
                        >
                          <img
                            src={activeInboxTask.proof.afterImage}
                            alt={ui('After')}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            darkMode ? 'text-slate-100' : 'text-[#111827]'
                          }`}
                        >
                          {ui('After')}
                        </div>
                      </div>
                    </div>
                  ) : activeInboxTask.thumbnail ? (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        openMediaLightbox({
                          src: activeInboxTask.thumbnail,
                          title: stripAudioJargon(activeInboxTask.title),
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openMediaLightbox({
                            src: activeInboxTask.thumbnail,
                            title: stripAudioJargon(activeInboxTask.title),
                          });
                        }
                      }}
                      className={`aspect-[16/9] rounded-xl overflow-hidden border flex items-center justify-center cursor-zoom-in ${
                        darkMode
                          ? 'bg-slate-950 border-slate-800'
                          : 'bg-[#f8f9fb] border-[#e5e7eb]'
                      }`}
                    >
                      <img
                        src={activeInboxTask.thumbnail}
                        alt={activeInboxTask.title}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : null}

                  <div
                    className={`rounded-xl border px-3.5 py-2.5 ${
                      darkMode
                        ? 'bg-slate-800/70 border-slate-700'
                        : 'bg-[#f8f9fb] border-[#e5e7eb]'
                    }`}
                  >
                    <div className={`text-[11px] font-medium mb-0.5 ${mutedTextCls}`}>
                      {ui('Your direction')}
                    </div>
                    <p className="text-[12.5px] leading-relaxed">
                      {stripAudioJargon(activeInboxTask.userPromptQuote)}
                    </p>
                  </div>

                  {inboxTweakOpen && (
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus
                        value={inboxTweakText}
                        onChange={(e) => setInboxTweakText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSubmitInboxTweak(activeInboxTask);
                        }}
                        placeholder={ui('Describe what to tweak in plain English...')}
                        className={`flex-1 px-3 py-2 rounded-lg border text-[12.5px] outline-none ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400'
                            : 'bg-white border-[#d1d5db] text-[#111827] focus:border-[#111827]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitInboxTweak(activeInboxTask)}
                        disabled={!inboxTweakText.trim()}
                        className={`px-3 py-2 rounded-lg text-[12px] font-medium disabled:opacity-40 cursor-pointer shrink-0 ${
                          darkMode
                            ? 'bg-white text-slate-900 hover:bg-slate-200'
                            : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                        }`}
                      >
                        {ui('Queue tweak')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Stepper Action Bar: Approve · Tweak · Inspect · Next → */}
                <div
                  className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 ${
                    darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  <span className={`text-[11px] ${mutedTextCls}`}>
                    {ui('Use ← / → keys to step through waiting items')}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleApproveTask(activeInboxTask);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-white text-slate-900 hover:bg-slate-200'
                          : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{ui('Approve')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setInboxTweakOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                        inboxTweakOpen
                          ? darkMode
                            ? 'border-white bg-slate-800 text-white'
                            : 'border-[#111827] bg-white text-[#111827]'
                          : secondaryBtnCls
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{ui('Tweak')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTaskId(activeInboxTask.id);
                        setInboxOpen(false);
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{ui('Inspect')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={reviewInboxTasks.length <= 1}
                      title={
                        reviewInboxTasks.length > 1
                          ? ui('Step to next waiting item')
                          : ui('Only 1 item waiting right now')
                      }
                      onClick={() => {
                        setInboxIndex((i) => (i + 1) % reviewInboxTasks.length);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>{ui('Next →')}</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-8 text-center space-y-3">
                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-[14px] font-semibold">{ui('All caught up')}</h4>
                  <p className={`text-[12px] ${mutedTextCls}`}>
                    {ui('No items waiting for review right now.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInboxOpen(false)}
                  className={`px-4 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                    darkMode ? 'bg-white text-slate-900' : 'bg-[#111827] text-white'
                  }`}
                >
                  {ui('Back to board')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
