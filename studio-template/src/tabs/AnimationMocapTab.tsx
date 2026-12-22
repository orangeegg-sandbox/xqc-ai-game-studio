import { useText } from '../language';
import { workspaceCovered } from '../utils/workspaceFocus';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { GameId, GameProjectMeta } from '../types/studio';
import type { StudioTab } from '../components/TopBar';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import { InteractiveGlbStage } from '../components/InteractiveGlbStage';
import { ResizeHandle } from '../components/ResizeHandle';
import { pastePlainText } from '../utils/pastePlainText';

type AddToReviewQueueFn = (entry: {
  targetId?: string;
  targetName: string;
  tab: StudioTab;
  note: string;
  attachments: AttachedMedia[];
  action: 'note' | 'revert';
}) => void;

interface AnimationMocapTabProps {
  activeGame: GameId;
  activeProject: GameProjectMeta;
  darkMode: boolean;
  onAddToReviewQueue: AddToReviewQueueFn;
}

type MocapViewStage = 'video' | 'stickman' | 'mannequin' | 'game';
type CompareMode = 'new' | 'today' | 'both';
type CameraPreset = 'Game' | 'Side' | 'Front' | 'Orbit';
type SpeedPreset = '1x' | '0.5x' | '0.25x' | '1/8x';
type OverlayMode = 'Normal' | 'Clay' | 'Motion Ghost' | 'Hit Zones';
type MotionStyle = 'Natural' | 'Snappy' | 'Anime';
type SpaceHoopsChar = 'mech' | 'guard';
type PoseKind =
  | 'idle'
  | 'dribble'
  | 'jumpshot'
  | 'dunk'
  | 'block'
  | 'walk'
  | 'lantern'
  | 'bow'
  | 'lunge';

interface MoveItem {
  id: string;
  label: string;
  character: string;
  scene: string;
  cue: string;
  frames: string;
  pose: PoseKind;
  phaseSummary: string;
  coachingTip: string;
}

interface AutoCutItem {
  id: string;
  timecode: string;
  label: string;
  status: 'kept' | 'dropped' | 'stylized';
  badge: string;
  targetFrame: number;
  moveId?: string;
}

type RangeTone = 'amber' | 'blue' | 'emerald' | 'violet' | 'rose';

interface FrameRangeMark {
  id: string;
  start: number;
  end: number;
  label: string;
  tone: RangeTone;
}

type DirectionSegment =
  | { type: 'text'; id: string; text: string }
  | { type: 'range'; id: string; rangeId: string };

const TRIMMED_FRAMES = 36;
const FULL_FRAMES = 54;
const DESK_WALK_FRAMES = 18;
const SPRITE_COLS = 8;
const HAND_CHECK_FRAME = 24;

const RANGE_TONE_ORDER: RangeTone[] = ['amber', 'blue', 'emerald', 'violet', 'rose'];

const RANGE_TONE_STYLES: Record<
  RangeTone,
  {
    barLight: string;
    barDark: string;
    chipLight: string;
    chipDark: string;
    dot: string;
    curveBand: string;
  }
> = {
  amber: {
    barLight: 'bg-amber-100/95 border-amber-400 text-amber-950 hover:bg-amber-200/80',
    barDark: 'bg-amber-500/25 border-amber-400/80 text-amber-100 hover:bg-amber-500/35',
    chipLight: 'bg-amber-50 border-amber-300 text-amber-950 hover:border-amber-400',
    chipDark: 'bg-amber-500/20 border-amber-400/60 text-amber-200 hover:border-amber-300',
    dot: 'bg-amber-500',
    curveBand: 'bg-amber-400/15',
  },
  blue: {
    barLight: 'bg-sky-100/95 border-sky-400 text-sky-950 hover:bg-sky-200/80',
    barDark: 'bg-sky-500/25 border-sky-400/80 text-sky-100 hover:bg-sky-500/35',
    chipLight: 'bg-sky-50 border-sky-300 text-sky-950 hover:border-sky-400',
    chipDark: 'bg-sky-500/20 border-sky-400/60 text-sky-200 hover:border-sky-300',
    dot: 'bg-sky-500',
    curveBand: 'bg-sky-400/15',
  },
  emerald: {
    barLight: 'bg-emerald-100/95 border-emerald-400 text-emerald-950 hover:bg-emerald-200/80',
    barDark: 'bg-emerald-500/25 border-emerald-400/80 text-emerald-100 hover:bg-emerald-500/35',
    chipLight: 'bg-emerald-50 border-emerald-300 text-emerald-950 hover:border-emerald-400',
    chipDark: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:border-emerald-300',
    dot: 'bg-emerald-500',
    curveBand: 'bg-emerald-400/15',
  },
  violet: {
    barLight: 'bg-violet-100/95 border-violet-400 text-violet-950 hover:bg-violet-200/80',
    barDark: 'bg-violet-500/25 border-violet-400/80 text-violet-100 hover:bg-violet-500/35',
    chipLight: 'bg-violet-50 border-violet-300 text-violet-950 hover:border-violet-400',
    chipDark: 'bg-violet-500/20 border-violet-400/60 text-violet-200 hover:border-violet-300',
    dot: 'bg-violet-500',
    curveBand: 'bg-violet-400/15',
  },
  rose: {
    barLight: 'bg-rose-100/95 border-rose-400 text-rose-950 hover:bg-rose-200/80',
    barDark: 'bg-rose-500/25 border-rose-400/80 text-rose-100 hover:bg-rose-500/35',
    chipLight: 'bg-rose-50 border-rose-300 text-rose-950 hover:border-rose-400',
    chipDark: 'bg-rose-500/20 border-rose-400/60 text-rose-200 hover:border-rose-300',
    dot: 'bg-rose-500',
    curveBand: 'bg-rose-400/15',
  },
};

const PHASE_BANDS = [
  {
    id: 'phase-hold',
    colSpan: 'col-span-3',
    label: 'HOLD · Anticipation',
    rangeStart: 4,
    rangeEnd: 10,
    rangeLabel: 'Wind-up',
    tone: 'amber' as RangeTone,
    lightCls: 'bg-amber-50 text-amber-900 border-amber-200/80 hover:bg-amber-100/80',
    darkCls: 'bg-amber-500/15 text-amber-200 border-amber-500/35 hover:bg-amber-500/25',
  },
  {
    id: 'phase-fast',
    colSpan: 'col-span-4',
    label: 'FAST · Launch',
    rangeStart: 12,
    rangeEnd: 22,
    rangeLabel: 'Launch',
    tone: 'blue' as RangeTone,
    lightCls: 'bg-sky-50 text-sky-900 border-sky-200/80 hover:bg-sky-100/80',
    darkCls: 'bg-sky-500/15 text-sky-200 border-sky-500/35 hover:bg-sky-500/25',
  },
  {
    id: 'phase-move',
    colSpan: 'col-span-5',
    label: 'MOVE · Follow-through',
    rangeStart: 25,
    rangeEnd: 33,
    rangeLabel: 'Follow-through',
    tone: 'emerald' as RangeTone,
    lightCls: 'bg-emerald-50 text-emerald-900 border-emerald-200/80 hover:bg-emerald-100/80',
    darkCls: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35 hover:bg-emerald-500/25',
  },
];

function formatFrameCode(frame: number): string {
  return `f${String(frame).padStart(2, '0')}`;
}

function formatRangeSpan(range: Pick<FrameRangeMark, 'start' | 'end'>): string {
  return `${formatFrameCode(range.start)}–${formatFrameCode(range.end)}`;
}

function getInitialRanges(game: GameId): FrameRangeMark[] {
  if (game === 'space-hoops') {
    return [
      { id: 'rng-windup', start: 4, end: 10, label: 'Wind-up', tone: 'amber' },
      { id: 'rng-apex', start: 18, end: 24, label: 'Apex hold', tone: 'blue' },
    ];
  }
  return [
    { id: 'rng-ll-stride', start: 5, end: 11, label: 'Stride lift', tone: 'amber' },
    { id: 'rng-ll-peak', start: 19, end: 25, label: 'Lantern peak', tone: 'blue' },
  ];
}

function getInitialDirectionSegments(game: GameId): DirectionSegment[] {
  if (game === 'space-hoops') {
    return [
      { type: 'text', id: 'txt-sh-1', text: 'Slow down ' },
      { type: 'range', id: 'seg-rng-windup', rangeId: 'rng-windup' },
      { type: 'text', id: 'txt-sh-2', text: ' slightly and hold the dunk longer at ' },
      { type: 'range', id: 'seg-rng-apex', rangeId: 'rng-apex' },
      { type: 'text', id: 'txt-sh-3', text: ' so the slam hits harder.' },
    ];
  }
  return [
    { type: 'text', id: 'txt-ll-1', text: 'Smooth the stride weight in ' },
    { type: 'range', id: 'seg-rng-ll-stride', rangeId: 'rng-ll-stride' },
    { type: 'text', id: 'txt-ll-2', text: ' and hold the beacon higher across ' },
    { type: 'range', id: 'seg-rng-ll-peak', rangeId: 'rng-ll-peak' },
    { type: 'text', id: 'txt-ll-3', text: ' so the flame reads cleanly.' },
  ];
}

const SPACE_HOOPS_MOVES: MoveItem[] = [
  {
    id: 'sh-idle',
    label: 'Idle Stance',
    character: 'Point Guard',
    scene: 'Cargo Bay Court',
    cue: 'Knees bent · eyes on rim',
    frames: '24f loop',
    pose: 'idle',
    phaseSummary: 'HOLD · Balanced stance ready to explode left or right',
    coachingTip:
      'Stand ~2m back (full shoes visible) · Soft knees, light bounce in place · Keep hands ready in front · Hold 3s steady',
  },
  {
    id: 'sh-dribble',
    label: 'Crossover Dribble',
    character: 'Point Guard',
    scene: 'Cargo Bay Court',
    cue: 'Low waist bounce · shoulder fake',
    frames: '28f cycle',
    pose: 'dribble',
    phaseSummary: 'FAST · Sharp hip drop on frame 12 sells the defender',
    coachingTip:
      'Hold a light ball or mime the dribble · Stand ~2.2m back · Drop shoulders sharply left-to-right · Keep hips low through the switch',
  },
  {
    id: 'sh-jumpshot',
    label: 'Jump Shot',
    character: 'Point Guard',
    scene: 'Overtime',
    cue: 'Dip · rise · clean wrist snap',
    frames: '32f clip',
    pose: 'jumpshot',
    phaseSummary: 'FAST · Release peak hits on frame 18 with crisp follow-through',
    coachingTip:
      'Stand ~2.5m back (arms raised in frame) · Dip, rise straight up, flick wrist at apex · Film front + 45° side · Hold release 1s',
  },
  {
    id: 'sh-dunk',
    label: 'Power Dunk',
    character: 'Rival Mech',
    scene: 'Cargo Bay Court',
    cue: 'Two-step launch · apex hang · slam',
    frames: '36f clip',
    pose: 'dunk',
    phaseSummary: 'FAST · Launch — peak upward drive right before rim apex',
    coachingTip:
      'Hold a light ball or pillow · Stand ~2.5m back (hands raised visible) · Film front + side · Pause 1s on landing',
  },
  {
    id: 'sh-block',
    label: 'Block',
    character: 'Rival Mech',
    scene: 'Overtime',
    cue: 'Vertical leap · arms high',
    frames: '26f clip',
    pose: 'block',
    phaseSummary: 'MOVE · Vertical contest peak without fouling forward',
    coachingTip:
      'Stand ~2.5m back · Straight vertical jump, both hands up high · Avoid drifting toward lens · Land squarely inside frame',
  },
];

const LAST_LANTERN_MOVES: MoveItem[] = [
  {
    id: 'll-walk',
    label: 'Walk Cycle',
    character: 'Lantern Keeper',
    scene: 'Emberfall Road',
    cue: 'Steady stride · lantern sway',
    frames: '36f loop',
    pose: 'walk',
    phaseSummary: 'FAST · Stride crossover with warm lantern counter-swing',
    coachingTip:
      'Hold a mug or flashlight at hip height · Stand ~2.2m back (side view) · Take 3 steady steps or walk in place · Keep tempo even',
  },
  {
    id: 'll-lantern',
    label: 'Lantern Raise',
    character: 'Lantern Keeper',
    scene: 'Keep Beacon',
    cue: 'High beacon lift · flare hold',
    frames: '30f clip',
    pose: 'lantern',
    phaseSummary: 'HOLD · High flame lift lights nearby road tiles cleanly',
    coachingTip:
      'Hold a light prop at chest level · Lift smoothly above head with slight lean · Stand ~2.2m back · Hold the peak 1s',
  },
  {
    id: 'll-bow',
    label: 'Bow Draw',
    character: 'Watchtower Archer',
    scene: 'Emberfall Road',
    cue: 'Pull back · breath hold · loose',
    frames: '28f clip',
    pose: 'bow',
    phaseSummary: 'HOLD · Tension draw holds 4 frames before snap release',
    coachingTip:
      'Turn 45° sideways to camera · Pull string smoothly, pause 0.5s at full draw · Crisp release · Keep both elbows visible',
  },
  {
    id: 'll-lunge',
    label: 'Snuffer Lunge',
    character: 'Strawjack',
    scene: 'Marigold Vale',
    cue: 'Low crouch · snap leap forward',
    frames: '26f clip',
    pose: 'lunge',
    phaseSummary: 'FAST · Telegraph crouch gives players 0.4s to react',
    coachingTip:
      'Start in low crouch ~2.5m back · Hold telegraph 0.5s then snap forward · Stay inside frame width · Pause 1s on recovery',
  },
];

