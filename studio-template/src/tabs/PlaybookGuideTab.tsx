import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MoveHorizontal,
  Layers,
  Sliders,
  Maximize2,
  X,
  Volume2,
  Box,
  Compass,
  Search,
  Check,
  Plus,
  Wrench,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import type { StudioTab } from '../components/TopBar';
import type { GameId } from '../types/studio';

type CaseStudyId = 'poteto' | 'space-hoops' | 'last-lantern' | 'beneath-surface';
type GuideViewId = CaseStudyId | 'fix-symptoms' | 'shaders-3d';
type LightingLayerId = 'base' | 'firelight' | 'film';
type SymptomCategory =
  | 'All'
  | 'Scale & World'
  | 'Characters & Motion'
  | 'Materials & Lighting'
  | 'Performance & Audio';

interface DiagnosticSymptom {
  id: string;
  num: number;
  title: string;
  category: Exclude<SymptomCategory, 'All'>;
  whatYouSee: string;
  firstCheck: string;
  fastLocalFix: string;
  recommendedTab: StudioTab;
  tabLabel: string;
}

interface CraftPillar {
  id: string;
  tag: string;
  title: string;
  summary: string;
  metric: string;
  dotCls: string;
}

const SYMPTOM_CATEGORIES: SymptomCategory[] = [
  'All',
  'Scale & World',
  'Characters & Motion',
  'Materials & Lighting',
  'Performance & Audio',
];

const DIAGNOSTIC_SYMPTOMS: DiagnosticSymptom[] = [
  {
    id: 'sym-miniature-town',
    num: 1,
    title: 'Miniature town',
    category: 'Scale & World',
    whatYouSee:
      'Buildings, alleys, or props feel like a tabletop toy diorama instead of a full-sized playable space.',
    firstCheck:
      'Compare doorway height (~2.1 m), ceiling clearance, and camera eye-height against a 1.8 m reference figure.',
    fastLocalFix:
      'Lock 1 unit = 1 meter, drop a 1.8 m mannequin beside doorways, and lower camera height/FOV before rebuilding art.',
    recommendedTab: '3d-inspect',
    tabLabel: '3D Inspector',
  },
  {
    id: 'sym-wrong-street-facade',
    num: 2,
    title: 'Wrong street facade',
    category: 'Scale & World',
    whatYouSee:
      'Storefronts, roof shapes, or trim read like the wrong era, culture, or biome for your game.',
    firstCheck:
      'Put a live screenshot side-by-side next to your 3 locked real-game and style anchor sheets.',
    fastLocalFix:
      'Swap modular trim, signage, and roof silhouettes first instead of regenerating the entire street.',
    recommendedTab: 'canvas',
    tabLabel: 'Ideas Canvas',
  },
  {
    id: 'sym-empty-place',
    num: 3,
    title: 'Empty place',
    category: 'Scale & World',
    whatYouSee:
      'Playable lanes, plazas, or courts look sterile and bare even when the hero models are detailed.',
    firstCheck:
      'Check foreground–midground–background layering and secondary props along the player’s natural sightlines.',
    fastLocalFix:
      'Add low-cost edge dressing (crates, curb wear, ground decals, corner props) outside collision paths.',
    recommendedTab: 'gallery',
    tabLabel: 'Assets Gallery',
  },
  {
    id: 'sym-copied-street',
    num: 4,
    title: 'Copied street',
    category: 'Scale & World',
    whatYouSee:
      'Repeated walls, tiles, or facades form an obvious stamp-grid pattern that breaks believability.',
    firstCheck:
      'Check texture tile cadence, identical prop rotations, and uniform roofline or window heights.',
    fastLocalFix:
      'Jitter scale ±8%, mirror/rotate modular bays, break seams with dirt decals, and shift per-instance tint.',
    recommendedTab: 'gallery',
    tabLabel: 'Assets Gallery',
  },
  {
    id: 'sym-weightless-motion',
    num: 5,
    title: 'Weightless motion',
    category: 'Characters & Motion',
    whatYouSee:
      'Jumps, dunks, swings, or landings float like cardboard with no snap or physical impact.',
    firstCheck:
      'Inspect gravity curve, anticipation frames, landing follow-through, and hitstop pause duration.',
    fastLocalFix:
      'Tighten startup frames, increase fall gravity, and add 2–3 frames of hitstop or squash-settle before re-animating.',
    recommendedTab: 'anim-mocap',
    tabLabel: 'Animations',
  },
  {
    id: 'sym-sliding-hero',
    num: 6,
    title: 'Sliding hero',
    category: 'Characters & Motion',
    whatYouSee:
      'Feet ice-skate across the floor faster or slower than the character actually travels through the world.',
    firstCheck:
      'Measure animation stride distance per cycle against world movement speed (m/s) and root-motion sync.',
    fastLocalFix:
      'Match locomotion speed to true stride length and enable Firm Feet / foot-plant locking on contact frames.',
    recommendedTab: 'anim-mocap',
    tabLabel: 'Animations',
  },
  {
    id: 'sym-character-loses-face',
    num: 7,
    title: 'Character loses face/outfit',
    category: 'Characters & Motion',
    whatYouSee:
      'Across angles, poses, or new frames, the hero’s face, hair, or jersey markings drift into someone else.',
    firstCheck:
      'Verify every generation re-attaches the same neutral 4-view turnaround sheet and consistent anchor framing.',
    fastLocalFix:
      'Lock a blank-face A-pose 45° turnaround for the mesh and project expressions or outfit decals at runtime.',
    recommendedTab: 'gallery',
    tabLabel: 'Assets Gallery',
  },
  {
    id: 'sym-missed-exit',
    num: 8,
    title: 'Missed exit',
    category: 'Characters & Motion',
    whatYouSee:
      'Players walk straight past doorways, lane turns, or objectives without realizing where to go next.',
    firstCheck:
      'Squint-test value contrast, leading floor lines, and lighting pools around the exit vs. surrounding walls.',
    fastLocalFix:
      'Place a warm light pool, silhouette archway, or floor guide line at the exit and quiet competing clutter.',
    recommendedTab: 'canvas',
    tabLabel: 'Ideas Canvas',
  },
  {
    id: 'sym-plastic-wet-stone',
    num: 9,
    title: 'Plastic wet stone',
    category: 'Materials & Lighting',
    whatYouSee:
      'Stone, cloth, wood, or skin shines like wet vinyl under arena lamps or lantern light.',
    firstCheck:
      'Check roughness floor (too glossy/low) and missing specular separation between matte and metal surfaces.',
    fastLocalFix:
      'Raise base roughness to 0.72–0.92 for stone/cloth and add macro roughness breakup in the shader — never redraw.',
    recommendedTab: '3d-inspect',
    tabLabel: '3D Inspector',
  },
  {
    id: 'sym-floating-boat',
    num: 10,
    title: 'Floating boat',
    category: 'Materials & Lighting',
    whatYouSee:
      'Props, boats, crates, or characters look pasted above the ground or water with no weight at the seam.',
    firstCheck:
      'Check ground pivot snap (y = 0), contact shadows, ambient occlusion skirt, and waterline foam.',
    fastLocalFix:
      'Snap mesh pivot cleanly to the surface, add a tight contact shadow decal, and add subtle waterline intersection.',
    recommendedTab: '3d-inspect',
    tabLabel: '3D Inspector',
  },
  {
    id: 'sym-flat-trees-cliffs',
    num: 11,
    title: 'Flat trees/cliffs',
    category: 'Materials & Lighting',
    whatYouSee:
      'Foliage clusters and rock walls read like flat cardboard cutouts with muddy midtones.',
    firstCheck:
      'Inspect top/mid/shadow value separation and whether foliage cards still use harsh planar vertex normals.',
    fastLocalFix:
      'Transfer smooth spherical normals to foliage clusters and push cool ambient shadows against warm rim light.',
    recommendedTab: 'gallery',
    tabLabel: 'Assets Gallery',
  },
  {
    id: 'sym-stuttering-motion',
    num: 12,
    title: 'Good screenshot + stuttering motion',
    category: 'Performance & Audio',
    whatYouSee:
      'Still captures look crisp, but moving the camera or triggering combat causes hitches and FPS drops.',
    firstCheck:
      'Check raw AI mesh triangle counts (>30k tris), shader compile hitches, draw calls, and background builds.',
    fastLocalFix:
      'Cap organic meshes ≤30k tris, batch static arena geometry, pre-warm shaders, and pause builds during playtests.',
    recommendedTab: 'systems',
    tabLabel: 'Systems & Feel',
  },
  {
    id: 'sym-dead-sound',
    num: 13,
    title: 'Dead sound',
    category: 'Performance & Audio',
    whatYouSee:
      'Hits and footsteps feel hollow, robotic, or fatiguing on stream during rapid combat or rallies.',
    firstCheck:
      'Check pitch/volume randomization, missing low-level room ambience, and stacked rapid-fire hit volume.',
    fastLocalFix:
      'Add ±8% pitch jitter, layer a soft room/hearth ambience bed, and duck repeated hits -4 dB if >6 hits land in 2s.',
    recommendedTab: 'sounds',
    tabLabel: 'Sounds Lab',
  },
  {
    id: 'sym-works-here-fails-there',
    num: 14,
    title: 'Works-here-fails-there',
    category: 'Performance & Audio',
    whatYouSee:
      'A level or asset looks right in local preview, then breaks in a clean build or live stream capture.',
    firstCheck:
      'Check uncommitted assets, hardcoded absolute paths, missing preloads, and untested failure/walk-past paths.',
    fastLocalFix:
      'Run a clean-state A/B check (intended path vs. walk-past path) and verify relative build asset paths end-to-end.',
    recommendedTab: 'kanban',
    tabLabel: 'Kanban & Office',
  },
];

const SPACE_HOOPS_CRAFT_PILLARS: CraftPillar[] = [
  {
    id: 'craft-blank-face',
    tag: 'Character Rig',
    title: 'Blank-face A-pose 45° turnaround',
    summary:
      'Generate the base 3D mesh from an evenly lit blank-face A-pose turnaround at 45°, then project 9 distinct expressions onto the face plane at runtime — zero baked facial distortion.',
    metric: '9 runtime expressions',
    dotCls: 'bg-violet-500',
  },
  {
    id: 'craft-organic-vs-hard',
    tag: '3D Geometry Budget',
    title: 'Organic-only 3D gen ≤30k tris vs. procedural hard-surface',
    summary:
      'Use AI 3D generation strictly for organic characters and hero silhouettes capped ≤30k tris. Build courts, hoops, walls, and hard-surface props procedurally at 1 unit = 1m with co-exported collision JSON.',
    metric: '≤30k tris · 1 unit = 1m',
    dotCls: 'bg-sky-500',
  },
  {
    id: 'craft-audio-duck',
    tag: 'Audio Mix',
    title: 'Audio anti-fatigue (-4 dB if >6 hits/2s)',
    summary:
      'Automatically duck stacked rapid-fire rim bounces, footsteps, or tower volleys by -4 dB whenever more than 6 impacts trigger inside a 2-second window so hectic moments stay punchy without ear fatigue.',
    metric: '-4 dB · >6 hits / 2s',
    dotCls: 'bg-amber-500',
  },
  {
    id: 'craft-sprite-crop',
    tag: '2D & UI Framing',
    title: 'Shared 1.08× sprite crop box',
    summary:
      'Pack every animation frame and portrait badge inside one shared 1.08× bounding crop box so feet stay planted, silhouettes never clip, and frames never jitter horizontally.',
    metric: '1.08× shared crop',
    dotCls: 'bg-emerald-500',
  },
];

interface TagBadge {
  label: string;
  dotCls: string;
}

interface ChapterNavItem {
  id: string;
  num: string;
  title: string;
  subtitle?: string;
}

interface CaseStudyCardMeta {
  id: CaseStudyId;
  shortName: string;
  isXCreator?: boolean;
  eyebrow: string;
  title: string;
  summary: string;
  heroImage: string;
  heroFit: 'cover' | 'contain-dark';
  tags: TagBadge[];
  defaultTab: StudioTab;
  defaultGame: GameId;
  chapters: ChapterNavItem[];
}

