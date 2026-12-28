import { useText } from '../language';
import { savedCamera, keepCamera } from '../projects/workspaceLocation';
import { CanvasText, CanvasWriter } from '../projects/CanvasText';
import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  FolderOpen,
  Plus,
  Sparkles,
  MousePointer2,
  Hand,
  Pencil,
  Circle,
  Square,
  ArrowUpRight,
  MapPin,
  StickyNote,
  ImagePlus,
  Lightbulb,
  Link2,
  Undo2,
  Trash2,
  Maximize2,
  Minus,
  Eye,
  BookOpen,
  ArrowRight,
  Check,
  GripHorizontal,
  ZoomIn,
  X,
  Contrast,
  MessageSquare,
  Play,
  Pause,
  FileText,
  Film,
  Music,
  Box,
  HelpCircle,
} from 'lucide-react';
import type {
  CanvasEdgeData,
  CanvasNodeData,
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle, usePanelWidth } from '../components/ResizeHandle';
import {objectInfo} from '../../projects/objects.mjs';
import { ActivityBadge, CardPictures, CreationChoices, type CreationChoice } from '../projects/CardActivity';
import { boardChain } from '../../projects/board-data.mjs';
import { boardWindow, inWindow, keepCardInView, largeBoard, dragPositions, placeCards } from '../../projects/canvas-window.mjs';
import {ObjectCard} from '../projects/ObjectCard';
import { message, uid, upload, type Board } from '../projects/api';
import { useImageUrls } from '../projects/ui';
import {useSceneArt}from '../projects/useSceneArt';
import { BoardLinks } from '../projects/BoardLinks';
import type { Workspace } from '../projects/workspace';

type CanvasTool =
  | 'select'
  | 'pan'
  | 'connect'
  | 'pencil'
  | 'circle'
  | 'rect'
  | 'arrow'
  | 'pin';

type DrawTool = 'pencil' | 'circle' | 'rect' | 'arrow' | 'pin';

interface AnimatedSpriteConfig {
  src: string;
  frames: number;
  fps: number;
}

interface BoardNode extends CanvasNodeData {
  localCard?: Board['cards'][number];
  referenceName?:string; referenceHeight?:number;
  measuredHeight?: number;
  reference?:string;
  timing?:Board['cards'][number]['timing'];
  blob?: string;
  color?: Board['cards'][number]['color'];
  customKind?: 'idea_card' | 'sticky_note' | 'image_ref';
  caption?: string;
  userCreated?: boolean;
  imageFit?: 'cover' | 'contain';
  animatedSprite?: AnimatedSpriteConfig;
  mediaKind?: 'image' | 'video' | 'audio' | 'model' | 'file';
  fileSizeLabel?: string;
  isIterationPreview?: boolean;
  aiQuestions?: string[];
  noteQueued?: boolean;
}

interface BoardEdge extends CanvasEdgeData {
  route?: string;
  userCreated?: boolean;
}

interface CanvasStroke {
  id: string;
  kind: DrawTool;
  points: { x: number; y: number }[];
  color: string;
  pinIndex?: number;
}

interface BoardCamera {
  pan: { x: number; y: number };
  scale: number;
}

interface CanvasBoard {
  localBoard?: Board;
  id: string;
  template?:Board['kind'];lanes?:string[];
  sections?: string[];
  name: string;
  nodes: BoardNode[];
  edges: BoardEdge[];
  strokes: CanvasStroke[];
  camera?: BoardCamera;
}

// Map only trusted, durable fields between the project's format and the
// existing interactive board. Media URLs live only as long as this tab.
function openBoard(board: Board): CanvasBoard {
  return {
    localBoard: board,
    id: board.id,
    name: board.title,template:board.kind,lanes:board.lanes,
    sections: board.sections,
    camera: board.camera,
    strokes: board.strokes ?? [],
    edges: board.edges.map((e) => ({ ...e, tone: e.tone ?? 'human', userCreated: true })),
    nodes: board.cards.map((c) => {
      const customKind = c.image
        ? 'image_ref'
        : (c.kind ?? (c.color === 'rose' ? 'sticky_note' : 'idea_card'));
      return {
        id: c.id,
        localCard: c,
        reference: c.reference,
        timing: c.timing,
        x: c.x,
        y: c.y,
        w: c.width ?? 288,
        kind: c.image ? 'concept_card' : customKind === 'sticky_note' ? 'human_prompt' : 'ai_note',
        customKind,
        title: c.title,
        caption: c.image ? c.title : undefined,
        body: c.text,
        color: c.color,
        userCreated: true,
        blob: c.image ?? undefined,
        mediaKind: c.image ? 'image' : undefined,
        selectedByBoss: c.picked,
        crossedOut: c.crossed,
      };
    }),
  };
}

function saveBoard(b: CanvasBoard): Board {
  const keys = new Set(b.nodes.map((n) => n.id));
  return {
    ...b.localBoard,
    id: b.id,
    title: b.name,kind:b.template,lanes:b.lanes,
    sections: b.sections,
    camera: b.camera,
    cards: b.nodes.map((n) => ({
      ...n.localCard,
      id: n.id,reference:n.reference,timing:n.timing,
      x: n.x,
      y: n.y,
      width: n.w,
      kind: n.customKind,
      title: (n.caption ?? n.title ?? '').slice(0, 160),
      text: n.body ?? '',
      image: n.blob ?? null,
      color: n.color ?? (n.customKind === 'sticky_note' ? 'rose' : 'lilac'),
      picked: n.selectedByBoss,
      crossed: n.crossedOut,
    })),
    edges: b.edges
      .filter((e) => keys.has(e.from) && keys.has(e.to))
      .map(({ id, from, to, label, tone, route }) => ({ id, from, to, label, tone, route })),
    strokes: b.strokes.map((s) => ({ ...s, color: '#e11d74' as const })),
  };
}

interface IdeasCanvasTabProps {
  onDemoFlow?:()=>void;
  onOpenSource?:(kind:string,id:string)=>void;
  local?: Workspace;
  dataset: NormalizedStudioDataset;
  activeProject: GameProjectMeta;
  highlightNodeId?: string | null;
  masterMuted?: boolean;
  darkMode: boolean;
  reviewQueueCount?: number;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'canvas';
    note: string;
    attachments: AttachedMedia[];
    action: 'note' | 'revert';
  }) => void;
  onOpenReviewQueue?: () => void;
  onOpenGameBible?: (section?: string, writing?: boolean) => void;
}

const DRAW_TOOLS = new Set<CanvasTool>(['pencil', 'circle', 'rect', 'arrow', 'pin']);

const ZONE_TO_NODE_TARGET: Record<string, { gameId: GameId; nodeId: string }> = {
  'zone-pitch': { gameId: 'last-lantern', nodeId: 'n-human-1' },
  'zone-cast': { gameId: 'last-lantern', nodeId: 'n-roster' },
  'zone-level1': { gameId: 'last-lantern', nodeId: 'n-sketch' },
  'sh-zone-pitch': { gameId: 'space-hoops', nodeId: 'sh-human-1' },
  'sh-zone-roster': { gameId: 'space-hoops', nodeId: 'sh-mech' },
  'sh-zone-fixes': { gameId: 'space-hoops', nodeId: 'sh-court-sketch' },
};

const SPACE_HOOPS_LEGACY_NODE_MAP: Record<string, string> = {
  'n-human-1': 'sh-human-1',
  'n-emberfall': 'sh-arena',
  'n-roster': 'sh-roster',
  'n-human-2': 'sh-human-2',
  'n-sketch': 'sh-court-sketch',
};

function buildInitialBoards(): Record<GameId, CanvasBoard[]> {
  return {
    'last-lantern': [
      {
        id: 'll-world',
        name: '1. World & Mood',
        strokes: [],
        nodes: [
          {
            id: 'n-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'I want a moody fantasy tower defense where you protect the last warm lantern from shadow swarms — show me 3 biome vibes & paint Level 1.',
          },
          {
            id: 'n-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Readback · Biome Direction',
            body: 'My read: dark-night warmth vs cold moonlight stone is the core contrast. Pick the mood to lock for Stage 1 and cross out what feels off.',
            aiQuestions: [
              'Open Stage 1 in Emberfall firelight or warm Marigold harvest dusk?',
              'Should tower stone pads sit tighter to the road curves for clearer range reads?',
            ],
          },
          {
            id: 'n-emberfall',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 324,
            title: 'Emberfall · Warm firelight',
            subtitle: 'Moonlit mountain pass · 90s hand-drawn cel contrast',
            caption: 'Emberfall · Warm firelight',
            image: '/assets/last-lantern/concept/01-keyframe-emberfall.png',
            selectedByBoss: true,
            redCircle: {
              cxPct: 86,
              cyPct: 48,
              rPct: 12,
              label: 'Lock this lantern glow',
            },
          },
          {
            id: 'n-marigold',
            kind: 'concept_card',
            x: 380,
            y: 228,
            w: 324,
            title: 'Marigold Vale · Harvest dusk',
            subtitle: 'Warm autumn valley · Great contrast for Stage 2',
            caption: 'Marigold Vale · Harvest dusk',
            image: '/assets/last-lantern/concept/02-marigold-vale.png',
          },
          {
            id: 'n-frostspire',
            kind: 'concept_card',
            x: 736,
            y: 228,
            w: 324,
            title: 'Frostspire · Too cold for Stage 1',
            subtitle: 'Glacial summit · Cut from opening biome',
            caption: 'Frostspire · Too cold for Stage 1',
            image: '/assets/last-lantern/concept/04-frostspire-summit.png',
            crossedOut: true,
          },
          {
            id: 'n-ai-opt-1',
            kind: 'ai_note',
            x: 24,
            y: 468,
            w: 324,
            body: 'Warm lantern pools carve vision out of dark stone. Risk: keep enemies rim-lit so dark silhouettes still pop.',
          },
          {
            id: 'n-ai-opt-2',
            kind: 'ai_note',
            x: 380,
            y: 468,
            w: 324,
            body: 'Warm autumn road reads instantly at match size. Risk: feels cozy unless night fog rolls in by wave 4.',
          },
          {
            id: 'n-ai-opt-3',
            kind: 'ai_note',
            x: 736,
            y: 468,
            w: 324,
            body: 'Snow glare flattens firelight warmth. Risk: fights the cozy lantern fantasy for Stage 1.',
          },
          {
            id: 'n-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 620,
            w: 324,
            title: 'xQc',
            body: 'Love Emberfall’s warm firelight vs dark night! Lock that look and paint my 20-second Level 1 road sketch 1:1.',
          },
          {
            id: 'n-sketch',
            kind: 'sketch_to_world',
            x: 396,
            y: 604,
            w: 664,
            title: 'Level 1: Emberfall Road (20s Sketch → 1:1 Painted World)',
            subtitle: 'Road sketch, 10 tower pads, stream & keep beacon painted 1:1 into playable terrain',
            image: '/assets/last-lantern/map-blockout.webp',
            secondaryImage: '/assets/last-lantern/map-painted.webp',
            secondaryLabel: '1:1 Painted World',
            badge: 'Matched 1:1',
            codexActionTag: 'Synced to Game',
          },
          {
            id: 'n-ai-done',
            kind: 'ai_note',
            x: 24,
            y: 794,
            w: 324,
            body: 'Done: Emberfall palette locked and Level 1 road synced 1:1 to playable terrain.',
          },
        ],
        edges: [
          { id: 'll-w-e1', from: 'n-human-1', to: 'n-ai-1', tone: 'human' },
          { id: 'll-w-e2', from: 'n-ai-1', to: 'n-emberfall', tone: 'ai' },
          { id: 'll-w-e3', from: 'n-ai-1', to: 'n-marigold', tone: 'ai' },
          { id: 'll-w-e4', from: 'n-ai-1', to: 'n-frostspire', tone: 'ai' },
          { id: 'll-w-e5', from: 'n-ai-opt-1', to: 'n-human-2', tone: 'human' },
          { id: 'll-w-e6', from: 'n-human-2', to: 'n-sketch', tone: 'sync' },
          { id: 'll-w-e7', from: 'n-sketch', to: 'n-ai-done', tone: 'ai' },
        ],
      },
      {
        id: 'll-hero',
        name: '2. Hero & Enemies',
        strokes: [],
        nodes: [
          {
            id: 'll-hero-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'Give Strawjack a creepy hunched scarecrow silhouette that reads cleanly at 1080p, and pair Lamplighter with a warm brass lantern cloak.',
          },
          {
            id: 'll-hero-ai-critique',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 472,
            title: 'AI Critique · Cast & Motion Read',
            body: 'My read: Lamplighter’s upright warm cape contrasts fast against Strawjack’s low hunched stalk, and the 8-frame walk loop holds silhouette clarity.',
            aiQuestions: [
              'Should Strawjack’s coat hem kick wider on stride contact frames 3 & 7?',
              'Keep Lamplighter’s lantern glow warm amber or push brighter gold against night fog?',
            ],
          },
          {
            id: 'n-roster',
            kind: 'concept_card',
            x: 24,
            y: 232,
            w: 344,
            title: 'Lamplighter & Cast · Scale turnaround',
            subtitle: '1 ft to 7 ft cast lineup · Defenders & Snuffer horde',
            caption: 'Lamplighter & Cast · Scale turnaround',
            image: '/assets/last-lantern/concept/05-cast-lineup.png',
            selectedByBoss: true,
          },
          {
            id: 'll-hero-strawjack',
            kind: 'concept_card',
            x: 400,
            y: 232,
            w: 280,
            title: 'Strawjack · 1.45m Act 2 stalker',
            subtitle: 'Ragged cloak + glowing pumpkin-ember silhouette',
            caption: 'Strawjack · 1.45m Act 2 stalker',
            image: '/assets/last-lantern/cutout-strawjack.webp',
            imageFit: 'contain',
          },
          {
            id: 'll-hero-walk',
            kind: 'concept_card',
            x: 712,
            y: 232,
            w: 280,
            title: 'Strawjack · 8-Frame Walk Cycle',
            subtitle: 'Walk-cycle reference · demo still',
            caption: 'Walk cycle · demo still',
            image: '/assets/last-lantern/walk-cycle.webp',
            selectedByBoss: true,
          },
          {
            id: 'll-hero-human-2',
            kind: 'human_prompt',
            x: 360,
            y: 512,
            w: 432,
            title: 'xQc',
            body: 'Walk loop feels super snappy! Keep that hunch on Strawjack — let’s brighten his eye embers a bit so chat spots him instantly on stream.',
          },
        ],
        edges: [
          { id: 'll-h-e1', from: 'll-hero-human-1', to: 'll-hero-ai-critique', tone: 'human' },
          { id: 'll-h-e2', from: 'll-hero-ai-critique', to: 'n-roster', tone: 'ai' },
          { id: 'll-h-e3', from: 'll-hero-ai-critique', to: 'll-hero-strawjack', tone: 'ai' },
          { id: 'll-h-e4', from: 'll-hero-ai-critique', to: 'll-hero-walk', tone: 'ai' },
          { id: 'll-h-e5', from: 'll-hero-strawjack', to: 'll-hero-human-2', tone: 'human' },
          { id: 'll-h-e6', from: 'll-hero-walk', to: 'll-hero-human-2', tone: 'human' },
        ],
      },
      {
        id: 'll-towers',
        name: '3. Towers & Combat FX',
        strokes: [],
        nodes: [
          {
            id: 'll-tow-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'Show all 4 core towers scaling cleanly from Tier I → III plus weird biome-unique Tier III towers unlocked per stage.',
          },
          {
            id: 'll-tow-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Readback · Tower Silhouettes',
            body: 'My read: Archer Roost and Bombard read distinctly at top-down zoom, while the 7 biome uniques add bold late-wave silhouettes.',
            aiQuestions: [
              'Keep Bombard’s chunky brass barrel or push muzzle flash glow wider?',
              'Should the Frost tower slow entire lanes or shatter heavy armor?',
            ],
          },
          {
            id: 'll-tow-levels',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 336,
            title: 'Core Towers · Tiers I–III ladder',
            subtitle: 'Archer Roost, Bombard, Storm Spire & Guard Post upgrades',
            caption: 'Core Towers · Tiers I–III upgrade ladder',
            image: '/assets/last-lantern/tower-levels.webp',
            selectedByBoss: true,
          },
          {
            id: 'll-tow-unique',
            kind: 'concept_card',
            x: 392,
            y: 228,
            w: 336,
            title: 'Biome Uniques · 7 Tier III specials',
            subtitle: 'Beehive, Sun Mirror, Frost Obelisk & Orrery concepts',
            caption: 'Biome Uniques · 7 Tier III towers',
            image: '/assets/last-lantern/unique-towers.webp',
          },
          {
            id: 'll-tow-archer',
            kind: 'concept_card',
            x: 760,
            y: 228,
            w: 272,
            title: 'Archer Roost · Tier III cutout',
            subtitle: 'Warm brazier lantern rim for instant pad readability',
            caption: 'Archer Roost · Tier III firelight cutout',
            image: '/assets/last-lantern/cutout-archer.webp',
            imageFit: 'contain',
          },
          {
            id: 'll-tow-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 506,
            w: 364,
            title: 'xQc',
            body: 'I like Archer + Bombard — let’s iterate on the Frost tower',
          },
          {
            id: 'll-tow-fx',
            kind: 'concept_card',
            x: 440,
            y: 492,
            w: 344,
            title: 'Combat Firelight · Pool glow pass',
            subtitle: 'Warm firelight rings pushing enemies out of night shadows',
            caption: 'Combat Firelight · Warm pool pass',
            image: '/assets/last-lantern/layers-3-firelight.webp',
          },
        ],
        edges: [
          { id: 'll-t-e1', from: 'll-tow-human-1', to: 'll-tow-ai-1', tone: 'human' },
          { id: 'll-t-e2', from: 'll-tow-ai-1', to: 'll-tow-levels', tone: 'ai' },
          { id: 'll-t-e3', from: 'll-tow-ai-1', to: 'll-tow-unique', tone: 'ai' },
          { id: 'll-t-e4', from: 'll-tow-ai-1', to: 'll-tow-archer', tone: 'ai' },
          { id: 'll-t-e5', from: 'll-tow-levels', to: 'll-tow-human-2', tone: 'human' },
          { id: 'll-t-e6', from: 'll-tow-unique', to: 'll-tow-human-2', tone: 'human' },
          { id: 'll-t-e7', from: 'll-tow-human-2', to: 'll-tow-fx', tone: 'ai' },
        ],
      },
    ],
    'space-hoops': [
      {
        id: 'sh-court',
        name: '1. Court & Arena',
        strokes: [],
        nodes: [
          {
            id: 'sh-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: '1v1 street basketball to 11 inside an orbital cargo bay — Guard #07 vs Rook the giant mech, green release lights the ball on fire!',
          },
          {
            id: 'sh-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Readback · Orbital Court',
            body: 'My read: locked the 3.05m regulation rim and worn cargo-bay lane paint. Pick the arena lighting pass and backboard contrast to carry into build.',
            aiQuestions: [
              'Swap clear glass backboard for a solid lit panel so the rim pops against space?',
              'Keep the plasma ball ember seams glowing constantly or ignite only on green release?',
            ],
          },
          {
            id: 'sh-arena',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 324,
            title: 'Cargo Bay Court · Orbital lighting',
            subtitle: 'Weathered half-court paint · Crisp 3-point & key readability',
            caption: 'Cargo Bay Court · Orbital lighting',
            image: '/assets/space-hoops/court.jpg',
            selectedByBoss: true,
            redCircle: {
              cxPct: 74,
              cyPct: 42,
              rPct: 16,
              label: 'Keep lane line contrast',
            },
          },
          {
            id: 'sh-ball',
            kind: 'concept_card',
            x: 380,
            y: 228,
            w: 324,
            title: 'Plasma Ball · Green-release seams',
            subtitle: '0.24m arcade ball · Ignites on perfect shot timing',
            caption: 'Plasma Ball · Green-release ember seams',
            image: '/assets/space-hoops/ballskin_c.webp',
          },
          {
            id: 'sh-fixes-tile',
            kind: 'concept_card',
            x: 736,
            y: 228,
            w: 324,
            title: 'Solid Backboard · Rim contrast pass',
            subtitle: 'High-contrast lit backboard frame against deep space',
            caption: 'Solid Backboard · Rim contrast pass',
            image: '/assets/space-hoops/fixes.jpg',
          },
          {
            id: 'sh-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 506,
            w: 324,
            title: 'xQc',
            body: 'Swap the see-through backboard for a solid lit panel so the rim pops against space, and crank up the fiery seams on green release!',
          },
          {
            id: 'sh-court-sketch',
            kind: 'sketch_to_world',
            x: 396,
            y: 492,
            w: 664,
            title: 'Orbital Arena Readability Pass (Court Layout → Solid Backboard & Props)',
            subtitle: 'Solid backboard frame + textured court props synced cleanly into playable 1v1 arena',
            image: '/assets/space-hoops/court.jpg',
            secondaryImage: '/assets/space-hoops/fixes.jpg',
            secondaryLabel: 'Solid Backboard Pass',
            badge: 'Matched 1:1',
            codexActionTag: 'Synced to Game',
          },
        ],
        edges: [
          { id: 'sh-c-e1', from: 'sh-human-1', to: 'sh-ai-1', tone: 'human' },
          { id: 'sh-c-e2', from: 'sh-ai-1', to: 'sh-arena', tone: 'ai' },
          { id: 'sh-c-e3', from: 'sh-ai-1', to: 'sh-ball', tone: 'ai' },
          { id: 'sh-c-e4', from: 'sh-ai-1', to: 'sh-fixes-tile', tone: 'ai' },
          { id: 'sh-c-e5', from: 'sh-arena', to: 'sh-human-2', tone: 'human' },
          { id: 'sh-c-e6', from: 'sh-human-2', to: 'sh-court-sketch', tone: 'sync' },
        ],
      },
      {
        id: 'sh-chars',
        name: '2. Characters & Rigs',
        strokes: [],
        nodes: [
          {
            id: 'sh-chars-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'Guard #07 needs a fast streetball silhouette and Rook (Mech #21) should tower over the paint with a glowing visor.',
          },
          {
            id: 'sh-chars-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Critique · Fighter Rigs & Contrast',
            body: 'My read: 1.86m Guard #07 vs 2.15m Mech #21 gives instant size contrast on crossovers and rim blocks across all 4 turnaround angles.',
            aiQuestions: [
              'Push Mech #21’s visor glow brighter cyan or hot amber for block telegraphing?',
              'Keep Guard #07’s jersey high-contrast white/crimson for 1080p stream clarity?',
            ],
          },
          {
            id: 'sh-mech',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 332,
            title: 'Mech #21 (Rook) · 4-view turnaround',
            subtitle: '2.15m heavy rival shot-blocker · Push visor glow for instant read',
            caption: 'Mech #21 (Rook) · 4-view turnaround',
            image: '/assets/space-hoops/mech-views.webp',
            selectedByBoss: true,
          },
          {
            id: 'sh-guard',
            kind: 'concept_card',
            x: 388,
            y: 228,
            w: 332,
            title: 'Guard #07 · 4-view turnaround',
            subtitle: '1.86m crossover & step-back baller · Clean hero silhouette',
            caption: 'Guard #07 · 4-view hero turnaround',
            image: '/assets/space-hoops/guard-views.webp',
            selectedByBoss: true,
          },
          {
            id: 'sh-roster',
            kind: 'concept_card',
            x: 752,
            y: 228,
            w: 312,
            title: 'Before / After · Rig & Arena Polish',
            subtitle: 'Lighting & court readability check with both rigs live',
            caption: 'Before / After · Rig & arena polish',
            image: '/assets/space-hoops/fixes.jpg',
          },
          {
            id: 'sh-chars-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 506,
            w: 452,
            title: 'xQc',
            body: 'Guard #07 turnaround is locked — crank Rook’s visor glow up 30% so his eyes read clearly during dunk blocks!',
          },
        ],
        edges: [
          { id: 'sh-r-e1', from: 'sh-chars-human-1', to: 'sh-chars-ai-1', tone: 'human' },
          { id: 'sh-r-e2', from: 'sh-chars-ai-1', to: 'sh-mech', tone: 'ai' },
          { id: 'sh-r-e3', from: 'sh-chars-ai-1', to: 'sh-guard', tone: 'ai' },
          { id: 'sh-r-e4', from: 'sh-chars-ai-1', to: 'sh-roster', tone: 'ai' },
          { id: 'sh-r-e5', from: 'sh-mech', to: 'sh-chars-human-2', tone: 'human' },
          { id: 'sh-r-e6', from: 'sh-guard', to: 'sh-chars-human-2', tone: 'human' },
        ],
      },
    ],
  };
}