const SPACE_HOOPS_AUTOCUTS: AutoCutItem[] = [
  {
    id: 'cut-sh-1',
    timecode: '00:12',
    label: 'Jump Shot',
    status: 'kept',
    badge: 'Kept',
    targetFrame: 18,
    moveId: 'sh-jumpshot',
  },
  {
    id: 'cut-sh-2',
    timecode: '00:28',
    label: '"redo that"',
    status: 'dropped',
    badge: 'Dropped',
    targetFrame: 8,
  },
  {
    id: 'cut-sh-3',
    timecode: '00:41',
    label: 'Power Dunk ("more anime!")',
    status: 'stylized',
    badge: 'Kept',
    targetFrame: 14,
    moveId: 'sh-dunk',
  },
];

const LAST_LANTERN_AUTOCUTS: AutoCutItem[] = [
  {
    id: 'cut-ll-1',
    timecode: '00:09',
    label: 'Walk Cycle',
    status: 'kept',
    badge: 'Kept',
    targetFrame: 14,
    moveId: 'll-walk',
  },
  {
    id: 'cut-ll-2',
    timecode: '00:24',
    label: '"redo that"',
    status: 'dropped',
    badge: 'Dropped',
    targetFrame: 6,
  },
  {
    id: 'cut-ll-3',
    timecode: '00:38',
    label: 'Lantern Raise ("more dramatic!")',
    status: 'stylized',
    badge: 'Kept',
    targetFrame: 22,
    moveId: 'll-lantern',
  },
];

interface JointPt {
  x: number;
  y: number;
}

interface SkeletonPose {
  head: JointPt;
  neck: JointPt;
  lShoulder: JointPt;
  rShoulder: JointPt;
  lElbow: JointPt;
  rElbow: JointPt;
  lWrist: JointPt;
  rWrist: JointPt;
  pelvis: JointPt;
  lHip: JointPt;
  rHip: JointPt;
  lKnee: JointPt;
  rKnee: JointPt;
  lAnkle: JointPt;
  rAnkle: JointPt;
  groundY: number;
}

function computeSkeletonPose(
  pose: PoseKind,
  frame: number,
  totalFrames: number,
  mirror: boolean,
  style: MotionStyle,
  inPlace: boolean,
  firmFeet: boolean
): SkeletonPose {
  const safeTotal = Math.max(2, totalFrames);
  const t = ((frame - 1) / (safeTotal - 1)) * Math.PI * 2;
  const amp = style === 'Anime' ? 1.32 : style === 'Snappy' ? 1.14 : 1.0;
  const sinT = Math.sin(t);
  const cosT = Math.cos(t);
  const peak = Math.max(0, Math.sin(((frame - 1) / (safeTotal - 1)) * Math.PI));

  const cx = 200 + (inPlace ? 0 : sinT * 18 * amp);
  const groundY = 264;

  let lift = 0;
  let leanX = 0;
  let lArmLift = 0;
  let rArmLift = 0;
  let stride = 0;

  switch (pose) {
    case 'dunk':
      lift = Math.pow(peak, 1.15) * 58 * amp;
      leanX = peak * 14 * amp;
      rArmLift = 64 * peak * amp + 18;
      lArmLift = 20 * peak;
      stride = sinT * 18;
      break;
    case 'jumpshot':
      lift = Math.pow(peak, 1.2) * 44 * amp;
      rArmLift = 58 * peak * amp + 24;
      lArmLift = 42 * peak * amp + 16;
      stride = 8;
      break;
    case 'block':
      lift = Math.pow(peak, 1.1) * 52 * amp;
      rArmLift = 66 * peak * amp + 26;
      lArmLift = 64 * peak * amp + 24;
      break;
    case 'dribble':
      lift = Math.abs(sinT) * 6;
      leanX = sinT * 16 * amp;
      rArmLift = -14 + sinT * 18;
      lArmLift = -6 - sinT * 14;
      stride = 18 + Math.abs(sinT) * 8;
      break;
    case 'walk':
      lift = Math.abs(cosT) * 5;
      stride = sinT * 24 * amp;
      lArmLift = -sinT * 14;
      rArmLift = sinT * 14;
      break;
    case 'lantern':
      lift = peak * 8;
      rArmLift = 54 * peak * amp + 24;
      lArmLift = -6;
      stride = 10;
      break;
    case 'bow':
      leanX = -8 * peak;
      lArmLift = 30;
      rArmLift = 28;
      stride = 18;
      break;
    case 'lunge':
      lift = peak * 18 * amp;
      leanX = peak * 26 * amp;
      rArmLift = 24 * peak;
      lArmLift = -12;
      stride = 26 * peak + 10;
      break;
    default:
      lift = sinT * 4;
      rArmLift = 6 + sinT * 4;
      lArmLift = 6 - sinT * 4;
      stride = 14;
      break;
  }

  const footLift = firmFeet && lift < 16 ? 0 : lift;
  const pelvisY = 172 - footLift;
  const neckY = pelvisY - 56;
  const headY = neckY - 22;

  const base: SkeletonPose = {
    head: { x: cx + leanX * 1.15, y: headY },
    neck: { x: cx + leanX * 0.85, y: neckY },
    lShoulder: { x: cx - 22 + leanX * 0.8, y: neckY + 6 },
    rShoulder: { x: cx + 22 + leanX * 0.8, y: neckY + 6 },
    lElbow: {
      x: cx - 38 + leanX * 0.6,
      y: neckY + 34 - lArmLift * 0.55,
    },
    rElbow: {
      x: cx + 38 + leanX * 0.9,
      y: neckY + 32 - rArmLift * 0.55,
    },
    lWrist: {
      x: cx - 44 + leanX * 0.5 - (pose === 'bow' ? 16 : 0),
      y: neckY + 56 - lArmLift,
    },
    rWrist: {
      x: cx + 44 + leanX * 1.1 - (pose === 'bow' ? 24 * peak : 0),
      y: neckY + 52 - rArmLift,
    },
    pelvis: { x: cx + leanX * 0.25, y: pelvisY },
    lHip: { x: cx - 14 + leanX * 0.2, y: pelvisY + 4 },
    rHip: { x: cx + 14 + leanX * 0.2, y: pelvisY + 4 },
    lKnee: {
      x: cx - 18 - stride * 0.65,
      y: Math.min(groundY - 28, pelvisY + 46 + (footLift > 20 ? -12 : 0)),
    },
    rKnee: {
      x: cx + 18 + stride * 0.65,
      y: Math.min(groundY - 28, pelvisY + 46 - (footLift > 20 ? 16 : 0)),
    },
    lAnkle: {
      x: cx - 18 - stride,
      y: firmFeet && footLift === 0 ? groundY : Math.min(groundY, groundY - footLift * 0.85),
    },
    rAnkle: {
      x: cx + 18 + stride,
      y: firmFeet && footLift === 0 ? groundY : Math.min(groundY, groundY - footLift * 0.95),
    },
    groundY,
  };

  if (!mirror) return base;
  const flip = (pt: JointPt): JointPt => ({ x: 400 - pt.x, y: pt.y });
  return {
    head: flip(base.head),
    neck: flip(base.neck),
    lShoulder: flip(base.rShoulder),
    rShoulder: flip(base.lShoulder),
    lElbow: flip(base.rElbow),
    rElbow: flip(base.lElbow),
    lWrist: flip(base.rWrist),
    rWrist: flip(base.lWrist),
    pelvis: flip(base.pelvis),
    lHip: flip(base.rHip),
    rHip: flip(base.lHip),
    lKnee: flip(base.rKnee),
    rKnee: flip(base.lKnee),
    lAnkle: flip(base.rAnkle),
    rAnkle: flip(base.lAnkle),
    groundY,
  };
}

/**
 * Crisp looping SVG silhouette/stick-figure pose preview for each move
 * so the streamer sees the exact motion to perform on webcam.
 */