interface TopicPill {
  label: string;
  studyId: CaseStudyId;
  chapterId: string;
  dotCls: string;
}

const XLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const CASE_STUDIES: CaseStudyCardMeta[] = [
  {
    id: 'poteto',
    shortName: 'Lauren (@poteto)',
    isXCreator: true,
    eyebrow: 'Lauren (@poteto) · 4.5h Live Stream',
    title: 'How Lauren built a 3D UE5 game live in 4.5 hours',
    summary:
      'Built live on stream in Unreal Engine 5 — real game reference galleries, 3-column visual technique pickers, a written Art Standard, 3D-rendered UI icons, and 1-key in-game feedback.',
    heroImage: '/assets/poteto/04_24_03_f2_feedback.jpg',
    heroFit: 'cover',
    tags: [
      { label: 'Unreal Engine 5', dotCls: 'bg-blue-500' },
      { label: 'Real-Game Refs', dotCls: 'bg-emerald-500' },
      { label: 'Technique Pickers', dotCls: 'bg-amber-500' },
      { label: '1-Key Feedback', dotCls: 'bg-rose-500' },
    ],
    defaultTab: 'canvas',
    defaultGame: 'last-lantern',
    chapters: [
      { id: 'pt-ch1', num: '00:58', title: 'Studying Real Prompts', subtitle: 'Anchors over vague asks' },
      { id: 'pt-ch2', num: '01:13', title: 'Parallel Prototypes', subtitle: '8 slices + Feel-It Spec' },
      { id: 'pt-ch3', num: '03:57', title: 'Technique Pickers', subtitle: 'Real refs vs AI art' },
      { id: 'pt-ch4', num: '04:24', title: 'Art Standard & F2', subtitle: 'Auto-QA & 1-key notes' },
    ],
  },
  {
    id: 'space-hoops',
    shortName: 'Space Hoops',
    eyebrow: 'Kevin · Shipped 3D Game',
    title: 'How Kevin made Space Hoops',
    summary:
      'A 3D arcade basketball game built by talking to an AI agent — 4-view character turnarounds, fast mesh cleanup, modular courts, and surgical Before/After visual fixes.',
    heroImage: '/assets/space-hoops/court.jpg',
    heroFit: 'contain-dark',
    tags: [
      { label: '3D Basketball', dotCls: 'bg-sky-500' },
      { label: '4-View Turnarounds', dotCls: 'bg-violet-500' },
      { label: 'Before/After Polish', dotCls: 'bg-amber-500' },
      { label: 'Modular Arena', dotCls: 'bg-emerald-500' },
    ],
    defaultTab: 'gallery',
    defaultGame: 'space-hoops',
    chapters: [
      { id: 'sh-ch1', num: 'Ch 1', title: 'Cut Scope to 1v1 First', subtitle: 'Concept → first court' },
      { id: 'sh-ch2', num: 'Ch 2', title: '4-View Sheets Before 3D', subtitle: 'Turnarounds & textures' },
      { id: 'sh-ch3', num: 'Ch 3', title: 'Clean 3D Mesh & Arena', subtitle: 'v1 vs v2 modular props' },
      { id: 'sh-ch4', num: 'Ch 4', title: 'Surgical Visual Polish', subtitle: 'Before/After bug fixes' },
    ],
  },
  {
    id: 'last-lantern',
    shortName: 'The Last Lantern',
    eyebrow: 'Kevin · Shipped 2.5D Game',
    title: 'How Kevin made The Last Lantern',
    summary:
      "A tower defense game that looks like a '90s cartoon — 3-Anchor style lock, 20-second flat-color level sketches painted 1:1, 5-layer firelight, and shader color-grading.",
    heroImage: '/assets/last-lantern/hero.webp',
    heroFit: 'cover',
    tags: [
      { label: '2.5D Tower Defense', dotCls: 'bg-amber-500' },
      { label: '3-Anchor Style Lock', dotCls: 'bg-rose-500' },
      { label: '20s Sketch → Map', dotCls: 'bg-emerald-500' },
      { label: '5-Layer Firelight', dotCls: 'bg-orange-500' },
    ],
    defaultTab: 'canvas',
    defaultGame: 'last-lantern',
    chapters: [
      { id: 'll-ch1', num: 'Ch 1', title: '3-Anchor Style Lock', subtitle: '50 assets, 1 look' },
      { id: 'll-ch2', num: 'Ch 2', title: '20s Sketch → 1:1 Map', subtitle: 'Zero broken lanes' },
      { id: 'll-ch3', num: 'Ch 3', title: '5-Layer Firelight', subtitle: 'Interactive light passes' },
      { id: 'll-ch4', num: 'Ch 4', title: 'Grade in the Shader', subtitle: 'Live wipe comparison' },
      { id: 'll-ch5', num: 'Ch 5', title: 'Walk Cycles & Audio', subtitle: '8-frame motion + SFX' },
    ],
  },
  {
    id: 'beneath-surface',
    shortName: 'Beneath the Surface',
    eyebrow: 'Adapted Workflow · Modular 3D, VFX & Multi-Model',
    title: 'Beneath the Surface — Modular 3D Assets, VFX & Right Model Playbook',
    summary:
      'Turn rough AI concepts into moving multi-part 3D assets, prototype spells in Kling 4.5 or Muse Video 2 before rebuilding as real-time shaders, and pair the right AI model (and optional 2nd PC) for each job.',
    heroImage: '/assets/last-lantern/layers-5-film.webp',
    heroFit: 'cover',
    tags: [
      { label: 'Modular 3D Rebuilds', dotCls: 'bg-sky-500' },
      { label: 'Kling 4.5 → Live VFX', dotCls: 'bg-violet-500' },
      { label: 'Critic Subagents', dotCls: 'bg-amber-500' },
      { label: 'Right Model + 2nd PC', dotCls: 'bg-emerald-500' },
    ],
    defaultTab: 'guide',
    defaultGame: 'last-lantern',
    chapters: [
      { id: 'bs-ch1', num: 'Ch 1', title: 'Study First, Rebuild in Pieces', subtitle: 'Why raw AI meshes break motion' },
      { id: 'bs-ch2', num: 'Ch 2', title: 'Real Water, Towns & Faces', subtitle: 'Hide weak spots & cut slop' },
      { id: 'bs-ch3', num: 'Ch 3', title: 'Video VFX → Real-Time Shader', subtitle: 'Kling 4.5 / Muse Video 2 loop' },
      { id: 'bs-ch4', num: 'Ch 4', title: 'Right Model & 2nd PC Offload', subtitle: 'Zero-hype team roles' },
    ],
  },
];

const BROWSE_TOPICS: TopicPill[] = [
  { label: 'Characters & 3D', studyId: 'space-hoops', chapterId: 'sh-ch2', dotCls: 'bg-violet-500' },
  { label: 'Worlds & Maps', studyId: 'last-lantern', chapterId: 'll-ch2', dotCls: 'bg-emerald-500' },
  { label: 'Art Style & Refs', studyId: 'poteto', chapterId: 'pt-ch3', dotCls: 'bg-amber-500' },
  { label: 'Polishing Existing Assets', studyId: 'space-hoops', chapterId: 'sh-ch4', dotCls: 'bg-sky-500' },
  { label: 'Animations & Mocap', studyId: 'last-lantern', chapterId: 'll-ch5', dotCls: 'bg-orange-500' },
  { label: 'Playtesting Live', studyId: 'poteto', chapterId: 'pt-ch4', dotCls: 'bg-rose-500' },
];

const LIGHTING_LAYERS: {
  id: LightingLayerId;
  tabLabel: string;
  stageTag: string;
  image: string;
  caption: string;
}[] = [
  {
    id: 'base',
    tabLabel: 'Layer 1: Painting',
    stageTag: 'Layer 1 · Base Painting',
    image: '/assets/last-lantern/layers-1-painting.webp',
    caption:
      'Clean 1:1 painted terrain over the flat blockout — zero baked glow so roads and build pads stay razor-readable.',
  },
  {
    id: 'firelight',
    tabLabel: 'Layer 3: +Firelight',
    stageTag: 'Layer 3 · Dynamic Firelight',
    image: '/assets/last-lantern/layers-3-firelight.webp',
    caption:
      'Warm lantern pools and brazier bounce light up active defense lanes and guide the player eye naturally.',
  },
  {
    id: 'film',
    tabLabel: 'Layer 5: +Film Pass',
    stageTag: 'Layer 5 · Final Film Pass',
    image: '/assets/last-lantern/layers-5-film.webp',
    caption:
      "Moonlight mist, soft bloom, and warm-cool contrast lock in the finished '90s animated film look.",
  },
];

interface BeforeAfterSliderProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  heightClass?: string;
  darkMode: boolean;
  value: number;
  onChange: (val: number) => void;
}

const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  beforeSrc,
  afterSrc,
  beforeLabel = 'Before',
  afterLabel = 'After',
  heightClass = 'h-[320px]',
  darkMode,
  value,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    onChange(Math.max(5, Math.min(95, Math.round(pct))));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        draggingRef.current = true;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className={`relative w-full ${heightClass} rounded-xl overflow-hidden select-none cursor-ew-resize border touch-none ${
        darkMode ? 'border-slate-700 bg-slate-950' : 'border-[#e5e7eb] bg-[#111827]'
      }`}
    >
      <img
        src={afterSrc}
        alt={afterLabel}
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      <img
        src={beforeSrc}
        alt={beforeLabel}
        draggable={false}
        style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      <div
        style={{ left: `${value}%` }}
        className="absolute inset-y-0 -translate-x-1/2 w-[2px] bg-white/95 shadow-[0_0_10px_rgba(0,0,0,0.5)] pointer-events-none"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white text-[#111827] border border-[#e5e7eb] shadow-md flex items-center justify-center">
          <MoveHorizontal className="w-4 h-4" />
        </div>
      </div>

      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#111827]/80 text-white text-[11px] font-medium backdrop-blur-[2px] pointer-events-none">
        {beforeLabel}
      </span>
      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#111827]/80 text-white text-[11px] font-medium backdrop-blur-[2px] pointer-events-none">
        {afterLabel}
      </span>

      <input
        type="range"
        min={5}
        max={95}
        value={value}
        aria-label="Compare before and after color grading"
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={(e) => e.stopPropagation()}
        className="sr-only"
      />
    </div>
  );
};

interface WhatBrokeCardProps {
  broke: string;
  worked: string;
  darkMode: boolean;
}

const WhatBrokeCard: React.FC<WhatBrokeCardProps> = ({ broke, worked, darkMode }) => (
  <div
    className={`rounded-xl border p-4 grid grid-cols-1 md:grid-cols-2 gap-4 ${
      darkMode ? 'bg-[#0f141e] border-[#1f2937]' : 'bg-[#f8f9fb] border-[#e5e7eb]'
    }`}
  >
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
        <span className={darkMode ? 'text-slate-200' : 'text-[#111827]'}>What broke</span>
      </div>
      <p
        className={`text-[12.5px] leading-relaxed ${
          darkMode ? 'text-slate-300' : 'text-[#4b5563]'
        }`}
      >
        {broke}
      </p>
    </div>

    <div
      className={`space-y-1 md:pl-4 md:border-t-0 md:border-l pt-3 md:pt-0 border-t ${
        darkMode ? 'border-[#1f2937]' : 'border-[#e5e7eb]'
      }`}
    >
      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
        <span className={darkMode ? 'text-slate-200' : 'text-[#111827]'}>What worked</span>
      </div>
      <p
        className={`text-[12.5px] leading-relaxed ${
          darkMode ? 'text-slate-300' : 'text-[#4b5563]'
        }`}
      >
        {worked}
      </p>
    </div>
  </div>
);