function estimateNodeHeight(node: BoardNode): number {
  if (node.measuredHeight) return node.measuredHeight;
  const count = node.localCard?.attachments?.length ?? 0;
  const media = count === 1 ? 154 : count ? 104 : 0;
  return cardHeight(node) + media;
}
function cardHeight(node: BoardNode): number {
  if(node.reference)return node.referenceHeight??230;
  if (node.customKind === 'sticky_note') return 148;
  if (node.customKind === 'idea_card') return 154;
  if (node.customKind === 'image_ref') return Math.round(node.w * 0.625) + (node.blob ? 76 : 34);
  switch (node.kind) {
    case 'human_prompt': {
      const len = (node.body || '').length;
      return Math.max(114, Math.min(200, 82 + Math.ceil(len / 34) * 20));
    }
    case 'ai_note': {
      const qCount = node.aiQuestions?.length ?? 0;
      if (qCount === 0) {
        return Math.max(88, 44 + Math.ceil((node.body || '').length / 42) * 18);
      }
      return 118 + qCount * 32;
    }
    case 'roster_strip':
      return 146;
    case 'concept_card':
      return Math.round(node.w * 0.625) + 32;
    case 'sketch_to_world':
      return Math.round((node.w / 2) * 0.625) + 84;
    default:
      return 160;
  }
}

function getNodeDisplayName(node: BoardNode): string {
  if(node.referenceName)return node.referenceName;
  if (node.customKind === 'sticky_note' || node.kind === 'human_prompt') {
    const snippet = (node.body || '').trim().slice(0, 36);
    return snippet ? `Note "${snippet}"` : 'Pink Note';
  }
  if (node.customKind === 'image_ref') {
    const cap = (node.caption || '').trim();
    return cap ? `${cap} (${node.title || 'media'})` : node.title || 'Media Ref';
  }
  if (node.customKind === 'idea_card') {
    return `Idea "${(node.title || 'Untitled Idea').trim()}"`;
  }
  return node.caption || node.title || node.id;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(el.isContentEditable);
}

function classifyDroppedFile(file: File): 'image' | 'video' | 'audio' | 'model' | 'file' {
  const name = file.name.toLowerCase();
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif)$/.test(name)) {
    return 'image';
  }
  if (file.type.startsWith('video/') || /\.(mp4|webm|mov)$/.test(name)) {
    return 'video';
  }
  if (file.type.startsWith('audio/') || /\.(wav|mp3|ogg|m4a)$/.test(name)) {
    return 'audio';
  }
  if (/\.(glb|gltf|fbx|obj)$/.test(name)) {
    return 'model';
  }
  return 'file';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Isolated live animated 8-frame sprite player so 8 FPS ticks never re-render the entire canvas