const PoseLoopIcon: React.FC<{ pose: PoseKind; active: boolean }> = ({ pose, active }) => {
  const strokeCls = active ? 'text-[#111827] dark:text-white' : 'text-[#4b5563] dark:text-slate-300';
  return (
    <div
      className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 overflow-hidden ${
        active
          ? 'bg-white border-[#111827]/30 dark:bg-slate-800 dark:border-slate-500'
          : 'bg-[#f8f9fb] border-[#e5e7eb] dark:bg-slate-950/60 dark:border-slate-700'
      }`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className={`w-6 h-6 ${strokeCls}`} fill="none">
        <line
          x1="7"
          y1="32"
          x2="29"
          y2="32"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {pose === 'idle' && (
          <g className="mocap-pose-idle">
            <circle cx="18" cy="8.5" r="2.7" fill="currentColor" />
            <path
              d="M18 11.5 V21 M18 14 L12.5 18 M18 14 L23.5 18 M18 21 L13.5 30 M18 21 L22.5 30"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {pose === 'dribble' && (
          <g className="mocap-pose-dribble">
            <circle cx="17" cy="9.5" r="2.6" fill="currentColor" />
            <path
              d="M17 12.2 L16.2 21.5 M16.8 14.8 L11.5 17.5 M16.8 14.8 L23.2 19 M16.2 21.5 L12.2 30 M16.2 21.5 L21.4 30"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="25.5" cy="25" r="2.4" fill="#d97706" className="mocap-ball-bounce" />
          </g>
        )}

        {pose === 'jumpshot' && (
          <g className="mocap-pose-jump">
            <circle cx="17.5" cy="9" r="2.6" fill="currentColor" />
            <path
              d="M17.5 11.8 V21.2 M17.5 14 L23 8.5 M17.5 14.5 L12.8 12.2 M17.5 21.2 L14.5 29 M17.5 21.2 L20.8 29"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="25.5" cy="6.8" r="2.2" fill="#d97706" />
          </g>
        )}

        {pose === 'dunk' && (
          <g className="mocap-pose-dunk">
            <circle cx="16" cy="9.5" r="2.6" fill="currentColor" />
            <path
              d="M16 12.2 L18.5 20.5 M16.8 14 L25 7.5 M16.8 14.8 L10.5 16.5 M18.5 20.5 L12.5 27.5 M18.5 20.5 L23.5 26.8"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="27.2" cy="6.8" r="2.3" fill="#d97706" />
          </g>
        )}

        {pose === 'block' && (
          <g className="mocap-pose-jump">
            <circle cx="18" cy="10" r="2.6" fill="currentColor" />
            <path
              d="M18 12.8 V21.8 M18 14.5 L13.5 6.8 M18 14.5 L22.5 6.8 M18 21.8 L14.5 29.5 M18 21.8 L21.5 29.5"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {pose === 'walk' && (
          <g className="mocap-pose-walk">
            <circle cx="18" cy="8.5" r="2.6" fill="currentColor" />
            <path
              d="M18 11.4 V21.2 M18 14 L12.5 18.5 M18 14 L23.5 17.5 M18 21.2 L13 30.2 M18 21.2 L23.5 29.8"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="25" cy="18.2" r="2.1" fill="#d97706" />
          </g>
        )}

        {pose === 'lantern' && (
          <g className="mocap-pose-jump">
            <circle cx="16.5" cy="10" r="2.6" fill="currentColor" />
            <path
              d="M16.5 12.8 V22 M16.5 14.8 L24 8.5 M16.5 15 L12 19 M16.5 22 L13.5 30 M16.5 22 L20 30"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="25.8" cy="7.8" r="2.5" fill="#f59e0b" />
          </g>
        )}

        {pose === 'bow' && (
          <g className="mocap-pose-idle">
            <circle cx="16" cy="9.5" r="2.6" fill="currentColor" />
            <path
              d="M16 12.3 V21.5 M16 14.5 L24 14.5 M16 14.5 L11.5 14.5 M16 21.5 L12.5 30 M16 21.5 L20.5 30"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M24 9.5 Q27.5 14.5 24 19.5" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {pose === 'lunge' && (
          <g className="mocap-pose-dunk">
            <circle cx="20.5" cy="12" r="2.6" fill="currentColor" />
            <path
              d="M19.5 14.5 L14.5 22 M18.5 16 L26.5 14.5 M18 16.5 L13.5 15.5 M14.5 22 L9.5 29.5 M14.5 22 L22 29.5"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
    </div>
  );
};

export const AnimationMocapTab: React.FC<AnimationMocapTabProps> = ({
  activeGame,
  darkMode,
  onAddToReviewQueue,
}) => {
  const ui = useText();
  const moves = activeGame === 'space-hoops' ? SPACE_HOOPS_MOVES : LAST_LANTERN_MOVES;
  const initialCuts =
    activeGame === 'space-hoops' ? SPACE_HOOPS_AUTOCUTS : LAST_LANTERN_AUTOCUTS;

  // 4-View Pipeline (default = 'game' so live Three.js mech.glb renders right away & sets data-3d-ready)
  const [viewStage, setViewStage] = useState<MocapViewStage>('game');
  const [compareMode, setCompareMode] = useState<CompareMode>('new');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('Game');
  const [speed, setSpeed] = useState<SpeedPreset>('0.5x');
  const [overlay, setOverlay] = useState<OverlayMode>('Normal');
  const [selectedChar, setSelectedChar] = useState<SpaceHoopsChar>('mech');
  const [stageReady, setStageReady] = useState<boolean>(activeGame === 'last-lantern');

  // Compact 1-row Mocap Cleanup states
  const [autoTrimActive, setAutoTrimActive] = useState<boolean>(true);
  const [inPlace, setInPlace] = useState<boolean>(true);
  const [mirrorLR, setMirrorLR] = useState<boolean>(false);
  const [firmFeet, setFirmFeet] = useState<boolean>(true);
  const [motionStyle, setMotionStyle] = useState<MotionStyle>('Snappy');
  const [showHandCheckTip, setShowHandCheckTip] = useState<boolean>(false);

  const [currentFrame, setCurrentFrame] = useState<number>(14);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedMoveId, setSelectedMoveId] = useState<string>(
    activeGame === 'space-hoops' ? 'sh-dunk' : 'll-walk'
  );
  const [rightRailOpen, setRightRailOpen] = useState<boolean>(true);
  const [rightRailWidth, setRightRailWidth] = useState<number>(350);
  const [timelineHeight, setTimelineHeight] = useState<number>(256);
  const [moveSearch, setMoveSearch] = useState<string>('');
  const [moveFilterMode, setMoveFilterMode] = useState<'character' | 'scene'>('character');
  const [moveGroupFilter, setMoveGroupFilter] = useState<string>('all');
  const [preflightOpen, setPreflightOpen] = useState<boolean>(true);
  const [captureSource, setCaptureSource] = useState<'body' | 'face-gnm' | 'video-rig'>('body');
  const [recordState, setRecordState] = useState<'idle' | 'countdown' | 'recording'>('idle');
  const [countdownVal, setCountdownVal] = useState<number>(3);
  const [recordSec, setRecordSec] = useState<number>(0);
  const [takeSavedNotice, setTakeSavedNotice] = useState<string | null>(null);

  const totalFrames = autoTrimActive ? TRIMMED_FRAMES : FULL_FRAMES;
  const trimOffset = autoTrimActive ? 0 : DESK_WALK_FRAMES;
  const handCheckFrame = HAND_CHECK_FRAME + trimOffset;

  const [autoCuts, setAutoCuts] = useState<AutoCutItem[]>(initialCuts);
  const [markedRanges, setMarkedRanges] = useState<FrameRangeMark[]>(() =>
    getInitialRanges(activeGame)
  );
  const [directionSegments, setDirectionSegments] = useState<DirectionSegment[]>(() =>
    getInitialDirectionSegments(activeGame)
  );
  const [activeRangeId, setActiveRangeId] = useState<string | null>(null);
  const [emptyDraft, setEmptyDraft] = useState<string>('');
  const [queuedNotice, setQueuedNotice] = useState<boolean>(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const rangeCounterRef = useRef<number>(1);
  const [dragState, setDragState] = useState<{
    mode: 'range' | 'scrub';
    anchorFrame: number;
    currentFrame: number;
  } | null>(null);

  useEffect(() => {
    setViewStage('game');
    setCompareMode('new');
    setOverlay('Normal');
    setAutoTrimActive(true);
    setCurrentFrame(14);
    setIsPlaying(false);
    setRecordState('idle');
    setTakeSavedNotice(null);
    setSelectedMoveId(activeGame === 'space-hoops' ? 'sh-dunk' : 'll-walk');
    setMoveSearch('');
    setMoveGroupFilter('all');
    setAutoCuts(activeGame === 'space-hoops' ? SPACE_HOOPS_AUTOCUTS : LAST_LANTERN_AUTOCUTS);
    setMarkedRanges(getInitialRanges(activeGame));
    setDirectionSegments(getInitialDirectionSegments(activeGame));
    setActiveRangeId(null);
    setEmptyDraft('');
    setStageReady(activeGame === 'last-lantern');
    setQueuedNotice(false);
    setShowHandCheckTip(false);
  }, [activeGame]);

  // Spacebar shortcut for Play / Pause (when not typing in an input/textarea)
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        target.isContentEditable
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (workspaceCovered()) return;
      if ((e.code === 'Space' || e.key === ' ') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (isEditable(e.target)) return;
        e.preventDefault();
        setIsPlaying((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Ensure non-GLB views report ready immediately
  useEffect(() => {
    if (viewStage === 'video' || viewStage === 'stickman' || activeGame === 'last-lantern') {
      setStageReady(true);
    }
  }, [viewStage, activeGame]);

  useEffect(() => {
    if (!isPlaying) return;
    const speedFactor =
      speed === '1x' ? 1 : speed === '0.5x' ? 0.5 : speed === '0.25x' ? 0.25 : 0.125;
    const intervalMs = Math.round(1000 / (30 * speedFactor));
    const id = window.setInterval(() => {
      setCurrentFrame((f) => (f >= totalFrames ? 1 : f + 1));
    }, Math.max(intervalMs, 33));
    return () => window.clearInterval(id);
  }, [isPlaying, speed, totalFrames]);

  useEffect(() => {
    if (recordState === 'countdown') {
      if (countdownVal <= 1) {
        const t = window.setTimeout(() => {
          setRecordState('recording');
          setRecordSec(0);
        }, 700);
        return () => window.clearTimeout(t);
      }
      const t = window.setTimeout(() => setCountdownVal((v) => v - 1), 700);
      return () => window.clearTimeout(t);
    }
    if (recordState === 'recording') {
      const id = window.setInterval(() => {
        setRecordSec((s) => +(s + 0.1).toFixed(1));
      }, 100);
      return () => window.clearInterval(id);
    }
  }, [recordState, countdownVal]);

  const activeMove = useMemo(
    () => moves.find((m) => m.id === selectedMoveId) ?? moves[0],
    [moves, selectedMoveId]
  );

  const handleToggleRecord = () => {
    if (recordState === 'idle') {
      setTakeSavedNotice(null);
      setCountdownVal(3);
      setRecordState('countdown');
    } else {
      const durationSec = Math.max(1.2, recordSec > 0 ? recordSec : 2.2).toFixed(1);
      const nextSeconds = Math.min(59, 44 + autoCuts.length * 4);
      const newCut: AutoCutItem = {
        id: `cut-take-${Date.now()}`,
        timecode: `00:${String(nextSeconds).padStart(2, '0')}`,
        label: `New take · ${activeMove.label} (${durationSec}s)`,
        status: 'kept',
        badge: 'Kept',
        targetFrame: Math.max(1, currentFrame - trimOffset),
        moveId: activeMove.id,
      };
      setAutoCuts((prev) => [newCut, ...prev]);
      setRecordState('idle');
      setRecordSec(0);
      setTakeSavedNotice(`Saved "${newCut.label}" to auto-cut`);
      window.setTimeout(() => setTakeSavedNotice(null), 2600);
    }
  };

  const handleToggleAutoTrim = () => {
    if (autoTrimActive) {
      // Unclip: 36 -> 54 frames (prepend 18f / 3.2s desk walk)
      setAutoTrimActive(false);
      setCurrentFrame((f) => Math.min(FULL_FRAMES, f + DESK_WALK_FRAMES));
      setMarkedRanges((prev) =>
        prev.map((r) => ({
          ...r,
          start: Math.min(FULL_FRAMES, r.start + DESK_WALK_FRAMES),
          end: Math.min(FULL_FRAMES, r.end + DESK_WALK_FRAMES),
        }))
      );
    } else {
      // Re-trim: 54 -> 36 frames
      setAutoTrimActive(true);
      setCurrentFrame((f) => Math.max(1, Math.min(TRIMMED_FRAMES, f - DESK_WALK_FRAMES)));
      setMarkedRanges((prev) =>
        prev.map((r) => {
          const nextStart = Math.max(1, Math.min(TRIMMED_FRAMES, r.start - DESK_WALK_FRAMES));
          const nextEnd = Math.max(nextStart, Math.min(TRIMMED_FRAMES, r.end - DESK_WALK_FRAMES));
          return { ...r, start: nextStart, end: nextEnd };
        })
      );
    }
  };

  const selectedModel = useMemo(() => {
    if (selectedChar === 'guard') {
      return {
        label: 'Point Guard · 1.86m',
        glbPath: '/assets/space-hoops/guard.glb',
        rawGlbPath: '/assets/space-hoops/guard-raw.glb',
      };
    }
    return {
      label: 'Rival Mech · 2.15m',
      glbPath: '/assets/space-hoops/mech.glb',
      rawGlbPath: '/assets/space-hoops/mech-raw.glb',
    };
  }, [selectedChar]);

  const activePhase = useMemo(() => {
    if (!autoTrimActive && currentFrame <= DESK_WALK_FRAMES) {
      return { tag: 'TRIMMED · Desk walk', tone: 'neutral' as const };
    }
    const moveFrame = Math.max(1, currentFrame - trimOffset);
    if (moveFrame <= 10) {
      return { tag: 'HOLD · Anticipation', tone: 'amber' as const };
    }
    if (moveFrame <= 22) {
      return { tag: 'FAST · Launch', tone: 'blue' as const };
    }
    return { tag: 'MOVE · Follow-through', tone: 'emerald' as const };
  }, [autoTrimActive, currentFrame, trimOffset]);

  const skeleton = useMemo(
    () =>
      computeSkeletonPose(
        activeMove.pose,
        currentFrame,
        totalFrames,
        mirrorLR,
        motionStyle,
        inPlace,
        firmFeet
      ),
    [activeMove.pose, currentFrame, totalFrames, mirrorLR, motionStyle, inPlace, firmFeet]
  );

  const rangeById = useMemo(() => {
    const map = new Map<string, FrameRangeMark>();
    markedRanges.forEach((r) => map.set(r.id, r));
    return map;
  }, [markedRanges]);

  const frameToPct = (frame: number) => ((frame - 1) / Math.max(1, totalFrames - 1)) * 100;

  const clientXToFrame = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return currentFrame;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return currentFrame;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.max(1, Math.min(totalFrames, Math.round(ratio * (totalFrames - 1)) + 1));
  };

  const inferRangeLabel = (start: number, end: number, existing: FrameRangeMark[]): string => {
    const mid = (start + end) / 2 - trimOffset;
    const taken = new Set(existing.map((r) => r.label));
    const candidates =
      mid <= 0
        ? ['Desk walk', 'Lead-in']
        : mid <= 10
          ? ['Wind-up', 'Anticipation']
          : mid <= 17
            ? ['Launch', 'Takeoff']
            : mid <= 25
              ? ['Apex hold', 'Peak']
              : ['Follow-through', 'Landing'];
    for (const c of candidates) {
      if (!taken.has(c)) return c;
    }
    return `Span ${existing.length + 1}`;
  };

  const addRange = (
    rawStart: number,
    rawEnd: number,
    customLabel?: string,
    preferredTone?: RangeTone
  ) => {
    const start = Math.max(1, Math.min(totalFrames, Math.min(rawStart, rawEnd)));
    const end = Math.max(1, Math.min(totalFrames, Math.max(rawStart, rawEnd)));
    const existingExact = markedRanges.find((r) => r.start === start && r.end === end);
    if (existingExact) {
      setActiveRangeId(existingExact.id);
      setCurrentFrame(existingExact.start);
      return;
    }

    const usedTones = new Set(markedRanges.map((r) => r.tone));
    const tone: RangeTone =
      preferredTone && !usedTones.has(preferredTone)
        ? preferredTone
        : RANGE_TONE_ORDER.find((t) => !usedTones.has(t)) ??
          RANGE_TONE_ORDER[markedRanges.length % RANGE_TONE_ORDER.length];

    const id = `rng-custom-${Date.now()}-${rangeCounterRef.current++}`;
    const label = customLabel ?? inferRangeLabel(start, end, markedRanges);
    const nextRange: FrameRangeMark = { id, start, end, label, tone };

    setMarkedRanges((prev) => [...prev, nextRange].sort((a, b) => a.start - b.start));
    setDirectionSegments((prev) => {
      const chipSeg: DirectionSegment = { type: 'range', id: `seg-${id}`, rangeId: id };
      if (prev.length === 0) {
        return [
          { type: 'text', id: `txt-${id}-a`, text: 'Refine ' },
          chipSeg,
          { type: 'text', id: `txt-${id}-b`, text: ' timing.' },
        ];
      }
      const next = [...prev];
      const last = next[next.length - 1];
      if (last.type === 'text') {
        const trimmedEnd = last.text.trimEnd();
        const needsLeadSpace = trimmedEnd.length > 0 && !last.text.endsWith(' ');
        if (needsLeadSpace) {
          next[next.length - 1] = { ...last, text: `${last.text} ` };
        }
      } else {
        next.push({ type: 'text', id: `txt-${id}-sep`, text: ' and ' });
      }
      next.push(chipSeg);
      next.push({ type: 'text', id: `txt-${id}-tail`, text: ' ' });
      return next;
    });
    setActiveRangeId(id);
    setCurrentFrame(start);
  };

  const removeRange = (rangeId: string) => {
    setMarkedRanges((prev) => prev.filter((r) => r.id !== rangeId));
    setDirectionSegments((prev) => {
      const filtered = prev.filter((seg) => !(seg.type === 'range' && seg.rangeId === rangeId));
      const merged: DirectionSegment[] = [];
      for (const seg of filtered) {
        const prevSeg = merged[merged.length - 1];
        if (seg.type === 'text' && prevSeg?.type === 'text') {
          merged[merged.length - 1] = {
            ...prevSeg,
            text: `${prevSeg.text}${seg.text}`.replace(/\s{2,}/g, ' '),
          };
        } else {
          merged.push(seg);
        }
      }
      return merged;
    });
    setActiveRangeId((prev) => (prev === rangeId ? null : prev));
  };

  const handleMarkRangeAtPlayhead = () => {
    let start = Math.max(1, Math.min(totalFrames - 4, currentFrame - 2));
    let end = start + 4;
    if (markedRanges.some((r) => r.start === start && r.end === end)) {
      start = Math.min(totalFrames - 4, start + 2);
      end = start + 4;
    }
    addRange(start, end);
  };

  const handleTogglePhaseBand = (band: (typeof PHASE_BANDS)[number]) => {
    const bStart = band.rangeStart + trimOffset;
    const bEnd = band.rangeEnd + trimOffset;
    const existing = markedRanges.find((r) => r.start === bStart && r.end === bEnd);
    if (existing) {
      removeRange(existing.id);
    } else {
      addRange(bStart, bEnd, band.rangeLabel, band.tone);
    }
  };

  const handlePreviewRange = (range: FrameRangeMark) => {
    setIsPlaying(false);
    setCurrentFrame(range.start);
    setActiveRangeId(range.id);
  };

  const handleDirectionTextEdit = (segId: string, value: string) => {
    setDirectionSegments((prev) =>
      prev.map((seg) => (seg.id === segId && seg.type === 'text' ? { ...seg, text: value } : seg))
    );
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const frame = clientXToFrame(e.clientX);
    setIsPlaying(false);
    setCurrentFrame(frame);
    setDragState({ mode: 'range', anchorFrame: frame, currentFrame: frame });
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const frame = clientXToFrame(e.clientX);
    setCurrentFrame(frame);
    setDragState((prev) => (prev ? { ...prev, currentFrame: frame } : null));
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (dragState.mode === 'range') {
      const start = Math.min(dragState.anchorFrame, dragState.currentFrame);
      const end = Math.max(dragState.anchorFrame, dragState.currentFrame);
      if (end - start >= 1) {
        addRange(start, end);
      }
    }
    setDragState(null);
  };

  const serializedDirection = useMemo(() => {
    return directionSegments
      .map((seg) => {
        if (seg.type === 'text') return seg.text;
        const r = rangeById.get(seg.rangeId);
        return r ? `[${formatRangeSpan(r)} · ${r.label}]` : '';
      })
      .join('')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }, [directionSegments, rangeById]);

  const moveFrameForSprite = Math.max(1, currentFrame - trimOffset);
  const walkColIndex = Math.min(
    SPRITE_COLS - 1,
    Math.floor(((moveFrameForSprite - 1) / TRIMMED_FRAMES) * SPRITE_COLS)
  );
  const displayWalkColIndex = mirrorLR ? SPRITE_COLS - 1 - walkColIndex : walkColIndex;
  const todayColIndex = (walkColIndex + SPRITE_COLS - 1) % SPRITE_COLS;
  const displayTodayColIndex = mirrorLR ? SPRITE_COLS - 1 - todayColIndex : todayColIndex;
  const handCheckPct = frameToPct(handCheckFrame);
  const playheadPct = frameToPct(currentFrame);
  const deskWalkWidthPct = frameToPct(DESK_WALK_FRAMES);

  const dragPreview =
    dragState && dragState.mode === 'range' && dragState.anchorFrame !== dragState.currentFrame
      ? {
          start: Math.min(dragState.anchorFrame, dragState.currentFrame),
          end: Math.max(dragState.anchorFrame, dragState.currentFrame),
        }
      : null;

  const handleQueuePrompt = () => {
    const clean = serializedDirection;
    if (!clean) return;
    const rangeSummary =
      markedRanges.length > 0
        ? markedRanges.map((r) => formatRangeSpan(r)).join(', ')
        : `Frame ${currentFrame}/${totalFrames}`;
    const trimSummary = autoTrimActive
      ? 'Auto-trimmed 36f'
      : 'Unclipped 54f (incl. 3.2s desk walk)';
    onAddToReviewQueue({
      targetId: `${activeGame}-anim-${activeMove.id}-f${currentFrame}`,
      targetName: `${activeMove.label} · ${rangeSummary}`,
      tab: 'anim-mocap',
      note: `[${activeMove.label} · ${rangeSummary} · ${trimSummary} · ${motionStyle} · ${cameraPreset} cam] ${clean}`,
      attachments:
        activeGame === 'last-lantern'
          ? [{ name: 'walk-cycle.webp', previewUrl: '/assets/last-lantern/walk-cycle.webp' }]
          : [
              {
                name: selectedChar === 'mech' ? 'mech-views.webp' : 'guard-views.webp',
                previewUrl:
                  selectedChar === 'mech'
                    ? '/assets/space-hoops/mech-views.webp'
                    : '/assets/space-hoops/guard-views.webp',
              },
            ],
      action: 'note',
    });
    setQueuedNotice(true);
    setTimeout(() => setQueuedNotice(false), 2200);
  };

  const groundCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]';
  const panelCls = darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]';
  const wellCls = darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-[#6b7280]';

  const segPill = (active: boolean) =>
    `px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
      active
        ? darkMode
          ? 'bg-slate-700 text-white font-medium'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : mutedCls
    }`;

  const renderHandLandmarks = (wrist: JointPt, isRight: boolean, highlightAmber: boolean) => {
    const dir = isRight ? 1 : -1;
    const fingers = [
      { dx: dir * 8, dy: -10 },
      { dx: dir * 13, dy: -6 },
      { dx: dir * 14, dy: -1 },
      { dx: dir * 12, dy: 4 },
      { dx: dir * 7, dy: 7 },
    ];
    return (
      <g>
        {highlightAmber && (
          <circle
            cx={wrist.x}
            cy={wrist.y}
            r="16"
            fill="rgba(245, 158, 11, 0.16)"
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
        )}
        {fingers.map((f, idx) => (
          <g key={idx}>
            <line
              x1={wrist.x}
              y1={wrist.y}
              x2={wrist.x + f.dx}
              y2={wrist.y + f.dy}
              stroke={highlightAmber ? '#fbbf24' : '#ffffff'}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle
              cx={wrist.x + f.dx}
              cy={wrist.y + f.dy}
              r="1.9"
              fill={highlightAmber ? '#f59e0b' : '#fb923c'}
            />
          </g>
        ))}
      </g>
    );
  };

  const moveGroupOptions = useMemo(() => {
    const counts = new Map<string, number>();
    moves.forEach((m) => {
      const key = moveFilterMode === 'character' ? m.character : m.scene;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([label, count]) => ({ label, count }));
  }, [moves, moveFilterMode]);

  const filteredMoves = useMemo(() => {
    const q = moveSearch.trim().toLowerCase();
    return moves.filter((m) => {
      const groupVal = moveFilterMode === 'character' ? m.character : m.scene;
      if (moveGroupFilter !== 'all' && groupVal !== moveGroupFilter) return false;
      if (
        q &&
        !`${m.label} ${m.cue} ${m.character} ${m.scene} ${m.frames}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [moves, moveSearch, moveFilterMode, moveGroupFilter]);

  return (
    <div className={`h-full w-full flex overflow-hidden ${groundCls}`}>
      <style>{`
        @keyframes mocap-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(1.6px); }
        }
        @keyframes mocap-jump {
          0%, 100% { transform: translateY(1.5px); }
          45% { transform: translateY(-3.5px); }
        }
        @keyframes mocap-dunk {
          0%, 100% { transform: translate(0px, 1.5px) rotate(0deg); }
          48% { transform: translate(1.8px, -3.2px) rotate(5deg); }
        }
        @keyframes mocap-walk {
          0%, 100% { transform: translateX(-1px) translateY(0px); }
          50% { transform: translateX(1.2px) translateY(-1.5px); }
        }
        @keyframes mocap-ball {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(4.5px); }
        }
        .mocap-pose-idle { animation: mocap-bob 1.4s ease-in-out infinite; transform-origin: center; }
        .mocap-pose-dribble { animation: mocap-bob 0.68s ease-in-out infinite; transform-origin: center; }
        .mocap-pose-jump { animation: mocap-jump 1.05s cubic-bezier(0.23, 1, 0.32, 1) infinite; transform-origin: center; }
        .mocap-pose-dunk { animation: mocap-dunk 1.15s cubic-bezier(0.23, 1, 0.32, 1) infinite; transform-origin: center; }
        .mocap-pose-walk { animation: mocap-walk 0.9s ease-in-out infinite; transform-origin: center; }
        .mocap-ball-bounce { animation: mocap-ball 0.68s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .mocap-pose-idle, .mocap-pose-dribble, .mocap-pose-jump, .mocap-pose-dunk, .mocap-pose-walk, .mocap-ball-bounce {
            animation: none;
          }
        }
      `}</style>

      {/* LEFT / CENTER: 4-View Synchronized Mocap Stage + Cleanup Strip + Timeline */}
      <main className="flex-1 min-w-0 flex flex-col p-3.5 gap-2.5 overflow-hidden">
        {/* Compact 1-Row Top Control Bar: 4-View Switcher + Character/Compare/Speed */}
        <div
          className={`shrink-0 rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto ${panelCls}`}
        >
          {/* 4-View Synchronized Pipeline Switcher */}
          <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}>
            {(
              [
                { id: 'video', label: ui('1. Video + Skeleton') },
                { id: 'stickman', label: ui('2. 3D Stickman') },
                { id: 'mannequin', label: ui('3. Base Mannequin') },
                { id: 'game', label: ui('4. Game Character') },
              ] as { id: MocapViewStage; label: string }[]
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewStage(v.id)}
                className={segPill(viewStage === v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>

          {/* Right compact 1-row controls: Character, Compare, Speed */}
          <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
            {activeGame === 'space-hoops' && (
              <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}>
                <button
                  type="button"
                  onClick={() => setSelectedChar('mech')}
                  className={segPill(selectedChar === 'mech')}
                >
                  Rival Mech
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedChar('guard')}
                  className={segPill(selectedChar === 'guard')}
                >
                  Point Guard
                </button>
              </div>
            )}

            <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}>
              {(['new', 'today', 'both'] as CompareMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCompareMode(mode)}
                  className={segPill(compareMode === mode)}
                >
                  {mode === 'new' ? ui('New') : mode === 'today' ? ui('Today') : ui('Both')}
                </button>
              ))}
            </div>

            <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}>
              {(['1x', '0.5x', '0.25x', '1/8x'] as SpeedPreset[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  className={`tabular-nums ${segPill(speed === spd)}`}
                >
                  {spd}
                </button>
              ))}
            </div>

            {!rightRailOpen && (
              <button
                type="button"
                onClick={() => setRightRailOpen(true)}
                title={ui('Expand Mocap & Moves rail')}
                aria-label={ui('Expand Mocap & Moves rail')}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{ui('Moves & Mocap')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Main 4-View Synchronized Viewport */}
        <div
          data-3d-ready={stageReady ? 'true' : 'false'}
          className={`flex-1 min-h-0 relative rounded-xl border overflow-hidden ${panelCls}`}
        >
          {/* Floating Viewport Corner Micro-Pills: Camera (top-left) & Overlay (top-right) */}
          <div
            aria-label={ui('Camera angle presets')}
            className={`absolute top-2.5 left-2.5 z-20 flex items-center p-0.5 rounded-lg border backdrop-blur-md shadow-xs ${
              darkMode
                ? 'bg-slate-900/88 border-slate-700/90'
                : 'bg-white/90 border-[#e5e7eb]'
            }`}
          >
            <span
              className={`px-1.5 text-[10px] font-semibold uppercase tracking-wide ${
                darkMode ? 'text-slate-400' : 'text-[#6b7280]'
              }`}
            >
              {ui('Cam')}
            </span>
            {(['Game', 'Side', 'Front', 'Orbit'] as CameraPreset[]).map((cam) => (
              <button
                key={cam}
                type="button"
                onClick={() => setCameraPreset(cam)}
                className={segPill(cameraPreset === cam)}
              >
                {cam}
              </button>
            ))}
          </div>

          <div
            aria-label={ui('Viewport overlay mode')}
            className={`absolute top-2.5 right-2.5 z-20 flex items-center p-0.5 rounded-lg border backdrop-blur-md shadow-xs ${
              darkMode
                ? 'bg-slate-900/88 border-slate-700/90'
                : 'bg-white/90 border-[#e5e7eb]'
            }`}
          >
            {(['Normal', 'Clay', 'Motion Ghost', 'Hit Zones'] as OverlayMode[]).map((ov) => (
              <button
                key={ov}
                type="button"
                onClick={() => setOverlay(ov)}
                className={segPill(overlay === ov)}
              >
                {ov}
              </button>
            ))}
          </div>
          {/* VIEW 1: Video + Skeleton (Simulated Webcam Frame + Orange/White Body & Hand Landmarks) */}
          {viewStage === 'video' && (
            <div className="w-full h-full relative bg-[#141923] flex items-center justify-center p-4 pt-12 pb-11 overflow-hidden">
              <div className="relative w-full max-w-[760px] aspect-video rounded-xl overflow-hidden border border-white/12 bg-gradient-to-b from-[#1e2636] via-[#171d29] to-[#11151f] shadow-sm">
                {/* Subtle studio room backdrop geometry */}
                <svg
                  viewBox="0 0 400 290"
                  className="w-full h-full"
                  aria-label={ui('Simulated webcam capture with body and hand tracking skeleton')}
                >
                  {/* Room back wall & floor seam */}
                  <rect x="0" y="0" width="400" height="232" fill="#1b2333" />
                  <polygon points="0,232 400,232 400,290 0,290" fill="#131823" />
                  <line x1="0" y1="232" x2="400" y2="232" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
                  {/* Subtle tape marks on floor showing ~2.5m standing zone */}
                  <path
                    d="M 135 264 L 265 264 M 155 256 L 135 264 M 245 256 L 265 264"
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                    fill="none"
                  />

                  {/* Soft human silhouette behind skeleton */}
                  <g opacity="0.22" stroke="#94a3b8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx={skeleton.head.x} cy={skeleton.head.y} r="14" fill="#94a3b8" />
                    <line x1={skeleton.neck.x} y1={skeleton.neck.y} x2={skeleton.pelvis.x} y2={skeleton.pelvis.y} strokeWidth="26" />
                    <line x1={skeleton.lShoulder.x} y1={skeleton.lShoulder.y} x2={skeleton.lElbow.x} y2={skeleton.lElbow.y} strokeWidth="10" />
                    <line x1={skeleton.lElbow.x} y1={skeleton.lElbow.y} x2={skeleton.lWrist.x} y2={skeleton.lWrist.y} strokeWidth="9" />
                    <line x1={skeleton.rShoulder.x} y1={skeleton.rShoulder.y} x2={skeleton.rElbow.x} y2={skeleton.rElbow.y} strokeWidth="10" />
                    <line x1={skeleton.rElbow.x} y1={skeleton.rElbow.y} x2={skeleton.rWrist.x} y2={skeleton.rWrist.y} strokeWidth="9" />
                    <line x1={skeleton.lHip.x} y1={skeleton.lHip.y} x2={skeleton.lKnee.x} y2={skeleton.lKnee.y} strokeWidth="12" />
                    <line x1={skeleton.lKnee.x} y1={skeleton.lKnee.y} x2={skeleton.lAnkle.x} y2={skeleton.lAnkle.y} strokeWidth="10" />
                    <line x1={skeleton.rHip.x} y1={skeleton.rHip.y} x2={skeleton.rKnee.x} y2={skeleton.rKnee.y} strokeWidth="12" />
                    <line x1={skeleton.rKnee.x} y1={skeleton.rKnee.y} x2={skeleton.rAnkle.x} y2={skeleton.rAnkle.y} strokeWidth="10" />
                  </g>

                  {/* Crisp White Body Bones */}
                  <g stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <line x1={skeleton.head.x} y1={skeleton.head.y} x2={skeleton.neck.x} y2={skeleton.neck.y} />
                    <line x1={skeleton.neck.x} y1={skeleton.neck.y} x2={skeleton.pelvis.x} y2={skeleton.pelvis.y} />
                    <line x1={skeleton.lShoulder.x} y1={skeleton.lShoulder.y} x2={skeleton.rShoulder.x} y2={skeleton.rShoulder.y} />
                    <line x1={skeleton.lShoulder.x} y1={skeleton.lShoulder.y} x2={skeleton.lElbow.x} y2={skeleton.lElbow.y} />
                    <line x1={skeleton.lElbow.x} y1={skeleton.lElbow.y} x2={skeleton.lWrist.x} y2={skeleton.lWrist.y} />
                    <line x1={skeleton.rShoulder.x} y1={skeleton.rShoulder.y} x2={skeleton.rElbow.x} y2={skeleton.rElbow.y} />
                    <line x1={skeleton.rElbow.x} y1={skeleton.rElbow.y} x2={skeleton.rWrist.x} y2={skeleton.rWrist.y} />
                    <line x1={skeleton.lHip.x} y1={skeleton.lHip.y} x2={skeleton.rHip.x} y2={skeleton.rHip.y} />
                    <line x1={skeleton.lHip.x} y1={skeleton.lHip.y} x2={skeleton.lKnee.x} y2={skeleton.lKnee.y} />
                    <line x1={skeleton.lKnee.x} y1={skeleton.lKnee.y} x2={skeleton.lAnkle.x} y2={skeleton.lAnkle.y} />
                    <line x1={skeleton.rHip.x} y1={skeleton.rHip.y} x2={skeleton.rKnee.x} y2={skeleton.rKnee.y} />
                    <line x1={skeleton.rKnee.x} y1={skeleton.rKnee.y} x2={skeleton.rAnkle.x} y2={skeleton.rAnkle.y} />
                  </g>

                  {/* Hand landmark clusters */}
                  {renderHandLandmarks(skeleton.lWrist, false, false)}
                  {renderHandLandmarks(
                    skeleton.rWrist,
                    true,
                    Math.abs(currentFrame - handCheckFrame) <= 2
                  )}

                  {/* Crisp Orange Joint Landmarks */}
                  {[
                    skeleton.head,
                    skeleton.neck,
                    skeleton.lShoulder,
                    skeleton.rShoulder,
                    skeleton.lElbow,
                    skeleton.rElbow,
                    skeleton.lWrist,
                    skeleton.rWrist,
                    skeleton.pelvis,
                    skeleton.lHip,
                    skeleton.rHip,
                    skeleton.lKnee,
                    skeleton.rKnee,
                    skeleton.lAnkle,
                    skeleton.rAnkle,
                  ].map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={idx === 0 ? 4.2 : 3.2}
                      fill="#f97316"
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                  ))}
                </svg>

                {/* Top-left tracking confirmation pill */}
                <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs border border-white/15 text-white text-[11px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{ui('Body + hands tracked · 30 FPS')}</span>
                </div>

                {/* Top-right frame indicator */}
                <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-black/55 border border-white/12 text-slate-200 text-[10.5px] font-medium tabular-nums">
                  F{currentFrame} · {motionStyle}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: 3D Stickman over Perspective Grid (Zero Mesh Lag) */}
          {viewStage === 'stickman' && (
            <div className="w-full h-full relative bg-[#f4f6f9] dark:bg-slate-950 flex items-center justify-center overflow-hidden">
              <svg
                viewBox="0 0 640 360"
                className="w-full h-full max-w-[820px]"
                aria-label={ui('3D Stickman skeleton over perspective grid')}
              >
                {/* Perspective floor grid */}
                <g stroke={darkMode ? '#334155' : '#d1d5db'} strokeWidth="1">
                  {[230, 250, 274, 302, 334].map((y) => (
                    <line key={y} x1="40" y1={y} x2="600" y2={y} />
                  ))}
                  {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => (
                    <line
                      key={i}
                      x1={320 + i * 32}
                      y1="230"
                      x2={320 + i * 74}
                      y2="345"
                    />
                  ))}
                </g>

                {/* 1.7m height reference tick */}
                <g opacity="0.55">
                  <line x1="86" y1="88" x2="86" y2="294" stroke="#9ca3af" strokeDasharray="3 3" />
                  <text x="64" y="84" fontSize="11" fill="#6b7280" fontFamily="Inter, sans-serif">
                    1.7m
                  </text>
                </g>

                {/* Floor shadow & Firm-Feet contact rings */}
                <ellipse
                  cx={skeleton.pelvis.x + 120}
                  cy="294"
                  rx="38"
                  ry="9"
                  fill="rgba(15, 23, 42, 0.14)"
                />
                {firmFeet && (
                  <>
                    <ellipse
                      cx={skeleton.lAnkle.x + 120}
                      cy="294"
                      rx="11"
                      ry="3.5"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.5"
                    />
                    <ellipse
                      cx={skeleton.rAnkle.x + 120}
                      cy="294"
                      rx="11"
                      ry="3.5"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="1.5"
                    />
                  </>
                )}

                {/* Articulated 3D Stickman shifted into 640x360 canvas */}
                <g transform="translate(120, 30)">
                  <g
                    stroke={darkMode ? '#e2e8f0' : '#111827'}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1={skeleton.head.x} y1={skeleton.head.y} x2={skeleton.neck.x} y2={skeleton.neck.y} />
                    <line x1={skeleton.neck.x} y1={skeleton.neck.y} x2={skeleton.pelvis.x} y2={skeleton.pelvis.y} />
                    <line x1={skeleton.lShoulder.x} y1={skeleton.lShoulder.y} x2={skeleton.rShoulder.x} y2={skeleton.rShoulder.y} />
                    <line x1={skeleton.lShoulder.x} y1={skeleton.lShoulder.y} x2={skeleton.lElbow.x} y2={skeleton.lElbow.y} />
                    <line x1={skeleton.lElbow.x} y1={skeleton.lElbow.y} x2={skeleton.lWrist.x} y2={skeleton.lWrist.y} />
                    <line x1={skeleton.rShoulder.x} y1={skeleton.rShoulder.y} x2={skeleton.rElbow.x} y2={skeleton.rElbow.y} />
                    <line x1={skeleton.rElbow.x} y1={skeleton.rElbow.y} x2={skeleton.rWrist.x} y2={skeleton.rWrist.y} />
                    <line x1={skeleton.lHip.x} y1={skeleton.lHip.y} x2={skeleton.rHip.x} y2={skeleton.rHip.y} />
                    <line x1={skeleton.lHip.x} y1={skeleton.lHip.y} x2={skeleton.lKnee.x} y2={skeleton.lKnee.y} />
                    <line x1={skeleton.lKnee.x} y1={skeleton.lKnee.y} x2={skeleton.lAnkle.x} y2={skeleton.lAnkle.y} />
                    <line x1={skeleton.rHip.x} y1={skeleton.rHip.y} x2={skeleton.rKnee.x} y2={skeleton.rKnee.y} />
                    <line x1={skeleton.rKnee.x} y1={skeleton.rKnee.y} x2={skeleton.rAnkle.x} y2={skeleton.rAnkle.y} />
                  </g>

                  <circle
                    cx={skeleton.head.x}
                    cy={skeleton.head.y}
                    r="11"
                    fill={darkMode ? '#f8fafc' : '#111827'}
                  />
                  {[
                    skeleton.neck,
                    skeleton.lShoulder,
                    skeleton.rShoulder,
                    skeleton.lElbow,
                    skeleton.rElbow,
                    skeleton.lWrist,
                    skeleton.rWrist,
                    skeleton.pelvis,
                    skeleton.lKnee,
                    skeleton.rKnee,
                    skeleton.lAnkle,
                    skeleton.rAnkle,
                  ].map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r="4"
                      fill="#f97316"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                  ))}
                </g>
              </svg>

              <div
                className={`absolute bottom-3 right-3 px-2.5 py-1 rounded-full border text-[11px] font-medium shadow-2xs ${
                  darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                    : 'bg-white/92 border-[#e5e7eb] text-[#111827]'
                }`}
              >
                {ui('3D Stickman · Instant preview (zero mesh lag)')}
              </div>
            </div>
          )}

          {/* VIEWS 3 & 4 — Space Hoops: Keep WebGL mounted smoothly across Base Mannequin (clay) vs Game Character (textured) */}
          {(viewStage === 'mannequin' || viewStage === 'game') &&
            activeGame === 'space-hoops' && (
              <div className="w-full h-full relative">
                {viewStage === 'game' && compareMode === 'both' ? (
                  <div className="w-full h-full grid grid-cols-2 gap-2 p-2 pt-11">
                    <div className="relative h-full min-h-0">
                      <InteractiveGlbStage
                        glbPath={selectedModel.glbPath}
                        label={`New · ${selectedModel.label}`}
                        onReadyChange={setStageReady}
                        cameraPreset={cameraPreset.toLowerCase() as 'game' | 'side' | 'front' | 'orbit'}
                        mirrorLR={mirrorLR}
                        motionStyle={motionStyle.toLowerCase() as 'natural' | 'snappy' | 'anime'}
                        currentFrame={currentFrame}
                        totalFrames={totalFrames}
                        isPlaying={isPlaying}
                        inPlace={inPlace}
                        rotYOffset={0}
                        clayOverride={overlay === 'Clay'}
                        hideHud={true}
                        darkMode={darkMode}
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium pointer-events-none">
                        {ui('New ·')} {selectedModel.label}
                      </span>
                    </div>
                    <div className="relative h-full min-h-0">
                      <InteractiveGlbStage
                        glbPath={selectedModel.rawGlbPath}
                        label={ui('Today · Base')}
                        cameraPreset={cameraPreset.toLowerCase() as 'game' | 'side' | 'front' | 'orbit'}
                        mirrorLR={mirrorLR}
                        motionStyle={motionStyle.toLowerCase() as 'natural' | 'snappy' | 'anime'}
                        currentFrame={Math.max(1, currentFrame - 2)}
                        totalFrames={totalFrames}
                        isPlaying={isPlaying}
                        inPlace={inPlace}
                        clayOverride={true}
                        hideHud={true}
                        darkMode={darkMode}
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-700/85 text-white text-[10px] font-medium pointer-events-none">
                        {ui('Today · Base')}
                      </span>
                    </div>
                  </div>
                ) : (
                  <InteractiveGlbStage
                    glbPath={
                      viewStage === 'game' && compareMode === 'today'
                        ? selectedModel.rawGlbPath
                        : selectedModel.glbPath
                    }
                    label={
                      viewStage === 'mannequin'
                        ? `Base Mannequin · ${selectedModel.label} (Clay)`
                        : `${compareMode === 'today' ? 'Today' : 'New'} · ${selectedModel.label}`
                    }
                    onReadyChange={setStageReady}
                    cameraPreset={cameraPreset.toLowerCase() as 'game' | 'side' | 'front' | 'orbit'}
                    mirrorLR={mirrorLR}
                    motionStyle={motionStyle.toLowerCase() as 'natural' | 'snappy' | 'anime'}
                    currentFrame={currentFrame}
                    totalFrames={totalFrames}
                    isPlaying={isPlaying}
                    inPlace={inPlace}
                    clayOverride={viewStage === 'mannequin' || overlay === 'Clay'}
                    hideHud={true}
                    darkMode={darkMode}
                  />
                )}

                {viewStage === 'mannequin' && (
                  <div
                    className={`absolute bottom-3 right-3 pointer-events-none px-2.5 py-1 rounded-lg border text-[11px] font-medium shadow-xs ${
                      darkMode
                        ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                        : 'bg-white/92 border-[#e5e7eb] text-[#111827]'
                    }`}
                  >
                    {ui('Base Mannequin · Neutral Clay')}
                  </div>
                )}

                {overlay === 'Motion Ghost' && (
                  <svg
                    viewBox="0 0 800 420"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <path
                      d="M 275 315 Q 385 110 510 155"
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth="2.5"
                      strokeDasharray="6 5"
                      opacity="0.7"
                    />
                    <circle
                      cx="385"
                      cy="170"
                      r="18"
                      fill="#3b82f6"
                      fillOpacity="0.14"
                      stroke="#3b82f6"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx="510"
                      cy="155"
                      r="22"
                      fill="#3b82f6"
                      fillOpacity="0.2"
                      stroke="#3b82f6"
                      strokeWidth="1.5"
                    />
                  </svg>
                )}

                {overlay === 'Hit Zones' && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-[210px] h-[250px] rounded-xl border-2 border-dashed border-emerald-500/80 bg-emerald-500/5 relative">
                      <span className="absolute -top-6 left-0 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10.5px] font-medium">
                        Rim contest volume · 2.15m
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* VIEW 3 — Last Lantern 2D Base Mannequin (8-frame Strawjack clay strip) */}
          {viewStage === 'mannequin' && activeGame === 'last-lantern' && (
            <div className="w-full h-full studio-3d-backdrop relative flex items-center justify-center p-5 pt-12 pb-12 overflow-hidden">
              <div
                className={`relative w-full max-w-[780px] rounded-xl border p-3 shadow-xs ${
                  darkMode ? 'border-slate-700 bg-slate-900' : 'border-[#e5e7eb] bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-2 text-[11.5px]">
                  <span className={`font-semibold ${darkMode ? 'text-slate-100' : 'text-[#111827]'}`}>
                    {ui('Base Mannequin · Strawjack')} {activeMove.label} {ui('(Neutral Clay)')}
                  </span>
                  <span className={`tabular-nums ${mutedCls}`}>
                    {ui('Cell')} {walkColIndex + 1} / {SPRITE_COLS}
                  </span>
                </div>
                <div
                  className={`relative rounded-lg overflow-hidden border grayscale contrast-115 ${
                    darkMode ? 'border-slate-700 bg-slate-800' : 'border-[#e5e7eb] bg-[#f3f4f6]'
                  }`}
                >
                  <img
                    src="/assets/last-lantern/walk-cycle.webp"
                    alt="Strawjack neutral clay mannequin frames"
                    className={`w-full h-[210px] object-contain opacity-85 ${
                      mirrorLR ? '-scale-x-100' : ''
                    }`}
                  />
                  <div
                    style={{
                      left: `${(displayWalkColIndex / SPRITE_COLS) * 100}%`,
                      width: `${100 / SPRITE_COLS}%`,
                    }}
                    className="absolute inset-y-2 rounded-lg border-2 border-[#111827] bg-slate-400/15 transition-[left] duration-100 pointer-events-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* VIEW 4 — Last Lantern 2D Game Character (8-frame Strawjack strip + Real New / Today / Both Compare) */}
          {viewStage === 'game' && activeGame === 'last-lantern' && (
            <div className="w-full h-full studio-3d-backdrop relative flex items-center justify-center p-5 pt-12 pb-12 overflow-hidden">
              {/* 1.7m -> 0.0m vertical scale ruler (bottom-12 clears bottom-left Game cam badge!) */}
              <div
                className="absolute left-5 top-12 bottom-12 flex flex-col justify-between items-center pointer-events-none"
                aria-hidden="true"
              >
                <span
                  className={`text-[10.5px] font-semibold tabular-nums px-1.5 py-0.5 rounded border ${
                    darkMode
                      ? 'bg-slate-900/90 border-slate-700 text-slate-100'
                      : 'bg-white/90 border-[#e5e7eb] text-[#111827]'
                  }`}
                >
                  1.7m
                </span>
                <div className="flex-1 w-px bg-[#9ca3af]/60 my-1.5" />
                <span
                  className={`text-[10.5px] font-medium tabular-nums px-1 py-0.5 rounded ${
                    darkMode ? 'text-slate-300 bg-slate-900/70' : 'text-[#4b5563] bg-white/80'
                  }`}
                >
                  0.0m
                </span>
              </div>

              <div
                className={`relative w-full max-w-[780px] rounded-xl border p-3 shadow-xs space-y-2 ${
                  darkMode ? 'border-slate-700 bg-slate-900' : 'border-[#e5e7eb] bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className={`font-semibold ${darkMode ? 'text-slate-100' : 'text-[#111827]'}`}>
                    Strawjack · {activeMove.label} {ui('contact strip')}
                  </span>
                  <span className={`tabular-nums ${mutedCls}`}>
                    {compareMode === 'both'
                      ? `New cell ${walkColIndex + 1}/${SPRITE_COLS} vs Today cell ${todayColIndex + 1}/${SPRITE_COLS}`
                      : compareMode === 'today'
                        ? `Today baseline · cell ${todayColIndex + 1} / ${SPRITE_COLS}`
                        : `Active frame cell ${walkColIndex + 1} / ${SPRITE_COLS} · ${cameraPreset} cam`}
                  </span>
                </div>

                {/* NEW strip (shown in 'new' and 'both') */}
                {(compareMode === 'new' || compareMode === 'both') && (
                  <div className="space-y-1">
                    {compareMode === 'both' && (
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-semibold text-emerald-700">
                          {ui('New · Current timing (')}{motionStyle})
                        </span>
                        <span className={`tabular-nums ${mutedCls}`}>
                          F{currentFrame} {ui('· Cell')} {walkColIndex + 1}/{SPRITE_COLS}
                        </span>
                      </div>
                    )}
                    <div
                      className={`relative rounded-lg overflow-hidden border ${
                        darkMode ? 'border-slate-700 bg-slate-950' : 'border-[#e5e7eb] bg-[#fafaf9]'
                      } ${overlay === 'Clay' ? 'grayscale contrast-125' : ''}`}
                    >
                      <img
                        src="/assets/last-lantern/walk-cycle.webp"
                        alt={ui('Strawjack walk cycle frames')}
                        className={`w-full ${
                          compareMode === 'both' ? 'h-[118px]' : 'h-[215px]'
                        } object-contain ${mirrorLR ? '-scale-x-100' : ''}`}
                      />
                      <div
                        style={{
                          left: `${(displayWalkColIndex / SPRITE_COLS) * 100}%`,
                          width: `${100 / SPRITE_COLS}%`,
                        }}
                        className="absolute inset-y-1.5 rounded-lg border-2 border-[#111827] bg-amber-400/12 transition-[left] duration-100 pointer-events-none"
                      >
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#111827] text-white text-[9.5px] font-semibold tabular-nums">
                          F{currentFrame}
                        </span>
                      </div>

                      {overlay === 'Motion Ghost' && (
                        <img
                          src="/assets/last-lantern/walk-cycle.webp"
                          alt=""
                          aria-hidden="true"
                          className={`absolute inset-0 w-full ${
                            compareMode === 'both' ? 'h-[118px]' : 'h-[215px]'
                          } object-contain opacity-25 translate-x-3 pointer-events-none ${
                            mirrorLR ? '-scale-x-100' : ''
                          }`}
                        />
                      )}

                      {overlay === 'Hit Zones' && (
                        <div
                          style={{
                            left: `${(displayWalkColIndex / SPRITE_COLS) * 100 + 1.5}%`,
                            width: `${100 / SPRITE_COLS - 3}%`,
                          }}
                          className="absolute inset-y-4 rounded border-2 border-dashed border-emerald-600/80 bg-emerald-500/10 pointer-events-none"
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* TODAY baseline strip (shown in 'today' and 'both') */}
                {(compareMode === 'today' || compareMode === 'both') && (
                  <div className="space-y-1">
                    {compareMode === 'both' && (
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className={`font-semibold ${mutedCls}`}>
                          {ui('Today · Prior baseline (-1 frame timing)')}
                        </span>
                        <span className={`tabular-nums ${mutedCls}`}>
                          {ui('Baseline · Cell')} {todayColIndex + 1}/{SPRITE_COLS}
                        </span>
                      </div>
                    )}
                    <div
                      className={`relative rounded-lg overflow-hidden border ${
                        darkMode
                          ? 'border-slate-700 bg-slate-900/90'
                          : 'border-slate-300 bg-slate-100/80'
                      } ${overlay === 'Clay' ? 'grayscale contrast-125' : ''}`}
                    >
                      <img
                        src="/assets/last-lantern/walk-cycle.webp"
                        alt={ui('Strawjack prior baseline walk cycle frames')}
                        style={{ filter: 'sepia(0.28) saturate(0.72) contrast(0.95)' }}
                        className={`w-full ${
                          compareMode === 'both' ? 'h-[118px]' : 'h-[215px]'
                        } object-contain opacity-85 ${mirrorLR ? '-scale-x-100' : ''}`}
                      />
                      <div
                        style={{
                          left: `${(displayTodayColIndex / SPRITE_COLS) * 100}%`,
                          width: `${100 / SPRITE_COLS}%`,
                        }}
                        className="absolute inset-y-1.5 rounded-lg border-2 border-dashed border-slate-600 bg-sky-500/10 transition-[left] duration-100 pointer-events-none"
                      >
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-700 text-white text-[9.5px] font-semibold tabular-nums">
                          {ui('Today')}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bottom-left move & camera readout */}
          <div
            className={`absolute bottom-3 left-3 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium shadow-xs ${
              darkMode
                ? 'bg-slate-900/90 border-slate-700 text-slate-100'
                : 'bg-white/92 border-[#e5e7eb] text-[#111827]'
            }`}
          >
            <Camera className={`w-3 h-3 ${mutedCls}`} />
            <span>
              {cameraPreset} {ui('cam ·')} {activeMove.label} · {speed}
              {mirrorLR ? ui(' · Mirrored') : ''}
            </span>
          </div>
        </div>

        <ResizeHandle
          orientation="vertical"
          edge="top"
          height={timelineHeight}
          minHeight={148}
          maxHeight={420}
          onResize={setTimelineHeight}
          darkMode={darkMode}
          ariaLabel={ui('Resize 3D viewport and animation timeline')}
        />

        <div
          style={{ height: timelineHeight }}
          className="shrink-0 flex flex-col gap-2 min-h-0 overflow-hidden"
        >
        {/* COMPACT 1-ROW MOCAP CLEANUP STRIP RIGHT ABOVE TIMELINE */}
        <div
          className={`shrink-0 rounded-xl border px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto ${panelCls}`}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Trim pill */}
            <button
              type="button"
              onClick={handleToggleAutoTrim}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                autoTrimActive
                  ? darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                  : darkMode
                    ? 'bg-amber-950/50 border-amber-700/60 text-amber-200'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <span>
                ✂{' '}
                {autoTrimActive
                  ? ui('Auto-trimmed 3.2s desk walk')
                  : ui('Unclipped 54f (incl. 3.2s desk walk)')}
              </span>
              <span
                className={`underline underline-offset-2 ${
                  darkMode ? 'text-white' : 'text-[#111827]'
                }`}
              >
                {autoTrimActive ? ui('Undo') : ui('Re-trim')}
              </span>
            </button>

            {/* In-Place, Mirror L<->R, Firm Feet */}
            {[
              { label: ui('In-Place'), active: inPlace, toggle: () => setInPlace((v) => !v) },
              { label: ui('Mirror L↔R'), active: mirrorLR, toggle: () => setMirrorLR((v) => !v) },
              { label: ui('Firm Feet'), active: firmFeet, toggle: () => setFirmFeet((v) => !v) },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.toggle}
                aria-pressed={chip.active}
                className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  chip.active
                    ? darkMode
                      ? 'bg-white text-slate-900 border-white'
                      : 'bg-[#111827] text-white border-[#111827]'
                    : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                      : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* 3-pill Style: Natural | Snappy | Anime */}
          <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${wellCls}`}>
            {(['Natural', 'Snappy', 'Anime'] as MotionStyle[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setMotionStyle(st)}
                className={segPill(motionStyle === st)}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Interactive Multi-Range Phase-Beat Timeline + SVG Motion-Speed Comparison Curve */}
        <div className={`flex-1 min-h-0 rounded-xl border p-3 flex flex-col gap-2 overflow-y-auto ${panelCls}`}>
          {/* Playback Row + Mark Range CTA */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCurrentFrame((f) => (f <= 1 ? totalFrames : f - 1))}
                aria-label={ui('Previous frame')}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f8f9fb]'
                }`}
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                aria-label={isPlaying ? ui('Pause animation') : ui('Play animation')}
                title={ui('Play / Pause (Space)')}
                className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-white text-slate-900 hover:bg-slate-200'
                    : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                }`}
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{isPlaying ? ui('Pause') : ui('Play')}</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrentFrame((f) => (f >= totalFrames ? 1 : f + 1))}
                aria-label={ui('Next frame')}
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f8f9fb]'
                }`}
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>

              <span className="ml-1.5 text-[12px] font-semibold tabular-nums whitespace-nowrap">
                {ui('Frame')} {currentFrame} / {totalFrames} · 30 FPS
              </span>

              <button
                type="button"
                onClick={handleMarkRangeAtPlayhead}
                title={ui('Mark a 5-frame range around the current playhead and insert it into Your direction')}
                className={`ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] hover:bg-white hover:border-[#d1d5db]'
                }`}
              >
                <Plus className="w-3 h-3" />
                <span>{ui('Mark range')}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0 border ${
                  activePhase.tone === 'neutral'
                    ? darkMode
                      ? 'bg-slate-800 text-slate-300 border-slate-700'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                    : activePhase.tone === 'amber'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : activePhase.tone === 'blue'
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {activePhase.tag}
              </span>
              <span className={`text-[11.5px] truncate ${mutedCls}`}>
                {activeMove.phaseSummary}
              </span>
            </div>
          </div>

          {/* Clickable Phase-Beat Bands + Multi-Range Highlight Track */}
          <div className="space-y-1.5">
            <div
              className={`grid gap-1 text-[10.5px] font-medium ${
                autoTrimActive ? 'grid-cols-12' : 'grid-cols-18'
              }`}
              style={!autoTrimActive ? { gridTemplateColumns: 'repeat(18, minmax(0, 1fr))' } : undefined}
            >
              {!autoTrimActive && (
                <div
                  style={{ gridColumn: 'span 6 / span 6' }}
                  className={`px-2 py-0.5 rounded border flex items-center justify-between gap-1 truncate ${
                    darkMode
                      ? 'bg-slate-800/80 text-slate-400 border-slate-700'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                >
                  <span className="truncate">{ui('3.2s desk walk (f01–f18)')}</span>
                </div>
              )}
              {PHASE_BANDS.map((band) => {
                const bStart = band.rangeStart + trimOffset;
                const bEnd = band.rangeEnd + trimOffset;
                const hasMarked = markedRanges.some((r) => r.start <= bEnd && r.end >= bStart);
                return (
                  <button
                    key={band.id}
                    type="button"
                    onClick={() => handleTogglePhaseBand(band)}
                    title={`Click to toggle marked range (${formatRangeSpan({
                      start: bStart,
                      end: bEnd,
                    })})`}
                    className={`${band.colSpan} px-2 py-0.5 rounded border flex items-center justify-between gap-1 text-left transition-colors cursor-pointer ${
                      darkMode ? band.darkCls : band.lightCls
                    }`}
                  >
                    <span className="truncate">{band.label}</span>
                    {hasMarked && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${RANGE_TONE_STYLES[band.tone].dot}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Interactive Multi-Range Timeline Rail (drag to mark a range, click range to preview, × to remove) */}
            <div
              ref={trackRef}
              role="slider"
              tabIndex={0}
              aria-label={ui('Animation frame scrubber and multi-range selector')}
              aria-valuemin={1}
              aria-valuemax={totalFrames}
              aria-valuenow={currentFrame}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setCurrentFrame((f) => Math.max(1, f - 1));
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setCurrentFrame((f) => Math.min(totalFrames, f + 1));
                }
              }}
              onPointerDown={handleTrackPointerDown}
              onPointerMove={handleTrackPointerMove}
              onPointerUp={handleTrackPointerUp}
              onPointerCancel={handleTrackPointerUp}
              className={`relative h-7 mb-2 rounded-lg border select-none touch-none cursor-crosshair ${
                darkMode
                  ? 'bg-slate-950/75 border-slate-800'
                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
              }`}
            >
              {/* Shaded gray 3.2s desk walk zone (frames 1-18) when unclipped */}
              {!autoTrimActive && (
                <div
                  style={{ left: '0%', width: `${deskWalkWidthPct}%` }}
                  className={`absolute inset-y-0 z-[2] rounded-l-lg border-r border-dashed flex items-center px-2 pointer-events-none ${
                    darkMode
                      ? 'bg-slate-800/75 border-slate-600 text-slate-400'
                      : 'bg-slate-200/75 border-slate-400 text-slate-600'
                  }`}
                >
                  <span className="text-[10px] font-medium truncate">
                    {ui('3.2s desk walk (trimmed)')}
                  </span>
                </div>
              )}

              {/* Center scrubber rail + subtle frame ticks */}
              <div
                className={`absolute inset-x-2 top-1/2 -translate-y-1/2 h-1 rounded-full pointer-events-none ${
                  darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'
                }`}
              />
              {(autoTrimActive ? [1, 6, 12, 18, 24, 30, 36] : [1, 9, 18, 27, 36, 45, 54]).map(
                (tick) => (
                  <div
                    key={tick}
                    style={{ left: `${frameToPct(tick)}%` }}
                    className={`absolute top-1.5 bottom-1.5 w-px pointer-events-none ${
                      darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'
                    }`}
                  />
                )
              )}

              {/* Live drag-select preview bar */}
              {dragPreview && (
                <div
                  style={{
                    left: `${frameToPct(dragPreview.start)}%`,
                    width: `${Math.max(frameToPct(dragPreview.end) - frameToPct(dragPreview.start), 3)}%`,
                  }}
                  className={`absolute inset-y-0.5 rounded-md border border-dashed flex items-center justify-center px-1.5 text-[10px] font-semibold tabular-nums pointer-events-none z-20 ${
                    darkMode
                      ? 'bg-slate-700/50 border-slate-300 text-white'
                      : 'bg-[#111827]/10 border-[#111827] text-[#111827]'
                  }`}
                >
                  <span className="truncate">{formatRangeSpan(dragPreview)}</span>
                </div>
              )}

              {/* Marked Multi-Range Highlight Bars */}
              {markedRanges.map((range) => {
                const leftPct = frameToPct(range.start);
                const widthPct = Math.max(frameToPct(range.end) - leftPct, 6.5);
                const toneStyle = RANGE_TONE_STYLES[range.tone];
                const isSelected = activeRangeId === range.id;
                const spanText = formatRangeSpan(range);
                return (
                  <div
                    key={range.id}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePreviewRange(range);
                    }}
                    title={`${spanText} · ${range.label} — click to jump to frame ${range.start}`}
                    className={`absolute inset-y-0.5 rounded-md border px-1.5 flex items-center justify-between gap-1 text-[10px] font-semibold leading-none transition-shadow cursor-pointer ${
                      isSelected ? 'z-20 ring-1 ring-[#111827]/45 dark:ring-white/60 shadow-2xs' : 'z-10'
                    } ${darkMode ? toneStyle.barDark : toneStyle.barLight}`}
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${toneStyle.dot}`} />
                      <span className="tabular-nums shrink-0">{spanText}</span>
                      {range.end - range.start >= 5 && (
                        <span className="font-medium opacity-80 truncate hidden sm:inline">
                          · {range.label}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeRange(range.id);
                      }}
                      aria-label={`Remove ${spanText} ${range.label}`}
                      className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/15 shrink-0 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                );
              })}

              {/* Single subtle amber dot below timeline rail (nudged 6px lower so it never overlaps f18-f24 × button) */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentFrame(handCheckFrame);
                  setShowHandCheckTip((v) => !v);
                }}
                style={{ left: `calc(${handCheckPct}% + 3px)` }}
                title={ui('00:02 · Right hand check')}
                aria-label={ui('00:02 · Right hand check')}
                className="absolute -bottom-2.5 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900 shadow-xs cursor-pointer hover:scale-125 transition-transform z-30"
              />
              {showHandCheckTip && (
                <div
                  style={{ left: `${handCheckPct}%` }}
                  className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[10.5px] font-medium whitespace-nowrap shadow-xs z-40"
                >
                  {ui('00:02 · Right hand check')}
                </div>
              )}

              {/* Playhead Needle + Draggable Scrubber Handle */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute inset-y-0 -translate-x-1/2 pointer-events-none z-30 flex flex-col items-center"
              >
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    trackRef.current?.setPointerCapture(e.pointerId);
                    setIsPlaying(false);
                    setDragState({
                      mode: 'scrub',
                      anchorFrame: currentFrame,
                      currentFrame,
                    });
                  }}
                  title={`Playhead · Frame ${currentFrame}`}
                  className={`pointer-events-auto -mt-1 w-3 h-3 rounded-full border-2 shadow-xs cursor-ew-resize ${
                    darkMode
                      ? 'bg-white border-slate-900'
                      : 'bg-[#111827] border-white'
                  }`}
                />
                <div
                  className={`w-0.5 flex-1 ${
                    darkMode ? 'bg-white/90' : 'bg-[#111827]/85'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* SVG Motion-Speed Comparison Curve (New vs Today) with Synced Range Bands */}
          <div
            className={`flex-1 min-h-[64px] flex flex-col rounded-lg border px-2.5 py-1.5 ${
              darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <div className="shrink-0 flex items-center justify-between text-[10.5px] mb-1">
              <span className={`font-medium ${mutedCls}`}>
                {ui('Motion speed curve · drag rail above to mark extra spans')}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-3 h-0.5 bg-[#111827] dark:bg-white rounded-full" />
                  <span>{ui('New')}</span>
                </span>
                <span className={`inline-flex items-center gap-1.5 ${mutedCls}`}>
                  <span className="w-3 h-0.5 border-t border-dashed border-[#9ca3af]" />
                  <span>{ui('Today')}</span>
                </span>
              </div>
            </div>

            <div className="relative flex-1 min-h-[36px] w-full overflow-hidden rounded-xs">
              {/* Subtle vertical range highlights synced with timeline marks */}
              {markedRanges.map((range) => {
                const leftPct = frameToPct(range.start);
                const widthPct = Math.max(frameToPct(range.end) - leftPct, 3);
                return (
                  <div
                    key={`curve-${range.id}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute inset-y-0 pointer-events-none ${RANGE_TONE_STYLES[range.tone].curveBand}`}
                  />
                );
              })}

              <svg
                viewBox="0 0 600 54"
                preserveAspectRatio="none"
                className="relative w-full h-full"
                aria-label={ui('New vs Today motion speed curve')}
              >
                <path
                  d="M 0 46 C 65 44, 120 38, 175 26 C 235 16, 290 18, 360 28 C 440 38, 520 42, 600 45"
                  fill="none"
                  stroke="#9ca3af"
                  strokeWidth="1.75"
                  strokeDasharray="4 4"
                />
                <path
                  d="M 0 48 C 75 48, 130 46, 175 34 C 225 6, 285 6, 345 20 C 425 36, 515 44, 600 46"
                  fill="none"
                  stroke={darkMode ? '#f8fafc' : '#111827'}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute inset-y-0 w-0.5 bg-rose-500 pointer-events-none"
              />
            </div>
          </div>
        </div>
        </div>
      </main>

      {/* COLLAPSIBLE & RESIZABLE RIGHT PANEL: Compact Mocap, Move Checklist, Astra Coaching, Auto-Cut & Inline Range Direction */}
      {rightRailOpen && (
      <>
      <ResizeHandle
        side="left"
        width={rightRailWidth}
        minWidth={300}
        maxWidth={520}
        onResize={setRightRailWidth}
        darkMode={darkMode}
        ariaLabel={ui('Resize Mocap & Moves panel')}
      />
      <aside
        style={{ width: rightRailWidth }}
        className={`shrink-0 border-l flex flex-col overflow-hidden ${panelCls}`}
        aria-label={ui('Zero-Suit Mocap and Auto-Cut')}
      >
        {/* Right Rail Header + Collapse Toggle */}
        <div
          className={`shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2 ${
            darkMode ? 'border-slate-800 bg-slate-900' : 'border-[#e5e7eb] bg-white'
          }`}
        >
          <span className="text-[12px] font-semibold tracking-[-0.01em] truncate">
            {ui('Mocap & Moves')}
          </span>
          <button
            type="button"
            onClick={() => setRightRailOpen(false)}
            title={ui('Collapse Mocap rail for full-width stage')}
            aria-label={ui('Collapse Mocap rail')}
            className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
            }`}
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5">
          {/* 3-Mode Capture Source Switcher + Coaching Card */}
          <div
            className={`rounded-xl border overflow-hidden ${
              darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <div
              role="tablist"
              aria-label={ui('Capture source mode')}
              className={`grid grid-cols-3 gap-0.5 p-1 border-b ${
                darkMode ? 'border-slate-800 bg-slate-900/80' : 'border-[#e5e7eb] bg-[#f1f3f7]'
              }`}
            >
              {(
                [
                  { id: 'body', label: ui('Body') },
                  { id: 'face-gnm', label: ui('Face (GNM)') },
                  { id: 'video-rig', label: ui('Video → 3D') },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  role="tab"
                  aria-selected={captureSource === src.id}
                  onClick={() => setCaptureSource(src.id)}
                  className={`px-1.5 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                    captureSource === src.id
                      ? darkMode
                        ? 'bg-slate-700 text-white shadow-2xs'
                        : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                      : darkMode
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-[#6b7280] hover:text-[#111827]'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>

            {captureSource === 'body' && (
              <>
                <button
                  type="button"
                  onClick={() => setPreflightOpen((v) => !v)}
                  className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Video className="w-3.5 h-3.5 shrink-0 text-[#4b5563] dark:text-slate-300" />
                    <span className="text-[12px] font-semibold truncate">
                      {ui('No suit or stickers needed')}
                    </span>
                  </div>
                  {preflightOpen ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0 text-[#6b7280]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#6b7280]" />
                  )}
                </button>

                {preflightOpen && (
                  <div className="px-2.5 pb-2.5 space-y-2">
                    <p className={`text-[11px] leading-snug ${mutedCls}`}>
                      {ui('Normal clothes · clean webcam · 2s A-pose')}
                    </p>

                    {recordState !== 'idle' && (
                      <div
                        className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between text-[11px] ${
                          darkMode
                            ? 'bg-slate-900 border-rose-500/40 text-slate-100'
                            : 'bg-white border-rose-200 text-[#111827]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse-soft" />
                          <span className="font-medium">
                            {recordState === 'countdown'
                              ? `Step back · A-pose in ${countdownVal}s`
                              : ui('Recording from webcam')}
                          </span>
                        </div>
                        <span className="tabular-nums font-semibold text-rose-600">
                          {recordState === 'countdown'
                            ? `00:0${countdownVal}`
                            : `00:${recordSec.toFixed(1).padStart(4, '0')}`}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleToggleRecord}
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                        recordState !== 'idle'
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : darkMode
                            ? 'bg-white hover:bg-slate-200 text-slate-900'
                            : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      {recordState !== 'idle' ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          <span>{ui('Stop Mocap Take')}</span>
                        </>
                      ) : (
                        <>
                          <Video className="w-3.5 h-3.5" />
                          <span>{ui('Record Mocap Take')}</span>
                        </>
                      )}
                    </button>

                    {takeSavedNotice && (
                      <div
                        role="status"
                        className={`rounded-lg border px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-medium ${
                          darkMode
                            ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        <span className="truncate">{takeSavedNotice}</span>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {captureSource === 'face-gnm' && (
              <div className="p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold truncate">
                    {ui('Face · Google GNM (68 shapes)')}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold shrink-0 ${
                      darkMode
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {ui('Free · Local')}
                  </span>
                </div>
                <p className={`text-[11px] leading-snug ${mutedCls}`}>
                  {ui('Record 5 seconds of your face on webcam — Google GNM turns it into 68 facial expressions (eyebrows, eyes, jaw, lips, tongue) for any 3D character head, even stylized or cartoon rigs.')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onAddToReviewQueue({
                      targetId: activeMove.id,
                      targetName: `GNM Face Capture · ${activeMove.character}`,
                      tab: 'anim-mocap',
                      note: `Set up local Google GNM facial capture (68 expressions) for ${activeMove.character} in ${activeMove.scene} — let me record a 5s webcam take and drive the head rig.`,
                      attachments: [],
                      action: 'note',
                    });
                    setTakeSavedNotice('Queued GNM Face Capture');
                  }}
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-white hover:bg-slate-200 text-slate-900'
                      : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{ui('Queue GNM Face Capture')}</span>
                </button>
              </div>
            )}

            {captureSource === 'video-rig' && (
              <div className="p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold truncate">
                    {ui('AI Video → 3D Rig (Kling 4.5)')}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold shrink-0 ${
                      darkMode
                        ? 'bg-sky-950/60 border-sky-700 text-sky-200'
                        : 'bg-sky-50 border-sky-200 text-sky-800'
                    }`}
                  >
                    {ui('2-Angle Fit')}
                  </span>
                </div>
                <p className={`text-[11px] leading-snug ${mutedCls}`}>
                  {ui('For creatures, dragons, spiders, or wild stunts you cannot film at your desk: render 2 camera angles side-by-side, animate in Kling 4.5, and fit the motion straight to your 3D rig (90% silhouette match).')}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onAddToReviewQueue({
                      targetId: activeMove.id,
                      targetName: `Video-to-Rig Motion · ${activeMove.label}`,
                      tab: 'anim-mocap',
                      note: `Render 2 orthogonal angles of ${activeMove.character} side-by-side so I can animate "${activeMove.label}" in Kling 4.5 and fit the motion straight to the 3D rig.`,
                      attachments: [],
                      action: 'note',
                    });
                    setTakeSavedNotice('Queued Video-to-Rig Motion');
                  }}
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-white hover:bg-slate-200 text-slate-900'
                      : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>{ui('Queue Video-to-Rig Motion')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Move Checklist with Search + By Character / Scene Filter + Animated Looping Pose Previews */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-[11.5px] font-semibold">{ui('Move checklist')}</h3>
                <span className={`text-[10.5px] tabular-nums ${mutedCls}`}>
                  {filteredMoves.length}/{moves.length}
                </span>
              </div>

              {/* By Character / By Scene filter pill toggle */}
              <div className={`flex items-center p-0.5 rounded-md border shrink-0 ${wellCls}`}>
                <button
                  type="button"
                  onClick={() => {
                    setMoveFilterMode('character');
                    setMoveGroupFilter('all');
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    moveFilterMode === 'character'
                      ? darkMode
                        ? 'bg-slate-700 text-white'
                        : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedCls
                  }`}
                >
                  {ui('By Character')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoveFilterMode('scene');
                    setMoveGroupFilter('all');
                  }}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    moveFilterMode === 'scene'
                      ? darkMode
                        ? 'bg-slate-700 text-white'
                        : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedCls
                  }`}
                >
                  {ui('By Scene')}
                </button>
              </div>
            </div>

            {/* Compact Search moves... input */}
            <div
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border transition-colors ${
                darkMode
                  ? 'bg-slate-950/70 border-slate-700 text-slate-100 focus-within:border-slate-500'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] focus-within:bg-white focus-within:border-[#111827]'
              }`}
            >
              <Search className={`w-3 h-3 shrink-0 ${mutedCls}`} />
              <input
                value={moveSearch}
                onChange={(e) => setMoveSearch(e.target.value)}
                placeholder={ui('Search moves...')}
                aria-label={ui('Search moves')}
                className={`w-full text-[11.5px] bg-transparent outline-none ${
                  darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                }`}
              />
              {moveSearch && (
                <button
                  type="button"
                  onClick={() => setMoveSearch('')}
                  aria-label={ui('Clear move search')}
                  className={`${mutedCls} hover:opacity-100 cursor-pointer`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Character / Scene Filter Pills */}
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setMoveGroupFilter('all')}
                className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors cursor-pointer ${
                  moveGroupFilter === 'all'
                    ? darkMode
                      ? 'bg-white text-slate-900 border-white'
                      : 'bg-[#111827] text-white border-[#111827]'
                    : darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                }`}
              >
                {ui('All (')}{moves.length})
              </button>
              {moveGroupOptions.map((opt) => {
                const active = moveGroupFilter === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setMoveGroupFilter(opt.label)}
                    className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? darkMode
                          ? 'bg-white text-slate-900 border-white'
                          : 'bg-[#111827] text-white border-[#111827]'
                        : darkMode
                          ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                          : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                    }`}
                  >
                    {opt.label} ({opt.count})
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              {filteredMoves.length === 0 ? (
                <div
                  className={`rounded-lg border border-dashed px-2.5 py-3 text-center space-y-1.5 ${
                    darkMode
                      ? 'border-slate-800 text-slate-400'
                      : 'border-[#d1d5db] text-[#6b7280]'
                  }`}
                >
                  <p className="text-[11px]">{ui('No moves match this filter.')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setMoveSearch('');
                      setMoveGroupFilter('all');
                    }}
                    className={`px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer ${
                      darkMode
                        ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        : 'border-[#e5e7eb] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    {ui('Reset filter')}
                  </button>
                </div>
              ) : (
                filteredMoves.map((move) => {
                  const active = move.id === activeMove.id;
                  return (
                    <button
                      key={move.id}
                      type="button"
                      onClick={() => setSelectedMoveId(move.id)}
                      className={`w-full flex items-center gap-2 px-2 py-1 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? darkMode
                            ? 'bg-slate-800 border-slate-600 text-white'
                            : 'bg-[#f8f9fb] border-[#111827] text-[#111827]'
                          : darkMode
                            ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                            : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f8f9fb]'
                      }`}
                    >
                      <PoseLoopIcon pose={move.pose} active={active} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-medium truncate leading-tight">
                          {move.label}
                        </div>
                        <div className={`text-[10px] truncate ${mutedCls}`}>
                          {move.character} · {move.scene}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Astra Coaching Card (Dynamically tailored to selected move) */}
          <div
            className={`rounded-xl border px-2.5 py-2 space-y-1 ${
              darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 shrink-0 text-[#4b5563] dark:text-slate-300" />
              <span className="text-[11.5px] font-semibold tracking-[-0.01em] truncate">
                {ui('How to film ·')} {activeMove.label}
              </span>
            </div>
            <p className={`text-[11px] leading-[1.45] ${mutedCls}`}>
              {activeMove.coachingTip}
            </p>
          </div>

          {/* Clean 3-Row One-Take Auto-Cut Strip */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5 text-[#6b7280]" />
              <h3 className="text-[11.5px] font-semibold">{ui('One-take auto-cut')}</h3>
            </div>

            <div className="space-y-1">
              {autoCuts.map((cut) => {
                const dropped = cut.status === 'dropped';
                return (
                  <button
                    key={cut.id}
                    type="button"
                    disabled={dropped}
                    onClick={() => {
                      if (!dropped) {
                        setIsPlaying(false);
                        setCurrentFrame(
                          Math.max(1, Math.min(totalFrames, cut.targetFrame + trimOffset))
                        );
                        if (cut.moveId) {
                          setSelectedMoveId(cut.moveId);
                        }
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      dropped
                        ? darkMode
                          ? 'bg-slate-950/40 border-slate-800/80 text-slate-500 cursor-default opacity-75'
                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#9ca3af] cursor-default opacity-75'
                        : darkMode
                          ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer'
                          : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f8f9fb] cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="text-[10.5px] font-medium tabular-nums shrink-0 opacity-70">
                        {cut.timecode}
                      </span>
                      <span
                        className={`text-[11.5px] truncate ${
                          dropped ? 'line-through' : 'font-medium'
                        }`}
                      >
                        {cut.label}
                      </span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 whitespace-nowrap border ${
                        cut.status === 'dropped'
                          ? darkMode
                            ? 'bg-slate-800 text-slate-400 border-slate-700'
                            : 'bg-[#f3f4f6] text-[#6b7280] border-[#e5e7eb]'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {cut.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Prompt Box with Inline Removable Frame-Range Chips (InlineMediaPrompt style) */}
        <div
          className={`shrink-0 border-t px-3 py-2.5 space-y-2 ${
            darkMode ? 'border-slate-800 bg-slate-900' : 'border-[#e5e7eb] bg-white'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11.5px] font-medium ${
                  darkMode ? 'text-slate-300' : 'text-[#374151]'
                }`}
              >
                {ui('Your direction')}
              </span>
              <span className={`text-[10.5px] tabular-nums ${mutedCls}`}>
                {markedRanges.length}{' '}
                {markedRanges.length === 1 ? ui('range marked') : ui('ranges marked')}
              </span>
            </div>

            <div
              className={`rounded-lg border px-2.5 py-2 text-[12px] leading-[1.65] transition-colors min-h-[74px] ${
                darkMode
                  ? 'bg-slate-950/70 border-slate-700 text-slate-100 focus-within:border-slate-500'
                  : 'bg-[#f8f9fb] border-slate-200 text-slate-800 focus-within:bg-white focus-within:border-slate-400'
              }`}
            >
              <div className="flex flex-wrap items-baseline gap-y-1">
                {directionSegments.length === 0 ? (
                  <input
                    type="text"
                    value={emptyDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEmptyDraft(val);
                      setDirectionSegments([{ type: 'text', id: 'txt-fresh', text: val }]);
                    }}
                    placeholder={ui('Describe what to adjust — mark ranges on the timeline to insert chips...')}
                    className="w-full bg-transparent outline-none text-[12px] placeholder:text-slate-400"
                  />
                ) : (
                  directionSegments.map((seg) => {
                    if (seg.type === 'range') {
                      const range = rangeById.get(seg.rangeId);
                      if (!range) return null;
                      const toneStyle = RANGE_TONE_STYLES[range.tone];
                      const spanText = formatRangeSpan(range);
                      const isSelected = activeRangeId === range.id;
                      return (
                        <span
                          key={seg.id}
                          onClick={() => handlePreviewRange(range)}
                          title={`${spanText} · ${range.label} — click to jump to frame ${range.start}`}
                          className={`inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded-md border align-middle select-none text-[11px] leading-none font-medium cursor-pointer transition-colors ${
                            isSelected ? 'ring-1 ring-[#111827]/40 dark:ring-white/50' : ''
                          } ${darkMode ? toneStyle.chipDark : toneStyle.chipLight}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${toneStyle.dot}`} />
                          <span className="tabular-nums font-semibold">{spanText}</span>
                          <span className="opacity-75">· {range.label}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeRange(range.id);
                            }}
                            aria-label={`Remove ${spanText} ${range.label}`}
                            className="ml-0.5 p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      );
                    }

                    return (
                      <span
                        key={seg.id}
                        contentEditable
                        suppressContentEditableWarning
                        onPaste={pastePlainText}
                        onDrop={(e) => e.preventDefault()}
                        onBlur={(e) =>
                          handleDirectionTextEdit(seg.id, e.currentTarget.textContent || '')
                        }
                        className="outline-none whitespace-pre-wrap"
                      >
                        {seg.text}
                      </span>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleQueuePrompt}
            disabled={!serializedDirection}
            className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg disabled:opacity-45 text-[12px] font-medium shadow-2xs transition-colors cursor-pointer ${
              darkMode
                ? 'bg-white hover:bg-slate-200 text-slate-900'
                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
            }`}
          >
            {queuedNotice ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{ui('Added to Review Queue')}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{ui('Add to Review Queue')}</span>
              </>
            )}
          </button>
        </div>
      </aside>
      </>
      )}
    </div>
  );
};