interface ClickableFigureProps {
  src: string;
  alt: string;
  caption?: string;
  badge?: string;
  aspectCls?: string;
  fit?: 'cover' | 'contain-light' | 'contain-dark';
  darkMode: boolean;
  onZoom: (img: { src: string; caption: string }) => void;
}

const ClickableFigure: React.FC<ClickableFigureProps> = ({
  src,
  alt,
  caption,
  badge,
  aspectCls = 'aspect-[16/9]',
  fit = 'cover',
  darkMode,
  onZoom,
}) => {
  const bgCls =
    fit === 'contain-light'
      ? darkMode
        ? 'bg-slate-900'
        : 'bg-[#f8f9fb]'
      : fit === 'contain-dark'
      ? 'bg-[#0e1014]'
      : 'bg-slate-950';

  const imgCls =
    fit === 'cover' ? 'w-full h-full object-cover' : 'w-full h-full object-contain';

  return (
    <figure className="space-y-2">
      <button
        type="button"
        onClick={() => onZoom({ src, caption: caption ?? alt })}
        className={`group relative block w-full ${aspectCls} rounded-xl overflow-hidden border text-left cursor-zoom-in ${bgCls} ${
          darkMode ? 'border-slate-700/80' : 'border-black/10'
        }`}
        title="Click to inspect full resolution"
      >
        <img src={src} alt={alt} className={`${imgCls} block`} />
        {badge && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#111827]/85 text-white text-[11px] font-medium backdrop-blur-[2px]">
            {badge}
          </span>
        )}
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#111827]/75 text-white text-[10.5px] font-medium opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-[2px]">
          <Maximize2 className="w-3 h-3" />
          <span>Zoom</span>
        </span>
      </button>
      {caption && (
        <figcaption
          className={`text-[12px] leading-snug ${
            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
          }`}
        >
          {caption}
        </figcaption>
      )}
    </figure>
  );
};