const AnimatedSpriteStage: React.FC<{
  config: AnimatedSpriteConfig;
  title: string;
  silhouetteMode: boolean;
  crossedOut?: boolean;
  darkMode: boolean;
  onDoubleClick: (e: React.MouseEvent) => void;
}> = ({ config, title, silhouetteMode, crossedOut, darkMode, onDoubleClick }) => {
  const ui = useText();
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const intervalMs = Math.max(60, Math.round(1000 / config.fps));
    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % config.frames);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, config.fps, config.frames]);

  return (
    <div
      onDoubleClick={onDoubleClick}
      className={`relative w-full aspect-[16/10] overflow-hidden flex items-center justify-center ${
        darkMode
          ? 'bg-[radial-gradient(circle_at_50%_42%,#242c3e_0%,#111827_72%,#0b101b_100%)]'
          : 'bg-[radial-gradient(circle_at_50%_42%,#fdfbf7_0%,#f2efe7_68%,#e7e2d6_100%)]'
      }`}
    >
      {/* Subtle ground shadow */}
      <div
        className={`absolute bottom-[13%] w-[78px] h-[14px] rounded-full blur-[3px] pointer-events-none ${
          darkMode ? 'bg-black/65' : 'bg-stone-900/20'
        }`}
      />

      {/* Exact 166:207 single-frame aperture cycling through the 8-column walk-cycle.webp strip */}
      <div className="relative h-[86%] aspect-[166/207] overflow-hidden">
        <img
          src={config.src}
          alt={title}
          draggable={false}
          style={{
            width: `${config.frames * 100}%`,
            height: '100%',
            maxWidth: 'none',
            transform: `translateX(-${(frame * 100) / config.frames}%)`,
          }}
          className={`object-fill select-none ${
            crossedOut
              ? 'grayscale-[50%] opacity-60'
              : silhouetteMode
              ? 'brightness-0 contrast-200'
              : ''
          }`}
        />
      </div>

      {/* Live Playing / Pause micro-pill */}
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setPlaying((p) => !p);
        }}
        title={playing ? ui('Pause sprite loop') : ui('Resume sprite loop')}
        aria-label={playing ? ui('Pause walk cycle animation') : ui('Play walk cycle animation')}
        className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/75 hover:bg-slate-950/90 text-white text-[10px] font-medium backdrop-blur-xs cursor-pointer transition-colors"
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            playing ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
          }`}
        />
        {playing ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
        <span className="tabular-nums">
          {playing ? ui('PLAYING') : ui('PAUSED')} · F{frame + 1}/{config.frames}
        </span>
      </button>
    </div>
  );
};

export const IdeasCanvasTab: React.FC<IdeasCanvasTabProps> = ({
  activeProject,
  local,onDemoFlow,onOpenSource,
  highlightNodeId,
  darkMode,
  onAddToReviewQueue,
  onOpenGameBible,
}) => {
  const ui = useText();
  const gameId: GameId = activeProject.id;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Per-game isolated multi-board state (each board keeps its own nodes, edges, strokes, camera)
  const [demoBoards, setDemoBoards] = useState(() => (local ? null : buildInitialBoards()));
  const [demoActive, setDemoActive] = useState<Record<GameId, string>>({
    'last-lantern': 'll-world',
    'space-hoops': 'sh-court',
  });
  const localBoards = local?.plan.boards;
  const selectedBoardId = local ? local.board : demoActive[gameId];
  const active = localBoards?.find((b) => b.id === selectedBoardId) ?? localBoards?.[0];
  // BoardTree searches the saved records directly. Convert only the active
  // board and a target of cross-board navigation into editable UI nodes.
  const gameBoards = useMemo(
    () => localBoards
      ?.filter((b) => b === active || (highlightNodeId && b.cards.some((c) => c.id === highlightNodeId)))
      .map((b) => {
        const board = openBoard(b);
        if (local) for (const node of board.nodes) if (node.reference) {
          const source = objectInfo(local.plan, node.reference);
          node.referenceName = source?.title;
          node.referenceHeight = 146 + (source?.asset || node.blob ? 113 : 0) + (source?.object?.properties.length ? 40 : 0);
        }
        return board;
      }) ?? demoBoards![gameId],
    [localBoards, active, highlightNodeId, local?.plan.sections, local?.plan.assets, local?.plan.scenes, local?.plan.rules, demoBoards, gameId]
  );
  const edit = local?.edit;
  const selectBoard = local?.selectBoard;
  const boardCount = localBoards?.length ?? gameBoards.length;
  const activeBoardId = gameBoards.find((b) => b.id === selectedBoardId)?.id ?? gameBoards[0].id;
  const switchBoard = useCallback(
    (next: string) => {
      if (selectBoard) selectBoard(next);
      else setDemoActive((prev) => ({ ...prev, [gameId]: next }));
    },
    [selectBoard, gameId]
  );
  const [renaming, rename] = useState(false);

  // Collapsible & Resizable Left Sidebar state
  const [panelRef, panelWidth] = usePanelWidth();
  const collapsed = panelWidth < 940;
  const [sidebarChoice, setSidebarOpen] = useState<boolean>();
  useEffect(() => setSidebarOpen(undefined), [collapsed]);
  const sidebarOpen = sidebarChoice ?? !collapsed;
  const [sidebarWidth, setSidebarWidth] = useState<number>(232);
  const [showThariqModal, setShowThariqModal] = useState<boolean>(false);
  const [sidebarSearch, setSidebarSearch] = useState<string>('');
  const [creatingBoard, setCreatingBoard] = useState<boolean>(false);
  const [newBoardName, setNewBoardName] = useState<string>('');

  const currentBoard = useMemo(
    () => gameBoards.find((b) => b.id === activeBoardId) ?? gameBoards[0],
    [gameBoards, activeBoardId]
  );

  const ancestry = local && currentBoard.localBoard?.parent ? boardChain(local.plan.boards, currentBoard.id) : [];
  // Measure content in board coordinates, before the viewport zoom. The
  // heights affect arrows and hit testing only, never the saved card data.
  const [heights, measure] = useState<Record<string,number>>({});
  type Positions = Map<string, { x: number; y: number }>;
  const [moving, movePreview] = useState<Positions>();
  const nodes = useMemo(() => currentBoard.nodes.map((n) => {
    const pos = moving?.get(n.id);
    return heights[n.id] || pos ? {...n, ...pos, measuredHeight:heights[n.id]} : n;
  }), [currentBoard.nodes, heights, moving]);
  const windowed = !!local && nodes.length >= largeBoard;
  const edges = currentBoard.edges;
  const strokes = currentBoard.strokes;

  const updateCurrentBoard = useCallback(
    (updater: (prev: CanvasBoard) => CanvasBoard, batch = '') => {
      if (edit) {
        edit(
          (p) => ({
            ...p,
            boards: p.boards.map((b) =>
              b.id === activeBoardId ? saveBoard(updater(openBoard(b))) : b
            ),
          }),
          batch
        );
      } else {
        setDemoBoards(
          (prev) =>
            prev && {
              ...prev,
              [gameId]: prev[gameId].map((b) => (b.id === activeBoardId ? updater(b) : b)),
            }
        );
      }
    },
    [gameId, activeBoardId, edit]
  );

  const setNodes = useCallback(
    (updater: BoardNode[] | ((prev: BoardNode[]) => BoardNode[]), batch?: string) => {
      updateCurrentBoard(
        (prev) => ({
          ...prev,
          nodes: typeof updater === 'function' ? updater(prev.nodes) : updater,
        }),
        batch
      );
    },
    [updateCurrentBoard]
  );

  const setEdges = useCallback(
    (updater: BoardEdge[] | ((prev: BoardEdge[]) => BoardEdge[])) => {
      updateCurrentBoard((prev) => ({
        ...prev,
        edges: typeof updater === 'function' ? updater(prev.edges) : updater,
      }));
    },
    [updateCurrentBoard]
  );

  const setStrokes = useCallback(
    (updater: CanvasStroke[] | ((prev: CanvasStroke[]) => CanvasStroke[])) => {
      updateCurrentBoard(
        (prev) => ({
          ...prev,
          strokes: typeof updater === 'function' ? updater(prev.strokes) : updater,
        }),
        activeStrokeIdRef.current ?? ''
      );
    },
    [updateCurrentBoard]
  );

  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const [demoNodeIds,selectDemoNodes] = useState<string[]>([]);
  const selectedNodeIds=local?.selectedCards??demoNodeIds;
  const setSelectedNodeIds=local?.setSelectedCards??selectDemoNodes;
  const [showPromptBox, setShowPromptBox] = useState<boolean>(false);
  const [showGameplayOverlay, setShowGameplayOverlay] = useState<boolean>(false);
  const [silhouetteMode, setSilhouetteMode] = useState<boolean>(false);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [isFileDragOver, setIsFileDragOver] = useState<boolean>(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [autoFocusNodeId, setAutoFocusNodeId] = useState<string | null>(null);

  // Connect mode state
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [connectCursorWorld, setConnectCursorWorld] = useState<{ x: number; y: number } | null>(
    null
  );
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);

  // Marquee multi-select box (world coordinates)
  const [marqueeBox, setMarqueeBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);

  // Dragging cards freely
  const nodeDragRef = useRef<{
    board: string;
    end?: Positions;
    ids: string[];
    startClientX: number;
    startClientY: number;
    origins: Record<string, { x: number; y: number }>;
    moved: boolean;
  } | null>(null);

  // Drawing stroke ref
  const activeStrokeIdRef = useRef<string | null>(null);

  // Pan / Zoom state + viewport dimensions for accurate dynamic minimap
  // Start in the correct part of a restored board. Mounting at a placeholder
  // camera first would build unrelated editors and fetch the wrong images.
  const projectId = local?.id;
  const remembered = useMemo(
    () => projectId ? savedCamera(projectId, activeBoardId) : undefined,
    [projectId, activeBoardId],
  );
  const openingCamera = highlightNodeId ? undefined : remembered ?? currentBoard.camera;
  const [scale, setScale] = useState<number>(openingCamera?.scale ?? 0.9);
  const [pan, setPan] = useState<{ x: number; y: number }>(openingCamera?.pan ?? { x: 80, y: 56 });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 1200, h: 800 });
  const isPanningRef = useRef(false);
  const panOriginRef = useRef<{ sx: number; sy: number; px: number; py: number }>({
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  // Floating Prompt Box state for selected canvas cards
  const [noteText, setNoteText] = useState<string>('');
  const [attachments, setAttachments] = useState<AttachedMedia[]>([]);
  const [inlineSegments, setInlineSegments] = useState<InlinePromptSegment[]>([]);
  const [justQueuedMsg, setJustQueuedMsg] = useState<string | null>(null);
  const [dockPos, setDockPos] = useState<{ x: number; y: number } | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [dockHeight, setDockHeight] = useState(0);
  const [quickAddMenu, setQuickAddMenu] = useState<{
    screenX: number;
    screenY: number;
    worldX: number;
    worldY: number;
  } | null>(null);
  const [branchMenu, setBranchMenu] = useState<{
    nodeId: string;
    dir: 'right' | 'bottom';
  } | null>(null);
  const bgClickStartRef = useRef<{
    clientX: number;
    clientY: number;
    hadSelection: boolean;
  } | null>(null);
  const pendingUploadWorldRef = useRef<{ x: number; y: number; from?: string } | null>(null);
  const spawnCounterRef = useRef<number>(0);
  const skipNextAutoFitRef = useRef<boolean>(false);
  const mediaObjectUrlsRef = useRef<string[]>([]);

  const createTrackedMediaUrl = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    mediaObjectUrlsRef.current.push(url);
    return url;
  }, []);

  // Revoke tracked media object URLs on unmount
  useEffect(() => {
    return () => {
      for (const url of mediaObjectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      mediaObjectUrlsRef.current = [];
    };
  }, []);

  const computeBounds = useCallback((list: BoardNode[]) => {
    if (list.length === 0) return { minX: 0, minY: 0, maxX: 980, maxY: 680, w: 980, h: 680 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.w);
      maxY = Math.max(maxY, n.y + estimateNodeHeight(n));
    }
    if(currentBoard.template==='custom'&&currentBoard.lanes?.length){
      const dx=Math.max(364,...list.map(n=>n.w+44));
      minY=Math.min(minY,0)-72;
      minX=Math.min(minX,-14);maxX=Math.max(maxX,dx*currentBoard.lanes.length);
      maxY=Math.max(maxY,460);
    }
    const padMinX = minX - 28;
    const padMinY = minY - 24;
    const padMaxX = maxX + 36;
    const padMaxY = maxY + 38;
    return {
      minX: padMinX,
      minY: padMinY,
      maxX: padMaxX,
      maxY: padMaxY,
      w: Math.max(640, padMaxX - padMinX),
      h: Math.max(460, padMaxY - padMinY),
    };
  }, [currentBoard.template,currentBoard.lanes]);

  const worldBounds = useMemo(() => computeBounds(nodes), [nodes, computeBounds]);

  const worldBoundsRef = useRef(worldBounds);
  worldBoundsRef.current = worldBounds;

  const highlightNodeIdRef = useRef(highlightNodeId);
  highlightNodeIdRef.current = highlightNodeId;

  const fitBounds = useCallback(
    (wb: { minX: number; minY: number; w: number; h: number }) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const vw = vp.clientWidth || 1200;
      const vh = vp.clientHeight || 820;
      setViewportSize({ w: vw, h: vh });
      // In split view the minimap folds away. Reserve the actual tool rail,
      // so the leftmost card stays readable when a reference opens beside it.
      const narrow = vw < 760;
      const padLeft = narrow ? 66 : 78;
      const padRight = narrow ? 14 : 176;
      const padTop = vw < 480 ? 96 : 64;
      const padBottom = 64;
      const availW = Math.max(160, vw - padLeft - padRight);
      const availH = Math.max(180, vh - padTop - padBottom);
      const s = Math.min(1.0, Math.max(0.35, Math.min(availW / wb.w, availH / wb.h)));
      const contentW = wb.w * s;
      const contentH = wb.h * s;
      setScale(Number(s.toFixed(2)));
      setPan({
        x: Math.round(padLeft + (availW - contentW) / 2 - wb.minX * s),
        y: Math.round(padTop + Math.max(0, (availH - contentH) / 2) - wb.minY * s),
      });
    },
    []
  );

  const fitAll = useCallback(() => {
    fitBounds(worldBoundsRef.current);
  }, [fitBounds]);

  const lastFrame=useRef(local?.boardFrame);
  const lastImage=useRef(local?.imageRequest);
  useEffect(()=>{
    if(lastFrame.current!==local?.boardFrame){
      lastFrame.current=local?.boardFrame;fitAll();
    }
  },[local?.boardFrame,fitAll]);
  useEffect(()=>{
    if(lastImage.current!==local?.imageRequest){
     lastImage.current = local?.imageRequest;
     pendingUploadWorldRef.current = null;
     fileInputRef.current?.click();
    }
  },[local?.imageRequest]);

  // Keep the minimap aligned when a docked panel changes the usable size.
  const focusedCard = useRef<string | undefined>(undefined);
  focusedCard.current = selectedNodeIds.length === 1 ? selectedNodeIds[0] : undefined;
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    let previous: {w: number; h: number} | undefined;
    const observer = new ResizeObserver(() => {
      const w = vp.clientWidth, h = vp.clientHeight;
      setViewportSize(size => size.w === w && size.h === h ? size : { w, h });
      setDockHeight(dockRef.current?.offsetHeight ?? 0);
      if (!windowed && previous && Math.abs(w - previous.w) > 150 && !highlightNodeIdRef.current) fitAll();
      if (windowed && previous && focusedCard.current && (w < previous.w || h < previous.h) &&
          !nodeDragRef.current && !isPanningRef.current) {
        const card = vp.querySelector('[data-card-box="' + CSS.escape(focusedCard.current) + '"]');
        if (card && w && h) {
          const view = vp.getBoundingClientRect(), rect = card.getBoundingClientRect();
          const delta = keepCardInView(previous, { w, h }, {
            x: rect.left - view.left, y: rect.top - view.top, w: rect.width, h: rect.height,
          });
          if (delta) setPan((p) => ({ x: p.x + delta.x, y: p.y + delta.y }));
        }
      }
      previous = { w, h };
    });
    observer.observe(vp);
    if (dockRef.current) observer.observe(dockRef.current);
    return () => observer.disconnect();
  }, [fitAll, windowed, activeBoardId]);

  // Camera position belongs to this browser. Save only at rest or when
  // leaving the board so dragging doesn't write to storage every frame.
  const lastCamera = useRef({ pan, scale, dirty: false });
  const saveCamera = useCallback(() => {
    const last = lastCamera.current;
    if (!projectId || !last.dirty) return;
    keepCamera(projectId, activeBoardId, last.pan, last.scale);
    last.dirty = false;
  }, [projectId, activeBoardId]);
  useEffect(() => {
    if (!projectId) return;
    window.addEventListener('pagehide', saveCamera);
    return () => {
      window.removeEventListener('pagehide', saveCamera);
      saveCamera();
    };
  }, [projectId, saveCamera]);
  useEffect(() => {
    // Ignore the initial render and Strict Mode's setup replay. A board
    // change alone must never publish the previous board's viewport.
    const last = lastCamera.current;
    if (!projectId || (last.pan === pan && last.scale === scale)) return;
    lastCamera.current = { pan, scale, dirty: true };
    const timer = window.setTimeout(saveCamera, 250);
    return () => window.clearTimeout(timer);
  }, [projectId, saveCamera, pan, scale]);

  // Initial Fit All on game/board change ONLY when highlightNodeId is NOT set and not suppressed
  useEffect(() => {
    if (!local || selectedNodeIds.some(id => !currentBoard.nodes.some(n => n.id === id))) setSelectedNodeIds([]);
    setShowPromptBox(false);
    setConnectingFromId(null);
    setEditingEdgeId(null);
    setEditingNoteId(null);

    if (skipNextAutoFitRef.current) {
      skipNextAutoFitRef.current = false;
      return;
    }
    if (highlightNodeIdRef.current) return;

    const board = currentBoard;
    if (openingCamera) {
      setScale(openingCamera.scale);
      setPan(openingCamera.pan);
      return;
    }

    const t = window.setTimeout(() => {
      if (!highlightNodeIdRef.current && board) {
        fitBounds(computeBounds(board.nodes));
      }
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, activeBoardId]);

  const buildCanvasSegments = useCallback(
    (node: BoardNode): InlinePromptSegment[] => {
      const segs: InlinePromptSegment[] = [];
      if (node.kind === 'sketch_to_world') {
        segs.push({
          type: 'text',
          text:
            gameId === 'space-hoops'
              ? 'Keep the solid lit backboard contrast on '
              : 'Keep the 1:1 road alignment on ',
        });
        if (node.secondaryImage) {
          segs.push({
            type: 'media',
            mediaName: gameId === 'space-hoops' ? 'arena-fixes.jpg' : 'map-painted.webp',
            mediaSize: '148 KB',
            mediaUrl: node.secondaryImage,
          });
        }
        segs.push({
          type: 'text',
          text:
            gameId === 'space-hoops'
              ? ' and make the orange rim outline pop against the starfield.'
              : ' and widen the stone bridge tower pad by 15%.',
        });
        return segs;
      }
      segs.push({
        type: 'text',
        text: node.redCircle?.label
          ? `Following up on "${node.redCircle.label}" in `
          : 'Refine ',
      });
      if (node.image && (!node.mediaKind || node.mediaKind === 'image')) {
        segs.push({
          type: 'media',
          mediaName: `${(node.caption || node.title || node.id).slice(0, 22)}.webp`,
          mediaSize: '92 KB',
          mediaUrl: node.image,
        });
      } else {
        segs.push({ type: 'text', text: getNodeDisplayName(node) });
      }
      segs.push({
        type: 'text',
        text:
          gameId === 'space-hoops'
            ? ' while keeping Space Hoops arcade court readability.'
            : ' while keeping the locked Emberfall firelight palette.',
      });
      return segs;
    },
    [gameId]
  );

  // Offset X by -160px when opening FloatingPromptBox so focused card is never hidden behind it
  const focusNode = useCallback(
    (node: BoardNode, openPrompt = true) => {
      const vp = viewportRef.current;
      const vw = vp?.clientWidth || 1200;
      const vh = vp?.clientHeight || 820;
      setViewportSize({ w: vw, h: vh });
      if(edit)openPrompt=false;
      const targetScale = 0.94;
      const cx = node.x + node.w / 2;
      const cy = node.y + estimateNodeHeight(node) / 2;
      setScale(targetScale);
      setPan({
        x: Math.round(vw / 2 - (openPrompt ? 150 : 0) - cx * targetScale),
        y: Math.round(vh / 2 - cy * targetScale),
      });
      setSelectedNodeIds([node.id]);
      setShowPromptBox(openPrompt);
      if(edit)return;
      setInlineSegments(buildCanvasSegments(node));
      setNoteText(
        node.redCircle?.label
          ? `Following up on "${node.redCircle.label}": `
          : `Update "${getNodeDisplayName(node)}": `
      );
      setAttachments(
        node.image && (!node.mediaKind || node.mediaKind === 'image')
          ? [{ name: `${node.id}-ref.webp`, previewUrl: node.image }]
          : []
      );
    },
    [buildCanvasSegments,edit]
  );

  // Save current board camera and switch cleanly to another board
  const handleSelectBoard = useCallback(
    (targetBoardId: string, focusNodeAfter?: BoardNode) => {
      if (targetBoardId === activeBoardId) {
        if (focusNodeAfter) focusNode(focusNodeAfter, false);
        return;
      }
      if (!edit) updateCurrentBoard((b) => ({ ...b, camera: { pan, scale } }));
      rename(false);
      if (focusNodeAfter) {
        skipNextAutoFitRef.current = true;
      }
      switchBoard(targetBoardId);
      if (focusNodeAfter) {
        window.setTimeout(() => focusNode(focusNodeAfter, false), 16);
      }
    },
    [activeBoardId, edit, switchBoard, updateCurrentBoard, pan, scale, focusNode]
  );

  // Create a fresh blank named board in the sidebar
  const handleCreateNewBoard = useCallback(() => {
    const trimmed = newBoardName.trim();
    const nextIdx = boardCount + 1;
    const name = trimmed || `${nextIdx}. New Canvas Board`;
    const newId = uid();
    const starterNoteId = uid();
    const freshBoard: CanvasBoard = {
      id: newId,
      name,
      nodes: edit
        ? []
        : [
            {
              id: starterNoteId,
              kind: 'human_prompt',
              userCreated: true,
              x: 120,
              y: 120,
              w: 320,
              title: 'xQc',
              body: `Kickoff ideas for "${name}" — drop refs, sketch over cards, or write a pink note and click ✦ Queue note!`,
            },
          ],
      edges: [],
      strokes: [],
    };
    if (edit) edit((p) => ({ ...p, boards: [...p.boards, saveBoard(freshBoard)] }));
    else
      setDemoBoards(
        (prev) =>
          prev && {
            ...prev,
            [gameId]: [
              ...prev[gameId].map((b) => (b.id === activeBoardId ? { ...b, camera: { pan, scale } } : b)),
              freshBoard,
            ],
          }
      );
    switchBoard(newId);
    rename(false);
    setNewBoardName('');
    setCreatingBoard(false);
    if (!edit) setEditingNoteId(starterNoteId);
  }, [newBoardName, boardCount, gameId, activeBoardId, pan, scale, edit, switchBoard]);

  // Jump to node if triggered from Ctrl+K or Game Bible "View on Canvas" (across ANY board!)
  useEffect(() => {
    if (!highlightNodeId) return;
    const zoneTarget = ZONE_TO_NODE_TARGET[highlightNodeId];
    const mappedId =
      zoneTarget && zoneTarget.gameId === gameId
        ? zoneTarget.nodeId
        : gameId === 'space-hoops'
        ? SPACE_HOOPS_LEGACY_NODE_MAP[highlightNodeId] ?? highlightNodeId
        : highlightNodeId;

    const boards = gameBoards;
    for (const board of boards) {
      const found = board.nodes.find((n) => n.id === mappedId);
      if (found) {
        if (board.id !== activeBoardId) {
          skipNextAutoFitRef.current = true;
          switchBoard(board.id);
        }
        focusNode(found, true);
        return;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightNodeId, gameId]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return { x: 0, y: 0 };
      const rect = vp.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / scale,
        y: (clientY - rect.top - pan.y) / scale,
      };
    },
    [pan, scale]
  );

  const getViewportCenterWorld = useCallback(() => {
    const vp = viewportRef.current;
    const vw = vp?.clientWidth || 1200;
    const vh = vp?.clientHeight || 800;
    // Explicit drops keep their position. Toolbar additions take the nearest
    // free tile so a new image doesn't hide the note that prompted it.
    const center = { x: Math.round((vw / 2 - pan.x) / scale), y: Math.round((vh / 2 - pan.y) / scale) };
    if (local) {
      for (const [dx, dy] of [
        [0, 0],
        [-342, 0],
        [342, 0],
        [0, -284],
        [0, 284],
        [-342, -284],
        [342, -284],
        [-342, 284],
        [342, 284],
      ]) {
        const x = center.x + dx,
          y = center.y + dy;
        if ((Math.abs(dx) + 159) * scale > vw / 2 - 40 || (Math.abs(dy) + 134) * scale > vh / 2 - 22)
          continue;
        if (
          nodes.every(
            (n) =>
              x + 170 <= n.x ||
              x - 170 >= n.x + n.w ||
              y + 175 <= n.y ||
              y - 124 >= n.y + estimateNodeHeight(n)
          )
        )
          return { x, y };
      }
    }
    spawnCounterRef.current += 1;
    const jitter = ((spawnCounterRef.current % 5) - 2) * 24;
    return {
      x: Math.round((vw / 2 - pan.x) / scale + jitter),
      y: Math.round((vh / 2 - pan.y) / scale + jitter),
    };
  }, [pan, scale, nodes, local?.id]);

  // Spawn helper: Media / Image / Video / Audio / GLB / File cards from File(s)
  const spawnMediaCardsFromFiles = useCallback(
    (files: File[], dropWorldPt?: { x: number; y: number; from?: string }) => {
      if (files.length === 0) return;
      const basePt = dropWorldPt ?? getViewportCenterWorld();

      if (local) {
        const target = activeBoardId;
        const from = dropWorldPt?.from;
        if (nodes.length + files.length > 500) {
          local.notify(ui('This board is full.'));
          return;
        }
        void Promise.all(
          files.map(async (file, i) => {
            const { blob } = await upload(local.id, file);
            const c: Board['cards'][number] = {
              id: uid(),
              kind: 'image_ref',
              image: blob,
              title: file.name.replace(/\.[^.]+$/, '').slice(0, 160),
              text: '',
              color: 'mint',
              width: 310,
              x: Math.round(basePt.x - 155 + i * 326),
              y: Math.round(basePt.y - 103),
            };
            return c;
          })
        )
          .then((cards) => {
            const current = local.editor.latest.current.plan.boards.find((b) => b.id === target);
            if (!current || (from && !current.cards.some((c) => c.id === from))) {
              throw Error(ui('This item is no longer available.'));
            }
            if (current.cards.length + cards.length > 500) throw Error(ui('This board is full.'));
            const edges = from
              ? [...current.edges, ...cards.map((c) => ({ id: uid(), from, to: c.id, tone: 'human' as const }))]
              : current.edges;
            local.edit((p) => ({
              ...p,
              boards: p.boards.map((b) => (b.id === target ? { ...b, edges, cards: [...b.cards, ...cards] } : b)),
            }));
            setSelectedNodeIds(cards.map((c) => c.id));
            setActiveTool('select');
            setShowPromptBox(false);
          })
          .catch((e) => local.notify(message(e)));
        return;
      }
      files.forEach((file, idx) => {
        const mediaKind = classifyDroppedFile(file);
        const sizeLabel = formatFileSize(file.size);
        const id = `media-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        const spawnX = Math.round(basePt.x - 144 + idx * 36);
        const spawnY = Math.round(basePt.y - 104 + idx * 32);

        if (mediaKind === 'image') {
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
            if (!dataUrl) return;
            const newNode: BoardNode = {
              id,
              kind: 'concept_card',
              customKind: 'image_ref',
              mediaKind: 'image',
              fileSizeLabel: sizeLabel,
              userCreated: true,
              x: spawnX,
              y: spawnY,
              w: 288,
              title: file.name || `ref-${idx + 1}.png`,
              caption: file.name.replace(/\.[^.]+$/, ''),
              image: dataUrl,
            };
            setNodes((prev) => [...prev, newNode]);
            setSelectedNodeIds([id]);
            setShowPromptBox(false);
            setAutoFocusNodeId(id);
            setActiveTool('select');
          };
          reader.readAsDataURL(file);
          return;
        }

        const objectUrl =
          mediaKind === 'video' || mediaKind === 'audio' ? createTrackedMediaUrl(file) : undefined;
        const newNode: BoardNode = {
          id,
          kind: 'concept_card',
          customKind: 'image_ref',
          mediaKind,
          fileSizeLabel: sizeLabel,
          userCreated: true,
          x: spawnX,
          y: spawnY,
          w: 288,
          title: file.name || `file-${idx + 1}`,
          caption: file.name,
          image: objectUrl,
        };
        setNodes((prev) => [...prev, newNode]);
        setSelectedNodeIds([id]);
        setShowPromptBox(false);
        setAutoFocusNodeId(id);
        setActiveTool('select');
      });
    },
    [getViewportCenterWorld, setNodes, local?.id, activeBoardId, nodes.length, ui]
  );

  // Spawn Idea Card (optionally at an exact world point & connected from a parent node)
  const handleSpawnIdeaCard = (atWorld?: { x: number; y: number }, connectFrom?: BoardNode) => {
    const pt = atWorld ?? getViewportCenterWorld();
    const id = uid();
    const newNode: BoardNode = {
      id,
      kind: 'ai_note',
      customKind: 'idea_card',
      userCreated: true,
      x: Math.round(atWorld ? pt.x : pt.x - 144),
      y: Math.round(atWorld ? pt.y : pt.y - 76),
      w: 288,
      title: '',
      body: '',
    };
    setNodes((prev) => [...prev, newNode]);
    if (connectFrom) {
      setEdges((prev) => [
        ...prev,
        {
          id: uid(),
          from: connectFrom.id,
          to: id,
          tone: 'human',
          userCreated: true,
        },
      ]);
    }
    setSelectedNodeIds([id]);
    setShowPromptBox(false);
    setAutoFocusNodeId(id);
    setQuickAddMenu(null);
    setBranchMenu(null);
    setActiveTool('select');
  };

  // Pink notes can be added to the local review queue.
  const handleSpawnPinkNoteAt = (
    atWorld?: { x: number; y: number },
    connectFrom?: BoardNode
  ) => {
    const pt = atWorld ?? getViewportCenterWorld();
    const id = uid();
    const newNode: BoardNode = {
      id,
      kind: 'human_prompt',
      customKind: 'sticky_note',
      userCreated: true,
      x: Math.round(atWorld ? pt.x : pt.x - 136),
      y: Math.round(atWorld ? pt.y : pt.y - 70),
      w: 292,
      title: local?'Note':'xQc',
      body: '',
    };
    setNodes((prev) => [...prev, newNode]);
    if (connectFrom) {
      setEdges((prev) => [
        ...prev,
        {
          id: uid(),
          from: connectFrom.id,
          to: id,
          tone: 'human',
          userCreated: true,
        },
      ]);
    }
    setSelectedNodeIds([id]);
    setShowPromptBox(false);
    setEditingNoteId(id);
    setAutoFocusNodeId(id);
    setQuickAddMenu(null);
    setBranchMenu(null);
    setActiveTool('select');
  };

  const handleSpawnPinkNote = () => handleSpawnPinkNoteAt();
  const addLocalCard = (choice: CreationChoice, point?: { x: number; y: number }, from?: BoardNode) => {
    if (!local) return;
    setQuickAddMenu(null);
    setBranchMenu(null);
    if (nodes.length >= 500) {
      local.notify(ui('This board is full.'));
      return;
    }
    if (choice === 'note') handleSpawnPinkNoteAt(point, from);
    if (choice === 'idea') handleSpawnIdeaCard(point, from);
    if (choice === 'sketch') {
      local.boardPanel({ board: activeBoardId, screen: 'sketch', position: point, from: from?.id });
    }
    if (choice === 'image') {
      // A branch supplies a top-left corner, while the uploader expects the image centre.
      pendingUploadWorldRef.current = point && from
        ? { x: point.x + 155, y: point.y + 103, from: from.id }
        : point ?? null;
      fileInputRef.current?.click();
    }
  };
  const handled = useRef<number | undefined>(undefined);
  useEffect(() => {
    const action = local?.cardAction;
    if (!action || !local || handled.current === action.seq) return;
    handled.current = action.seq;
    local.startCard(undefined);
    addLocalCard(action.kind);
  }, [local?.cardAction]);

  const computeBranchCoords = (source: BoardNode, dir: 'right' | 'bottom') => {
    const srcH = estimateNodeHeight(source);
    if (dir === 'right') {
      return { x: Math.round(source.x + source.w + 64), y: Math.round(source.y) };
    }
    return { x: Math.round(source.x), y: Math.round(source.y + srcH + 64) };
  };

  // Build a local preview from a pink note (reads this note + ALL Picks ✓ + Cross-outs ✕ + Marks + linked cards!)
  const handleAskAiFromPinkNote = (source: BoardNode, dir: 'right' | 'bottom' = 'bottom') => {
    const promptBody = (source.body || '').trim() || getNodeDisplayName(source);
    const shared = local ? nodes.filter((n) => !local.policy.hidden.has(n.id)) : nodes;
    const picked = shared.filter((n) => n.selectedByBoss && n.id !== source.id);
    const crossed = shared.filter((n) => n.crossedOut && n.id !== source.id);
    const linkedIds = new Set(
      edges
        .filter((e) => e.from === source.id || e.to === source.id)
        .map((e) => (e.from === source.id ? e.to : e.from))
    );
    const linkedNodes = shared.filter((n) => linkedIds.has(n.id));

    const parts: string[] = [`Pink note: "${promptBody}"`];
    if (picked.length > 0) {
      parts.push(`Picks (✓): ${picked.map((p) => getNodeDisplayName(p)).join(', ')}`);
    }
    if (crossed.length > 0) {
      parts.push(`Crossed-out (✕): ${crossed.map((c) => getNodeDisplayName(c)).join(', ')}`);
    }
    if (linkedNodes.length > 0) {
      parts.push(`Connected cards: ${linkedNodes.map((c) => getNodeDisplayName(c)).join(', ')}`);
    }
    if (strokes.length > 0) {
      parts.push(`Drawn marks: ${strokes.length}`);
    }

    onAddToReviewQueue({
      targetId: source.id,
      targetName: `${activeProject.name} · ${currentBoard.name}`,
      tab: 'canvas',
      note: `[Canvas Pink Note] ${parts.join(' · ')}`,
      attachments: [
        ...(source.image && (!source.mediaKind || source.mediaKind === 'image')
          ? [{ name: `${source.id}.webp`, previewUrl: source.image }]
          : []),
        ...picked
          .filter((p) => p.image && (!p.mediaKind || p.mediaKind === 'image'))
          .slice(0, 3)
          .map((p) => ({ name: `${p.id}.webp`, previewUrl: p.image })),
      ],
      action: 'note',
    });

    if(local)return;
    const spawnPt = computeBranchCoords(source, dir);
    const iterId = `ai-reply-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`;
    const pickedRead =
      picked.length > 0
        ? ` keeping ${picked.map((p) => getNodeDisplayName(p)).join(' + ')}`
        : ' reading this board';
    const crossRead =
      crossed.length > 0
        ? `, dropping ${crossed.map((c) => getNodeDisplayName(c)).join(', ')}`
        : '';
    const strokeRead = strokes.length > 0 ? ` + ${strokes.length} drawn mark(s)` : '';

    const replyNode: BoardNode = {
      id: iterId,
      kind: 'ai_note',
      isIterationPreview: true,
      userCreated: true,
      x: spawnPt.x,
      y: spawnPt.y,
      w: 416,
      title: '✦ How I read your note',
      body: `Got it: "${promptBody.slice(0, 110)}${promptBody.length > 110 ? '…' : ''}" —${pickedRead}${crossRead}${strokeRead}. Local example only. Review the queue before sharing.`,
      aiQuestions: [
        'Want 3 safer takes or 1 bold wildcard alongside this direction?',
      ],
    };

    const newEdges: BoardEdge[] = [
      {
        id: `ai-edge-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
        from: source.id,
        to: iterId,
        tone: 'ai',
      },
      ...picked.slice(0, 3).map((p, idx) => ({
        id: `ai-pick-edge-${Date.now()}-${idx}`,
        from: p.id,
        to: iterId,
        tone: 'ai' as const,
      })),
    ];

    setNodes((prev) => [
      ...prev.map((n) => (n.id === source.id ? { ...n, noteQueued: true } : n)),
      replyNode,
    ]);
    setEdges((prev) => [...prev, ...newEdges]);
    setSelectedNodeIds([iterId]);
    setBranchMenu(null);
    setEditingNoteId(null);

    // Gently pan into view if spawned reply sits near bottom edge
    const vp = viewportRef.current;
    if (vp) {
      const vh = vp.clientHeight || 800;
      const vw = vp.clientWidth || 1200;
      const cardBottomScreen = pan.y + (replyNode.y + estimateNodeHeight(replyNode)) * scale;
      if (cardBottomScreen > vh - 80) {
        setPan((prev) => ({
          x: Math.round(vw / 2 - (replyNode.x + replyNode.w / 2) * scale),
          y: Math.round(prev.y - (cardBottomScreen - (vh - 100))),
        }));
      }
    }

    window.setTimeout(() => {
      setNodes((prev) =>
        prev.map((n) => (n.id === source.id ? { ...n, noteQueued: false } : n))
      );
    }, 2400);
  };

  // Drag handler for the movable left vertical tool dock
  const handleDockDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const vp = viewportRef.current;
    const dockEl = dockRef.current;
    if (!vp || !dockEl) return;
    const vpRect = vp.getBoundingClientRect();
    const dockRect = dockEl.getBoundingClientRect();
    const origX = dockRect.left - vpRect.left;
    const origY = dockRect.top - vpRect.top;
    const startX = e.clientX;
    const startY = e.clientY;
    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      const nextX = Math.max(
        8,
        Math.min(vpRect.width - dockRect.width - 8, Math.round(origX + (ev.clientX - startX)))
      );
      const nextY = Math.max(
        56,
        Math.min(vpRect.height - dockRect.height - 8, Math.round(origY + (ev.clientY - startY)))
      );
      setDockPos({ x: nextX, y: nextY });
    };

    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Direct In-Canvas Iteration: Comment button on ANY option/image tile -> spawns connected pink note beside it!
  const handleCommentOnTile = (tile: BoardNode) => {
    const id = uid();
    const edgeId = uid();
    const tileH = estimateNodeHeight(tile);
    // Check if space to the right is free; if occupied, drop neatly right below
    const rightX = tile.x + tile.w + 34;
    const rightY = tile.y + 12;
    const rightOccupied = nodes.some(
      (n) =>
        n.id !== tile.id &&
        n.x < rightX + 260 &&
        n.x + n.w > rightX &&
        n.y < rightY + 140 &&
        n.y + estimateNodeHeight(n) > rightY
    );
    const spawnX = rightOccupied ? tile.x + 12 : rightX;
    const spawnY = rightOccupied ? tile.y + tileH + 42 : rightY;

    const noteNode: BoardNode = {
      id,
      kind: 'human_prompt',
      customKind: 'sticky_note',
      userCreated: true,
      x: Math.round(spawnX),
      y: Math.round(spawnY),
      w: 292,
      title: local?'Note':'xQc',
      body: '',
    };
    const linkEdge: BoardEdge = {
      id: edgeId,
      from: tile.id,
      to: id,
      tone: 'human',
      userCreated: true,
    };

    setNodes((prev) => [...prev, noteNode]);
    setEdges((prev) => [...prev, linkEdge]);
    setSelectedNodeIds([id]);
    setShowPromptBox(false);
    setEditingNoteId(id);
    setAutoFocusNodeId(id);
    setActiveTool('select');
  };

  // Direct In-Canvas Iteration: Toggle Pick (magenta ring + top-right ✓)
  const handleTogglePick = (nodeId: string) => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id !== nodeId) return n;
        const nextPick = !n.selectedByBoss;
        return {
          ...n,
          selectedByBoss: nextPick,
          crossedOut: nextPick ? false : n.crossedOut,
        };
      })
    );
  };

  // Direct In-Canvas Iteration: Toggle Cross-out (dimmed + bold crimson SVG X)
  const handleToggleCrossOut = (nodeId: string) => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id !== nodeId) return n;
        const nextCross = !n.crossedOut;
        return {
          ...n,
          crossedOut: nextCross,
          selectedByBoss: nextCross ? false : n.selectedByBoss,
        };
      })
    );
  };

  const deleteCards=useCallback((ids:Set<string>)=>{
    updateCurrentBoard(b=>({...b,nodes:b.nodes.filter(n=>!ids.has(n.id)),edges:b.edges.filter(e=>!ids.has(e.from)&&!ids.has(e.to))}));
  },[updateCurrentBoard]);

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      deleteCards(new Set([nodeId]));
      setSelectedNodeIds((prev) => prev.filter((id) => id !== nodeId));
      if (connectingFromId === nodeId) {
        setConnectingFromId(null);
      }
      if (editingNoteId === nodeId) {
        setEditingNoteId(null);
      }
    },
    [connectingFromId, editingNoteId,deleteCards]
  );

  const handleUpdateNodeField = (nodeId: string, patch: Partial<Pick<BoardNode,'title'|'caption'|'body'>>) => {
    const batch = nodeId + Object.keys(patch).join();
    if (!edit) {
      setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)), batch);
      return;
    }
    // Keep the other records intact. Editing one title should not clone the
    // board's entire card and edge set or normalise a teammate's fields.
    edit((plan) => {
      const board = plan.boards.find(b => b.id === activeBoardId);
      const item = board?.cards.find(c => c.id === nodeId);
      if (!board || !item) return plan;
      const title = (patch.caption ?? patch.title ?? item.title).slice(0,160);
      const text = patch.body ?? item.text;
      if (text === item.text && title === item.title) return plan;
      const cards = board.cards.map(c => c === item ? {...item, title, text} : c);
      return {...plan, boards: plan.boards.map(b => b === board ? {...board, cards} : b)};
    }, batch);
  };

  const handleCreateConnection = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const exists = edges.some((e) => e.from === fromId && e.to === toId);
      if (exists) {
        setConnectingFromId(null);
        setConnectCursorWorld(null);
        return;
      }
      const edgeId = uid();
      const newEdge: BoardEdge = {
        id: edgeId,
        from: fromId,
        to: toId,
        label: '',
        tone: 'human',
        userCreated: true,
      };
      setEdges((prev) => [...prev, newEdge]);
      setConnectingFromId(null);
      setConnectCursorWorld(null);
      setEditingEdgeId(edgeId);
      setActiveTool('select');
    },
    [edges, setEdges]
  );

  // Global keyboard shortcuts: Space+Drag pan, Ctrl+Z undo strokes, Esc cancel/deselect, Delete user cards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if(document.querySelector('dialog[open]')||e.defaultPrevented)return;
      const editing = isEditableTarget(e.target);

      if (e.code === 'Space' && !editing) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName?.toLowerCase();
        const isInteractive =
          tag === 'button' ||
          tag === 'a' ||
          Boolean(el?.closest('button, a, [role="button"], [role="menuitem"]'));
        if (!isInteractive) {
          e.preventDefault();
          setSpacePressed(true);
          return;
        }
      }

      if (e.key === 'Escape') {
        if (quickAddMenu) {
          setQuickAddMenu(null);
          return;
        }
        if (branchMenu) {
          setBranchMenu(null);
          return;
        }
        if (showThariqModal) {
          setShowThariqModal(false);
          return;
        }
        if (creatingBoard) {
          setCreatingBoard(false);
          setNewBoardName('');
          return;
        }
        if (editingNoteId) {
          setEditingNoteId(null);
          return;
        }
        if (connectingFromId) {
          setConnectingFromId(null);
          setConnectCursorWorld(null);
          setActiveTool('select');
          return;
        }
        if (editingEdgeId) {
          setEditingEdgeId(null);
          return;
        }
        if (activeTool !== 'select') {
          setActiveTool('select');
          return;
        }
        setSelectedNodeIds([]);
        setShowPromptBox(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !editing) {
        if (!local && strokes.length > 0) {
          e.preventDefault();
          setStrokes((prev) => prev.slice(0, -1));
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && !editing && selectedNodeIds.length > 0) {
        const deletable = nodes.filter((n) => n.userCreated && selectedNodeIds.includes(n.id));
        if (deletable.length > 0) {
          e.preventDefault();
          const delSet = new Set(deletable.map((d) => d.id));
          deleteCards(delSet);
          setSelectedNodeIds((prev) => prev.filter((id) => !delSet.has(id)));
          setShowPromptBox(false);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTool,
    branchMenu,
    connectingFromId,
    creatingBoard,
    editingEdgeId,
    editingNoteId,
    nodes,
    quickAddMenu,
    selectedNodeIds, deleteCards,
    setEdges,
    setNodes,
    setStrokes,
    showThariqModal,
    strokes.length,
  ]);

  const isDrawingToolActive = DRAW_TOOLS.has(activeTool);

  // Start dragging a card (or clicking to connect / select)
  const handleNodeMouseDown = (e: React.MouseEvent, node: BoardNode) => {
    if (isDrawingToolActive) return;
    if (spacePressed || activeTool === 'pan' || e.button !== 0) return;
    e.stopPropagation();

    if (activeTool === 'connect' || connectingFromId) {
      if (!connectingFromId) {
        setConnectingFromId(node.id);
        setConnectCursorWorld(clientToWorld(e.clientX, e.clientY));
      } else if (connectingFromId !== node.id) {
        handleCreateConnection(connectingFromId, node.id);
      } else {
        setConnectingFromId(null);
        setConnectCursorWorld(null);
      }
      return;
    }

    const dragIds = selectedNodeIds.includes(node.id) ? selectedNodeIds : [node.id];
    const origins: Record<string, { x: number; y: number }> = {};
    for (const id of dragIds) {
      const n = nodes.find((x) => x.id === id);
      if (n) origins[id] = { x: n.x, y: n.y };
    }
    nodeDragRef.current = {
      board: activeBoardId,
      ids: dragIds,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origins,
      moved: false,
    };
  };

  const handleNodeClick = (e: React.MouseEvent, node: BoardNode) => {
    if (isDrawingToolActive || spacePressed || activeTool === 'pan') return;
    e.stopPropagation();
    if (activeTool === 'connect' || connectingFromId) return;
    if (nodeDragRef.current?.moved) return;

    if (e.shiftKey) {
      setSelectedNodeIds((prev) =>
        prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]
      );
      setShowPromptBox(true);
      return;
    }

    setSelectedNodeIds([node.id]);

    // A click places the cursor in a note. Its edges remain drag handles.
    if (node.kind === 'human_prompt' || node.customKind === 'sticky_note') {
      setShowPromptBox(false);
      setEditingNoteId(node.id);
      return;
    }

    setEditingNoteId(null);
    setShowPromptBox(!node.userCreated);
    if(local)return;
    setInlineSegments(buildCanvasSegments(node));
    setNoteText(
      node.kind === 'sketch_to_world'
        ? gameId === 'space-hoops'
          ? 'Keep the solid backboard frame and make the rim glow pop on green releases.'
          : 'Keep the 1:1 road alignment on Level 1, widen the bridge tower pad by 15%.'
        : node.redCircle?.label
        ? `Adjust "${node.title || 'marked area'}" (${node.redCircle.label}).`
        : `Refine "${getNodeDisplayName(node)}".`
    );
    setAttachments(
      node.image && (!node.mediaKind || node.mediaKind === 'image')
        ? [{ name: `${(node.title || node.id).slice(0, 22)}.webp`, previewUrl: node.image }]
        : []
    );
  };

  // Start drawing on the infinite 4-quadrant SVG layer (z-30 ABOVE cards!)
  const handleDrawLayerMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isDrawingToolActive) return;
    if (spacePressed) {
      isPanningRef.current = true;
      panOriginRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
      return;
    }
    e.stopPropagation();
    const pt = clientToWorld(e.clientX, e.clientY);
    const id = uid();
    const drawKind = activeTool as DrawTool;

    if (drawKind === 'pin') {
      activeStrokeIdRef.current = null;
      setStrokes((prev) => {
        const nextPin = prev.filter((s) => s.kind === 'pin').length + 1;
        return [...prev, { id, kind: 'pin', points: [pt], color: '#e11d74', pinIndex: nextPin }];
      });
      return;
    }

    activeStrokeIdRef.current = id;
    setStrokes((prev) => [...prev, { id, kind: drawKind, points: [pt, pt], color: '#e11d74' }]);
  };

  const handleCanvasBackgroundMouseDown = (e: React.MouseEvent) => {
    if (isDrawingToolActive && !spacePressed) return;

    if (quickAddMenu) setQuickAddMenu(null);
    if (branchMenu) setBranchMenu(null);

    if (editingNoteId) {
      setEditingNoteId(null);
    }

    if (connectingFromId) {
      setConnectingFromId(null);
      setConnectCursorWorld(null);
      return;
    }

    if (editingEdgeId) {
      setEditingEdgeId(null);
    }

    // Infinite 4-quadrant Pan if Pan tool active, Space held, or middle mouse button
    if (activeTool === 'pan' || spacePressed || e.button === 1) {
      isPanningRef.current = true;
      panOriginRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
      return;
    }

    // Select tool on empty canvas -> start Marquee multi-select (or open Quick-Add menu on clean click)
    if (activeTool === 'select' && e.button === 0) {
      const hadSelection = selectedNodeIds.length > 0 || Boolean(editingNoteId);
      bgClickStartRef.current = { clientX: e.clientX, clientY: e.clientY, hadSelection };
      const pt = clientToWorld(e.clientX, e.clientY);
      marqueeStartRef.current = pt;
      setMarqueeBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      if (!e.shiftKey) {
        setSelectedNodeIds([]);
        setShowPromptBox(false);
      }
    }
  };

  const openQuickAddAtClient = useCallback(
    (clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const worldPt = clientToWorld(clientX, clientY);
      const sx = Math.max(76, Math.min(rect.width - 216, clientX - rect.left));
      const sy = Math.max(60, Math.min(rect.height - 178, clientY - rect.top));
      setQuickAddMenu({
        screenX: Math.round(sx),
        screenY: Math.round(sy),
        worldX: Math.round(worldPt.x),
        worldY: Math.round(worldPt.y),
      });
    },
    [clientToWorld]
  );

  const handleCanvasBackgroundDoubleClick = (e: React.MouseEvent) => {
    if (isDrawingToolActive || spacePressed || activeTool === 'pan') return;
    if (e.target !== e.currentTarget) return;
    openQuickAddAtClient(e.clientX, e.clientY);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (connectingFromId) {
      setConnectCursorWorld(clientToWorld(e.clientX, e.clientY));
    }

    if (activeStrokeIdRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const sid = activeStrokeIdRef.current;
      setStrokes((prev) =>
        prev.map((st) => {
          if (st.id !== sid) return st;
          if (st.kind === 'pencil') {
            return { ...st, points: [...st.points, pt] };
          }
          return { ...st, points: [st.points[0], pt] };
        })
      );
      return;
    }

    if (nodeDragRef.current && (e.buttons & 1)) {
      const drag = nodeDragRef.current;
      const dxScreen = e.clientX - drag.startClientX;
      const dyScreen = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dxScreen, dyScreen) < 3) return;
      drag.moved = true;
      const dxWorld = dxScreen / scale;
      const dyWorld = dyScreen / scale;
      if (edit) {
        drag.end = dragPositions(drag.origins, dxWorld, dyWorld);
        movePreview(drag.end);
        return;
      }
      const idSet = new Set(drag.ids);
      setNodes((prev) =>
        prev.map((n) => {
          if (!idSet.has(n.id)) return n;
          const orig = drag.origins[n.id];
          if (!orig) return n;
          return {
            ...n,
            x: Math.round(orig.x + dxWorld),
            y: Math.round(orig.y + dyWorld),
          };
        }), 'drag:'+drag.ids.join()
      );
      return;
    }

    if (marqueeStartRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const start = marqueeStartRef.current;
      setMarqueeBox({ x1: start.x, y1: start.y, x2: pt.x, y2: pt.y });
      const minX = Math.min(start.x, pt.x);
      const maxX = Math.max(start.x, pt.x);
      const minY = Math.min(start.y, pt.y);
      const maxY = Math.max(start.y, pt.y);
      if (maxX - minX > 6 || maxY - minY > 6) {
        const hitIds = nodes
          .filter((n) => {
            const nh = estimateNodeHeight(n);
            return n.x < maxX && n.x + n.w > minX && n.y < maxY && n.y + nh > minY;
          })
          .map((n) => n.id);
        setSelectedNodeIds(hitIds);
      }
      return;
    }

    // ZERO pan clamping — infinite 4-quadrant camera pan!
    if (!isPanningRef.current) return;
    setPan({
      x: panOriginRef.current.px + (e.clientX - panOriginRef.current.sx),
      y: panOriginRef.current.py + (e.clientY - panOriginRef.current.sy),
    });
  };

  const handleCanvasMouseUp = (e?: React.MouseEvent) => {
    isPanningRef.current = false;
    activeStrokeIdRef.current = null;
    const bgClick = bgClickStartRef.current;
    bgClickStartRef.current = null;
    if (nodeDragRef.current) {
      const drag = nodeDragRef.current;
      const wasMoved = drag.moved;
      if (edit && drag.end) {
        const end = drag.end;
        drag.end = undefined;
        movePreview(undefined);
        edit((p) => {
          const next = placeCards(p,drag.board,drag.origins,end);
          if (!next) local?.notify(ui('A card moved or was removed. Drag again.'));
          return next ?? p;
        });
      }
      window.setTimeout(() => {
        if (nodeDragRef.current === drag) {
          nodeDragRef.current = null;
        }
      }, 0);
      if (!wasMoved) {
        nodeDragRef.current = null;
      }
    }
    if (marqueeStartRef.current) {
      marqueeStartRef.current = null;
      setMarqueeBox(null);
    }
    // Clean single click on empty canvas (no drag, nothing already selected) opens Quick-Add menu
    if (
      e &&
      bgClick &&
      !bgClick.hadSelection &&
      Math.hypot(e.clientX - bgClick.clientX, e.clientY - bgClick.clientY) < 5
    ) {
      openQuickAddAtClient(e.clientX, e.clientY);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.07 : 0.07;
    setScale((s) => Number(Math.min(1.6, Math.max(0.35, s + delta)).toFixed(2)));
  };

  const handleViewportDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setIsFileDragOver(true);
    }
  };

  const handleViewportDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsFileDragOver(false);
    }
  };

  const handleViewportDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsFileDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const pt = clientToWorld(e.clientX, e.clientY);
      spawnMediaCardsFromFiles(Array.from(e.dataTransfer.files), pt);
    }
  };

  // ULTRA-CLEAN THIN SOLID INDIGO BRANCHING ARROWS (parent bottom-center -> child top-center, or side-to-side)
  const edgePaths = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return edges
      .map((edge) => {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) return null;

        const fh = estimateNodeHeight(from);
        const th = estimateNodeHeight(to);
        const fCx = from.x + from.w / 2;
        const fCy = from.y + fh / 2;
        const tCx = to.x + to.w / 2;
        const tCy = to.y + th / 2;

        const verticalBelow = to.y >= from.y + fh - 16;
        const verticalAbove = from.y >= to.y + th - 16;

        if (verticalBelow || verticalAbove) {
          const x1 = fCx;
          const y1 = verticalBelow ? from.y + fh + 2 : from.y - 2;
          const x2 = tCx;
          const y2 = verticalBelow ? to.y - 4 : to.y + th + 4;
          const span = Math.max(36, Math.abs(y2 - y1) * 0.5);
          const cy1 = verticalBelow ? y1 + span : y1 - span;
          const cy2 = verticalBelow ? y2 - span : y2 + span;
          return {
            ...edge,
            d: `M ${x1} ${y1} C ${x1} ${cy1}, ${x2} ${cy2}, ${x2} ${y2}`,
            mx: (x1 + x2) / 2,
            my: (y1 + y2) / 2,
            width: Math.abs(x2-x1),
            height: Math.abs(y2-y1)+72,
          };
        }

        const dx = tCx - fCx;
        const x1 = dx >= 0 ? from.x + from.w + 2 : from.x - 2;
        const y1 = fCy;
        const x2 = dx >= 0 ? to.x - 4 : to.x + to.w + 4;
        const y2 = tCy;
        const span = Math.max(34, Math.abs(x2 - x1) * 0.48);
        const cx1 = dx >= 0 ? x1 + span : x1 - span;
        const cx2 = dx >= 0 ? x2 - span : x2 + span;
        return {
          ...edge,
          d: `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`,
          mx: (x1 + x2) / 2,
          my: (y1 + y2) / 2,
          width: Math.abs(x2-x1)+68,
          height: Math.abs(y2-y1),
        };
      })
      .filter((edge) => edge !== null);
  }, [nodes, edges]);

  const area = windowed ? boardWindow(pan, scale, viewportSize) : undefined;
  // A route can cross the viewport even if neither end is visible. Include
  // its Bézier control points when testing the bounding rectangle.
  const visibleEdges = !area ? edgePaths : edgePaths.filter((edge) =>
    inWindow(area,edge.mx-edge.width/2,edge.my-edge.height/2,edge.width,edge.height)
  );
  // Keep a focused editor mounted while panning and during IME composition.
  // The margin allows for ports and cards still awaiting a first measurement.
  const visibleNodes = !area ? nodes : nodes.filter((node) =>
    node.id === editingNoteId || node.id === autoFocusNodeId || node.id === branchMenu?.nodeId ||
    (selectedNodeIds.length === 1 && node.id === selectedNodeIds[0]) ||
    inWindow(area, node.x, node.y, node.w, node.measuredHeight ?? Math.max(estimateNodeHeight(node), 640))
  );
  const measureKey = visibleNodes.map(n => n.id).join('|');
  const previewCards = useMemo(() => {
    const visible = new Set(measureKey.split('|'));
    return currentBoard.localBoard?.cards.filter((c) => visible.has(c.id)) ?? [];
  }, [currentBoard.localBoard?.cards, measureKey]);
  const previews = useSceneArt(local?.id, local?.plan, { cards: previewCards });
  // Resolve direct image references only after windowing. Keep object URLs
  // out of the board records and release them when their cards leave view.
  const urls = useImageUrls(local?.id, visibleNodes.map((node) => node.reference ? undefined : node.blob));
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(entries => {
      measure(previous => {
        let next=previous;
        for (const {target} of entries) {
          const el = target as HTMLElement;
          const key = el.dataset.cardBox;
          const height = el.offsetHeight;
          if (key && height && previous[key] !== height) {
            if(next===previous)next={...previous};
            next[key] = height;
          }
        }
        return next;
      });
    });
    viewport.querySelectorAll<HTMLElement>('[data-card-box]').forEach(el=>observer.observe(el));
    return () => observer.disconnect();
  },[measureKey,activeBoardId]);

  const connectingPreviewLine = useMemo(() => {
    if (!connectingFromId || !connectCursorWorld) return null;
    const from = nodes.find((n) => n.id === connectingFromId);
    if (!from) return null;
    const fh = estimateNodeHeight(from);
    return {
      x1: from.x + from.w / 2,
      y1: from.y + fh / 2,
      x2: connectCursorWorld.x,
      y2: connectCursorWorld.y,
    };
  }, [connectingFromId, connectCursorWorld, nodes]);

  const selectedLabels = useMemo(
    () =>
      selectedNodeIds.map((id) => {
        const n = nodes.find((x) => x.id === id);
        return n ? getNodeDisplayName(n) : id;
      }),
    [selectedNodeIds, nodes]
  );

  const handleQueueSelectedCanvas = () => {
    const serialized = inlineSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const finalNote = serialized || noteText.trim();
    if (!finalNote || selectedLabels.length === 0) return;
    const segAttachments: AttachedMedia[] = inlineSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));
    onAddToReviewQueue({
      targetId: selectedNodeIds[0],
      targetName: selectedLabels.join(', '),
      tab: 'canvas',
      note: finalNote,
      attachments: segAttachments.length > 0 ? segAttachments : attachments,
      action: 'note',
    });
    setJustQueuedMsg('Added');
    window.setTimeout(() => setJustQueuedMsg(null), 1500);
  };

  // Filtered boards & card search hits for sidebar
  const sidebarSearchTrim = sidebarSearch.trim().toLowerCase();
  const filteredBoards = useMemo(() => {
    return gameBoards
      .map((board) => {
        if (!sidebarSearchTrim) {
          return { board, matchingNodes: [] as BoardNode[], matchedBoardName: true };
        }
        const matchedBoardName = board.name.toLowerCase().includes(sidebarSearchTrim);
        const matchingNodes = board.nodes.filter((n) => {
          const hay = `${n.title || ''} ${n.caption || ''} ${n.subtitle || ''} ${
            n.body || ''
          }`.toLowerCase();
          return hay.includes(sidebarSearchTrim);
        });
        return { board, matchingNodes, matchedBoardName };
      })
      .filter((entry) => entry.matchedBoardName || entry.matchingNodes.length > 0);
  }, [gameBoards, sidebarSearchTrim]);

  // Dynamic Minimap viewport rectangle in world coordinates
  const minimapViewportRect = useMemo(() => {
    const vx = -pan.x / Math.max(scale, 0.1);
    const vy = -pan.y / Math.max(scale, 0.1);
    const vw = viewportSize.w / Math.max(scale, 0.1);
    const vh = viewportSize.h / Math.max(scale, 0.1);
    return { x: vx, y: vy, w: vw, h: vh };
  }, [pan, scale, viewportSize]);

  const minimapViewBox = useMemo(() => {
    const minX = Math.min(worldBounds.minX, minimapViewportRect.x) - 24;
    const minY = Math.min(worldBounds.minY, minimapViewportRect.y) - 24;
    const maxX = Math.max(worldBounds.maxX, minimapViewportRect.x + minimapViewportRect.w) + 24;
    const maxY = Math.max(worldBounds.maxY, minimapViewportRect.y + minimapViewportRect.h) + 24;
    return {
      minX,
      minY,
      w: Math.max(600, maxX - minX),
      h: Math.max(440, maxY - minY),
    };
  }, [worldBounds, minimapViewportRect]);

  const indigoStroke = darkMode ? '#818cf8' : '#5b5fc7';

  // Reusable hover connection ports (●) + `+` quick-branch buttons on right & bottom of EVERY card
  const renderConnectionPorts = (node: BoardNode) => {
    const isSource = connectingFromId === node.id;
    const isSelected = selectedNodeIds.includes(node.id);
    const showPorts = activeTool === 'connect' || Boolean(connectingFromId);
    const portBase = `absolute top-1/2 -translate-y-1/2 z-20 w-3 h-3 rounded-full border-2 border-white shadow-xs transition-all cursor-crosshair ${
      isSource
        ? 'bg-[#e11d74] scale-125 opacity-100 ring-2 ring-rose-300'
        : showPorts
        ? 'bg-[#5b5fc7] opacity-100 hover:scale-125'
        : 'bg-[#5b5fc7] opacity-0 group-hover:opacity-100 hover:scale-125'
    }`;

    const plusBase = `absolute z-30 w-5 h-5 rounded-full flex items-center justify-center border shadow-xs transition-all cursor-pointer ${
      darkMode
        ? 'bg-slate-900 border-indigo-400/70 text-indigo-300 hover:bg-indigo-500 hover:text-white'
        : 'bg-white border-[#5b5fc7]/70 text-[#5b5fc7] hover:bg-[#5b5fc7] hover:text-white'
    } ${
      isSelected || branchMenu?.nodeId === node.id
        ? 'opacity-100 scale-100'
        : 'opacity-0 group-hover:opacity-100 hover:scale-110'
    }`;

    const onPortClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!connectingFromId) {
        setConnectingFromId(node.id);
        setConnectCursorWorld(clientToWorld(e.clientX, e.clientY));
      } else if (connectingFromId !== node.id) {
        handleCreateConnection(connectingFromId, node.id);
      } else {
        setConnectingFromId(null);
        setConnectCursorWorld(null);
      }
    };

    const renderBranchPopover = (dir: 'right' | 'bottom') => {
      if (branchMenu?.nodeId !== node.id || branchMenu.dir !== dir) return null;
      const posCls =
        dir === 'right'
          ? 'left-[calc(100%+20px)] top-1/2 -translate-y-1/2'
          : 'top-[calc(100%+20px)] left-1/2 -translate-x-1/2';
      const spawnPt = computeBranchCoords(node, dir);
      if (local) return (
        <div
          className={'workbench ca-popup ca-branch ' + posCls}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <CreationChoices choose={(choice) => addLocalCard(choice, spawnPt, node)} />
        </div>
      );
      return (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${posCls} z-50 w-[184px] rounded-xl border shadow-xl p-1 flex flex-col gap-0.5 text-left ${
            darkMode
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-white border-[#dedbd2] text-[#1c1917]'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSpawnPinkNoteAt(spawnPt, node)}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
              darkMode
                ? 'hover:bg-rose-950/70 text-rose-200'
                : 'hover:bg-[#fff0f6] text-[#9d174d]'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 shrink-0" />
            <span>{ui('Pink Note')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              pendingUploadWorldRef.current = spawnPt;
              setBranchMenu(null);
              fileInputRef.current?.click();
            }}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
              darkMode
                ? 'hover:bg-indigo-950/60 text-indigo-300'
                : 'hover:bg-[#f4f5ff] text-[#5b5fc7]'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5 shrink-0" />
            <span>{ui('Upload Media')}</span>
          </button>
        </div>
      );
    };

    return (
      <>
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={onPortClick}
          title={
            connectingFromId
              ? connectingFromId === node.id
                ? ui('Cancel connection')
                : `Connect to ${getNodeDisplayName(node)}`
              : `Connect arrow from ${getNodeDisplayName(node)}`
          }
          aria-label={`Connect left port on ${getNodeDisplayName(node)}`}
          className={`${portBase} -left-1.5`}
        />
        {showPorts ? (
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={onPortClick}
            title={
              connectingFromId
                ? connectingFromId === node.id
                  ? ui('Cancel connection')
                  : `Connect to ${getNodeDisplayName(node)}`
                : `Connect arrow from ${getNodeDisplayName(node)}`
            }
            aria-label={`Connect right port on ${getNodeDisplayName(node)}`}
            className={`${portBase} -right-1.5`}
          />
        ) : (
          <>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setQuickAddMenu(null);
                setBranchMenu((cur) =>
                  cur?.nodeId === node.id && cur.dir === 'right'
                    ? null
                    : { nodeId: node.id, dir: 'right' }
                );
              }}
              title={ui('Add connected note, idea, or AI branch to the right')}
              aria-label={`Branch right from ${getNodeDisplayName(node)}`}
              className={`${plusBase} -right-2.5 top-1/2 -translate-y-1/2`}
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setQuickAddMenu(null);
                setBranchMenu((cur) =>
                  cur?.nodeId === node.id && cur.dir === 'bottom'
                    ? null
                    : { nodeId: node.id, dir: 'bottom' }
                );
              }}
              title={ui('Add connected note, idea, or AI branch below')}
              aria-label={`Branch down from ${getNodeDisplayName(node)}`}
              className={`${plusBase} left-1/2 -translate-x-1/2 -bottom-2.5`}
            >
              <Plus className="w-3 h-3" />
            </button>
            {renderBranchPopover('right')}
            {renderBranchPopover('bottom')}
          </>
        )}
      </>
    );
  };

  // Hover micro-bar for ANY visual option/image/media tile: ✓ Pick · ✕ Cross-out · 💬 Comment · 🔍 Zoom
  const renderTileHoverBar = (node: BoardNode) => (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-2 right-2 z-20 flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-950/85 text-white shadow-md backdrop-blur-xs border border-white/10 transition-opacity ${
        node.selectedByBoss || node.crossedOut
          ? 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
      }`}
    >
      <button
        type="button"
        onClick={() => handleTogglePick(node.id)}
        title={node.selectedByBoss ? ui('Unpick option') : ui('Pick option (✓)')}
        aria-label={node.selectedByBoss ? ui('Unpick option') : ui('Pick option')}
        className={`p-1 rounded-md transition-colors cursor-pointer ${
          node.selectedByBoss
            ? 'bg-[#e11d74] text-white'
            : 'text-slate-200 hover:bg-white/15 hover:text-white'
        }`}
      >
        <Check className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleToggleCrossOut(node.id)}
        title={node.crossedOut ? ui('Restore option') : ui('Cross out option (✕)')}
        aria-label={node.crossedOut ? ui('Restore option') : ui('Cross out option')}
        className={`p-1 rounded-md transition-colors cursor-pointer ${
          node.crossedOut
            ? 'bg-red-600 text-white'
            : 'text-slate-200 hover:bg-white/15 hover:text-white'
        }`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleCommentOnTile(node)}
        title={ui('Add connected pink note beside this tile')}
        aria-label={ui('Comment with pink note')}
        className="p-1 rounded-md text-slate-200 hover:bg-[#e11d74]/85 hover:text-white transition-colors cursor-pointer"
      >
        <MessageSquare className="w-3.5 h-3.5" />
      </button>
      {node.image && (!node.mediaKind || node.mediaKind === 'image') && (
        <button
          type="button"
          onClick={() =>
            openMediaLightbox({
              src: node.image,
              title: node.caption || node.title || 'Canvas image',
              subtitle: node.subtitle,
            })
          }
          title={ui('Zoom in lightbox')}
          aria-label={ui('Zoom image in lightbox')}
          className="p-1 rounded-md text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      )}
      {node.userCreated && (
        <button
          type="button"
          onClick={() => handleDeleteNode(node.id)}
          title={ui('Remove card')}
          aria-label={ui('Remove card')}
          className="p-1 rounded-md text-slate-300 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  return (
    <div ref={panelRef} className="flex-1 flex min-h-0 overflow-hidden">
      {/* Hidden Real File Picker for Drop Media (images, videos, GIFs, audio, 3D models, text) */}
      <input
        ref={fileInputRef}
        type="file"
        aria-label={ui('Add image file')}
        accept={local?'image/png,image/jpeg,image/webp':'image/*,video/*,.gif,.mp4,.webm,.glb,.wav,.mp3,.txt,.md,.json'}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            spawnMediaCardsFromFiles(
              Array.from(e.target.files),
              pendingUploadWorldRef.current ?? undefined
            );
            pendingUploadWorldRef.current = null;
            e.target.value = '';
          }
        }}
      />

      {/* COLLAPSIBLE & RESIZABLE LEFT SIDEBAR: BOARDS / FOLDERS */}
      {!local && sidebarOpen && (
        <>
        <aside
          aria-label={ui('Canvas boards and folders')}
          style={{ width: sidebarWidth }}
          className={`shrink-0 flex flex-col border-r select-none ${
            darkMode
              ? 'bg-slate-950 border-slate-800 text-slate-100'
              : 'bg-[#faf9f5] border-[#e5e2d9] text-[#1c1917]'
          }`}
        >
          {/* Sidebar Header + Collapse */}
          <div
            className={`px-3 pt-3 pb-2 flex items-center justify-between gap-2 border-b ${
              darkMode ? 'border-slate-800/80' : 'border-[#eae7df]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <FolderOpen
                className={`w-3.5 h-3.5 shrink-0 ${
                  darkMode ? 'text-indigo-400' : 'text-[#5b5fc7]'
                }`}
              />
              <span className="text-[12px] font-semibold tracking-tight truncate">
                {activeProject.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              title={ui('Collapse boards sidebar')}
              aria-label={ui('Collapse boards sidebar')}
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                darkMode
                  ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/70'
              }`}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Search Boards & Cards */}
          <div className="px-2.5 pt-2.5 pb-1.5">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] transition-colors ${
                darkMode
                  ? 'bg-slate-900 border-slate-700/90 focus-within:border-indigo-400'
                  : 'bg-white border-[#e2dfd6] focus-within:border-[#5b5fc7]'
              }`}
            >
              <Search
                className={`w-3.5 h-3.5 shrink-0 ${
                  darkMode ? 'text-slate-400' : 'text-stone-400'
                }`}
              />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder={ui('Search boards & cards...')}
                aria-label={ui('Search boards and cards')}
                className={`w-full bg-transparent outline-none text-[12px] ${
                  darkMode
                    ? 'text-slate-100 placeholder:text-slate-400'
                    : 'text-[#1c1917] placeholder:text-stone-400'
                }`}
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  aria-label={ui('Clear search')}
                  className={`p-0.5 rounded cursor-pointer ${
                    darkMode ? 'text-slate-400 hover:text-white' : 'text-stone-400 hover:text-stone-800'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Boards / Folders List */}
          <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-1">
            <div
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                darkMode ? 'text-slate-400' : 'text-stone-500'
              }`}
            >
              {ui('Boards (')}{gameBoards.length})
            </div>

            {filteredBoards.map(({ board, matchingNodes }) => {
              const isActive = board.id === activeBoardId;
              const pickedCount = board.nodes.filter((n) => n.selectedByBoss).length;
              return (
                <div key={board.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => handleSelectBoard(board.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] transition-colors cursor-pointer ${
                      isActive
                        ? darkMode
                          ? 'bg-indigo-500/20 text-white font-semibold border border-indigo-400/40'
                          : 'bg-[#eeeffd] text-[#2e3192] font-semibold border border-[#d6d9ff]'
                        : darkMode
                        ? 'text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent'
                        : 'text-stone-700 hover:bg-stone-200/60 hover:text-stone-950 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{board.name}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {pickedCount > 0 && (
                        <span
                          title={`${pickedCount} picked`}
                          className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tabular-nums leading-none ${
                            darkMode
                              ? 'bg-rose-500/25 text-rose-200'
                              : 'bg-[#fff0f6] text-[#be185d] border border-[#f5bfd6]'
                          }`}
                        >
                          ✓{pickedCount}
                        </span>
                      )}
                      <span
                        className={`text-[10.5px] tabular-nums ${
                          isActive
                            ? darkMode
                              ? 'text-indigo-200'
                              : 'text-[#5b5fc7]'
                            : darkMode
                            ? 'text-slate-500'
                            : 'text-stone-400'
                        }`}
                      >
                        {board.nodes.length}
                      </span>
                    </span>
                  </button>

                  {/* Show direct card hits when searching */}
                  {sidebarSearchTrim && matchingNodes.length > 0 && (
                    <div className="pl-3 pr-1 space-y-0.5 pb-1">
                      {matchingNodes.slice(0, 4).map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => handleSelectBoard(board.id, hit)}
                          className={`w-full text-left px-2 py-1 rounded-md text-[11px] truncate cursor-pointer transition-colors ${
                            darkMode
                              ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              : 'text-stone-600 hover:bg-stone-200/70 hover:text-stone-900'
                          }`}
                        >
                          ✦ {getNodeDisplayName(hit)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredBoards.length === 0 && (
              <div
                className={`px-2.5 py-3 text-[11.5px] ${
                  darkMode ? 'text-slate-400' : 'text-stone-500'
                }`}
              >
                {ui('No matching boards or cards.')}
              </div>
            )}

            {!local&&<button className="studio-mini w-full justify-center" onClick={onDemoFlow}>{ui('Flow and rules demo')}</button>}
            {/* + New Board Inline Creator */}
            <div className="pt-1.5">
              {creatingBoard ? (
                <div
                  className={`p-2 rounded-lg border space-y-1.5 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700'
                      : 'bg-white border-[#ddd9ce] shadow-2xs'
                  }`}
                >
                  <input
                    type="text"
                    autoFocus
                    aria-label={ui('New board name')} maxLength={160} value={newBoardName}
                    onChange={(e) => setNewBoardName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateNewBoard();
                      if (e.key === 'Escape') {
                        setCreatingBoard(false);
                        setNewBoardName('');
                      }
                    }}
                    placeholder={ui('Board name (e.g. Boss Arena)...')}
                    className={`w-full bg-transparent text-[12px] outline-none ${
                      darkMode
                        ? 'text-white placeholder:text-slate-400'
                        : 'text-stone-900 placeholder:text-stone-400'
                    }`}
                  />
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingBoard(false);
                        setNewBoardName('');
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                        darkMode
                          ? 'text-slate-300 hover:bg-slate-800'
                          : 'text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      {ui('Cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateNewBoard}
                      className="px-2 py-0.5 rounded bg-[#5b5fc7] hover:bg-[#4c50b5] text-white text-[11px] font-medium cursor-pointer"
                    >
                      {ui('Create')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingBoard(true)}
                  className={`w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white hover:bg-slate-900'
                      : 'border-[#d6d2c7] text-stone-600 hover:border-[#5b5fc7] hover:text-[#2e3192] hover:bg-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{ui('New Board')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Subtle Helpful Reminder Card at Bottom of Sidebar */}
          <div className="p-2.5">
            <div
              className={`rounded-xl border p-2.5 text-[11px] leading-[1.45] ${
                darkMode
                  ? 'bg-indigo-950/45 border-indigo-500/30 text-indigo-100'
                  : 'bg-[#f4f5ff] border-[#d9ddff] text-[#373a6d]'
              }`}
            >
              <div className="flex items-center gap-1 font-semibold mb-1 text-[10.5px]">
                <Sparkles
                  className={`w-3 h-3 shrink-0 ${
                    darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'
                  }`}
                />
                <span>{ui('Got a new idea?')}</span>
              </div>
              <p className="opacity-90">
                {ui('Create a board for a character, scene or boss. Drop in references and queue a note to review locally.')}
              </p>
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
          ariaLabel={ui('Resize boards sidebar')}
        />
        </>
      )}

      {/* FULL-WIDTH SPATIAL IDEAS CANVAS (Warm off-white paper dot-grid / Rich slate Dark Mode) */}
      <div
        ref={viewportRef}
        data-peer-board={local ? currentBoard.id : undefined}
        tabIndex={0}
        aria-label={ui('Ideas canvas')}
        onPaste={(event) => {
          if (event.target !== event.currentTarget || !event.clipboardData.files.length) return;
          event.preventDefault();
          spawnMediaCardsFromFiles(Array.from(event.clipboardData.files));
        }}
        onMouseDown={handleCanvasBackgroundMouseDown}
        onDoubleClick={handleCanvasBackgroundDoubleClick}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={() => handleCanvasMouseUp()}
        onWheel={handleWheel}
        onDragOver={handleViewportDragOver}
        onDragLeave={handleViewportDragLeave}
        onDrop={handleViewportDrop}
        style={{
          backgroundColor: darkMode ? 'var(--canvas-bg)' : '#f6f5f0',
          backgroundImage: darkMode
            ? 'radial-gradient(var(--canvas-dot) 1.1px, transparent 1.1px)'
            : 'radial-gradient(#d7d4cb 1.05px, transparent 1.05px)',
          backgroundSize: '20px 20px',
        }}
        className={`relative flex-1 min-w-0 h-full overflow-hidden select-none ${
          activeTool === 'pan' || spacePressed
            ? 'cursor-grab active:cursor-grabbing'
            : isDrawingToolActive || activeTool === 'connect' || Boolean(connectingFromId)
            ? 'cursor-crosshair'
            : 'cursor-default'
        }`}
      >
        {/* Drag-and-Drop Overlay Highlight */}
        {isFileDragOver && (
          <div className="absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-[#5b5fc7] bg-[#5b5fc7]/10 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-[#111827] text-white text-[13px] font-semibold shadow-lg flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-indigo-300" />
              <span>{ui(local ? 'Drop an image · PNG, JPEG, WebP' : 'Drop images, videos, GIFs, or files anywhere on the board')}</span>
            </div>
          </div>
        )}

        {/* Top Canvas Bar: Collapsed Sidebar Toggle + Current Board Pill (left) | ✦ Iterate + Queue + Game Bible + Fit All (right) */}
        <div
          data-compact={local && viewportSize.w < 680 ? 'true' : undefined}
          className="canvas-heading absolute top-3 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="pointer-events-auto flex flex-wrap min-w-0 max-w-full items-center gap-1.5">
            {!local && !sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title={ui('Open boards sidebar')}
                aria-label={ui('Open boards sidebar')}
                className={`p-1.5 rounded-xl border shadow-xs transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                    : 'bg-white/95 border-[#e4e2da] text-[#1c1917] hover:bg-stone-50'
                }`}
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-xs backdrop-blur-sm text-[12px] whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                  : 'bg-white/95 border-[#e4e2da] text-[#1c1917]'
              }`}
            >
              {ancestry.length > 1 && (
                <span className="bt-crumb" title={ancestry.map((b) => b.title).join(' / ')}>
                  {ancestry.slice(-3, -1).map((b) => (
                    <span key={b.id}>
                      <button type="button" onClick={() => handleSelectBoard(b.id)}>{b.title}</button> /
                    </span>
                  ))}
                </span>
              )}
              {local && renaming ? (
                <input
                  autoFocus
                  aria-label={ui('Board name')}
                  className="w-40 outline-none"
                  maxLength={160}
                  value={currentBoard.name}
                  onChange={(e) =>
                    updateCurrentBoard((b) => ({ ...b, name: e.target.value }), 'board:' + activeBoardId)
                  }
                  onBlur={() => rename(false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') rename(false);
                  }}
                />
              ) : local ? (
                <button
                  className="board-rename font-semibold cursor-text max-w-[200px] truncate"
                  title={ui('Rename board')}
                  onClick={() => rename(true)}
                >
                  {currentBoard.name || ui('Untitled board')}
                </button>
              ) : (
                <span className="font-semibold whitespace-nowrap">{currentBoard.name}</span>
              )}
              <span data-card-count
                className={`text-[11px] tabular-nums whitespace-nowrap ${
                  darkMode ? 'text-slate-400' : 'text-stone-500'
                }`}
              >
                · {nodes.length} {ui(nodes.length === 1 ? 'card' : 'cards')}
              </span>
              {(viewportSize.w >= 680 || !local) && nodes.some((n) => n.selectedByBoss) && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums leading-none whitespace-nowrap ${
                    darkMode
                      ? 'bg-rose-500/25 text-rose-200'
                      : 'bg-[#fff0f6] text-[#be185d] border border-[#f5bfd6]'
                  }`}
                >
                  ✓ {nodes.filter((n) => n.selectedByBoss).length} {ui('picked')}
                </span>
              )}
              {!local && <span
                title={ui('Demo · changes are temporary')}
                className={`inline-flex items-center gap-1 pl-1.5 border-l text-[10.5px] font-medium whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 text-emerald-300'
                    : 'border-[#e4e2da] text-emerald-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>{ui('Demo')}</span>
              </span>}
            </div>
            {local && onOpenGameBible && (
              <BoardLinks key={activeBoardId} local={local} from="board" id={activeBoardId} open={onOpenGameBible}/>
            )}
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {!local && onOpenGameBible && (
              <button
                type="button"
                onClick={() => onOpenGameBible()}
                title={ui('Open visual Game Bible document')} style={panelWidth<680?{display:"none"}:undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                    : 'bg-white/95 border-[#e4e2da] text-[#1c1917] hover:bg-stone-50'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 opacity-80" />
                <span>{ui('Game Bible →')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={fitAll}
              aria-label={ui('Fit All')}
              title={ui('Fit all cards on this board into view')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                  : 'bg-white/95 border-[#e4e2da] text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5 opacity-80" />
              {panelWidth>700&&<span>{ui('Fit All')}</span>}
            </button>

            <button
              type="button"
              onClick={() => local
                ? local.boardPanel({ board: activeBoardId, screen: 'example' })
                : setShowThariqModal(true)
              }
              title={ui(local?'Canvas guide':'View a local canvas example')}
              aria-label={ui(local?'Canvas guide':'Canvas example')} style={panelWidth<960?{display:"none"}:undefined}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900/90 border-slate-700/90 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'bg-white/90 border-[#e4e2da] text-stone-600 hover:text-stone-900 hover:bg-stone-50'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 opacity-80" />
              <span>{ui(local?'Canvas guide':'Canvas example')}</span>
            </button>
          </div>
        </div>

        {local && !nodes.length && !strokes.length && !quickAddMenu && !isDrawingToolActive && (
          <div className="workbench ca-empty" onMouseDown={(e) => e.stopPropagation()}>
            <h2>{ui('Start a board')}</h2>
            <CreationChoices choose={(choice) => addLocalCard(choice)} />
          </div>
        )}
        {/* Active Mode Hint Pill (Connect / Draw) */}
        {(connectingFromId || activeTool === 'connect' || isDrawingToolActive) && (
          <div className="absolute top-[56px] left-1/2 -translate-x-1/2 z-40 pointer-events-none px-3 py-1 rounded-full bg-[#111827]/95 border border-slate-700 text-white text-[11px] font-medium shadow-md">
            {connectingFromId
              ? ui('Click any card or ● port to finish arrow · Esc to cancel')
              : activeTool === 'connect'
              ? ui('Connect mode: click card A → card B to link · Esc to exit')
              : `Drawing (${activeTool}) above cards · Ctrl+Z to undo · Esc to select`}
          </div>
        )}

        {/* Transformed Spatial Canvas Plane */}
        <div
          className="absolute inset-0 origin-top-left"
          data-peer-plane={local ? '' : undefined}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
          }}
        >
          {local&&currentBoard.template==='custom'&&currentBoard.lanes?.map((label,i)=>{
            const dx=Math.max(364,...nodes.map(n=>n.w+44));
            const y=Math.min(0,...nodes.map(n=>n.y))-66;
            return <div className="cx-lane" key={i} style={{left:dx*i-14,top:y,width:dx-16,height:Math.max(560,...nodes.map(n=>n.y+estimateNodeHeight(n)+65))-y}}>
              <b>{label}</b> <span>{nodes.filter(n=>Math.round(n.x/dx)===i).length}</span></div>
          })}
          {/* INFINITE 4-QUADRANT ULTRA-CLEAN THIN SOLID INDIGO BRANCHING ARROWS */}
          <svg
            width={50000}
            height={50000}
            viewBox="-25000 -25000 50000 50000"
            style={{ left: -25000, top: -25000 }}
            className="absolute pointer-events-none overflow-visible z-10"
          >
            <defs>
              <marker
                id="thariq-arrow"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.4 L 9 5 L 0 8.6 z" fill={indigoStroke} />
              </marker>
            </defs>

            {visibleEdges.map((edge) => (
              <path
                key={edge.id}
                d={edge.d}
                fill="none"
                stroke={indigoStroke}
                strokeWidth={1.5}
                strokeOpacity={0.86}
                markerEnd="url(#thariq-arrow)"
              />
            ))}

            {connectingPreviewLine && (
              <line
                x1={connectingPreviewLine.x1}
                y1={connectingPreviewLine.y1}
                x2={connectingPreviewLine.x2}
                y2={connectingPreviewLine.y2}
                stroke={indigoStroke}
                strokeWidth={1.75}
                markerEnd="url(#thariq-arrow)"
              />
            )}
          </svg>

          {/* Canvas Cards */}
          {visibleNodes.map((record) => {
            const node = record.blob ? {...record, image: urls[record.blob]} : record;
            const isSelected = selectedNodeIds.includes(node.id);
            const isConnectingSource = connectingFromId === node.id;

            const badge = local && node.localCard
              ? <ActivityBadge w={local} card={node.localCard} active={isSelected} />
              : null;
            const pictures = local && node.localCard?.attachments?.length
              ? <CardPictures w={local} card={node.localCard} />
              : null;
            if(local&&node.reference){
              return <div key={node.id} data-card-box={node.id} data-source={node.reference} data-instance={node.id}
                style={{left:node.x,top:node.y,width:node.w}} className={'cx-reference workbench group absolute '+(isSelected||isConnectingSource?'picked':'')}
                onMouseDown={e=>handleNodeMouseDown(e,node)} onClick={e=>handleNodeClick(e,node)}>
                {renderConnectionPorts(node)}{badge}
                <ObjectCard w={local} preview={previews[node.id]} source={node.reference} note={node.body??''} timing={node.timing} image={node.blob}
                  update={body=>handleUpdateNodeField(node.id,{body})}
                  select={()=>setSelectedNodeIds([node.id])}
                  remove={()=>handleDeleteNode(node.id)}
                  open={(kind,id)=>onOpenSource?.(kind,id)}/>{pictures}
              </div>
            }
            // Pink note
            if (node.kind === 'human_prompt' || node.customKind === 'sticky_note') {
              const isEditing = editingNoteId === node.id;
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingNoteId(node.id);
                  }}
                  style={{ left: node.x, top: node.y, width: node.w }}
                  data-card-box={node.id}
                  className={`cx-pink group absolute rounded-xl border px-3.5 pt-3 pb-8 shadow-xs transition-all cursor-grab active:cursor-grabbing ${
                    darkMode
                      ? 'bg-rose-950/60 border-rose-500/80 text-rose-100'
                      : 'bg-[#fff0f6] border-[#e11d74] text-[#9d174d]'
                  } ${
                    isSelected || isConnectingSource || isEditing
                      ? 'ring-2 ring-[#e11d74]/40 shadow-md'
                      : 'hover:shadow-sm'
                  }`}
                >
                  {renderConnectionPorts(node)}{badge}

                  {node.userCreated && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNode(node.id);
                      }}
                      title={ui('Delete pink note')}
                      aria-label={ui('Delete pink note')}
                      className={`absolute top-2 right-2 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer ${
                        darkMode
                          ? 'text-rose-300 hover:bg-rose-900/70'
                          : 'text-[#be185d] hover:bg-rose-200/60'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  <CanvasWriter text={node.body ?? ''} label={ui('Note')} active={isEditing}
                    placeholder={ui('Click to write note...')}
                    select={() => { setSelectedNodeIds([node.id]); setEditingNoteId(node.id); }}
                    autoFocus={isEditing} blur={() => setEditingNoteId(null)}
                    send={() => handleAskAiFromPinkNote(node, 'bottom')}
                    update={(body) => handleUpdateNodeField(node.id,{body})} />

                  {/* Inline ✦ Queue note button right inside the pink block (sends note + Picks ✓ + Cross-outs ✕ + marks!) */}
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAskAiFromPinkNote(node, 'bottom');
                    }}
                    title={ui('Queue this note, picks, cross-outs, marks and connected cards locally (Ctrl+Enter)')}
                    className={`absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold shadow-xs transition-all cursor-pointer ${
                      node.noteQueued
                        ? 'opacity-100 bg-emerald-600 text-white'
                        : isEditing || isSelected
                          ? 'opacity-100 bg-[#e11d74] hover:bg-[#be185d] text-white'
                          : 'opacity-70 group-hover:opacity-100 bg-[#e11d74]/14 hover:bg-[#e11d74] text-[#9d174d] hover:text-white dark:bg-rose-500/25 dark:text-rose-100 dark:hover:bg-rose-500'
                    }`}
                  >
                    {node.noteQueued ? (
                      <>
                        <Check className="w-2.5 h-2.5" />
                        <span>{ui('Queued locally')}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{ui('Queue note')}</span>
                      </>
                    )}
                  </button>
                  {pictures}
                </div>
              );
            }

            // 2. USER EDITABLE IDEA CARD
            if (node.customKind === 'idea_card') {
              const linkedArt=previews[node.id];
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  style={{ left: node.x, top: node.y, width: node.w }}
                  data-card-box={node.id}
                  className={`cx-idea group absolute rounded-xl border px-3.5 py-3 shadow-xs cursor-grab active:cursor-grabbing transition-colors ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#dedbd2] text-[#1c1917]'
                  } ${
                    isSelected || isConnectingSource ? 'ring-2 ring-[#5b5fc7]/50 border-[#5b5fc7]' : ''
                  }`}
                >
                  {renderConnectionPorts(node)}{badge}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide ${
                        darkMode ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      <Lightbulb className="w-3 h-3" />
                      <span>{ui('Idea Card')}</span>
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNode(node.id);
                      }}
                      title={ui('Delete idea card')}
                      aria-label={ui('Delete idea card')}
                      className={`p-0.5 rounded cursor-pointer ${
                        darkMode
                          ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                          : 'text-stone-400 hover:text-stone-900 hover:bg-stone-100'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    autoFocus={autoFocusNodeId === node.id}
                    onFocus={() => {
                      if(local&&!selectedNodeIds.includes(node.id))setSelectedNodeIds([node.id]);
                      if (autoFocusNodeId === node.id) setAutoFocusNodeId(null);
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    maxLength={160} aria-label={ui('Card name')} value={node.title || ''}
                    onChange={(e) => handleUpdateNodeField(node.id, { title: e.target.value })}
                    placeholder={ui('Idea title...')}
                    className={`w-full bg-transparent text-[13px] font-semibold outline-none border-b pb-1 mb-1.5 ${
                      darkMode
                        ? 'border-slate-700 text-white placeholder:text-slate-500'
                        : 'border-stone-200 text-stone-900 placeholder:text-stone-400'
                    }`}
                  />
                  {linkedArt&&<img src={linkedArt} draggable={false} alt={ui('Linked asset')} style={{float:'right',objectFit:'contain',width:'36%',height:69}}/>}
                  <CanvasWriter text={node.body ?? ''} label={ui('Content')}
                    active={isSelected && selectedNodeIds.length === 1}
                    placeholder={ui('Describe the mechanic, visual vibe, or direction...')}
                    select={() => { setEditingNoteId(null); setSelectedNodeIds([node.id]); }}
                    update={(body) => handleUpdateNodeField(node.id,{body})} />
                  {pictures}
                </div>
              );
            }

            // 3. THARIQ SOFT LAVENDER ✦ AI READBACK / CRITIQUE CARD
            if (node.kind === 'ai_note') {
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  style={{ left: node.x, top: node.y, width: node.w }}
                  data-card-box={node.id}
                  className={`cx-agent group absolute rounded-xl border px-4 py-3.5 shadow-xs cursor-grab active:cursor-grabbing transition-colors ${
                    darkMode
                      ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-50'
                      : 'bg-[#f4f5ff] border-[#d9ddff] text-[#23264d]'
                  } ${
                    isSelected || isConnectingSource
                      ? 'ring-2 ring-[#5b5fc7]/45 border-[#5b5fc7]'
                      : 'hover:border-[#b9c0ff] dark:hover:border-indigo-400/60'
                  }`}
                >
                  {renderConnectionPorts(node)}{badge}
                  {/* Tiny Indigo ✦ Star in Top-Right Corner */}
                  <div className="absolute top-2.5 right-3 flex items-center gap-1.5">
                    {node.userCreated && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node.id);
                        }}
                        title={ui('Remove card')}
                        aria-label={ui('Remove AI iteration card')}
                        className={`p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer ${
                          darkMode
                            ? 'text-indigo-300 hover:bg-indigo-900/70'
                            : 'text-[#5b5fc7] hover:bg-indigo-100'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <span
                      aria-hidden="true"
                      className={`text-[13px] leading-none font-semibold ${
                        darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'
                      }`}
                    >
                      ✦
                    </span>
                  </div>

                  {node.isIterationPreview && (
                    <div
                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold mb-1.5 px-2 py-0.5 rounded-full ${
                        darkMode
                          ? 'bg-indigo-500/25 text-indigo-200'
                          : 'bg-white/90 text-[#4548a8] border border-[#d6d9ff]'
                      }`}
                    >
                      <span>{node.title || ui('✦ Next Iteration · Queued for AI')}</span>
                    </div>
                  )}

                  <CanvasText text={node.body ?? ''} className="pr-5" />

                  {node.aiQuestions && node.aiQuestions.length > 0 && (
                    <div
                      className={`mt-2.5 pt-2 border-t space-y-1 text-[12px] leading-[1.45] ${
                        darkMode
                          ? 'border-indigo-400/25 text-indigo-200'
                          : 'border-[#dce0ff] text-[#3c4074]'
                      }`}
                    >
                      <div
                        className={`text-[10.5px] font-semibold uppercase tracking-wide ${
                          darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'
                        }`}
                      >
                        {ui('Questions')}
                      </div>
                      {node.aiQuestions.map((q, idx) => (
                        <div key={idx} className="flex gap-1.5">
                          <span className="font-semibold tabular-nums shrink-0">{idx + 1}.</span>
                          <CanvasText text={q} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            // 4. SKETCH A LEVEL / BEFORE-AFTER 1:1 COMPARISON CARD (Preserves Gameplay overlay toggle!)
            if (node.kind === 'sketch_to_world') {
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  style={{ left: node.x, top: node.y, width: node.w }}
                  className={`group absolute rounded-2xl border shadow-sm overflow-hidden cursor-grab active:cursor-grabbing transition-colors ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e2dfd7] text-[#1c1917]'
                  } ${
                    isSelected || isConnectingSource
                      ? 'border-[#5b5fc7] ring-2 ring-[#5b5fc7]/25'
                      : 'hover:border-[#c9c5ba] dark:hover:border-slate-500'
                  }`}
                >
                  {renderConnectionPorts(node)}{badge}
                  <div
                    className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
                      darkMode
                        ? 'bg-slate-950/60 border-slate-800'
                        : 'bg-[#faf9f5] border-[#ebe8e0]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-[12px] font-semibold truncate ${
                          darkMode ? 'text-slate-100' : 'text-[#1c1917]'
                        }`}
                      >
                        {node.title}
                      </span>
                      {node.badge && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10.5px] font-medium shrink-0 ${
                            darkMode ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {node.badge}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowGameplayOverlay((v) => !v);
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                        showGameplayOverlay
                          ? 'bg-[#5b5fc7] border-[#5b5fc7] text-white'
                          : darkMode
                          ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                          : 'bg-white border-[#dfdcd3] text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Gameplay overlay</span>
                    </button>
                  </div>

                  <div className="p-2.5 grid grid-cols-2 gap-2.5 relative">
                    <div
                      className={`relative aspect-[16/10] rounded-xl overflow-hidden border ${
                        darkMode
                          ? 'border-slate-700 bg-slate-950'
                          : 'border-[#e5e2d9] bg-stone-100'
                      }`}
                    >
                      {local && node.blob && !node.image && <span className="text-xs p-2">{node.image===''?ui('Cannot read image'):ui('Loading…')}</span>}
                      {node.image && (
                        <img
                          src={node.image}
                          alt="Before sketch"
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            openMediaLightbox({
                              src: node.image,
                              title: `${node.title} (Before)`,
                              subtitle: node.subtitle,
                            });
                          }}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-medium">
                        {gameId === 'space-hoops' ? 'Initial court' : '20s flat sketch'}
                      </span>
                    </div>

                    <div
                      className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full border shadow-xs flex items-center justify-center ${
                        darkMode
                          ? 'bg-slate-800 border-slate-600 text-slate-100'
                          : 'bg-white border-[#e2dfd7] text-stone-800'
                      }`}
                    >
                      <ArrowRight className="w-3 h-3" />
                    </div>

                    <div
                      className={`relative aspect-[16/10] rounded-xl overflow-hidden border ${
                        darkMode ? 'border-slate-700 bg-slate-950' : 'border-[#e5e2d9] bg-slate-900'
                      }`}
                    >
                      {node.secondaryImage && (
                        <img
                          src={node.secondaryImage}
                          alt={node.secondaryLabel || '1:1 Painted World'}
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            openMediaLightbox({
                              src: node.secondaryImage,
                              title: node.secondaryLabel || node.title || 'Painted World',
                              subtitle: node.subtitle,
                            });
                          }}
                          className={`w-full h-full object-cover ${
                            silhouetteMode ? 'grayscale contrast-200 brightness-75' : ''
                          }`}
                        />
                      )}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-medium">
                        {node.secondaryLabel || '1:1 painted world'}
                      </span>

                      {showGameplayOverlay && (
                        <svg
                          viewBox="0 0 160 100"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <path
                            d="M 10 68 Q 52 62 76 48 T 148 38"
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="3"
                            strokeDasharray="6 4"
                          />
                          <circle
                            cx="48"
                            cy="44"
                            r="6"
                            fill="#22c55e"
                            fillOpacity="0.85"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="96"
                            cy="64"
                            r="6"
                            fill="#22c55e"
                            fillOpacity="0.85"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="116"
                            cy="36"
                            r="6"
                            fill="#22c55e"
                            fillOpacity="0.85"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <rect x="6" y="58" width="26" height="12" rx="3" fill="#ef4444" />
                          <text
                            x="19"
                            y="67"
                            fontSize="6.5"
                            fill="#fff"
                            textAnchor="middle"
                            fontWeight="700"
                          >
                            {gameId === 'space-hoops' ? 'KEY' : 'SPAWN'}
                          </text>
                          <rect x="128" y="24" width="26" height="12" rx="3" fill="#f59e0b" />
                          <text
                            x="141"
                            y="33"
                            fontSize="6.5"
                            fill="#fff"
                            textAnchor="middle"
                            fontWeight="700"
                          >
                            {gameId === 'space-hoops' ? 'RIM' : 'GOAL'}
                          </text>
                        </svg>
                      )}
                    </div>
                  </div>

                  <div
                    className={`px-3.5 py-1.5 border-t flex items-center justify-between text-[11px] ${
                      darkMode
                        ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                        : 'bg-[#faf9f5] border-[#ebe8e0] text-stone-600'
                    }`}
                  >
                    <span className="truncate">{node.subtitle}</span>
                    {node.codexActionTag && (
                      <span
                        className={`font-medium shrink-0 ml-2 ${
                          darkMode ? 'text-emerald-300' : 'text-emerald-700'
                        }`}
                      >
                        {node.codexActionTag}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            // 5. FRAMELESS EDGE-TO-EDGE OPTION / MEDIA / ANIMATED SPRITE TILE WITH `✦ caption` BELOW
            const isVideo = node.mediaKind === 'video';
            const isNonVisualFile =
              node.mediaKind === 'audio' ||
              node.mediaKind === 'model' ||
              node.mediaKind === 'file';

            return (
              <div
                key={node.id}
                onMouseDown={(e) => handleNodeMouseDown(e, node)}
                onClick={(e) => handleNodeClick(e, node)}
                style={{ left: node.x, top: node.y, width: node.w }}
                data-card-box={node.id}
                className="group absolute cursor-grab active:cursor-grabbing"
              >
                {renderConnectionPorts(node)}{badge}

                {/* Frameless Edge-to-Edge Artwork Container */}
                <div
                  className={`relative rounded-xl overflow-hidden shadow-sm transition-all ${
                    node.selectedByBoss
                      ? 'ring-[2.5px] ring-[#e11d74] shadow-md'
                      : isSelected || isConnectingSource
                      ? 'ring-2 ring-[#5b5fc7]'
                      : darkMode
                      ? 'ring-1 ring-white/12 hover:ring-white/25'
                      : 'ring-1 ring-black/10 hover:ring-black/20'
                  } ${node.crossedOut ? 'opacity-55' : ''}`}
                >
                  {/* Persistent Magenta ✓ Badge when Picked */}
                  {node.selectedByBoss && (
                    <span
                      title={ui('Picked option')}
                      className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-[#e11d74] text-white shadow-md flex items-center justify-center group-hover:opacity-0 transition-opacity pointer-events-none"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                    </span>
                  )}

                  {/* Hover Micro-Bar: ✓ Pick · ✕ Cross-out · 💬 Comment · 🔍 Zoom */}
                  {renderTileHoverBar(node)}

                  {/* Tile Visual Content */}
                  {node.animatedSprite ? (
                    <AnimatedSpriteStage
                      config={node.animatedSprite}
                      title={node.title || ui('Animated sprite')}
                      silhouetteMode={silhouetteMode}
                      crossedOut={node.crossedOut}
                      darkMode={darkMode}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        openMediaLightbox({
                          src: node.animatedSprite?.src,
                          title: node.title || 'Walk cycle sprite sheet',
                          subtitle: node.subtitle,
                        });
                      }}
                    />
                  ) : isVideo && node.image ? (
                    <div className="relative aspect-[16/10] bg-black overflow-hidden">
                      <video
                        src={node.image}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-medium">
                        <Film className="w-3 h-3" />
                        <span>{ui('VIDEO')}</span>
                      </span>
                    </div>
                  ) : isNonVisualFile ? (
                    <div
                      className={`aspect-[16/10] flex flex-col items-center justify-center gap-2 p-4 ${
                        darkMode ? 'bg-slate-900 text-slate-200' : 'bg-white text-stone-800'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                          darkMode
                            ? 'bg-indigo-500/20 text-indigo-300'
                            : 'bg-[#f4f5ff] text-[#5b5fc7]'
                        }`}
                      >
                        {node.mediaKind === 'audio' ? (
                          <Music className="w-5 h-5" />
                        ) : node.mediaKind === 'model' ? (
                          <Box className="w-5 h-5" />
                        ) : (
                          <FileText className="w-5 h-5" />
                        )}
                      </div>
                      <div className="text-[12px] font-semibold text-center truncate max-w-full">
                        {node.title}
                      </div>
                      {node.fileSizeLabel && (
                        <div
                          className={`text-[10.5px] ${
                            darkMode ? 'text-slate-400' : 'text-stone-500'
                          }`}
                        >
                          {node.fileSizeLabel}
                        </div>
                      )}
                      {node.mediaKind === 'audio' && node.image && (
                        <audio
                          controls
                          src={node.image}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full h-7 mt-1"
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      className={`relative aspect-[16/10] overflow-hidden ${
                        node.imageFit === 'contain'
                          ? darkMode
                            ? 'bg-slate-900/90 p-2'
                            : 'bg-[#efede6] p-2'
                          : darkMode
                          ? 'bg-slate-900'
                          : 'bg-stone-200/70'
                      }`}
                    >
                      {local && node.blob && !node.image && <span className="text-xs p-2">{node.image===''?ui('Cannot read image'):ui('Loading…')}</span>}
                      {node.image && (
                        <img
                          src={node.image}
                          alt={node.caption || node.title || ui('Option artwork')}
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            openMediaLightbox({
                              src: node.image,
                              title: node.caption || node.title || 'Option artwork',
                              subtitle: node.subtitle,
                            });
                          }}
                          className={`w-full h-full ${
                            node.imageFit === 'contain' ? 'object-contain' : 'object-cover'
                          } ${
                            node.crossedOut
                              ? 'grayscale-[50%]'
                              : silhouetteMode
                              ? 'grayscale contrast-200 brightness-75'
                              : ''
                          }`}
                        />
                      )}

                      {/* Subtle Hand-Drawn Red Focus Circle Markup when present */}
                      {node.redCircle && !node.crossedOut && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <path
                            d={`M ${node.redCircle.cxPct - node.redCircle.rPct} ${node.redCircle.cyPct}
                                C ${node.redCircle.cxPct - node.redCircle.rPct} ${
                              node.redCircle.cyPct - node.redCircle.rPct * 1.25
                            },
                                  ${node.redCircle.cxPct + node.redCircle.rPct * 1.1} ${
                              node.redCircle.cyPct - node.redCircle.rPct * 1.15
                            },
                                  ${node.redCircle.cxPct + node.redCircle.rPct} ${
                              node.redCircle.cyPct + 2
                            }
                                C ${node.redCircle.cxPct + node.redCircle.rPct * 0.95} ${
                              node.redCircle.cyPct + node.redCircle.rPct * 1.25
                            },
                                  ${node.redCircle.cxPct - node.redCircle.rPct * 1.05} ${
                              node.redCircle.cyPct + node.redCircle.rPct * 1.05
                            },
                                  ${node.redCircle.cxPct - node.redCircle.rPct + 3} ${
                              node.redCircle.cyPct - 4
                            }`}
                            fill="rgba(225, 29, 116, 0.08)"
                            stroke="#e11d74"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}

                      {/* Thariq-style Bold Crimson SVG ✕ Diagonal Cross */}
                      {node.crossedOut && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <line
                            x1="10"
                            y1="12"
                            x2="90"
                            y2="88"
                            stroke="#dc2626"
                            strokeWidth="4.2"
                            strokeLinecap="round"
                            strokeOpacity="0.9"
                          />
                          <line
                            x1="90"
                            y1="12"
                            x2="10"
                            y2="88"
                            stroke="#dc2626"
                            strokeWidth="4.2"
                            strokeLinecap="round"
                            strokeOpacity="0.9"
                          />
                        </svg>
                      )}
                    </div>
                  )}
                </div>

                {/* Clean Muted `✦ caption` Line Below Frameless Artwork */}
                <div className="mt-1.5 px-0.5 flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`text-[11px] shrink-0 ${
                      node.selectedByBoss
                        ? 'text-[#e11d74]'
                        : darkMode
                        ? 'text-indigo-400'
                        : 'text-[#5b5fc7]'
                    }`}
                  >
                    ✦
                  </span>
                  {node.customKind === 'image_ref' ? (
                    <input
                      type="text"
                      autoFocus={autoFocusNodeId === node.id}
                      onFocus={() => {
                        if(local&&!selectedNodeIds.includes(node.id))setSelectedNodeIds([node.id]);
                      if (autoFocusNodeId === node.id) setAutoFocusNodeId(null);
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      maxLength={160} aria-label={ui('Image title')} value={node.caption || ''}
                      onChange={(e) => handleUpdateNodeField(node.id, { caption: e.target.value })}
                      placeholder={ui('Add caption...')}
                      className={`w-full bg-transparent text-[11.5px] font-medium outline-none ${
                        darkMode
                          ? 'text-slate-200 placeholder:text-slate-500'
                          : 'text-stone-700 placeholder:text-stone-400'
                      }`}
                    />
                  ) : (
                    <span
                      className={`text-[11.5px] font-medium truncate ${
                        node.crossedOut
                          ? darkMode
                            ? 'line-through text-slate-500'
                            : 'line-through text-stone-400'
                          : darkMode
                          ? 'text-slate-300'
                          : 'text-stone-600'
                      }`}
                    >
                      {node.caption || node.title}
                    </span>
                  )}
                </div>
                {pictures}
                {local && node.blob && (
                  <div className="cx-image-caption">
                    <CanvasWriter
                      label={ui('Image caption')}
                      text={node.body ?? ''}
                      placeholder={ui('Add a note…')}
                      active={isSelected && selectedNodeIds.length === 1}
                      select={() => setSelectedNodeIds([node.id])}
                      update={(body) => handleUpdateNodeField(node.id, { body })}
                    />
                  </div>
                )}
              </div>
            );
          })}

          {/* Marquee Multi-Select Rectangle */}
          {marqueeBox && (
            <div
              className="absolute pointer-events-none z-30 border border-[#5b5fc7] bg-[#5b5fc7]/12 rounded-sm"
              style={{
                left: Math.min(marqueeBox.x1, marqueeBox.x2),
                top: Math.min(marqueeBox.y1, marqueeBox.y2),
                width: Math.abs(marqueeBox.x2 - marqueeBox.x1),
                height: Math.abs(marqueeBox.y2 - marqueeBox.y1),
              }}
            />
          )}

          {/* ONLY show subtle inline label when user explicitly typed/edits a custom arrow label on a user-created connection! */}
          {edgePaths.map((edge) => {
            if (!edge.userCreated) return null;
            const isEditing = editingEdgeId === edge.id;
            if (!isEditing && area && !inWindow(area, edge.mx-160,edge.my-32,320,64)) return null;
            const hasLabel = Boolean(edge.label && edge.label.trim().length > 0);
            if (!isEditing && !hasLabel) return null;

            return (
              <div
                key={`lbl-${edge.id}`}
                style={{ left: edge.mx, top: edge.my }}
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
              >
                {isEditing ? (
                  <div
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full border shadow-sm ${
                      darkMode
                        ? 'bg-slate-900 border-indigo-400 text-slate-100'
                        : 'bg-white border-[#5b5fc7] text-stone-900'
                    }`}
                  >
                    <input
                      type="text"
                      autoFocus
                      maxLength={160} value={edge.label || ''}
                      onChange={(e) =>
                        setEdges((prev) =>
                          prev.map((ed) =>
                            ed.id === edge.id ? { ...ed, label: e.target.value } : ed
                          )
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          setEditingEdgeId(null);
                        }
                      }}
                      onBlur={() => setEditingEdgeId(null)}
                      placeholder={ui('Optional label...')}
                      className="w-[120px] bg-transparent text-[10.5px] font-medium outline-none"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setEdges((prev) => prev.filter((ed) => ed.id !== edge.id));
                        setEditingEdgeId(null);
                      }}
                      title={ui('Delete arrow')}
                      aria-label={ui('Delete arrow')}
                      className="p-0.5 rounded-full text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingEdgeId(edge.id);
                    }}
                    title={ui('Click to edit custom arrow label')}
                    className={`group/edge inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium cursor-text whitespace-nowrap shadow-2xs ${
                      darkMode
                        ? 'bg-slate-900/95 border-indigo-400/50 text-indigo-200'
                        : 'bg-white/95 border-[#d6d9ff] text-[#4548a8]'
                    }`}
                  >
                    <span>{edge.label}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEdges((prev) => prev.filter((ed) => ed.id !== edge.id));
                      }}
                      title={ui('Delete connection')}
                      aria-label={ui('Delete connection')}
                      className="opacity-0 group-hover/edge:opacity-100 p-0.5 -mr-1 rounded-full hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* TOP-LEVEL INFINITE 4-QUADRANT SVG DRAWING LAYER: z-30 ABOVE cards! */}
          <svg
            width={50000}
            height={50000}
            viewBox="-25000 -25000 50000 50000"
            onMouseDown={handleDrawLayerMouseDown}
            style={{ left: -25000, top: -25000 }}
            className={`absolute overflow-visible ${
              isDrawingToolActive && !spacePressed
                ? 'z-30 pointer-events-auto cursor-crosshair'
                : 'z-20 pointer-events-none'
            }`}
            aria-label={ui('Canvas drawing annotation layer')}
          >
            <defs>
              <marker
                id="canvas-draw-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#e11d74" />
              </marker>
            </defs>

            {strokes.map((st) => {
              if (st.kind === 'pin' && st.points[0]) {
                const p = st.points[0];
                return (
                  <g key={st.id} style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.35))' }}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={13}
                      fill={st.color}
                      stroke="#ffffff"
                      strokeWidth={2.5}
                    />
                    <text
                      x={p.x}
                      y={p.y + 4.5}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={700}
                      fill="#ffffff"
                    >
                      {st.pinIndex ?? 1}
                    </text>
                  </g>
                );
              }

              if (st.kind === 'circle' && st.points.length >= 2) {
                const [a, b] = [st.points[0], st.points[st.points.length - 1]];
                return (
                  <ellipse
                    key={st.id}
                    cx={(a.x + b.x) / 2}
                    cy={(a.y + b.y) / 2}
                    rx={Math.max(5, Math.abs(b.x - a.x) / 2)}
                    ry={Math.max(5, Math.abs(b.y - a.y) / 2)}
                    fill="rgba(225, 29, 116, 0.08)"
                    stroke={st.color}
                    strokeWidth={3.2}
                  />
                );
              }

              if (st.kind === 'rect' && st.points.length >= 2) {
                const [a, b] = [st.points[0], st.points[st.points.length - 1]];
                return (
                  <rect
                    key={st.id}
                    x={Math.min(a.x, b.x)}
                    y={Math.min(a.y, b.y)}
                    width={Math.max(6, Math.abs(b.x - a.x))}
                    height={Math.max(6, Math.abs(b.y - a.y))}
                    rx={8}
                    fill="rgba(225, 29, 116, 0.08)"
                    stroke={st.color}
                    strokeWidth={3.2}
                  />
                );
              }

              if (st.kind === 'arrow' && st.points.length >= 2) {
                const [a, b] = [st.points[0], st.points[st.points.length - 1]];
                return (
                  <line
                    key={st.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={st.color}
                    strokeWidth={3.4}
                    strokeLinecap="round"
                    markerEnd="url(#canvas-draw-arrow)"
                  />
                );
              }

              if (st.points.length < 2) return null;
              const d = st.points
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={st.id}
                  d={d}
                  fill="none"
                  stroke={st.color}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}
          </svg>
        </div>

        {/* Click-on-Canvas Quick-Add Menu */}
        {local && quickAddMenu && (
          <div
            className="workbench ca-popup"
            style={{
              left: Math.max(5, Math.min(quickAddMenu.screenX, viewportSize.w - 336)),
              top: Math.max(4, Math.min(quickAddMenu.screenY, viewportSize.h - 288)),
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <CreationChoices choose={(choice) => addLocalCard(choice, {
              x: Math.round(quickAddMenu.worldX), y: Math.round(quickAddMenu.worldY),
            })} />
          </div>
        )}
        {!local && quickAddMenu && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{ left: quickAddMenu.screenX, top: quickAddMenu.screenY }}
            className={`absolute z-40 w-[198px] rounded-xl border shadow-2xl p-1.5 flex flex-col gap-0.5 backdrop-blur-md ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                : 'bg-white/95 border-[#e3e0d8] text-[#1c1917]'
            }`}
          >
            <div
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                darkMode ? 'text-slate-400' : 'text-stone-400'
              }`}
            >
              {ui('Add here')}
            </div>
            <button
              type="button"
              onClick={() =>
                handleSpawnPinkNoteAt({ x: quickAddMenu.worldX, y: quickAddMenu.worldY })
              }
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode
                  ? 'hover:bg-rose-950/70 text-rose-200'
                  : 'hover:bg-[#fff0f6] text-[#9d174d]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5 shrink-0" />
              <span>{ui('Pink Note')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                pendingUploadWorldRef.current = {
                  x: quickAddMenu.worldX,
                  y: quickAddMenu.worldY,
                };
                setQuickAddMenu(null);
                fileInputRef.current?.click();
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode
                  ? 'hover:bg-indigo-950/60 text-indigo-300'
                  : 'hover:bg-[#f4f5ff] text-[#5b5fc7]'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
              <span>{ui('Upload Media')}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleSpawnIdeaCard({ x: quickAddMenu.worldX, y: quickAddMenu.worldY })
              }
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>{ui('Idea Card')}</span>
            </button>
          </div>
        )}

        {/* DRAGGABLE VERTICAL LEFT FLOATING ICON TOOLBAR (Double-click grip to snap back left!) */}
        <div
          ref={dockRef}
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(dockPos?.x ?? 14, Math.max(8, viewportSize.w - 56)),
            top: Math.min(dockPos?.y ?? 68, Math.max(56, viewportSize.h - 8 - dockHeight)),
          }}
          data-compact={viewportSize.h < (strokes.length ? 610 : 550)}
          className={`canvas-tool-rail absolute z-30 flex flex-col items-center gap-0.5 rounded-2xl border p-1.5 shadow-lg backdrop-blur-md ${
            darkMode
              ? 'bg-slate-900/95 border-slate-700 text-slate-100'
              : 'bg-white/95 border-[#e3e0d8] text-[#1c1917]'
          }`}
        >
          {/* Drag Grip Handle */}
          <button
            type="button"
            onMouseDown={handleDockDragStart}
            onDoubleClick={() => setDockPos(null)}
            title={ui('Drag toolbar anywhere · Double-click to snap left')}
            aria-label={ui('Drag canvas toolbar')}
            className={`w-full h-5 flex items-center justify-center rounded-lg cursor-grab active:cursor-grabbing transition-colors ${
              darkMode
                ? 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                : 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
            }`}
          >
            <GripHorizontal className="w-3.5 h-3.5" />
          </button>

          <div className={`w-5 h-px my-0.5 shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e2d9]'}`} />

          {/* Select & Hand (Pan) */}
          {(
            [
              {
                id: 'select',
                title: ui('Select — drag cards or click empty canvas to add a note'),
                icon: <MousePointer2 className="w-4 h-4" />,
              },
              {
                id: 'pan',
                title: ui('Hand (Pan) — infinite 4-quadrant pan'),
                icon: <Hand className="w-4 h-4" />,
              },
            ] as const
          ).map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setConnectingFromId(null);
                  setActiveTool(tool.id);
                }}
                title={tool.title}
                aria-label={tool.title}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? darkMode
                      ? 'bg-white text-slate-950'
                      : 'bg-[#1c1917] text-white'
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                }`}
              >
                {tool.icon}
              </button>
            );
          })}

          <div
            className={`w-5 h-px my-0.5 shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e2d9]'}`}
          />

          {/* Drawing Tools: Pencil · Circle · Rect · Arrow · Pin */}
          {(
            [
              { id: 'pencil', title: ui('Pencil — draw freehand above cards'), icon: <Pencil className="w-4 h-4" /> },
              { id: 'circle', title: ui('Circle — circle details on cards'), icon: <Circle className="w-4 h-4" /> },
              { id: 'rect', title: ui('Rect — frame region on cards'), icon: <Square className="w-4 h-4" /> },
              { id: 'arrow', title: ui('Arrow — draw pointer arrow'), icon: <ArrowUpRight className="w-4 h-4" /> },
              { id: 'pin', title: ui('Pin — drop numbered callout pin'), icon: <MapPin className="w-4 h-4" /> },
            ] as const
          ).map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setConnectingFromId(null);
                  setActiveTool((cur) => (cur === tool.id ? 'select' : tool.id));
                }}
                title={tool.title}
                aria-label={tool.title}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e11d74] text-white'
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                }`}
              >
                {tool.icon}
              </button>
            );
          })}

          {/* Undo (Ctrl+Z) & Clear right next to draw tools when strokes exist */}
          {strokes.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                title={ui('Undo last drawn mark (Ctrl+Z)')}
                aria-label={ui('Undo last drawn mark')}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  darkMode
                    ? 'text-slate-200 hover:bg-slate-800'
                    : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setStrokes([])}
                title={ui('Clear all drawn marks')}
                aria-label={ui('Clear all drawn marks')}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  darkMode
                    ? 'text-rose-300 hover:bg-slate-800'
                    : 'text-rose-600 hover:bg-rose-50'
                }`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}

          <div
            className={`w-5 h-px my-0.5 shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e2d9]'}`}
          />

          {/* Creation Tools: Pink Note · Idea Card · Drop Media · Connect */}
          <button
            type="button"
            onClick={handleSpawnPinkNote}
            title={ui(local ? 'Capture a quick question or a reminder.' : 'Note — spawn editable AI Prompt / Personal note')}
            aria-label={ui('Add Note')}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-rose-300 hover:bg-slate-800'
                : 'text-[#e11d74] hover:bg-[#fff0f6]'
            }`}
          >
            <StickyNote className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleSpawnIdeaCard()}
            title={ui(local ? 'Name a place or mechanic. Add references and ask the agent to develop it.' : 'Idea Card — spawn editable title & description card')}
            aria-label={ui('Add Idea Card')}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-amber-300 hover:bg-slate-800'
                : 'text-amber-600 hover:bg-amber-50'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              pendingUploadWorldRef.current = null;
              fileInputRef.current?.click();
            }}
            title={local?ui('Drop an image · PNG, JPEG, WebP'):ui('Drop Media — upload images, videos, GIFs, or files (or drag-drop / Ctrl+V)')}
            aria-label={local?ui('Drop images'):ui('Drop images, videos, GIFs, or files')}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-indigo-300 hover:bg-slate-800'
                : 'text-[#5b5fc7] hover:bg-[#f4f5ff]'
            }`}
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setConnectingFromId(null);
              setActiveTool((cur) => (cur === 'connect' ? 'select' : 'connect'));
            }}
            title={ui('Connect — link any two cards with a clean indigo arrow')}
            aria-label={ui('Connect cards with arrow')}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              activeTool === 'connect' || Boolean(connectingFromId)
                ? 'bg-[#5b5fc7] text-white'
                : darkMode
                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
            }`}
          >
            <Link2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSilhouetteMode((v) => !v)}
            title={ui('Silhouette readability check')}
            aria-label={ui('Toggle silhouette readability check')}
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              silhouetteMode
                ? darkMode
                  ? 'bg-white text-slate-950'
                  : 'bg-[#1c1917] text-white'
                : darkMode
                ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                : 'text-stone-500 hover:bg-stone-100 hover:text-stone-950'
            }`}
          >
            <Contrast className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom-Right Dynamic Minimap + Zoom Control */}
        <div
          className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-1.5"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            onClick={fitAll}
            hidden={viewportSize.w < 760}
            title={ui('Dynamic minimap (click to Fit All)')}
            className={`w-[144px] h-[86px] rounded-xl border shadow-sm p-1.5 cursor-pointer overflow-hidden backdrop-blur-sm ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700'
                : 'bg-white/95 border-[#e4e2da]'
            }`}
          >
            <svg
              viewBox={`${minimapViewBox.minX} ${minimapViewBox.minY} ${minimapViewBox.w} ${minimapViewBox.h}`}
              className="w-full h-full"
            >
              {nodes.map((n) => {
                const fill =
                  n.kind === 'human_prompt' || n.customKind === 'sticky_note'
                    ? '#e11d74'
                    : n.customKind === 'idea_card'
                    ? '#f59e0b'
                    : n.kind === 'ai_note'
                    ? '#5b5fc7'
                    : n.kind === 'sketch_to_world'
                    ? '#10b981'
                    : n.selectedByBoss
                    ? '#e11d74'
                    : '#64748b';
                return (
                  <rect
                    key={n.id}
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={estimateNodeHeight(n)}
                    rx={14}
                    fill={fill}
                    fillOpacity={n.crossedOut ? 0.22 : 0.72}
                  />
                );
              })}
              <rect
                x={minimapViewportRect.x}
                y={minimapViewportRect.y}
                width={minimapViewportRect.w}
                height={minimapViewportRect.h}
                fill={darkMode ? 'rgba(129, 140, 248, 0.14)' : 'rgba(91, 95, 199, 0.10)'}
                stroke={darkMode ? '#818cf8' : '#5b5fc7'}
                strokeWidth={Math.max(10, minimapViewBox.w * 0.012)}
                strokeOpacity={0.85}
                rx={16}
              />
            </svg>
          </div>

          <div
            className={`flex items-center gap-1 border rounded-xl px-1.5 py-1 shadow-xs text-[11px] font-medium backdrop-blur-sm ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                : 'bg-white/95 border-[#e4e2da] text-stone-700'
            }`}
          >
            <button
              type="button"
              onClick={() => setScale((s) => Number(Math.max(0.35, s - 0.1).toFixed(2)))}
              className={`p-1 rounded-lg cursor-pointer ${
                darkMode ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
              title={ui('Zoom out')}
              aria-label={ui('Zoom out')}
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="w-10 text-center tabular-nums">{Math.round(scale * 100)}%</span>
            <button
              type="button"
              onClick={() => setScale((s) => Number(Math.min(1.6, s + 0.1).toFixed(2)))}
              className={`p-1 rounded-lg cursor-pointer ${
                darkMode ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
              title={ui('Zoom in')}
              aria-label={ui('Zoom in')}
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Universal Floating Prompt Box (top-right, never overlaps bottom-right Minimap/Zoom) */}
        {!local&&showPromptBox && selectedLabels.length > 0 && (
          <div onMouseDown={(e) => e.stopPropagation()}>
            <FloatingPromptBox
              selectedLabels={selectedLabels}
              noteText={noteText}
              onChangeNoteText={setNoteText}
              attachments={attachments}
              onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
              onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
              inlineSegments={inlineSegments}
              onChangeInlineSegments={setInlineSegments}
              onAddToQueue={handleQueueSelectedCanvas}
              canRevert={false}
              onClearSelection={() => {
                setSelectedNodeIds([]);
                setShowPromptBox(false);
              }}
              variant="floating"
              darkMode={darkMode}
              justQueuedMsg={justQueuedMsg}
            />
          </div>
        )}
      </div>

      {/* Bundled canvas example */}
      {showThariqModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="thariq-canvas-modal-title"
          onClick={() => setShowThariqModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/85 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[960px] rounded-2xl border border-slate-800 bg-black shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <h2
                id="thariq-canvas-modal-title"
                className="text-[13px] font-semibold text-white whitespace-nowrap"
              >
                {ui('Canvas example')}
              </h2>
              <button
                type="button"
                onClick={() => setShowThariqModal(false)}
                aria-label={ui('Close example')}
                title={ui('Close (Esc)')}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full aspect-video bg-black">
              <img
                src="/assets/thariq/thariq-02-iterate-branches.jpg"
                alt={ui('Comparing visual options by branching from a canvas note')}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