export const PlaybookGuideTab: React.FC<{
  darkMode: boolean;
  onJumpToTab: (tab: StudioTab, game?: GameId) => void;
  onAddToReviewQueue?: (entry: {
    targetId?: string;
    targetName: string;
    tab: StudioTab;
    note: string;
    attachments?: { name: string; previewUrl?: string }[];
    action?: 'note' | 'revert';
  }) => void;
}> = ({ darkMode, onJumpToTab, onAddToReviewQueue }) => {
  const [activeView, setActiveView] = useState<GuideViewId | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [pendingScrollChapter, setPendingScrollChapter] = useState<string | null>(null);

  // Interactive article states
  const [selectedCharRef, setSelectedCharRef] = useState<'mech' | 'guard'>('mech');
  const [lightingLayer, setLightingLayer] = useState<LightingLayerId>('film');
  const [sliderPos, setSliderPos] = useState<number>(48);
  const [towerAnchorMode, setTowerAnchorMode] = useState<'levels' | 'unique'>('levels');
  const [lightboxImg, setLightboxImg] = useState<{ src: string; caption: string } | null>(null);

  // 14-Symptom Diagnostic Deck states
  const [symptomCategory, setSymptomCategory] = useState<SymptomCategory>('All');
  const [symptomSearch, setSymptomSearch] = useState<string>('');
  const [queuedSymptomId, setQueuedSymptomId] = useState<string | null>(null);

  const articleScrollRef = useRef<HTMLDivElement | null>(null);

  const activeStudy: CaseStudyId | null =
    activeView === 'poteto' ||
    activeView === 'space-hoops' ||
    activeView === 'last-lantern' ||
    activeView === 'beneath-surface'
      ? activeView
      : null;

  const currentStudyMeta = CASE_STUDIES.find((s) => s.id === activeStudy) ?? null;
  const activeLayerObj =
    LIGHTING_LAYERS.find((l) => l.id === lightingLayer) ?? LIGHTING_LAYERS[2];

  const filteredSymptoms = useMemo(() => {
    const q = symptomSearch.trim().toLowerCase();
    return DIAGNOSTIC_SYMPTOMS.filter((s) => {
      if (symptomCategory !== 'All' && s.category !== symptomCategory) return false;
      if (!q) return true;
      return `${s.title} ${s.category} ${s.whatYouSee} ${s.firstCheck} ${s.fastLocalFix}`
        .toLowerCase()
        .includes(q);
    });
  }, [symptomCategory, symptomSearch]);

  const symptomCategoryCounts = useMemo(() => {
    const counts: Record<SymptomCategory, number> = {
      All: DIAGNOSTIC_SYMPTOMS.length,
      'Scale & World': 0,
      'Characters & Motion': 0,
      'Materials & Lighting': 0,
      'Performance & Audio': 0,
    };
    for (const sym of DIAGNOSTIC_SYMPTOMS) {
      counts[sym.category] += 1;
    }
    return counts;
  }, []);

  const handleQueueSymptomFix = (sym: DiagnosticSymptom) => {
    const fixNote = `[Fix: ${sym.title}] Check: ${sym.firstCheck} Fast local fix: ${sym.fastLocalFix}`;
    if (onAddToReviewQueue) {
      onAddToReviewQueue({
        targetId: sym.id,
        targetName: `Fix · ${sym.title}`,
        tab: sym.recommendedTab,
        note: fixNote,
        action: 'note',
      });
    } else {
      try {
        navigator.clipboard?.writeText(fixNote);
      } catch {
        // Clipboard unavailable in restricted contexts
      }
    }
    setQueuedSymptomId(sym.id);
    window.setTimeout(() => {
      setQueuedSymptomId((prev) => (prev === sym.id ? null : prev));
    }, 1800);
  };

  const openCaseStudy = (studyId: CaseStudyId, chapterId?: string) => {
    const meta = CASE_STUDIES.find((s) => s.id === studyId);
    const firstChapter = meta?.chapters[0]?.id ?? '';
    setActiveView(studyId);
    setActiveChapterId(chapterId ?? firstChapter);
    setPendingScrollChapter(chapterId ?? null);
  };

  const openGuideView = (view: GuideViewId) => {
    if (
      view === 'poteto' ||
      view === 'space-hoops' ||
      view === 'last-lantern' ||
      view === 'beneath-surface'
    ) {
      openCaseStudy(view);
      return;
    }
    setActiveView(view);
    setActiveChapterId('');
    setPendingScrollChapter(null);
  };

  const scrollToChapter = (chapterId: string) => {
    setActiveChapterId(chapterId);
    const container = articleScrollRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(`[data-chapter-id="${chapterId}"]`);
    if (el) {
      const containerTop = container.getBoundingClientRect().top;
      const elTop = el.getBoundingClientRect().top;
      const nextTop = container.scrollTop + (elTop - containerTop) - 24;
      container.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (!activeStudy) return;
    const container = articleScrollRef.current;
    if (!container) return;

    if (pendingScrollChapter) {
      const targetId = pendingScrollChapter;
      const frame = requestAnimationFrame(() => {
        const el = container.querySelector<HTMLElement>(`[data-chapter-id="${targetId}"]`);
        if (el) {
          const containerTop = container.getBoundingClientRect().top;
          const elTop = el.getBoundingClientRect().top;
          container.scrollTo({
            top: Math.max(0, container.scrollTop + (elTop - containerTop) - 24),
            behavior: 'smooth',
          });
        }
        setPendingScrollChapter(null);
      });
      return () => cancelAnimationFrame(frame);
    }

    container.scrollTop = 0;
  }, [activeStudy, pendingScrollChapter]);

  // Track active chapter on scroll
  useEffect(() => {
    if (!activeStudy || !currentStudyMeta) return;
    const container = articleScrollRef.current;
    if (!container) return;

    const handleScroll = () => {
      const containerTop = container.getBoundingClientRect().top;
      let current = currentStudyMeta.chapters[0]?.id ?? '';
      for (const ch of currentStudyMeta.chapters) {
        const el = container.querySelector<HTMLElement>(`[data-chapter-id="${ch.id}"]`);
        if (!el) continue;
        const offset = el.getBoundingClientRect().top - containerTop;
        if (offset <= 120) {
          current = ch.id;
        }
      }
      setActiveChapterId(current);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [activeStudy, currentStudyMeta]);

  // ESC closes zoom lightbox
  useEffect(() => {
    if (!lightboxImg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImg(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImg]);

  // Semantic editorial palette (light anti-slop + full dark mode)
  const pageBg = darkMode ? 'bg-[#0b0f17] text-slate-100' : 'bg-[#ffffff] text-[#111827]';
  const railBg = darkMode
    ? 'bg-[#0f141e] border-[#1f2937]'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const cardCls = darkMode
    ? 'bg-[#111827] border-[#1f2937]'
    : 'bg-[#ffffff] border-[#e5e7eb]';
  const wellCls = darkMode
    ? 'bg-[#0f141e] border-[#1f2937]'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const dividerBorder = darkMode ? 'border-[#1f2937]' : 'border-[#e5e7eb]';
  const inkPrimary = darkMode ? 'text-slate-100' : 'text-[#111827]';
  const inkSecondary = darkMode ? 'text-slate-300' : 'text-[#4b5563]';
  const inkMuted = darkMode ? 'text-slate-400' : 'text-[#6b7280]';

  const primaryBtnCls = darkMode
    ? 'bg-white text-slate-900 hover:bg-slate-200'
    : 'bg-[#111827] text-white hover:bg-[#1f2937]';
  const secondaryBtnCls = darkMode
    ? 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800'
    : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f8f9fb]';
  const tagPillCls = darkMode
    ? 'bg-slate-900/90 border-slate-700/80 text-slate-200'
    : 'bg-white border-[#e5e7eb] text-[#374151]';
  const pillToggleWrapCls = darkMode
    ? 'bg-slate-900 border-slate-700'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const pillToggleBtnCls = (active: boolean) =>
    active
      ? darkMode
        ? 'bg-slate-700 text-white font-medium shadow-2xs'
        : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
      : darkMode
      ? 'text-slate-400 hover:text-slate-200'
      : 'text-[#6b7280] hover:text-[#111827]';

  // =========================================================================
  // LEVEL 1 — EDITORIAL MAGAZINE SHOWCASE (DEFAULT LANDING VIEW)
  // =========================================================================
  if (activeView === null) {
    return (
      <div className={`h-full w-full overflow-y-auto overscroll-contain ${pageBg}`}>
        <div className="max-w-[1160px] mx-auto px-8 py-7">
          {/* Clean Editorial Header + Quick Tool Switcher */}
          <header className="mb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1
                className={`text-[26px] font-semibold tracking-[-0.025em] leading-tight ${inkPrimary}`}
              >
                How Real Builders Make Games with AI
              </h1>
              <p className={`text-[14px] leading-relaxed mt-1.5 ${inkSecondary}`}>
                Every creator works differently. Browse real breakdowns to steal ideas for your own
                game — no rigid rules.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openGuideView('fix-symptoms')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
              >
                <Wrench className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Fix Symptoms (14)</span>
              </button>
              <button
                type="button"
                onClick={() => openGuideView('shaders-3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span>Shaders &amp; 3D Craft</span>
              </button>
            </div>
          </header>

          {/* 3 Generous Horizontal Editorial Case-Study Rows */}
          <div className={`border-t border-b divide-y ${dividerBorder} ${darkMode ? 'divide-[#1f2937]' : 'divide-[#e5e7eb]'}`}>
            {CASE_STUDIES.map((study) => (
              <div key={study.id} className="py-3.5">
                <button
                  type="button"
                  onClick={() => openCaseStudy(study.id)}
                  className={`group w-full text-left rounded-2xl p-3 -mx-3 transition-all duration-150 cursor-pointer flex flex-col md:flex-row items-stretch md:items-center gap-6 ${
                    darkMode
                      ? 'hover:bg-[#111827]/85 hover:shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
                      : 'hover:bg-[#f8f9fb] hover:shadow-[0_2px_12px_rgba(17,24,39,0.04)]'
                  }`}
                >
                  {/* Left: Crisp 16:9 Hero Screenshot */}
                  <div
                    className={`w-full md:w-[340px] aspect-[16/9] rounded-xl overflow-hidden border shrink-0 relative ${
                      study.heroFit === 'contain-dark' ? 'bg-[#0e1014]' : 'bg-slate-950'
                    } ${darkMode ? 'border-white/10' : 'border-black/10'}`}
                  >
                    <img
                      src={study.heroImage}
                      alt={study.title}
                      className={`w-full h-full block transition-transform duration-300 group-hover:scale-[1.02] ${
                        study.heroFit === 'contain-dark' ? 'object-contain' : 'object-cover'
                      }`}
                    />
                  </div>

                  {/* Right: Editorial Eyebrow, Headline, Summary & Colored-Dot Tags */}
                  <div className="flex-1 min-w-0 flex flex-col justify-center gap-2.5">
                    <div
                      className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium ${inkMuted}`}
                    >
                      {study.isXCreator && (
                        <XLogoIcon className={`w-3 h-3 shrink-0 ${inkPrimary}`} />
                      )}
                      <span>{study.eyebrow}</span>
                    </div>

                    <h2
                      className={`text-[24px] font-semibold tracking-[-0.02em] leading-[1.2] ${inkPrimary}`}
                    >
                      {study.title}
                    </h2>

                    <p className={`text-[13.5px] leading-[1.55] max-w-[660px] ${inkSecondary}`}>
                      {study.summary}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {study.tags.map((tag) => (
                          <span
                            key={tag.label}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium ${tagPillCls}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${tag.dotCls}`}
                            />
                            <span>{tag.label}</span>
                          </span>
                        ))}
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 text-[12.5px] font-medium shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${inkPrimary}`}
                      >
                        <span>Read breakdown</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            ))}
          </div>

          {/* Compact Utility Deck Strip: 14-Symptom Diagnostic + Shaders & 3D Craft */}
          <section className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => openGuideView('fix-symptoms')}
              className={`group text-left rounded-xl border p-4 transition-all cursor-pointer flex items-start justify-between gap-4 ${cardCls} ${
                darkMode
                  ? 'hover:border-slate-600 hover:bg-[#141c2c]'
                  : 'hover:border-[#9ca3af] hover:bg-[#f8f9fb]'
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-600 dark:text-amber-400">
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>Diagnostic Deck · 14 Symptoms</span>
                </div>
                <h3 className={`text-[16px] font-semibold tracking-[-0.015em] ${inkPrimary}`}>
                  Why does this look off?
                </h3>
                <p className={`text-[12.5px] leading-relaxed ${inkSecondary}`}>
                  Filter 14 real visual, motion, lighting, and audio defects — check the fast local
                  fix before re-rolling AI generation.
                </p>
              </div>
              <ArrowRight
                className={`w-4 h-4 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5 ${inkPrimary}`}
              />
            </button>

            <button
              type="button"
              onClick={() => openGuideView('shaders-3d')}
              className={`group text-left rounded-xl border p-4 transition-all cursor-pointer flex items-start justify-between gap-4 ${cardCls} ${
                darkMode
                  ? 'hover:border-slate-600 hover:bg-[#141c2c]'
                  : 'hover:border-[#9ca3af] hover:bg-[#f8f9fb]'
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-sky-600 dark:text-sky-400">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Craft &amp; Lookup-First Reference</span>
                </div>
                <h3 className={`text-[16px] font-semibold tracking-[-0.015em] ${inkPrimary}`}>
                  Shaders &amp; 3D Craft Playbook
                </h3>
                <p className={`text-[12.5px] leading-relaxed ${inkSecondary}`}>
                  Space Hoops production rules (blank-face A-pose, ≤30k tris, audio ducking) plus
                  1,000 MIT procedural WebGL2 shader studies.
                </p>
              </div>
              <ArrowRight
                className={`w-4 h-4 shrink-0 mt-1 transition-transform group-hover:translate-x-0.5 ${inkPrimary}`}
              />
            </button>
          </section>

          {/* Compact Bottom "Browse by Topic" Pill Bar */}
          <footer className="mt-5 flex flex-wrap items-center gap-2">
            <span className={`text-[12px] font-medium mr-1 ${inkMuted}`}>Browse by topic</span>
            {BROWSE_TOPICS.map((topic) => (
              <button
                key={topic.label}
                type="button"
                onClick={() => openCaseStudy(topic.studyId, topic.chapterId)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] font-medium transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-[#111827] border-[#1f2937] text-slate-200 hover:bg-slate-800 hover:border-slate-600'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white hover:border-[#9ca3af] hover:text-[#111827]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${topic.dotCls}`} />
                <span>{topic.label}</span>
              </button>
            ))}
          </footer>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 2 — FULL INTERACTIVE VISUAL BREAKDOWN
  // =========================================================================
  return (
    <div className={`flex flex-col h-full w-full min-w-0 overflow-hidden ${pageBg}`}>
      {/* Clean Top Bar: Back Button + Quick Case-Study Switcher */}
      <div
        className={`shrink-0 border-b px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
          darkMode ? 'bg-[#0f141e] border-[#1f2937]' : 'bg-white border-[#e5e7eb]'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveView(null)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Guides</span>
        </button>

        <div
          role="tablist"
          aria-label="Switch guide or case study"
          className={`inline-flex flex-wrap items-center p-0.5 rounded-lg border ${pillToggleWrapCls}`}
        >
          {CASE_STUDIES.map((study) => {
            const isActive = activeView === study.id;
            return (
              <button
                key={study.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => openCaseStudy(study.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${pillToggleBtnCls(
                  isActive
                )}`}
              >
                {study.isXCreator && <XLogoIcon className="w-2.5 h-2.5 shrink-0" />}
                <span>{study.shortName}</span>
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'fix-symptoms'}
            onClick={() => openGuideView('fix-symptoms')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${pillToggleBtnCls(
              activeView === 'fix-symptoms'
            )}`}
          >
            <Wrench className="w-3 h-3 shrink-0" />
            <span>Fix Symptoms (14)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeView === 'shaders-3d'}
            onClick={() => openGuideView('shaders-3d')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${pillToggleBtnCls(
              activeView === 'shaders-3d'
            )}`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>Shaders &amp; 3D Craft</span>
          </button>
        </div>
      </div>

      {/* Split Workspace: Sticky Left Chapter Nav (220px for Case Studies) + Rich Visual Article / Utility View */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Sticky Left Chapter Navigation (shown for Case Studies) */}
        {currentStudyMeta && (
          <aside
            aria-label="Case study chapters"
            className={`w-[220px] shrink-0 h-full border-r flex flex-col justify-between px-3.5 py-5 overflow-y-auto overscroll-contain ${railBg}`}
          >
            <div className="space-y-4">
              <div className="px-1.5 space-y-1">
                <div
                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${inkMuted}`}
                >
                  {currentStudyMeta.isXCreator && (
                    <XLogoIcon className={`w-2.5 h-2.5 shrink-0 ${inkPrimary}`} />
                  )}
                  <span className="truncate">{currentStudyMeta.shortName}</span>
                </div>
                <div className={`text-[13px] font-semibold leading-snug ${inkPrimary}`}>
                  Chapters
                </div>
              </div>

              <nav className="space-y-1">
                {currentStudyMeta.chapters.map((ch) => {
                  const isActive = activeChapterId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => scrollToChapter(ch.id)}
                      aria-current={isActive ? 'location' : undefined}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                        isActive
                          ? darkMode
                            ? 'bg-[#1e293b] text-white'
                            : 'bg-[#eceef2] text-[#111827]'
                          : darkMode
                          ? 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                          : 'text-[#4b5563] hover:text-[#111827] hover:bg-[#eff1f5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[12px] leading-tight truncate ${
                            isActive ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {ch.title}
                        </span>
                        <span
                          className={`text-[10px] tabular-nums shrink-0 ${
                            isActive ? inkPrimary : inkMuted
                          }`}
                        >
                          {ch.num}
                        </span>
                      </div>
                      {ch.subtitle && (
                        <div className={`text-[10.5px] leading-tight mt-0.5 truncate ${inkMuted}`}>
                          {ch.subtitle}
                        </div>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className={`mt-5 rounded-xl border p-3 space-y-2.5 ${cardCls}`}>
              <div className={`text-[11.5px] leading-snug ${inkSecondary}`}>
                Ready to steal one of these tricks inside your own project?
              </div>
              <button
                type="button"
                onClick={() =>
                  onJumpToTab(currentStudyMeta.defaultTab, currentStudyMeta.defaultGame)
                }
                className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${primaryBtnCls}`}
              >
                <span>Try this in Studio</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </aside>
        )}

        {/* Scrollable Editorial Article / Diagnostic Deck / Shaders & 3D Craft */}
        <main
          ref={articleScrollRef}
          className="flex-1 min-w-0 h-full overflow-y-auto overscroll-contain"
        >
          <article
            className={`${
              currentStudyMeta ? 'max-w-[840px]' : 'max-w-[1040px]'
            } mx-auto px-8 py-8 space-y-12`}
          >
            {/* =============================================================== */}
            {/* CASE STUDY 1: LAUREN (@POTETO) — 4.5H LIVE UE5 STREAM           */}
            {/* =============================================================== */}
            {activeStudy === 'poteto' && currentStudyMeta && (
              <>
                <header className={`space-y-3.5 pb-7 border-b ${dividerBorder}`}>
                  <div
                    className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${inkMuted}`}
                  >
                    <XLogoIcon className={`w-3.5 h-3.5 shrink-0 ${inkPrimary}`} />
                    <span>{currentStudyMeta.eyebrow}</span>
                  </div>
                  <h1
                    className={`text-[28px] font-semibold tracking-[-0.025em] leading-[1.18] ${inkPrimary}`}
                  >
                    {currentStudyMeta.title}
                  </h1>
                  <p className={`text-[14.5px] leading-[1.6] ${inkSecondary}`}>
                    {currentStudyMeta.summary}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {currentStudyMeta.tags.map((tag) => (
                        <span
                          key={tag.label}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium ${tagPillCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${tag.dotCls}`} />
                          <span>{tag.label}</span>
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('canvas', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${primaryBtnCls}`}
                    >
                      <span>Try this in Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </header>

                {/* Chapter 1 — 00:58 */}
                <section data-chapter-id="pt-ch1" className="space-y-4 scroll-mt-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium tabular-nums ${inkMuted}`}>
                        00:58 · Chapter 1
                      </span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        Studying Real Prompts Before Building
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('bible', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Open Game Bible</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <ClickableFigure
                    src="/assets/poteto/00_58_15_kevin_sauce.jpg"
                    alt="Lauren dissecting kevintngo/space-hoops PROMPTS.md live on stream"
                    badge="00:58 · Live Stream Capture"
                    caption="Dissecting kevintngo/space-hoops/PROMPTS.md live: every strong request anchors to a concrete reference game, an earlier build, or a single tight slice."
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Before writing a single line of Unreal code, Lauren opened Kevin&apos;s public{' '}
                    <strong className={inkPrimary}>Space Hoops PROMPTS.md</strong> and broke down
                    why his prompts worked so well. The takeaway was immediate: he never asks AI to{' '}
                    <em>&ldquo;make a game.&rdquo;</em> Every request points to something concrete —
                    a real game mechanic, a reference screenshot, or an existing folder — and sets
                    clear taste guardrails up front.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Open-ended asks like 'make a stylized 3D cooking game' give AI too many degrees of freedom, leading to muddy art and bloated features."
                    worked="Anchoring each prompt to a real reference game, locking concept images before building, and treating AI as a team of focused specialists."
                  />
                </section>

                {/* Chapter 2 — 01:13 */}
                <section
                  data-chapter-id="pt-ch2"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium tabular-nums ${inkMuted}`}>
                        01:13 · Chapter 2
                      </span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        Parallel Prototypes &amp; The &ldquo;Feel-It Spec&rdquo;
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('kanban', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Try parallel cards in Kanban</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <ClickableFigure
                    src="/assets/poteto/01_13_55_xqc_spells.jpg"
                    alt="Eight parallel playable prototypes next to xQc's Feel-It Spec prompting pattern"
                    badge="01:13 · 8 Parallel Prototypes + Feel-It Spec"
                    caption="Left: 8 playable prototype variants queued in parallel (limb control, skee-ball, rhythm throw, chaos sandbox). Right: studying xQc's own Feel-It Spec prompting style."
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Instead of debating which gameplay loop might be fun in text, Lauren spun up{' '}
                    <strong className={inkPrimary}>8 playable prototypes in parallel</strong> so she
                    could test them hands-on and keep the winner. For high-impact moments — reveals,
                    rewards, boss intros — she studied xQc&apos;s own{' '}
                    <strong className={inkPrimary}>&ldquo;Feel-It Spec&rdquo;</strong>: describe
                    the exact player reaction and cinematic cue (
                    <em>
                      &ldquo;black bars appear, Christopher Nolan, boom — recognizable from
                      afar&rdquo;
                    </em>
                    ), then let the agents swarm the implementation.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Betting hours on a single mechanic or micro-managing technical sliders when what you actually care about is how a moment lands."
                    worked="Testing several playable slices side-by-side and directing big moments by emotional reaction, camera cues, and sound."
                  />
                </section>

                {/* Chapter 3 — 03:57 */}
                <section
                  data-chapter-id="pt-ch3"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium tabular-nums ${inkMuted}`}>
                        03:57 · Chapter 3
                      </span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        Real-Game Reference Galleries &amp; 3-Column Technique Pickers
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('canvas', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Compare visual options on Canvas</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <ClickableFigure
                    src="/assets/poteto/03_57_20_hair_picker.jpg"
                    alt="3-column visual hair technique picker beside real Overwatch reference and live UE5 viewport"
                    badge="03:57 · 3-Column Visual Technique Picker"
                    caption="Side-by-side comparison board — Strand-Based Groom vs. Hair Cards vs. Sculpted Solid — pulled from real shipped games right next to the live UE5 viewport."
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Generic AI concept art failed Lauren three times in a row when trying to nail
                    her character&apos;s hair and silhouette. Everything clicked once she switched
                    to <strong className={inkPrimary}>real shipped game screenshots</strong> (like
                    Overwatch&apos;s Tracer) and asked her AI to assemble a{' '}
                    <strong className={inkPrimary}>3-column Technique Picker</strong>:{' '}
                    <em>Strand-Based Groom</em> vs. <em>Hair Cards</em> vs.{' '}
                    <em>Sculpted Solid</em>. Pairing real technique boards with in-engine camera
                    repaints let her pick the exact look in seconds without speaking 3D jargon.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Pure AI concept art failed 3× — pretty illustrations that didn't translate cleanly into real-time Unreal meshes."
                    worked="Real-game reference galleries + 3-column visual technique pickers right next to the live UE5 scene, choosing sculpted hair at a glance."
                  />
                </section>

                {/* Chapter 4 — 04:24 */}
                <section
                  data-chapter-id="pt-ch4"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium tabular-nums ${inkMuted}`}>
                        04:24 · Chapter 4
                      </span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        Living Art Standard, 3D UI Icons &amp; 1-Key In-Game Feedback
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToTab('ui-hud', 'last-lantern')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${primaryBtnCls}`}
                      >
                        <span>Try UI &amp; HUD</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToTab('systems', 'space-hoops')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                      >
                        <span>Test Systems</span>
                      </button>
                    </div>
                  </div>

                  <ClickableFigure
                    src="/assets/poteto/04_24_03_f2_feedback.jpg"
                    alt="Live UE5 ZombieCooking playtest with written Art Standard, F2 feedback hotkey, and paused background builds"
                    badge="04:24 · Playtest + Written Art Standard + F2 Hotkey"
                    caption="Live UE5 playtest: a single written Art Standard powers Auto-QA contact sheets, background builds pause automatically while playing, and pressing F2 saves a screenshot + 30s of events."
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    By hour four, Lauren solved the two biggest bottlenecks of live AI game dev:
                    review fatigue and playtest friction. Every visual note she gave got distilled
                    into <strong className={inkPrimary}>one living Art Standard</strong> that
                    checked every model automatically and only surfaced a clean contact sheet of
                    passing assets. HUD icons were rendered directly from the 3D models so UI
                    matched the world automatically. And while playtesting, background builds paused
                    to keep frame rates smooth — pressing <strong className={inkPrimary}>F2</strong>{' '}
                    mid-play snapped a screenshot plus the last 30 seconds of events and routed the
                    note straight to the right agent.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Reviewing half-baked assets one by one, lagging during live playtests from hidden background compiles, and losing context after closing the game."
                    worked="1 written Art Standard + Auto-QA contact sheets, 3D-rendered HUD icons, auto-paused builds while playing, and 1-key F2 screenshot + 30s event feedback."
                  />
                </section>
              </>
            )}

            {/* =============================================================== */}
            {/* CASE STUDY 2: KEVIN — SPACE HOOPS (3D BASKETBALL)               */}
            {/* =============================================================== */}
            {activeStudy === 'space-hoops' && currentStudyMeta && (
              <>
                <header className={`space-y-3.5 pb-7 border-b ${dividerBorder}`}>
                  <div className={`text-[13px] font-medium ${inkMuted}`}>
                    {currentStudyMeta.eyebrow}
                  </div>
                  <h1
                    className={`text-[28px] font-semibold tracking-[-0.025em] leading-[1.18] ${inkPrimary}`}
                  >
                    {currentStudyMeta.title}
                  </h1>
                  <p className={`text-[14.5px] leading-[1.6] ${inkSecondary}`}>
                    {currentStudyMeta.summary}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {currentStudyMeta.tags.map((tag) => (
                        <span
                          key={tag.label}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium ${tagPillCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${tag.dotCls}`} />
                          <span>{tag.label}</span>
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('gallery', 'space-hoops')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${primaryBtnCls}`}
                    >
                      <span>Explore in 3D Gallery</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </header>

                {/* Chapter 1 — Cut Scope to 1v1 First */}
                <section data-chapter-id="sh-ch1" className="space-y-4 scroll-mt-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 1</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        Cut Scope to 1v1 First
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('systems', 'space-hoops')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Test Court Feel</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <ClickableFigure
                    src="/assets/space-hoops/court.jpg"
                    alt="Space Hoops concept art side by side with the first playable 3D court build"
                    badge="Concept → First Playable Build"
                    aspectCls="aspect-[21/8]"
                    fit="contain-dark"
                    caption="One locked court concept gave the AI exact mural colors, fence framing, and camera angle for the very first playable build."
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Kevin started Space Hoops by aggressively trimming scope:{' '}
                    <em>&ldquo;do you think 1v1 is ok?&rdquo;</em> and{' '}
                    <em>&ldquo;anything we could cut out of scope?&rdquo;</em> He locked a single
                    concept image of the court first, then asked the agent to build just the court,
                    one hoop, and one playable character so he could test shooting feel immediately.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Starting with full 5v5 teams, multiple arenas, and career menus delays the first real jump shot by days."
                    worked="Locking one court concept image and shipping a tight 1v1 slice first — proving controls, arc physics, and camera angle right away."
                  />
                </section>

                {/* Chapter 2 — 4-View Character Sheets Before 3D */}
                <section
                  data-chapter-id="sh-ch2"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 2</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        4-View Character Sheets Before 3D
                      </h2>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Character 4-view sheet switcher"
                      className={`inline-flex items-center p-0.5 rounded-lg border ${pillToggleWrapCls}`}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedCharRef === 'mech'}
                        onClick={() => setSelectedCharRef('mech')}
                        className={`px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer ${pillToggleBtnCls(
                          selectedCharRef === 'mech'
                        )}`}
                      >
                        Mech #21
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedCharRef === 'guard'}
                        onClick={() => setSelectedCharRef('guard')}
                        className={`px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer ${pillToggleBtnCls(
                          selectedCharRef === 'guard'
                        )}`}
                      >
                        Guard #07
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                    <div className="md:col-span-2">
                      <ClickableFigure
                        src={
                          selectedCharRef === 'mech'
                            ? '/assets/space-hoops/mech-views.webp'
                            : '/assets/space-hoops/guard-views.webp'
                        }
                        alt={
                          selectedCharRef === 'mech'
                            ? 'Mech #21 4-view turnaround sheet'
                            : 'Guard #07 4-view turnaround sheet'
                        }
                        badge={
                          selectedCharRef === 'mech'
                            ? 'Mech #21 · 2.15m Rival Blocker'
                            : 'Guard #07 · 1.86m Playable Hero'
                        }
                        aspectCls="aspect-[16/10]"
                        fit="contain-light"
                        caption="Toggle Mech #21 / Guard #07 above — clean front, back, and side views on a neutral backdrop keep 3D generation crisp."
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                    </div>

                    <div>
                      <ClickableFigure
                        src="/assets/space-hoops/ballskin_c.webp"
                        alt="Space Hoops basketball flat texture surface skin"
                        badge="Prop Surface Skin"
                        aspectCls="aspect-square"
                        fit="cover"
                        caption="Hero props like the basketball get their own flat texture reference so grip, seams, and trim look crisp up close."
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                    </div>
                  </div>

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Before turning any character into a 3D mesh, Kevin generated front, back, and
                    side turnaround sheets on a plain studio background — and deliberately
                    simplified tricky anatomy (clean visors, sturdy hands, bold jersey numbers) so
                    image-to-3D tools produced game-ready silhouettes without melted geometry.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Feeding a single dramatic 3/4 portrait into 3D generation causes hallucinated backs, asymmetrical sneakers, and mangled hands."
                    worked="Evenly lit 4-view character turnarounds plus flat texture maps for hero props give clean, symmetrical meshes on the first pass."
                  />
                </section>

                {/* Chapter 3 — Clean Retopo & Modular Arena */}
                <section
                  data-chapter-id="sh-ch3"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div>
                    <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 3</span>
                    <h2
                      className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                    >
                      Clean 3D Mesh &amp; Modular Arena
                    </h2>
                  </div>

                  <div
                    className={`rounded-xl border p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${wellCls}`}
                  >
                    <div className="space-y-1.5 max-w-[520px]">
                      <div className="flex items-center gap-2">
                        <Box className={`w-4 h-4 shrink-0 ${inkPrimary}`} />
                        <h3 className={`text-[14.5px] font-semibold ${inkPrimary}`}>
                          Inspect real v1 raw vs. v2 cleaned meshes live
                        </h3>
                      </div>
                      <p className={`text-[13px] leading-relaxed ${inkSecondary}`}>
                        Raw AI meshes often ship dense and bumpy. Kevin paired quick retopo passes
                        with modular arena pieces — hoop, backboard, benches, and court floor as
                        independent props — so any piece can be upgraded without rebuilding the
                        level.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onJumpToTab('3d-inspect', 'space-hoops')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-medium cursor-pointer ${primaryBtnCls}`}
                      >
                        <span>Compare v1 vs v2</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToTab('gallery', 'space-hoops')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[12px] font-medium cursor-pointer ${secondaryBtnCls}`}
                      >
                        <span>Open 3D Gallery</span>
                      </button>
                    </div>
                  </div>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Baking the entire court into one giant mesh or accepting raw high-poly exports makes small fixes painful and tanks performance."
                    worked="Building the arena from modular props and comparing v1 raw vs. v2 retopo side-by-side before locking each asset."
                  />

                  {/* Distilled Space Hoops Craft Playbook Callout */}
                  <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-sky-500 shrink-0" />
                        <h3 className={`text-[14px] font-semibold ${inkPrimary}`}>
                          Space Hoops Craft Playbook · 4 Production Rules
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => openGuideView('shaders-3d')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${secondaryBtnCls}`}
                      >
                        <span>Shaders &amp; 3D Craft</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {SPACE_HOOPS_CRAFT_PILLARS.map((pillar) => (
                        <div
                          key={pillar.id}
                          className={`rounded-lg border p-3 space-y-1 ${wellCls}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${pillar.dotCls}`}
                              />
                              <span className={inkPrimary}>{pillar.title}</span>
                            </span>
                          </div>
                          <p className={`text-[11.5px] leading-relaxed ${inkSecondary}`}>
                            {pillar.summary}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Chapter 4 — Surgical Before/After Polish */}
                <section
                  data-chapter-id="sh-ch4"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 4</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        Surgical Before/After Polish
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('gallery', 'space-hoops')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${primaryBtnCls}`}
                    >
                      <span>Try polishing in Gallery</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <ClickableFigure
                    src="/assets/space-hoops/fixes.jpg"
                    alt="Space Hoops Before and After visual fixes: solid backboard and textured foliage models"
                    badge="Mid-Project Before / After Fixes"
                    aspectCls="aspect-[16/10]"
                    fit="contain-dark"
                    caption="Real Space Hoops polish pass: replacing a see-through backboard that had z-fighting with a crisp solid board, and swapping plain-shape plants for textured foliage models."
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    You never have to start over to make an existing build look dramatically better.
                    Kevin closed out Space Hoops with pinpoint, screenshot-backed notes:{' '}
                    <em>&ldquo;z-fighting on the hoop backboard — make it solid,&rdquo;</em>{' '}
                    <em>&ldquo;replace plain plant spheres with real textured foliage,&rdquo;</em> and{' '}
                    <em>&ldquo;light grey text needs better contrast.&rdquo;</em> One defect per
                    note, verified side by side.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Broad rewrite prompts like 'make the arena look way more polished' randomly broke working lighting and camera angles."
                    worked="Surgical Before/After notes targeting one flaw at a time — solid backboard, textured plants, sharper HUD contrast — upgrading an already-playable game cleanly."
                  />
                </section>
              </>
            )}

            {/* =============================================================== */}
            {/* CASE STUDY 3: KEVIN — THE LAST LANTERN (2.5D TOWER DEFENSE)     */}
            {/* =============================================================== */}
            {activeStudy === 'last-lantern' && currentStudyMeta && (
              <>
                <header className={`space-y-3.5 pb-7 border-b ${dividerBorder}`}>
                  <div className={`text-[13px] font-medium ${inkMuted}`}>
                    {currentStudyMeta.eyebrow}
                  </div>
                  <h1
                    className={`text-[28px] font-semibold tracking-[-0.025em] leading-[1.18] ${inkPrimary}`}
                  >
                    {currentStudyMeta.title}
                  </h1>
                  <p className={`text-[14.5px] leading-[1.6] ${inkSecondary}`}>
                    {currentStudyMeta.summary}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {currentStudyMeta.tags.map((tag) => (
                        <span
                          key={tag.label}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium ${tagPillCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${tag.dotCls}`} />
                          <span>{tag.label}</span>
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('canvas', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${primaryBtnCls}`}
                    >
                      <span>Explore in Studio Canvas</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </header>

                {/* Chapter 1 — 3-Anchor Style Lock */}
                <section data-chapter-id="ll-ch1" className="space-y-4 scroll-mt-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 1</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        3-Anchor Style Lock
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('bible', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Open Game Bible</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    To make 50+ characters, towers, and maps feel like they came from the same
                    &apos;90s cartoon studio, Kevin locked{' '}
                    <strong className={inkPrimary}>3 visual anchor sheets</strong> before scaling
                    production: one Mood Keyframe for color and brushwork, one Cast Lineup for head
                    ratios and silhouettes, and one Tower &amp; Prop sheet for shared wood, stone,
                    and lantern brass.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className={`rounded-xl border p-3 space-y-2.5 ${cardCls}`}>
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className={`font-semibold ${inkPrimary}`}>1. Mood Keyframe</span>
                        <span className={inkMuted}>Palette</span>
                      </div>
                      <ClickableFigure
                        src="/assets/last-lantern/concept-keyframe.webp"
                        alt="The Last Lantern mood keyframe anchor"
                        aspectCls="aspect-[4/3]"
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                      <p className={`text-[12px] leading-snug ${inkSecondary}`}>
                        Sets warm firelight against cool indigo shadows and painterly line weight.
                      </p>
                    </div>

                    <div className={`rounded-xl border p-3 space-y-2.5 ${cardCls}`}>
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className={`font-semibold ${inkPrimary}`}>2. Cast Lineup</span>
                        <span className={inkMuted}>Scale</span>
                      </div>
                      <ClickableFigure
                        src="/assets/last-lantern/cast-lineup.webp"
                        alt="The Last Lantern cast lineup anchor"
                        aspectCls="aspect-[4/3]"
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                      <p className={`text-[12px] leading-snug ${inkSecondary}`}>
                        Locks heights and readable silhouettes across hero, grunts, and boss.
                      </p>
                    </div>

                    <div className={`rounded-xl border p-3 space-y-2.5 ${cardCls}`}>
                      <div className="flex items-center justify-between gap-1 text-[11.5px]">
                        <span className={`font-semibold truncate ${inkPrimary}`}>
                          3. Tower Sheet
                        </span>
                        <div className={`inline-flex p-0.5 rounded-md border ${pillToggleWrapCls}`}>
                          <button
                            type="button"
                            onClick={() => setTowerAnchorMode('levels')}
                            className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${pillToggleBtnCls(
                              towerAnchorMode === 'levels'
                            )}`}
                          >
                            Tiers
                          </button>
                          <button
                            type="button"
                            onClick={() => setTowerAnchorMode('unique')}
                            className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${pillToggleBtnCls(
                              towerAnchorMode === 'unique'
                            )}`}
                          >
                            Types
                          </button>
                        </div>
                      </div>
                      <ClickableFigure
                        src={
                          towerAnchorMode === 'levels'
                            ? '/assets/last-lantern/tower-levels.webp'
                            : '/assets/last-lantern/unique-towers.webp'
                        }
                        alt="The Last Lantern tower and prop style anchor"
                        aspectCls="aspect-[4/3]"
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                      <p className={`text-[12px] leading-snug ${inkSecondary}`}>
                        Shared roof shapes, trim, and brass across upgrade tiers and unique towers.
                      </p>
                    </div>
                  </div>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Prompting each new enemy or tower from scratch caused subtle style drift until the screen looked like five different games."
                    worked="Re-attaching the same 3 anchor sheets to every generation kept the entire roster visually cohesive."
                  />
                </section>

                {/* Chapter 2 — 20-Second Flat Sketch → 1:1 Painted Map */}
                <section
                  data-chapter-id="ll-ch2"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 2</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        20-Second Flat Sketch → 1:1 Painted Map
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToTab('canvas', 'last-lantern')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Try Sketch-to-World on Canvas</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ClickableFigure
                      src="/assets/last-lantern/map-blockout.webp"
                      alt="20-second flat-color tower defense map sketch"
                      badge="1. 20s Flat Blockout"
                      aspectCls="aspect-[16/10]"
                      caption="Draw enemy lanes, bridges, and tower build pads in flat colors first — zero art detail, pure gameplay geometry."
                      darkMode={darkMode}
                      onZoom={setLightboxImg}
                    />
                    <ClickableFigure
                      src="/assets/last-lantern/map-painted.webp"
                      alt="1:1 painted level following the exact flat-color blockout"
                      badge="2. Painted 1:1 Over Layout"
                      aspectCls="aspect-[16/10]"
                      caption="Cobblestone, cliffs, and water paint directly onto your blockout so every path and tower spot stays pixel-accurate."
                      darkMode={darkMode}
                      onZoom={setLightboxImg}
                    />
                  </div>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Asking AI to invent a tower defense map from text gave gorgeous illustrations with broken lane widths and awkward build spots."
                    worked="A 20-second flat-color sketch painted 1:1 preserved every choke point, road curve, and collision boundary."
                  />
                </section>

                {/* Chapter 3 — Interactive 5-Layer Firelight Composition */}
                <section
                  data-chapter-id="ll-ch3"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 3</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 flex items-center gap-2 ${inkPrimary}`}
                      >
                        <Layers className="w-4 h-4 opacity-80" />
                        <span>Interactive 5-Layer Firelight Composition</span>
                      </h2>
                    </div>

                    <div
                      role="tablist"
                      aria-label="5-layer firelight composition switcher"
                      className={`inline-flex items-center p-0.5 rounded-lg border ${pillToggleWrapCls}`}
                    >
                      {LIGHTING_LAYERS.map((layer) => (
                        <button
                          key={layer.id}
                          type="button"
                          role="tab"
                          aria-selected={lightingLayer === layer.id}
                          onClick={() => setLightingLayer(layer.id)}
                          className={`px-2.5 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer whitespace-nowrap ${pillToggleBtnCls(
                            lightingLayer === layer.id
                          )}`}
                        >
                          {layer.tabLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <ClickableFigure
                    src={activeLayerObj.image}
                    alt={activeLayerObj.stageTag}
                    badge={activeLayerObj.stageTag}
                    aspectCls="aspect-[16/9]"
                    caption={activeLayerObj.caption}
                    darkMode={darkMode}
                    onZoom={setLightboxImg}
                  />

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Baking night shadows and lantern glow straight into one static painting hides enemies and stops players from lighting braziers live."
                    worked="Splitting the painting, dynamic firelight pools, and final film pass lets light respond live while keeping gameplay crisp."
                  />
                </section>

                {/* Chapter 4 — Fix Color Casts in the Shader, Never Redraw */}
                <section
                  data-chapter-id="ll-ch4"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 4</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 flex items-center gap-2 ${inkPrimary}`}
                      >
                        <Sliders className="w-4 h-4 opacity-80" />
                        <span>Fix Color Casts in the Shader, Never Redraw</span>
                      </h2>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-[11.5px] ${inkMuted}`}>Drag slider:</span>
                      <div className={`inline-flex p-0.5 rounded-lg border ${pillToggleWrapCls}`}>
                        {[20, 50, 80].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSliderPos(preset)}
                            className={`px-2 py-0.5 rounded-md text-[11px] tabular-nums cursor-pointer ${pillToggleBtnCls(
                              Math.abs(sliderPos - preset) <= 6
                            )}`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <BeforeAfterSlider
                    beforeSrc="/assets/last-lantern/grade-marigold-before.webp"
                    afterSrc="/assets/last-lantern/grade-marigold-after.webp"
                    beforeLabel="Raw Painted Map"
                    afterLabel="After Shader Grade"
                    heightClass="h-[340px]"
                    darkMode={darkMode}
                    value={sliderPos}
                    onChange={setSliderPos}
                  />

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    When a painted map already has great layout and brush detail but feels slightly
                    flat or off-tone, never re-roll the art generator. A lightweight color-grading
                    shader warms sunlit stone, deepens shadows, and unifies the entire palette in
                    seconds without losing a single brushstroke.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Re-generating a finished map just to warm up its colors drifted architecture and broke carefully aligned roads."
                    worked="Fixing warmth and contrast in a real-time shader locked the exact mood instantly with zero redraws."
                  />
                </section>

                {/* Chapter 5 — 8-Frame Walk Cycles & Audio */}
                <section
                  data-chapter-id="ll-ch5"
                  className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 5</span>
                      <h2
                        className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}
                      >
                        8-Frame Walk Cycles &amp; Audio
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToTab('canvas', 'last-lantern')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${primaryBtnCls}`}
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Open Canvas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToTab('sounds', 'last-lantern')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Open Sounds Lab</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToTab('anim-mocap', 'last-lantern')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer ${secondaryBtnCls}`}
                      >
                        <span>Open Mocap</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
                    <div className="md:col-span-3">
                      <ClickableFigure
                        src="/assets/last-lantern/walk-cycle.webp"
                        alt="The Last Lantern 8-frame walk cycle contact sheet"
                        badge="8-Frame Walk Cycle"
                        aspectCls="aspect-[16/10]"
                        fit="contain-light"
                        caption="Crisp 8-frame contact poses keep foot plants grounded and lantern swing readable at full gameplay speed."
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <ClickableFigure
                        src="/assets/last-lantern/hero.webp"
                        alt="Finished shipped gameplay frame of The Last Lantern"
                        badge="Shipped Frame"
                        aspectCls="aspect-[16/10]"
                        caption="Every character silhouette, tower volley, and warm lantern glow tested together at real gameplay distance."
                        darkMode={darkMode}
                        onZoom={setLightboxImg}
                      />
                    </div>
                  </div>

                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Tight 8-frame contact sheets prevent foot skating and keep every unit readable
                    in chaotic waves. Pair those loops with punchy audio — wave horns, arrow
                    volleys, and warm hearth ambience in the Sounds Lab — and the world immediately
                    feels finished.
                  </p>

                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Long, unanchored AI animations drifted character proportions and left combat feeling weightless without sound cues."
                    worked="Clean 8-frame contact loops checked at real camera distance, paired with balanced SFX and music in the Sounds Lab."
                  />
                </section>
              </>
            )}

            {/* =============================================================== */}
            {/* CASE STUDY 4: BENEATH THE SURFACE (ADAPTED WORKFLOW PLAYBOOK)   */}
            {/* =============================================================== */}
            {activeStudy === 'beneath-surface' && (
              <>
                <header className={`space-y-3 pb-6 border-b ${dividerBorder}`}>
                  <div className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${inkMuted}`}>
                    <span>Adapted Workflow · Zero fal.ai Lock-In</span>
                  </div>
                  <h1 className={`text-[28px] font-semibold tracking-[-0.025em] leading-[1.18] ${inkPrimary}`}>
                    Beneath the Surface — Modular 3D Assets, VFX &amp; Right Model Playbook
                  </h1>
                  <p className={`text-[14.5px] leading-[1.6] max-w-[740px] ${inkSecondary}`}>
                    Distilled from real shipped 3D scenes and adapted to run cleanly inside your own
                    engine, local tools, and existing subscriptions — no third-party lock-in required.
                  </p>
                </header>

                {/* Chapter 1 */}
                <section data-chapter-id="bs-ch1" className="space-y-4 scroll-mt-6">
                  <div>
                    <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 1</span>
                    <h2 className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}>
                      Use Auto-3D as a Rough Study — Rebuild Moving Assets in Pieces
                    </h2>
                  </div>
                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    One-click 3D generators return a single glued-together lump. That is great for
                    checking silhouettes from behind and below — but if a propeller needs to spin, a
                    car door needs to open, or a turret needs to recoil, rebuild hero assets as
                    separate script-driven parts with real hinges and pivots.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ClickableFigure
                      src="/assets/space-hoops/mech-views.webp"
                      alt="Orthographic 4-view turnaround sheet used before building 3D geometry"
                      badge="1. 4-View Silhouette Study"
                      aspectCls="aspect-[16/10]"
                      fit="contain-dark"
                      caption="Lock front, side, back, and 3/4 angles first so nothing gets invented halfway through modeling."
                      darkMode={darkMode}
                      onZoom={setLightboxImg}
                    />
                    <ClickableFigure
                      src="/assets/space-hoops/court.jpg"
                      alt="Modular arena built with crisp separate parts and collision bounds"
                      badge="2. Modular Real-Scale Build"
                      aspectCls="aspect-[16/10]"
                      fit="contain-dark"
                      caption="Separate parts mean clean pivots, matching hitboxes, and props that break, spin, or swap cleanly."
                      darkMode={darkMode}
                      onZoom={setLightboxImg}
                    />
                  </div>
                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Shipping raw one-click AI meshes as hero vehicles or weapons fused moving parts together and caused ugly twisting or collision bounce."
                    worked="Treating the generated mesh strictly as a 3D study and rebuilding moving hero props in modular pieces with real pivots."
                  />
                </section>

                {/* Chapter 2 */}
                <section data-chapter-id="bs-ch2" className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}>
                  <div>
                    <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 2</span>
                    <h2 className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}>
                      Real Water, Real Town Layouts &amp; Hiding Hard Human Close-Ups
                    </h2>
                  </div>
                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Generate base surface textures flat and shadowless — then drive shine, grout,
                    rain streaks, rust, and puddle reflections inside the shader. Build towns from
                    real river bridges, narrow plots, and courtyards rather than copied blocks. And
                    when a human face or difficult shot still looks fake after two tries, hide it
                    naturally behind wet glass or visor reflections — or cut it for mood instead of
                    forcing ugly CG.
                  </p>
                  <WhatBrokeCard
                    darkMode={darkMode}
                    broke="Forcing close-up hands, flat glossy textures, or impossible liquid shots straight on camera broke immersion immediately."
                    worked="Flat unlit base textures + shader reflections, logical wear placement, visor/glass staging, and cutting shots that feel fake."
                  />
                </section>

                {/* Chapter 3 */}
                <section data-chapter-id="bs-ch3" className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}>
                  <div>
                    <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 3</span>
                    <h2 className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}>
                      VFX Keyframe → Kling 4.5 / Muse Video 2 → Real-Time Shader
                    </h2>
                  </div>
                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Instead of describing a fireball or magic spell in five paragraphs of shader math,
                    iterate visually first: generate a sharp keyframe (e.g. Nano Banana 3), animate
                    4–5 fast video takes in <strong>Kling 4.5</strong> or <strong>Muse Video 2</strong> (~2 min
                    per batch), pick the motion you love, and hand that clip to Astra to recreate as a
                    lightweight, real-time shader or particle effect in your game engine.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {[
                      { step: '1. Keyframe', desc: 'Paint 1 crisp still frame of the spell peak or explosion palette.' },
                      { step: '2. Fast Video Loop', desc: 'Turn the still into 4–5 fast clips in Kling 4.5 or Muse Video 2 to judge timing & punch.' },
                      { step: '3. Live Game VFX', desc: 'Recreate the winning motion as a real-time engine shader (zero heavy video playback!).' },
                    ].map((card) => (
                      <div key={card.step} className={`rounded-xl border p-3.5 space-y-1 ${wellCls}`}>
                        <div className={`text-[12.5px] font-semibold ${inkPrimary}`}>{card.step}</div>
                        <p className={`text-[12px] leading-snug ${inkSecondary}`}>{card.desc}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Chapter 4 */}
                <section data-chapter-id="bs-ch4" className={`space-y-4 pt-8 border-t scroll-mt-6 ${dividerBorder}`}>
                  <div>
                    <span className={`text-[11.5px] font-medium ${inkMuted}`}>Chapter 4</span>
                    <h2 className={`text-[20px] font-semibold tracking-[-0.02em] mt-0.5 ${inkPrimary}`}>
                      Right Model for Each Job + Second PC Offload (Zero Affiliation)
                    </h2>
                  </div>
                  <p className={`text-[14px] leading-[1.65] ${inkSecondary}`}>
                    Start small: make the game loop genuinely fun first by playing it — throw away
                    what feels boring before commissioning big art swarms. Different models shine at
                    different jobs (and rankings shift every few months):
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { role: 'Brainstorming & Game Plan', model: 'Claude Fable 5.2', why: 'Great at debating core loops, player fantasy, and tight milestones before writing code.', dot: 'bg-amber-500' },
                      { role: 'Gameplay Logic & Systems', model: 'Claude Opus 5.5', why: 'Fast, steady subagents for mechanics, state machines, netcode, and bug fixes.', dot: 'bg-violet-500' },
                      { role: '3D Scenes, Shaders & Polish', model: 'GPT-6.3 Astra (∞)', why: 'Leads at Blender/UE5 scripting, render-look-fix loops, and realistic materials.', dot: 'bg-sky-500' },
                      { role: 'Critique & Plain Explanations', model: 'Gemini 4 Neon', why: 'Sharp second pair of eyes for screenshots, feel reviews, and explaining tricky ideas simply.', dot: 'bg-emerald-500' },
                    ].map((row) => (
                      <div key={row.role} className={`rounded-xl border p-3.5 space-y-1.5 ${cardCls}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${inkMuted}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${row.dot}`} />
                            <span>{row.role}</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${tagPillCls}`}>
                            {row.model}
                          </span>
                        </div>
                        <p className={`text-[12.5px] leading-snug ${inkSecondary}`}>{row.why}</p>
                      </div>
                    ))}
                  </div>
                  <div className={`rounded-xl border p-4 space-y-1.5 ${wellCls}`}>
                    <div className={`text-[13px] font-semibold ${inkPrimary}`}>
                      Have a second PC? Offload the heavy lifting so your main stream never lags.
                    </div>
                    <p className={`text-[12.5px] leading-relaxed ${inkSecondary}`}>
                      Run local Voice Changers (ChatterboxVC / Seed-VC), local TTS (Qwen3-TTS /
                      Voicebox), Google GNM face capture, heavy 3D renders, and parallel builds on
                      the second PC over your private home network. Start simply — only grab
                      optional multi-model/multi-PC apps (like open-source Orca or T3 Code) if
                      juggling tabs ever gets annoying. Zero affiliation with any tool listed here.
                    </p>
                  </div>
                </section>
              </>
            )}

            {/* =============================================================== */}
            {/* VIEW 4: "WHY DOES THIS LOOK OFF?" — 14-SYMPTOM DIAGNOSTIC DECK  */}
            {/* =============================================================== */}
            {activeView === 'fix-symptoms' && (
              <div className="space-y-6">
                <header className={`space-y-3 pb-6 border-b ${dividerBorder}`}>
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-amber-600 dark:text-amber-400">
                    <Wrench className="w-3.5 h-3.5 shrink-0" />
                    <span>Diagnostic Deck · 14 Real Visual &amp; Gameplay Symptoms</span>
                  </div>
                  <h1
                    className={`text-[28px] font-semibold tracking-[-0.025em] leading-[1.18] ${inkPrimary}`}
                  >
                    Why does this look off?
                  </h1>
                  <p className={`text-[14px] leading-relaxed max-w-[760px] ${inkSecondary}`}>
                    Before re-rolling AI art or rebuilding a whole scene, match what you see on
                    screen below. Most visual, motion, lighting, and audio defects have a fast local
                    fix you can test in minutes.
                  </p>

                  {/* Category Filter Pills + Quick Search Box */}
                  <div className="pt-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SYMPTOM_CATEGORIES.map((cat) => {
                        const active = symptomCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSymptomCategory(cat)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                              active
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : secondaryBtnCls
                            }`}
                          >
                            <span>{cat}</span>
                            <span
                              className={`text-[11px] tabular-nums ${
                                active
                                  ? darkMode
                                    ? 'text-slate-700'
                                    : 'text-slate-300'
                                  : inkMuted
                              }`}
                            >
                              {symptomCategoryCounts[cat]}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border w-full lg:w-[270px] ${
                        darkMode
                          ? 'bg-slate-900 border-slate-700 text-slate-100 focus-within:border-slate-500'
                          : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
                      }`}
                    >
                      <Search className={`w-3.5 h-3.5 shrink-0 ${inkMuted}`} />
                      <input
                        value={symptomSearch}
                        onChange={(e) => setSymptomSearch(e.target.value)}
                        placeholder="Search symptoms or fixes..."
                        aria-label="Search visual and gameplay symptoms"
                        className="w-full min-w-0 bg-transparent text-[12.5px] outline-none placeholder:text-[#9ca3af]"
                      />
                      {symptomSearch && (
                        <button
                          type="button"
                          onClick={() => setSymptomSearch('')}
                          aria-label="Clear symptom search"
                          className={`cursor-pointer ${inkMuted} hover:text-current`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </header>

                {filteredSymptoms.length === 0 ? (
                  <div
                    className={`rounded-xl border border-dashed p-10 text-center space-y-2 ${wellCls}`}
                  >
                    <p className={`text-[13.5px] font-medium ${inkPrimary}`}>
                      No symptoms matched &ldquo;{symptomSearch}&rdquo;
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSymptomCategory('All');
                        setSymptomSearch('');
                      }}
                      className={`text-[12px] font-medium underline cursor-pointer ${inkPrimary}`}
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredSymptoms.map((sym) => {
                      const isQueued = queuedSymptomId === sym.id;
                      const catDotCls =
                        sym.category === 'Scale & World'
                          ? 'bg-emerald-500'
                          : sym.category === 'Characters & Motion'
                          ? 'bg-violet-500'
                          : sym.category === 'Materials & Lighting'
                          ? 'bg-amber-500'
                          : 'bg-sky-500';

                      return (
                        <div
                          key={sym.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-3.5 ${cardCls}`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-baseline gap-2 min-w-0">
                                <span
                                  className={`text-[11px] font-semibold tabular-nums shrink-0 ${inkMuted}`}
                                >
                                  #{String(sym.num).padStart(2, '0')}
                                </span>
                                <h2
                                  className={`text-[15.5px] font-semibold tracking-[-0.015em] leading-snug ${inkPrimary}`}
                                >
                                  {sym.title}
                                </h2>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-medium shrink-0 ${tagPillCls}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${catDotCls}`} />
                                <span>{sym.category}</span>
                              </span>
                            </div>

                            <div className="space-y-2.5 text-[12.5px] leading-relaxed">
                              <div>
                                <div
                                  className={`text-[11px] font-semibold uppercase tracking-wide mb-0.5 ${inkMuted}`}
                                >
                                  What you see
                                </div>
                                <p className={inkSecondary}>{sym.whatYouSee}</p>
                              </div>

                              <div>
                                <div
                                  className={`text-[11px] font-semibold uppercase tracking-wide mb-0.5 ${inkMuted}`}
                                >
                                  First thing to check
                                </div>
                                <p className={inkSecondary}>{sym.firstCheck}</p>
                              </div>

                              <div className={`rounded-lg border px-3 py-2 ${wellCls}`}>
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-0.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                  <span className={inkPrimary}>
                                    Fast local fix (before regenerating)
                                  </span>
                                </div>
                                <p className={inkSecondary}>{sym.fastLocalFix}</p>
                              </div>
                            </div>
                          </div>

                          <div
                            className={`pt-2.5 border-t flex items-center justify-between gap-2 ${dividerBorder}`}
                          >
                            <button
                              type="button"
                              onClick={() => handleQueueSymptomFix(sym)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                                isQueued
                                  ? darkMode
                                    ? 'bg-emerald-950 border border-emerald-700 text-emerald-200'
                                    : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                  : primaryBtnCls
                              }`}
                            >
                              {isQueued ? (
                                <>
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {onAddToReviewQueue ? 'Queued Fix Note' : 'Copied Fix Note'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5 shrink-0" />
                                  <span>Queue Fix Note</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => onJumpToTab(sym.recommendedTab)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                            >
                              <span>{sym.tabLabel}</span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* =============================================================== */}
            {/* VIEW 5: SHADERS & 3D CRAFT (SPACE HOOPS RULES + SHADER-SKILLS)  */}
            {/* =============================================================== */}
            {activeView === 'shaders-3d' && (
              <div className="space-y-8">
                <header className={`space-y-3 pb-6 border-b ${dividerBorder}`}>
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-sky-600 dark:text-sky-400">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>3D Craft &amp; Lookup-First Shader Reference</span>
                  </div>
                  <h1
                    className={`text-[28px] font-semibold tracking-[-0.025em] leading-[1.18] ${inkPrimary}`}
                  >
                    Shaders &amp; 3D Craft Playbook
                  </h1>
                  <p className={`text-[14px] leading-relaxed max-w-[760px] ${inkSecondary}`}>
                    Battle-tested 3D asset constraints distilled from shipping Space Hoops paired
                    with MIT procedural WebGL2 shader studies — look up proven craft instead of
                    guessing from scratch.
                  </p>
                </header>

                {/* Space Hoops Craft Playbook (4 Pillars) */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className={`text-[20px] font-semibold tracking-[-0.02em] ${inkPrimary}`}>
                        Space Hoops Craft Playbook
                      </h2>
                      <p className={`text-[13px] mt-0.5 ${inkSecondary}`}>
                        Four guardrails that keep characters crisp, arenas fast, and sound
                        non-fatiguing.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCaseStudy('space-hoops')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Read full Space Hoops breakdown</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {SPACE_HOOPS_CRAFT_PILLARS.map((pillar) => (
                      <div key={pillar.id} className={`rounded-xl border p-4 space-y-2.5 ${cardCls}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${inkMuted}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${pillar.dotCls}`} />
                            <span>{pillar.tag}</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium tabular-nums ${tagPillCls}`}
                          >
                            {pillar.metric}
                          </span>
                        </div>
                        <h3 className={`text-[15.5px] font-semibold leading-snug ${inkPrimary}`}>
                          {pillar.title}
                        </h3>
                        <p className={`text-[13px] leading-relaxed ${inkSecondary}`}>
                          {pillar.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* gokayfem/shader-skills + glsl-studies MIT Lookup-First Reference Card */}
                <section className={`pt-6 border-t space-y-4 ${dividerBorder}`}>
                  <div className={`rounded-2xl border p-6 space-y-4 ${cardCls}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5 max-w-[660px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                              darkMode
                                ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-200'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>MIT License · Lookup-First Reference</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-medium tabular-nums ${tagPillCls}`}
                          >
                            1,000 Procedural WebGL2 Studies
                          </span>
                        </div>
                        <h2
                          className={`text-[21px] font-semibold tracking-[-0.02em] ${inkPrimary}`}
                        >
                          gokayfem/shader-skills + glsl-studies
                        </h2>
                        <p className={`text-[13.5px] leading-relaxed ${inkSecondary}`}>
                          Never ask an agent to invent complex GLSL lighting, water, cel ramps,
                          firelight, dithering, or atmospheric fog from a blank prompt. Look up a
                          verified procedural WebGL2 study first, match the visual behavior, and
                          adapt the uniforms cleanly inside your scene shader.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className={`rounded-xl border p-3 space-y-1 ${wellCls}`}>
                        <div className={`text-[12px] font-semibold ${inkPrimary}`}>
                          1. Lookup Before Coding
                        </div>
                        <p className={`text-[12px] leading-snug ${inkSecondary}`}>
                          Search indexed WebGL2 studies by effect (firelight, caustics, toon
                          rim, fog, noise) before writing custom fragment math.
                        </p>
                      </div>
                      <div className={`rounded-xl border p-3 space-y-1 ${wellCls}`}>
                        <div className={`text-[12px] font-semibold ${inkPrimary}`}>
                          2. Grade in the Shader
                        </div>
                        <p className={`text-[12px] leading-snug ${inkSecondary}`}>
                          Fix plastic stone, flat contrast, or off color casts with real-time
                          shader passes instead of re-rolling painted assets.
                        </p>
                      </div>
                      <div className={`rounded-xl border p-3 space-y-1 ${wellCls}`}>
                        <div className={`text-[12px] font-semibold ${inkPrimary}`}>
                          3. Keep It MIT &amp; Lean
                        </div>
                        <p className={`text-[12px] leading-snug ${inkSecondary}`}>
                          Both repos are MIT-licensed and zero-dependency WebGL2 — safe to inspect,
                          adapt, and ship in Three.js or custom engines.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <a
                        href="https://github.com/gokayfem/shader-skills"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-medium transition-colors ${primaryBtnCls}`}
                      >
                        <span>gokayfem/shader-skills</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <a
                        href="https://github.com/gokayfem/glsl-studies"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[12px] font-medium transition-colors ${secondaryBtnCls}`}
                      >
                        <span>gokayfem/glsl-studies (1,000 WebGL2 Studies)</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openGuideView('fix-symptoms')}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Open 14-Symptom Deck</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Lookup-First Knowledge Bases: TexelAtlas, Blueprint Bin & GameDev Cheatsheet */}
                <section className={`pt-6 border-t space-y-4 ${dividerBorder}`}>
                  <div>
                    <h2 className={`text-[20px] font-semibold tracking-[-0.02em] ${inkPrimary}`}>
                      Lookup-First Graphics, Engine &amp; Feel References
                    </h2>
                    <p className={`text-[13px] mt-0.5 ${inkSecondary}`}>
                      Open, zero-key guides your AI queries before writing shaders, physics, water,
                      multiplayer, or game-feel code.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                      {
                        title: 'TexelAtlas',
                        badge: '451 3D Techniques · MCP',
                        desc: 'Verified 6-stage rendering playbooks for 8 engines, 8-point screenshot audit, GPU timing weights, and 16 artifact fixes.',
                        url: 'https://texelatlas.wrong.systems/',
                        dot: 'bg-sky-500',
                      },
                      {
                        title: 'Blueprint Bin',
                        badge: '202 Guides · 13 Stacks',
                        desc: 'Audited open-source architecture guides for oceans, driving, towns, NPCs, lighting, and netcode — zero-install HTTP MCP.',
                        url: 'https://blueprintbin.com/browse',
                        dot: 'bg-violet-500',
                      },
                      {
                        title: 'GameDev Cheatsheet',
                        badge: '39 Animated Rules',
                        desc: 'Interactive animations with exact starter tuning numbers for coyote time, hit-stop, screen shake, chunk streaming, and PBR maps.',
                        url: 'https://gamedev-cheatsheet.com/',
                        dot: 'bg-emerald-500',
                      },
                    ].map((ref) => (
                      <a
                        key={ref.title}
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`group rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${cardCls} ${
                          darkMode ? 'hover:border-slate-600' : 'hover:border-[#9ca3af]'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${inkMuted}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${ref.dot}`} />
                              <span>{ref.badge}</span>
                            </span>
                            <ExternalLink className={`w-3.5 h-3.5 shrink-0 ${inkMuted} group-hover:text-current`} />
                          </div>
                          <h3 className={`text-[16px] font-semibold ${inkPrimary}`}>{ref.title}</h3>
                          <p className={`text-[12.5px] leading-relaxed ${inkSecondary}`}>{ref.desc}</p>
                        </div>
                        <span className={`text-[11.5px] font-medium ${inkPrimary}`}>
                          Open reference →
                        </span>
                      </a>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* Editorial Footer: Back to Library or Jump to Next Guide */}
            <footer
              className={`pt-6 border-t flex flex-wrap items-center justify-between gap-3 ${dividerBorder}`}
            >
              <button
                type="button"
                onClick={() => setActiveView(null)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${secondaryBtnCls}`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to all guides</span>
              </button>

              {activeStudy ? (
                (() => {
                  const idx = CASE_STUDIES.findIndex((s) => s.id === activeStudy);
                  const nextStudy = CASE_STUDIES[(idx + 1) % CASE_STUDIES.length];
                  return (
                    <button
                      type="button"
                      onClick={() => openCaseStudy(nextStudy.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${primaryBtnCls}`}
                    >
                      <span>Next: {nextStudy.shortName}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  );
                })()
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    openGuideView(activeView === 'fix-symptoms' ? 'shaders-3d' : 'fix-symptoms')
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${primaryBtnCls}`}
                >
                  <span>
                    Next:{' '}
                    {activeView === 'fix-symptoms' ? 'Shaders & 3D Craft' : 'Fix Symptoms (14)'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </footer>
          </article>
        </main>
      </div>

      {/* Crisp Click-to-Zoom Lightbox for Inspecting High-Res Screenshots */}
      {lightboxImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded image preview"
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-6 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-[1180px] max-h-[88vh] flex flex-col items-center gap-3 cursor-default"
          >
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              aria-label="Close image preview"
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-[#111827] border border-[#e5e7eb] shadow-lg flex items-center justify-center cursor-pointer hover:bg-[#f3f4f6]"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={lightboxImg.src}
              alt={lightboxImg.caption}
              className="max-h-[80vh] max-w-full rounded-xl border border-white/15 shadow-2xl object-contain bg-[#0e1014]"
            />
            {lightboxImg.caption && (
              <p className="text-[12.5px] text-slate-200 text-center max-w-[760px] leading-snug">
                {lightboxImg.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
