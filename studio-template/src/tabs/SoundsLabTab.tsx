import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Search,
  Check,
  Music,
  Mic,
  Waves,
  Star,
  Plus,
  X,
  Sparkles,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
  Layers,
  Square,
  RotateCcw,
  FolderOpen,
  SlidersHorizontal,
} from 'lucide-react';
import type { GameId, GameProjectMeta, SoundAssetItem } from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { ResizeHandle } from '../components/ResizeHandle';

type SoundCatFilter = 'All' | 'Shortlist' | SoundAssetItem['category'];
type SoundsViewMode = 'game' | 'library' | 'voice-changer';
type SfxPackCategory = 'All Packs' | 'Hits & Impacts' | 'Fire & Weather' | 'Wood & Doors' | 'UI & Chimes' | 'Ambience';
type VoiceEngineId = 'chatterbox-vc' | 'seed-vc' | 'qwen3-voicebox' | 'elevenlabs-sts';
type ActingFeel = 'match' | 'intense' | 'whisper';

interface RealSfxPackItem {
  id: string;
  name: string;
  description: string;
  category: Exclude<SfxPackCategory, 'All Packs'>;
  source: string;
  license: string;
  duration: string;
  synthKind: SoundAssetItem['category'];
  synthHint: string;
}

interface VoiceTargetPreset {
  id: string;
  name: string;
  archetype: string;
  description: string;
  pitchMult: number;
  toneLabel: string;
}

interface ActingLinePreset {
  id: string;
  gameId: GameId;
  character: string;
  line: string;
  direction: string;
}

const SFX_PACK_CATEGORIES: SfxPackCategory[] = [
  'All Packs',
  'Hits & Impacts',
  'Fire & Weather',
  'Wood & Doors',
  'UI & Chimes',
  'Ambience',
];

const REAL_SFX_LIBRARY: RealSfxPackItem[] = [
  {
    id: 'lib-heavy-door',
    name: 'Oak Keep Gate Slam',
    description: 'Deep recorded timber bolt and iron latch thud — zero robotic hiss',
    category: 'Wood & Doors',
    source: 'Sonniss GDC',
    license: 'Free · No credit',
    duration: '1.4s',
    synthKind: 'Combat SFX',
    synthHint: 'dunk slam thud',
  },
  {
    id: 'lib-hearth-crackle',
    name: 'Close Fireplace Crackle',
    description: 'Warm dry pine embers recorded with a stereo pair for cozy beacons',
    category: 'Fire & Weather',
    source: '99Sounds',
    license: 'Free · Royalty-free',
    duration: '14.0s',
    synthKind: 'Ambience',
    synthHint: 'warm loop hum',
  },
  {
    id: 'lib-iron-impact',
    name: 'Hammer on Anvil Clang',
    description: 'Crisp metallic transient ideal for armor hits, blocks, or parries',
    category: 'Hits & Impacts',
    source: 'Sonniss GDC',
    license: 'Free · No credit',
    duration: '0.9s',
    synthKind: 'Combat SFX',
    synthHint: 'dunk cannon slam',
  },
  {
    id: 'lib-rain-window',
    name: 'Heavy Rain on Glass',
    description: 'Soft interior storm bed that never drowns out character dialogue',
    category: 'Fire & Weather',
    source: 'Freesound CC0',
    license: 'CC0 · Public domain',
    duration: '22.0s',
    synthKind: 'Ambience',
    synthHint: 'loop ambience bed',
  },
  {
    id: 'lib-stone-footsteps',
    name: 'Boot Steps on Cobblestone',
    description: 'Clean dry heel-toe footsteps ready for random pitch variation',
    category: 'Hits & Impacts',
    source: 'Shapeforms',
    license: 'Free · Royalty-free',
    duration: '0.6s',
    synthKind: 'Combat SFX',
    synthHint: 'swish step',
  },
  {
    id: 'lib-brass-chime',
    name: 'Warm Objective Chime',
    description: 'Clean orchestral bell ding for unlocking doors or clearing waves',
    category: 'UI & Chimes',
    source: 'Versilian CC0',
    license: 'CC0 · Public domain',
    duration: '1.2s',
    synthKind: 'Combat SFX',
    synthHint: 'bright chime',
  },
  {
    id: 'lib-ui-click',
    name: 'Tactile Wood Menu Click',
    description: 'Soft snappy click for inventory swaps and HUD toggles',
    category: 'UI & Chimes',
    source: 'Kenney Audio',
    license: 'CC0 · Public domain',
    duration: '0.2s',
    synthKind: 'Combat SFX',
    synthHint: 'swish click',
  },
  {
    id: 'lib-wood-creak',
    name: 'Old Floorboard Creak',
    description: 'Natural slow tension bend great for towers, bridges, and horror rooms',
    category: 'Wood & Doors',
    source: 'Freesound CC0',
    license: 'CC0 · Public domain',
    duration: '1.8s',
    synthKind: 'Ambience',
    synthHint: 'horn creak',
  },
  {
    id: 'lib-night-wind',
    name: 'Mountain Pass Night Wind',
    description: 'Gentle howling stereo draft for open courtyards and rooftops',
    category: 'Ambience',
    source: '99Sounds',
    license: 'Free · Royalty-free',
    duration: '18.5s',
    synthKind: 'Ambience',
    synthHint: 'loop hum',
  },
  {
    id: 'lib-horn-distant',
    name: 'War Horn Warning Call',
    description: 'Low brass swell recorded in a hall to telegraph approaching swarms',
    category: 'UI & Chimes',
    source: 'Versilian CC0',
    license: 'CC0 · Public domain',
    duration: '2.6s',
    synthKind: 'Combat SFX',
    synthHint: 'arena horn buzzer',
  },
  {
    id: 'lib-crate-smash',
    name: 'Wooden Crate Shatter',
    description: 'Layered splinter crack + debris scatter for breakable loot props',
    category: 'Wood & Doors',
    source: 'Shapeforms',
    license: 'Free · Royalty-free',
    duration: '1.1s',
    synthKind: 'Combat SFX',
    synthHint: 'cannon slam',
  },
  {
    id: 'lib-court-hum',
    name: 'Warehouse Ventilation Bed',
    description: 'Subtle indoor room tone that eliminates awkward dead silence',
    category: 'Ambience',
    source: 'Sonniss GDC',
    license: 'Free · No credit',
    duration: '30.0s',
    synthKind: 'Ambience',
    synthHint: 'cargo bay hum',
  },
];

const VOICE_TARGET_PRESETS: VoiceTargetPreset[] = [
  {
    id: 'vc-keeper',
    name: 'Raspy Old Lantern Keeper',
    archetype: 'Gruff Mentor',
    description: 'Weathered gravelly warmth — keeps your pauses and breath timing',
    pitchMult: 0.78,
    toneLabel: 'Deep & warm',
  },
  {
    id: 'vc-guard',
    name: 'Gravelly Veteran Guard',
    archetype: 'Frontline Ally',
    description: 'Commanding steady baritone for urgent callouts over battle music',
    pitchMult: 0.88,
    toneLabel: 'Punchy & clear',
  },
  {
    id: 'vc-bot',
    name: 'Deep Metallic Arena Bot',
    archetype: 'Rival / Announcer',
    description: 'Low synthetic resonance built for trash talk and buzzer hype',
    pitchMult: 0.72,
    toneLabel: 'Heavy & robotic',
  },
  {
    id: 'vc-shadow',
    name: 'Whispering Shadow Boss',
    archetype: 'Creepy Villain',
    description: 'Hushed layered menace — keeps whispers, laughs, and sudden yells',
    pitchMult: 0.68,
    toneLabel: 'Dark & eerie',
  },
];

const VOICE_ENGINES: {
  id: VoiceEngineId;
  name: string;
  badge: string;
  detail: string;
  isLocal: boolean;
}[] = [
  {
    id: 'chatterbox-vc',
    name: 'Local · ChatterboxVC',
    badge: 'Free · Commercial-safe',
    detail: 'Runs on your PC or 2nd PC · Keeps your exact timing & emotion',
    isLocal: true,
  },
  {
    id: 'seed-vc',
    name: 'Local · Seed-VC',
    badge: 'Free · Yells & singing',
    detail: 'Zero-shot from 1–30s clip · Hides your natural accent cleanly',
    isLocal: true,
  },
  {
    id: 'qwen3-voicebox',
    name: 'Local · Qwen3 / Voicebox',
    badge: 'Free · Clone',
    detail: 'All-in-one desktop voice studio · Great fallback for clean scripts',
    isLocal: true,
  },
  {
    id: 'elevenlabs-sts',
    name: 'Cloud · ElevenLabs Voice Changer',
    badge: '0% PC load',
    detail: 'Best breaths & whispers · Uses ElevenLabs credits if connected',
    isLocal: false,
  },
];

const ACTING_LINES: ActingLinePreset[] = [
  {
    id: 'line-ll-1',
    gameId: 'last-lantern',
    character: 'Lantern Keeper',
    line: 'Light the east brazier before the fog reaches the gate!',
    direction: 'Urgent callout — drop your voice at the end, quick breath.',
  },
  {
    id: 'line-ll-2',
    gameId: 'last-lantern',
    character: 'Watchtower Archer',
    line: 'Snuffers on the north bridge — hold the line!',
    direction: 'Shouted over wind — punch "north bridge" and "hold".',
  },
  {
    id: 'line-sh-1',
    gameId: 'space-hoops',
    character: 'Rook (Rival Mech)',
    line: 'Bring that weak stuff back to Earth!',
    direction: 'Cocky laugh right after blocking a jump shot.',
  },
  {
    id: 'line-sh-2',
    gameId: 'space-hoops',
    character: 'Arena Announcer',
    line: 'Three seconds on the clock — overtime!',
    direction: 'High energy broadcast hype rising into "overtime!".',
  },
];

interface SoundsLabTabProps {
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  activeProject: GameProjectMeta;
  highlightSoundId?: string | null;
  initialViewMode?: SoundsViewMode;
  masterMuted: boolean;
  onToggleMasterMute: () => void;
  darkMode: boolean;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'sounds';
    note: string;
    attachments: AttachedMedia[];
    action: 'note' | 'revert';
  }) => void;
}

const WAVE_BARS = [
  28, 52, 74, 44, 88, 66, 95, 58, 42, 78, 92, 61, 48, 84, 70, 38, 64, 86, 54, 40, 72, 58, 34, 46,
];

const LAST_LANTERN_MUSIC_BED = '/assets/last-lantern/audio/music-emberfall.mp3';

/** Dedicated Space Hoops fallback tracks so Last Lantern audio NEVER leaks into Space Hoops. */
const FALLBACK_SPACE_HOOPS_SOUNDS: SoundAssetItem[] = [
  {
    id: 'sh-snd-tipoff-beat',
    gameId: 'space-hoops',
    name: 'Cargo Bay Tip-Off Beat',
    purpose: 'Upbeat synth-bass half-court groove for 1v1 drives and dribbles',
    category: 'Music',
    audioPath: '',
    lufs: 'Music mix',
    version: 'v2',
    freshness: 'up_to_date',
    whereUsed: 'Cargo Bay Court · 1v1 Loop',
  },
  {
    id: 'sh-snd-dunk-slam',
    gameId: 'space-hoops',
    name: 'Power Dunk Rim Slam',
    purpose: 'Heavy steel rim thud + plasma ring burst on Spacebar slam dunks',
    category: 'Combat SFX',
    audioPath: '',
    lufs: 'Balanced',
    version: 'v2',
    freshness: 'up_to_date',
    whereUsed: 'Power Dunk · Rim Hit-Juice',
  },
  {
    id: 'sh-snd-green-swish',
    gameId: 'space-hoops',
    name: 'Green-Zone Net Swish',
    purpose: 'Crisp chain-net snap and ignition chime on perfect green shot release',
    category: 'Combat SFX',
    audioPath: '',
    lufs: 'Balanced',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Jump Shot · Perfect Release',
  },
  {
    id: 'sh-snd-shot-buzzer',
    gameId: 'space-hoops',
    name: 'Shot-Clock Overtime Buzzer',
    purpose: 'Punchy arena horn when the 3-second shot clock expires',
    category: 'Combat SFX',
    audioPath: '',
    lufs: 'Balanced',
    version: 'v1',
    freshness: 'outdated',
    whereUsed: 'Overtime · Buzzer Beater',
  },
  {
    id: 'sh-snd-cargo-hum',
    gameId: 'space-hoops',
    name: 'Zero-G Cargo Bay Hum',
    purpose: 'Subtle orbital hull resonance and distant court air-vent ambience',
    category: 'Ambience',
    audioPath: '',
    lufs: 'Background bed',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Cargo Bay Arena · Background Bed',
  },
];

/** Translate technical loudness strings into plain human badges (zero LUFS / dB jargon). */
function getPlainMixBadge(snd: SoundAssetItem): string {
  const raw = (snd.lufs || '').toLowerCase();
  if (snd.category === 'Ambience' || raw.includes('ambience') || raw.includes('bed') || raw.includes('-16') || raw.includes('-18')) {
    return 'Background bed';
  }
  if (snd.category === 'Music') {
    return 'Music bed';
  }
  if (snd.category === 'Voice Cast') {
    return 'Voice clear';
  }
  return 'Balanced';
}

function parseVersionNumber(ver: string): number {
  const match = ver.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
}

function getInitialTakes(ver: string): string[] {
  const num = Math.max(1, parseVersionNumber(ver));
  const takes: string[] = [];
  for (let i = 1; i <= num; i++) {
    takes.push(`v${i}`);
  }
  return takes;
}

/** Synthesize crisp Web Audio game SFX / music preview so audio ALWAYS plays cleanly with zero errors. */
function synthesizeGamePreview(
  ctx: AudioContext,
  snd: SoundAssetItem,
  gainValue: number,
  takeVariantOffset: number
): { durationMs: number; stop: () => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.001, gainValue * 0.55), now);
  master.connect(ctx.destination);

  const activeNodes: AudioNode[] = [master];
  const stopCallbacks: (() => void)[] = [];
  const pitchShift = 1 + (takeVariantOffset % 3) * 0.06;
  const lower = `${snd.name} ${snd.purpose} ${snd.category}`.toLowerCase();

  let durationMs = 1100;

  if (lower.includes('buzzer') || lower.includes('horn')) {
    // Punchy dual-sawtooth arena horn
    durationMs = 1050;
    [196 * pitchShift, 246.94 * pitchShift].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.04);
      g.gain.setValueAtTime(0.28, now + 0.72);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 1.0);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // already stopped
        }
      });
    });
  } else if (lower.includes('dunk') || lower.includes('slam') || lower.includes('cannon') || lower.includes('thud')) {
    // Heavy sub-bass rim slam + metallic ring
    durationMs = 950;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165 * pitchShift, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    subGain.gain.setValueAtTime(0.75, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(subGain);
    subGain.connect(master);
    sub.start(now);
    sub.stop(now + 0.52);

    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(420 * pitchShift, now);
    ring.frequency.exponentialRampToValueAtTime(310 * pitchShift, now + 0.65);
    ringGain.gain.setValueAtTime(0.26, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    ring.connect(ringGain);
    ringGain.connect(master);
    ring.start(now);
    ring.stop(now + 0.8);

    stopCallbacks.push(() => {
      try {
        sub.stop();
        ring.stop();
      } catch {
        // already stopped
      }
    });
  } else if (lower.includes('swish') || lower.includes('ice') || lower.includes('net')) {
    // Crisp filtered noise swish + bright green-zone chime
    durationMs = 950;
    const bufLen = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 * pitchShift, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.4);
    bp.Q.value = 1.8;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(master);
    noise.start(now);

    // Subtle green-release sparkle notes
    [587.33 * pitchShift, 880 * pitchShift].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.1 + idx * 0.08);
      g.gain.setValueAtTime(0.001, now + 0.1 + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.24, now + 0.13 + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72 + idx * 0.08);
      osc.connect(g);
      g.connect(master);
      osc.start(now + 0.1 + idx * 0.08);
      osc.stop(now + 0.8 + idx * 0.08);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });

    stopCallbacks.push(() => {
      try {
        noise.stop();
      } catch {
        // ignore
      }
    });
  } else if (snd.category === 'Music' || lower.includes('beat') || lower.includes('theme')) {
    // Rhythmic 4-beat synth groove preview
    durationMs = 2100;
    const notes = [146.83, 174.61, 220, 196, 146.83, 220, 261.63, 220];
    notes.forEach((n, idx) => {
      const t = now + idx * 0.24;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n * pitchShift, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.24);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });
  } else if (snd.category === 'Ambience' || lower.includes('hum') || lower.includes('loop')) {
    // Warm orbital / hearth ambience pad
    durationMs = 2000;
    [110 * pitchShift, 164.81 * pitchShift].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.35);
      g.gain.setValueAtTime(0.22, now + 1.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.95);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 2.0);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });
  } else {
    // Clean melodic studio chime
    durationMs = 900;
    [440 * pitchShift, 554.37 * pitchShift, 659.25 * pitchShift].forEach((freq, idx) => {
      const t = now + idx * 0.1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.58);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });
  }

  return {
    durationMs,
    stop: () => {
      stopCallbacks.forEach((fn) => fn());
      activeNodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      });
    },
  };
}

/** Synthesize a soft background music bed when "Play over music" is toggled on Space Hoops (or fallback). */
function synthesizeMusicBed(ctx: AudioContext, gainValue: number): { stop: () => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.001, gainValue * 0.2), now);
  master.connect(ctx.destination);

  const stops: (() => void)[] = [];
  const chord = [110, 164.81, 220, 261.63];
  chord.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.12);
    g.gain.setValueAtTime(0.14, now + 1.6);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 2.25);
    stops.push(() => {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    });
  });

  return {
    stop: () => {
      stops.forEach((fn) => fn());
      try {
        master.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

function resolveSoundSceneGroup(snd: SoundAssetItem): string {
  const raw = (snd.whereUsed || '').trim();
  const lower = raw.toLowerCase();

  if (snd.gameId === 'last-lantern') {
    if (lower.includes('emberfall') || lower.includes('level 1')) {
      return 'Level 1 · Emberfall';
    }
    if (lower.includes('marigold') || lower.includes('vale') || lower.includes('level 2')) {
      return 'Marigold Vale';
    }
    if (
      lower.includes('keep') ||
      lower.includes('tower') ||
      lower.includes('brazier') ||
      lower.includes('beacon') ||
      lower.includes('bombard') ||
      lower.includes('frostspire')
    ) {
      return 'Keep & Towers';
    }
  } else if (snd.gameId === 'space-hoops') {
    if (
      lower.includes('overtime') ||
      lower.includes('shot-clock') ||
      lower.includes('shot clock') ||
      lower.includes('buzzer')
    ) {
      return 'Overtime & Shot Clock';
    }
    if (
      lower.includes('cargo bay') ||
      lower.includes('court') ||
      lower.includes('arena') ||
      lower.includes('dunk') ||
      lower.includes('shot meter') ||
      lower.includes('jump shot')
    ) {
      return 'Cargo Bay Court';
    }
  }

  const prefix = raw.split('·')[0]?.trim();
  return prefix || 'General';
}

export const SoundsLabTab: React.FC<SoundsLabTabProps> = ({
  dataset,
  activeGame,
  activeProject,
  highlightSoundId,
  initialViewMode = 'game',
  masterMuted,
  onToggleMasterMute,
  darkMode,
  onAddToReviewQueue,
}) => {
  // Custom sounds generated live in session (isolated per game)
  const [generatedSounds, setGeneratedSounds] = useState<SoundAssetItem[]>([]);

  // 3-mode Sounds Lab navigation: Game Sounds | Real SFX Packs | Act & Voice Changer
  const [viewMode, setViewMode] = useState<SoundsViewMode>(initialViewMode);
  const [libCatFilter, setLibCatFilter] = useState<SfxPackCategory>('All Packs');
  const [libSearch, setLibSearch] = useState<string>('');
  const [addedPackIds, setAddedPackIds] = useState<string[]>([]);

  // Act & Voice Changer studio state
  const gameActingLines = useMemo(
    () => ACTING_LINES.filter((l) => l.gameId === activeGame),
    [activeGame]
  );
  const [selectedLineId, setSelectedLineId] = useState<string>(
    () => ACTING_LINES.find((l) => l.gameId === activeGame)?.id ?? ACTING_LINES[0].id
  );
  const [customLineText, setCustomLineText] = useState<string>(
    () => ACTING_LINES.find((l) => l.gameId === activeGame)?.line ?? ''
  );
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() =>
    activeGame === 'space-hoops' ? 'vc-bot' : 'vc-keeper'
  );
  const [selectedEngineId, setSelectedEngineId] = useState<VoiceEngineId>('chatterbox-vc');
  const [actingFeel, setActingFeel] = useState<ActingFeel>('match');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState<number>(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedLabel, setRecordedLabel] = useState<string>('Sample Acting Take (0:04)');
  const [vcPlayingSide, setVcPlayingSide] = useState<'raw' | 'converted' | null>(null);
  const [vcMicNotice, setVcMicNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const vcAudioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode]);

  useEffect(() => {
    const firstLine = ACTING_LINES.find((l) => l.gameId === activeGame);
    if (firstLine) {
      setSelectedLineId(firstLine.id);
      setCustomLineText(firstLine.line);
    }
    setSelectedVoiceId(activeGame === 'space-hoops' ? 'vc-bot' : 'vc-keeper');
  }, [activeGame]);

  // 100% Per-Game Isolation: NEVER leak Last Lantern sounds into Space Hoops
  const gameSounds = useMemo(() => {
    const fromDataset = dataset.sounds.filter((s) => s.gameId === activeGame);
    const base =
      fromDataset.length > 0
        ? fromDataset
        : activeGame === 'space-hoops'
          ? FALLBACK_SPACE_HOOPS_SOUNDS
          : [];
    const extras = generatedSounds.filter((s) => s.gameId === activeGame);
    return [...base, ...extras];
  }, [dataset.sounds, activeGame, generatedSounds]);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(228);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(380);
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<SoundCatFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [playOverMusic, setPlayOverMusic] = useState<boolean>(false);
  const [volumePct, setVolumePct] = useState<number>(80);
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() =>
    gameSounds[0] ? [gameSounds[0].id] : []
  );

  // Per-sound selectable take versions + live "Generating vX..." feedback
  const [takesBySoundId, setTakesBySoundId] = useState<Record<string, string[]>>({});
  const [activeTakeBySoundId, setActiveTakeBySoundId] = useState<Record<string, string>>({});
  const [generatingLabelById, setGeneratingLabelById] = useState<Record<string, string>>({});

  // Subtle honest audio feedback toast
  const [audioToast, setAudioToast] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bedMusicRef = useRef<HTMLAudioElement | null>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const synthStopRef = useRef<(() => void) | null>(null);
  const synthBedStopRef = useRef<(() => void) | null>(null);
  const synthProgressTimerRef = useRef<number | null>(null);
  const synthEndTimerRef = useRef<number | null>(null);
  const audioToastTimerRef = useRef<number | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    gameSounds[0] ? [gameSounds[0].id] : []
  );
  const [focusedSoundId, setFocusedSoundId] = useState<string | null>(
    () => gameSounds[0]?.id ?? null
  );
  const [noteText, setNoteText] = useState<string>(() =>
    gameSounds[0]
      ? `Refine "${gameSounds[0].name}" (${gameSounds[0].whereUsed}) so it sits clearly in the game mix.`
      : ''
  );
  const [attachments, setAttachments] = useState<AttachedMedia[]>([]);
  const [justQueuedMsg, setJustQueuedMsg] = useState<string | null>(null);

  const showAudioToast = useCallback((msg: string) => {
    if (audioToastTimerRef.current) {
      window.clearTimeout(audioToastTimerRef.current);
    }
    setAudioToast(msg);
    audioToastTimerRef.current = window.setTimeout(() => {
      setAudioToast(null);
      audioToastTimerRef.current = null;
    }, 2200);
  }, []);

  const stopAllAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (bedMusicRef.current) {
      bedMusicRef.current.pause();
      bedMusicRef.current.currentTime = 0;
    }
    if (synthStopRef.current) {
      synthStopRef.current();
      synthStopRef.current = null;
    }
    if (synthBedStopRef.current) {
      synthBedStopRef.current();
      synthBedStopRef.current = null;
    }
    if (synthProgressTimerRef.current) {
      window.clearInterval(synthProgressTimerRef.current);
      synthProgressTimerRef.current = null;
    }
    if (synthEndTimerRef.current) {
      window.clearTimeout(synthEndTimerRef.current);
      synthEndTimerRef.current = null;
    }
    setPlayingId(null);
  }, []);

  // Reset per-game state cleanly on game switch
  useEffect(() => {
    stopAllAudio();
    setSceneFilter('all');
    setCatFilter('All');
    setSearchQuery('');
    const first = gameSounds[0];
    setSelectedIds(first ? [first.id] : []);
    setFocusedSoundId(first?.id ?? null);
    setShortlistedIds((prev) => {
      const hasForGame = prev.some((id) => gameSounds.some((s) => s.id === id));
      return hasForGame ? prev : first ? [...prev, first.id] : prev;
    });
    setNoteText(
      first
        ? `Refine "${first.name}" (${first.whereUsed}) so it sits clearly in the game mix.`
        : ''
    );
    setAttachments([]);
  }, [activeGame]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (masterMuted) {
      stopAllAudio();
    }
  }, [masterMuted, stopAllAudio]);

  useEffect(() => {
    const normalized = Math.max(0, Math.min(1, volumePct / 100));
    const effectiveMuted = masterMuted || volumePct === 0;
    if (audioRef.current) {
      audioRef.current.volume = normalized;
      audioRef.current.muted = effectiveMuted;
    }
    if (bedMusicRef.current) {
      bedMusicRef.current.volume = normalized * 0.34;
      bedMusicRef.current.muted = effectiveMuted;
    }
  }, [volumePct, masterMuted]);

  useEffect(() => {
    if (!playOverMusic) {
      if (bedMusicRef.current) {
        bedMusicRef.current.pause();
        bedMusicRef.current.currentTime = 0;
      }
      if (synthBedStopRef.current) {
        synthBedStopRef.current();
        synthBedStopRef.current = null;
      }
    }
  }, [playOverMusic]);

  useEffect(() => {
    return () => {
      stopAllAudio();
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
      }
      if (audioToastTimerRef.current) {
        window.clearTimeout(audioToastTimerRef.current);
      }
      if (synthCtxRef.current) {
        void synthCtxRef.current.close().catch(() => {});
        synthCtxRef.current = null;
      }
    };
  }, [stopAllAudio]);

  useEffect(() => {
    if (highlightSoundId && gameSounds.some((s) => s.id === highlightSoundId)) {
      setSelectedIds([highlightSoundId]);
      setFocusedSoundId(highlightSoundId);
    }
  }, [highlightSoundId, gameSounds]);

  const sceneGroups = useMemo(() => {
    const counts = new Map<string, number>();
    gameSounds.forEach((s) => {
      const group = resolveSoundSceneGroup(s);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([label, count]) => ({
      id: label,
      label,
      count,
    }));
  }, [gameSounds]);

  const sceneFilteredSounds = useMemo(() => {
    if (sceneFilter === 'all') return gameSounds;
    return gameSounds.filter((s) => resolveSoundSceneGroup(s) === sceneFilter);
  }, [gameSounds, sceneFilter]);

  const filteredSounds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sceneFilteredSounds.filter((s) => {
      if (catFilter === 'Shortlist' && !shortlistedIds.includes(s.id)) return false;
      if (catFilter !== 'All' && catFilter !== 'Shortlist' && s.category !== catFilter) {
        return false;
      }
      if (
        q &&
        !`${s.name} ${s.purpose} ${s.whereUsed} ${s.category} ${resolveSoundSceneGroup(s)}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sceneFilteredSounds, catFilter, searchQuery, shortlistedIds]);

  const selectedSounds = useMemo(
    () => gameSounds.filter((s) => selectedIds.includes(s.id)),
    [gameSounds, selectedIds]
  );

  const getActiveTakeVersion = useCallback(
    (snd: SoundAssetItem) => activeTakeBySoundId[snd.id] ?? snd.version,
    [activeTakeBySoundId]
  );

  const getSoundTakes = useCallback(
    (snd: SoundAssetItem) => takesBySoundId[snd.id] ?? getInitialTakes(snd.version),
    [takesBySoundId]
  );

  const getAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!synthCtxRef.current || synthCtxRef.current.state === 'closed') {
      synthCtxRef.current = new AudioCtx();
    }
    if (synthCtxRef.current.state === 'suspended') {
      void synthCtxRef.current.resume().catch(() => {});
    }
    return synthCtxRef.current;
  }, []);

  const triggerSynthFallback = useCallback(
    (snd: SoundAssetItem, useMusicBed: boolean) => {
      const normalized = Math.max(0, Math.min(1, volumePct / 100));
      const ctx = getAudioContext();
      const activeVer = getActiveTakeVersion(snd);
      const variantOffset = Math.max(0, parseVersionNumber(activeVer) - 1);

      showAudioToast(`Preview audio synthesizing: ${snd.name} (${activeVer})`);

      let durationMs = 1100;
      if (ctx && normalized > 0 && !masterMuted) {
        const res = synthesizeGamePreview(ctx, snd, normalized, variantOffset);
        durationMs = res.durationMs;
        synthStopRef.current = res.stop;

        if (useMusicBed && snd.category !== 'Music') {
          const bedRes = synthesizeMusicBed(ctx, normalized);
          synthBedStopRef.current = bedRes.stop;
        }
      }

      setPlayingId(snd.id);
      setProgressMap((prev) => ({ ...prev, [snd.id]: 4 }));

      const startedAt = Date.now();
      synthProgressTimerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
        setProgressMap((prev) => ({ ...prev, [snd.id]: pct }));
      }, 60);

      synthEndTimerRef.current = window.setTimeout(() => {
        stopAllAudio();
        setProgressMap((prev) => ({ ...prev, [snd.id]: 0 }));
      }, durationMs + 50);
    },
    [volumePct, masterMuted, getAudioContext, getActiveTakeVersion, showAudioToast, stopAllAudio]
  );

  const togglePlay = useCallback(
    (snd: SoundAssetItem, forceMixOverMusic?: boolean) => {
      const useMusicBed = forceMixOverMusic ?? playOverMusic;

      if (playingId === snd.id && forceMixOverMusic === undefined) {
        stopAllAudio();
        return;
      }

      stopAllAudio();
      setFocusedSoundId(snd.id);

      if (masterMuted) {
        showAudioToast('Audio is muted — click Unmute to listen.');
        return;
      }

      const normalized = Math.max(0, Math.min(1, volumePct / 100));

      // If no real audioPath (e.g. Space Hoops SFX or newly generated track), synthesize crisp Web Audio directly!
      if (!snd.audioPath || !snd.audioPath.trim()) {
        triggerSynthFallback(snd, useMusicBed);
        return;
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.onended = () => {
          stopAllAudio();
        };
        audioRef.current.ontimeupdate = () => {
          const a = audioRef.current;
          if (!a || !a.duration) return;
          const pct = Math.min(100, Math.round((a.currentTime / a.duration) * 100));
          setProgressMap((prev) => ({ ...prev, [a.dataset.sndId || '']: pct }));
        };
      }

      audioRef.current.src = snd.audioPath;
      audioRef.current.dataset.sndId = snd.id;
      audioRef.current.volume = normalized;
      audioRef.current.muted = masterMuted || volumePct === 0;
      setPlayingId(snd.id);

      audioRef.current.play().catch(() => {
        // Honest fallback: synthesize real game SFX via Web Audio instead of silently failing
        triggerSynthFallback(snd, useMusicBed);
      });

      // Optional mix layering over active game's music bed
      if (useMusicBed && snd.category !== 'Music') {
        const gameMusicTrack = gameSounds.find(
          (s) => s.category === 'Music' && s.audioPath && s.audioPath.trim().length > 0
        );
        const bedUrl =
          gameMusicTrack?.audioPath ||
          (activeGame === 'last-lantern' ? LAST_LANTERN_MUSIC_BED : '');

        if (bedUrl) {
          if (!bedMusicRef.current) {
            bedMusicRef.current = new Audio(bedUrl);
            bedMusicRef.current.loop = true;
          } else if (!bedMusicRef.current.src.includes(bedUrl)) {
            bedMusicRef.current.src = bedUrl;
          }
          bedMusicRef.current.volume = normalized * 0.34;
          bedMusicRef.current.muted = masterMuted || volumePct === 0;
          bedMusicRef.current.currentTime = 0;
          bedMusicRef.current.play().catch(() => {
            const ctx = getAudioContext();
            if (ctx) {
              const bed = synthesizeMusicBed(ctx, normalized);
              synthBedStopRef.current = bed.stop;
            }
          });
        } else {
          const ctx = getAudioContext();
          if (ctx) {
            const bed = synthesizeMusicBed(ctx, normalized);
            synthBedStopRef.current = bed.stop;
          }
        }
      }
    },
    [
      playingId,
      playOverMusic,
      masterMuted,
      volumePct,
      activeGame,
      gameSounds,
      stopAllAudio,
      showAudioToast,
      triggerSynthFallback,
      getAudioContext,
    ]
  );

  // Reliable Spacebar quick-audition of the currently focused / selected sound card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'button' ||
        tag === 'select' ||
        tag === 'a' ||
        Boolean(target?.isContentEditable)
      ) {
        return;
      }
      const auditionTarget =
        filteredSounds.find((s) => s.id === focusedSoundId) ??
        selectedSounds[0] ??
        filteredSounds[0];
      if (!auditionTarget) return;
      e.preventDefault();
      togglePlay(auditionTarget);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedSoundId, selectedSounds, filteredSounds, togglePlay]);

  const toggleShortlist = (id: string) => {
    setShortlistedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCardSelect = (e: React.MouseEvent, snd: SoundAssetItem) => {
    setFocusedSoundId(snd.id);
    if (e.shiftKey) {
      setSelectedIds((prev) =>
        prev.includes(snd.id) ? prev.filter((id) => id !== snd.id) : [...prev, snd.id]
      );
    } else {
      setSelectedIds([snd.id]);
      setNoteText(`Refine "${snd.name}" (${snd.whereUsed}) so it sits clearly in the game mix.`);
    }
  };

  const handleToggleCheckbox = (snd: SoundAssetItem) => {
    setFocusedSoundId(snd.id);
    setSelectedIds((prev) =>
      prev.includes(snd.id) ? prev.filter((id) => id !== snd.id) : [...prev, snd.id]
    );
  };

  const handleGenerateAnotherTake = (snd: SoundAssetItem) => {
    if (generatingLabelById[snd.id]) return;
    const currentTakes = getSoundTakes(snd);
    const highestNum = currentTakes.reduce((max, t) => Math.max(max, parseVersionNumber(t)), 1);
    const nextVersion = `v${highestNum + 1}`;

    setFocusedSoundId(snd.id);
    setSelectedIds([snd.id]);
    setGeneratingLabelById((prev) => ({ ...prev, [snd.id]: `Generating ${nextVersion}…` }));

    window.setTimeout(() => {
      setTakesBySoundId((prev) => {
        const list = prev[snd.id] ?? getInitialTakes(snd.version);
        return {
          ...prev,
          [snd.id]: list.includes(nextVersion) ? list : [...list, nextVersion],
        };
      });
      setActiveTakeBySoundId((prev) => ({ ...prev, [snd.id]: nextVersion }));
      setGeneratingLabelById((prev) => {
        const copy = { ...prev };
        delete copy[snd.id];
        return copy;
      });
      showAudioToast(`Ready: ${snd.name} ${nextVersion}`);
    }, 620);
  };

  const handleGenerateFirstSfx = (targetCategory?: SoundAssetItem['category']) => {
    const category: SoundAssetItem['category'] =
      targetCategory ?? (catFilter !== 'All' && catFilter !== 'Shortlist' ? catFilter : 'Combat SFX');
    const newId = `gen-${activeGame}-${Date.now()}`;
    const isHoops = activeGame === 'space-hoops';
    const newItem: SoundAssetItem = {
      id: newId,
      gameId: activeGame,
      name:
        category === 'Voice Cast'
          ? isHoops
            ? 'Rook Arena Taunt Line'
            : 'Lantern Keeper Callout'
          : isHoops
            ? 'Zero-G Backboard Clash'
            : 'Torch Ignite Whoosh',
      purpose:
        category === 'Voice Cast'
          ? isHoops
            ? 'Short robot trash-talk line right after a block on Cargo Bay Court'
            : 'Warm narrator callout when a new night wave begins'
          : isHoops
            ? 'Crisp glass-and-steel rim impact for Space Hoops alley-oops'
            : 'Warm flame burst when lighting a new tower brazier',
      category,
      audioPath: '',
      lufs: category === 'Ambience' ? 'Background bed' : 'Balanced',
      version: 'v1',
      freshness: 'up_to_date',
      whereUsed:
        sceneFilter !== 'all'
          ? `${sceneFilter} · Live Mix`
          : isHoops
            ? 'Cargo Bay Court · Live Mix'
            : 'Emberfall Pass · Live Mix',
    };
    setGeneratedSounds((prev) => [...prev, newItem]);
    setSelectedIds([newId]);
    setFocusedSoundId(newId);
    setSearchQuery('');
    showAudioToast(`Created "${newItem.name}" — press Space to audition`);
  };

  const handleUseRealSfxPack = (pack: RealSfxPackItem) => {
    const newId = `lib-used-${pack.id}-${Date.now()}`;
    const mappedCat: SoundAssetItem['category'] =
      pack.category === 'Ambience' || pack.category === 'Fire & Weather'
        ? 'Ambience'
        : 'Combat SFX';
    const newSound: SoundAssetItem = {
      id: newId,
      gameId: activeGame,
      name: pack.name,
      purpose: `${pack.description} (${pack.source} · ${pack.license})`,
      category: mappedCat,
      audioPath: '',
      lufs: mappedCat === 'Ambience' ? 'Background bed' : 'Balanced',
      version: 'v1',
      freshness: 'up_to_date',
      whereUsed: `${activeProject.name} · Real SFX Pack`,
    };
    setGeneratedSounds((prev) => [...prev, newSound]);
    setAddedPackIds((prev) => (prev.includes(pack.id) ? prev : [...prev, pack.id]));
    onAddToReviewQueue({
      targetId: newId,
      targetName: `${pack.name} (${pack.source})`,
      tab: 'sounds',
      note: `Wire real DMCA-safe SFX "${pack.name}" from ${pack.source} (${pack.license}) into ${activeProject.name} — trim, normalize, and pitch-jitter cleanly.`,
      attachments: [],
      action: 'note',
    });
    showAudioToast(`Added "${pack.name}" (${pack.source}) to ${activeProject.name}`);
  };

  const stopVoiceCompare = useCallback(() => {
    if (vcAudioElRef.current) {
      vcAudioElRef.current.pause();
      vcAudioElRef.current.currentTime = 0;
    }
    if (synthStopRef.current) {
      synthStopRef.current();
      synthStopRef.current = null;
    }
    setVcPlayingSide(null);
  }, []);

  const handleToggleMicRecord = async () => {
    if (isRecording) {
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    setVcMicNotice(null);
    stopAllAudio();
    stopVoiceCompare();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVcMicNotice('No mic detected in this browser — using Sample Acting Take (0:04) so you can preview right away.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioUrl(url);
        const secLabel = Math.max(1, Math.round(recordElapsedSec));
        setRecordedLabel(`Your Acting Take (0:0${Math.min(9, secLabel)})`);
        showAudioToast('Acting take recorded — click Play Character Voice to A/B compare');
      };
      mr.start();
      setIsRecording(true);
      setRecordElapsedSec(0);
      const startedAt = Date.now();
      recordTimerRef.current = window.setInterval(() => {
        setRecordElapsedSec((Date.now() - startedAt) / 1000);
      }, 100);
    } catch {
      setVcMicNotice('Microphone permission blocked — using Sample Acting Take (0:04) for preview.');
    }
  };

  const handlePlayVoiceSide = (side: 'raw' | 'converted') => {
    if (vcPlayingSide === side) {
      stopVoiceCompare();
      return;
    }
    stopAllAudio();
    stopVoiceCompare();

    if (masterMuted) {
      showAudioToast('Audio is muted — click Unmute to listen.');
      return;
    }

    if (side === 'raw' && recordedAudioUrl) {
      if (!vcAudioElRef.current) vcAudioElRef.current = new Audio();
      vcAudioElRef.current.src = recordedAudioUrl;
      vcAudioElRef.current.volume = Math.max(0.1, volumePct / 100);
      vcAudioElRef.current.onended = () => setVcPlayingSide(null);
      setVcPlayingSide('raw');
      vcAudioElRef.current.play().catch(() => setVcPlayingSide(null));
      return;
    }

    const ctx = getAudioContext();
    const voice = VOICE_TARGET_PRESETS.find((v) => v.id === selectedVoiceId) ?? VOICE_TARGET_PRESETS[0];
    const feelMult = actingFeel === 'intense' ? 1.12 : actingFeel === 'whisper' ? 0.85 : 1.0;
    const baseGain = Math.max(0.08, (volumePct / 100) * 0.45);
    setVcPlayingSide(side);

    if (ctx) {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(baseGain * (actingFeel === 'whisper' && side === 'converted' ? 0.65 : 1), now);
      master.connect(ctx.destination);

      const freqs =
        side === 'raw'
          ? [210, 240, 225, 265, 200]
          : [210, 240, 225, 265, 200].map((f) => f * voice.pitchMult * feelMult);
      const stops: (() => void)[] = [];
      freqs.forEach((freq, idx) => {
        const t = now + idx * 0.22;
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = side === 'raw' ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(side === 'raw' ? 1600 : actingFeel === 'whisper' ? 850 : 1100, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.26, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(filt);
        filt.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 0.22);
        stops.push(() => {
          try {
            osc.stop();
          } catch {
            // already stopped
          }
        });
      });

      synthStopRef.current = () => {
        stops.forEach((fn) => fn());
        try {
          master.disconnect();
        } catch {
          // ignore
        }
      };
    }

    window.setTimeout(() => {
      setVcPlayingSide((cur) => (cur === side ? null : cur));
    }, 1250);
  };

  const handleUseVoiceTakeInGame = () => {
    const voice = VOICE_TARGET_PRESETS.find((v) => v.id === selectedVoiceId) ?? VOICE_TARGET_PRESETS[0];
    const engine = VOICE_ENGINES.find((e) => e.id === selectedEngineId) ?? VOICE_ENGINES[0];
    const activeLine = gameActingLines.find((l) => l.id === selectedLineId);
    const charLabel = activeLine?.character ?? 'Character';
    const newId = `vc-take-${activeGame}-${Date.now()}`;
    const newSound: SoundAssetItem = {
      id: newId,
      gameId: activeGame,
      name: `${charLabel} — ${voice.name.split(' ')[0]} Take`,
      purpose: `"${customLineText.trim() || activeLine?.line || 'Acted line'}" · via ${engine.name}`,
      category: 'Voice Cast',
      audioPath: '',
      lufs: 'Voice clear',
      version: 'v1',
      freshness: 'up_to_date',
      whereUsed: `${activeProject.name} · Voice Cast`,
    };
    setGeneratedSounds((prev) => [...prev, newSound]);
    onAddToReviewQueue({
      targetId: newId,
      targetName: `${charLabel} Voice Conversion (${voice.name})`,
      tab: 'sounds',
      note: `Convert my acting take ("${recordedLabel}") for "${customLineText.trim()}" into "${voice.name}" using ${engine.name} (feel: ${actingFeel === 'match' ? 'match my acting 1:1' : actingFeel === 'intense' ? 'more intense' : 'whispered / eerie'}) and drop it into ${activeProject.name}.`,
      attachments: [],
      action: 'note',
    });
    showAudioToast(`Queued "${voice.name}" conversion via ${engine.name}`);
  };

  const filteredRealSfx = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return REAL_SFX_LIBRARY.filter((item) => {
      if (libCatFilter !== 'All Packs' && item.category !== libCatFilter) return false;
      if (q && !`${item.name} ${item.description} ${item.source} ${item.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [libCatFilter, libSearch]);

  const handleQueueSound = () => {
    if (!noteText.trim() || selectedSounds.length === 0) return;
    onAddToReviewQueue({
      targetId: selectedSounds[0].id,
      targetName: selectedSounds
        .map((s) => `${s.name} (${getActiveTakeVersion(s)})`)
        .join(', '),
      tab: 'sounds',
      note: noteText.trim(),
      attachments,
      action: 'note',
    });
    setJustQueuedMsg('Added');
    setTimeout(() => setJustQueuedMsg(null), 1500);
  };

  const handleRevertSound = () => {
    if (selectedSounds.length === 0) return;
    const primary = selectedSounds[0];
    const activeVer = getActiveTakeVersion(primary);
    onAddToReviewQueue({
      targetId: primary.id,
      targetName: `${primary.name} (Revert ${activeVer} → v1)`,
      tab: 'sounds',
      note: `Revert ${primary.name} back to previous saved version v1.`,
      attachments: [],
      action: 'revert',
    });
    setJustQueuedMsg('Queued revert');
    setTimeout(() => setJustQueuedMsg(null), 1500);
  };

  const categories: SoundCatFilter[] = [
    'All',
    'Music',
    'Combat SFX',
    'Ambience',
    'Voice Cast',
    'Shortlist',
  ];

  const getCategoryCount = (cat: SoundCatFilter): number => {
    if (cat === 'All') return sceneFilteredSounds.length;
    if (cat === 'Shortlist') {
      return shortlistedIds.filter((id) => sceneFilteredSounds.some((s) => s.id === id)).length;
    }
    return sceneFilteredSounds.filter((s) => s.category === cat).length;
  };

  const hasActiveFilter =
    sceneFilter !== 'all' || catFilter !== 'All' || searchQuery.trim().length > 0;

  const railBtnCls = (active: boolean, dimmed = false) =>
    `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
      active
        ? darkMode
          ? 'bg-slate-800 text-white font-medium ring-1 ring-slate-700'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : dimmed
          ? darkMode
            ? 'text-slate-500 opacity-65 hover:opacity-100 hover:bg-slate-800/50 hover:text-slate-200'
            : 'text-[#6b7280] opacity-65 hover:opacity-100 hover:bg-white/70 hover:text-[#111827]'
          : darkMode
            ? 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
    }`;

  const mutedTextCls = darkMode ? 'text-slate-300' : 'text-[#525c6b]';

  const renderStatusDot = (freshness: SoundAssetItem['freshness']) => {
    const labelCls = `inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
      darkMode ? 'text-slate-300' : 'text-[#4b5563]'
    }`;
    if (freshness === 'up_to_date') {
      return (
        <span className={labelCls}>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Up to date</span>
        </span>
      );
    }
    if (freshness === 'updating') {
      return (
        <span className={labelCls}>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          <span>Updating</span>
        </span>
      );
    }
    return (
      <span className={labelCls}>
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>Needs look</span>
      </span>
    );
  };

  const activeFocusId =
    focusedSoundId && filteredSounds.some((s) => s.id === focusedSoundId)
      ? focusedSoundId
      : selectedSounds[0]?.id ?? filteredSounds[0]?.id ?? null;

  return (
    <div
      className={`flex-1 flex min-h-0 overflow-hidden ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]'
      }`}
    >
      {/* COLLAPSIBLE & RESIZABLE LEFT SIDEBAR (Search -> Scenes / Places -> Categories) */}
      {viewMode === 'game' && sidebarOpen && (
        <>
        <aside
          aria-label="Sounds navigation and filters"
          style={{ width: sidebarWidth }}
          className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
            darkMode
              ? 'bg-slate-950 border-slate-800 text-slate-200'
              : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
          }`}
        >
          <div className="space-y-3.5">
            {/* Sidebar Header + Collapse Toggle */}
            <div className="flex items-center justify-between gap-2 px-1">
              <span
                className={`text-[12px] font-semibold tracking-[-0.01em] ${
                  darkMode ? 'text-slate-200' : 'text-[#111827]'
                }`}
              >
                Sounds
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  darkMode
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/70'
                }`}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Top Search Input */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100 focus-within:border-slate-500'
                  : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
              }`}
            >
              <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sounds..."
                aria-label="Search sounds"
                className={`w-full text-[12px] bg-transparent outline-none ${
                  darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear sound search"
                  className={`${mutedTextCls} hover:opacity-100 cursor-pointer`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Section 1: Scenes / Places */}
            <div className="space-y-1">
              <div
                className={`px-2 text-[11.5px] font-medium ${
                  darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                }`}
              >
                Scenes / Places
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setSceneFilter('all')}
                  className={railBtnCls(sceneFilter === 'all')}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">All scenes</span>
                  </span>
                  <span className={`text-[11px] tabular-nums shrink-0 ${mutedTextCls}`}>
                    {gameSounds.length}
                  </span>
                </button>

                {sceneGroups.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setSceneFilter(grp.id)}
                    className={railBtnCls(sceneFilter === grp.id)}
                  >
                    <span className="truncate">{grp.label}</span>
                    <span className={`text-[11px] tabular-nums shrink-0 ${mutedTextCls}`}>
                      {grp.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Clean 1px Hairline Divider */}
            <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

            {/* Section 2: Categories */}
            <div className="space-y-1">
              <div
                className={`px-2 text-[11.5px] font-medium ${
                  darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                }`}
              >
                Categories
              </div>
              <div className="space-y-0.5">
                {categories.map((cat) => {
                  const active = catFilter === cat;
                  const isShortlist = cat === 'Shortlist';
                  const count = getCategoryCount(cat);
                  const isEmptyCategory = cat !== 'All' && count === 0;
                  const label = cat === 'All' ? 'All sounds' : cat;

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatFilter(cat)}
                      title={
                        isEmptyCategory
                          ? `No ${cat} tracks in ${activeProject.name} yet`
                          : `Show ${label} (${count})`
                      }
                      className={railBtnCls(active, isEmptyCategory)}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {cat === 'All' && <Layers className="w-3.5 h-3.5 shrink-0 opacity-70" />}
                        {isShortlist && (
                          <Star className="w-3.5 h-3.5 shrink-0 fill-amber-400 text-amber-500" />
                        )}
                        <span className="truncate">{label}</span>
                      </span>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          active ? 'opacity-85' : mutedTextCls
                        }`}
                      >
                        {isEmptyCategory ? `(${count})` : count}
                      </span>
                    </button>
                  );
                })}
              </div>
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
          ariaLabel="Resize sounds sidebar"
        />
        </>
      )}

      {/* RIGHT MAIN AREA: Minimal Audio Bar + Sound Cards + Docked Prompt Box */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Clean Minimal Top Bar (Mode Switcher + Expand button if collapsed + Mute/Volume + Space hint) */}
        <div
          className={`px-4 py-2 border-b flex items-center justify-between gap-3 shrink-0 flex-wrap ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            {viewMode === 'game' && !sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand sounds sidebar"
                aria-label="Expand sounds sidebar"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Filters</span>
              </button>
            )}

            {/* 3-Mode Sounds Lab Switcher */}
            <div
              role="tablist"
              aria-label="Sounds Lab mode"
              className={`inline-flex items-center p-0.5 rounded-lg border shrink-0 ${
                darkMode ? 'bg-slate-950 border-slate-700' : 'bg-[#f3f4f6] border-[#e5e7eb]'
              }`}
            >
              {(
                [
                  { id: 'game', label: 'Game Sounds', icon: Waves },
                  { id: 'library', label: 'Real SFX Packs', icon: FolderOpen },
                  { id: 'voice-changer', label: 'Act & Voice Changer', icon: Mic },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = viewMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setViewMode(m.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? darkMode
                          ? 'bg-slate-800 text-white shadow-2xs ring-1 ring-slate-600'
                          : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                        : darkMode
                          ? 'text-slate-400 hover:text-slate-200'
                          : 'text-[#6b7280] hover:text-[#111827]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {viewMode === 'game' && (
              <span className={`text-[12px] font-medium truncate ${mutedTextCls}`}>
                {filteredSounds.length} {filteredSounds.length === 1 ? 'sound' : 'sounds'}
                {sceneFilter !== 'all' ? ` · ${sceneFilter}` : ''}
                {catFilter !== 'All' ? ` · ${catFilter}` : ''}
              </span>
            )}

            {viewMode === 'game' && hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSceneFilter('all');
                  setCatFilter('All');
                  setSearchQuery('');
                }}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                    : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#4b5563] hover:text-[#111827]'
                }`}
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Local Audio Mute + Volume Control (0–100%) */}
            <div
              className={`flex items-center gap-2 px-2 py-1 rounded-lg border ${
                darkMode
                  ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (masterMuted && volumePct === 0) {
                    setVolumePct(80);
                  }
                  onToggleMasterMute();
                }}
                aria-pressed={masterMuted}
                title={masterMuted ? 'Unmute Studio audio' : 'Mute Studio audio'}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  masterMuted
                    ? darkMode
                      ? 'border-rose-700/70 bg-rose-950/70 text-rose-200 hover:bg-rose-900/70'
                      : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100/80'
                    : darkMode
                      ? 'border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-700'
                      : 'border-[#e5e7eb] bg-white text-[#374151] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                {masterMuted || volumePct === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{masterMuted ? 'Unmute' : 'Mute'}</span>
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={masterMuted ? 0 : volumePct}
                aria-label="Audio volume"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolumePct(next);
                  if (next > 0 && masterMuted) {
                    onToggleMasterMute();
                  } else if (next === 0 && !masterMuted) {
                    onToggleMasterMute();
                  }
                }}
                className={`w-20 h-1.5 rounded-lg cursor-pointer ${
                  darkMode ? 'accent-rose-400' : 'accent-[#111827]'
                }`}
              />
              <span className={`w-8 text-right text-[11px] font-medium tabular-nums ${mutedTextCls}`}>
                {masterMuted ? 0 : volumePct}%
              </span>
            </div>

            <span className={`hidden lg:inline-flex items-center gap-1 text-[11px] ${mutedTextCls}`}>
              <kbd
                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                  darkMode
                    ? 'bg-slate-800 border-slate-600 text-slate-100'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                }`}
              >
                Space
              </kbd>
              <span>Quick audition</span>
            </span>
          </div>
        </div>

      {/* Subtle Honest Synth Audio Feedback Pill */}
      {audioToast && (
        <div
          role="status"
          aria-live="polite"
          className={`mx-4 mt-2.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium flex items-center justify-between gap-2 ${
            darkMode
              ? 'bg-slate-900 border-rose-500/50 text-slate-100'
              : 'bg-rose-50/90 border-rose-200 text-rose-900'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span>{audioToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setAudioToast(null)}
            aria-label="Dismiss audio notice"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Local Audio Mute Notice if muted */}
      {masterMuted && (
        <div
          className={`mx-4 mt-3 px-3 py-2 rounded-xl border text-[12px] flex items-center justify-between ${
            darkMode
              ? 'bg-rose-950/50 border-rose-800/70 text-rose-200'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <VolumeX className={`w-4 h-4 ${darkMode ? 'text-rose-400' : 'text-rose-600'}`} />
            Studio audio is currently muted.
          </span>
          <button
            type="button"
            onClick={() => {
              if (volumePct === 0) setVolumePct(80);
              onToggleMasterMute();
            }}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
          >
            Unmute Audio
          </button>
        </div>
      )}

      {/* Main Content: Game Sounds OR Real SFX Packs OR Act & Voice Changer */}
      {viewMode === 'game' && (
      <div className="flex-1 flex p-4 min-h-0 overflow-hidden">
        <div
          className={`flex-1 min-w-0 overflow-y-auto pr-1 ${
            selectedSounds.length > 0 ? 'mr-2' : ''
          }`}
        >
          {filteredSounds.length === 0 ? (
            <div
              className={`h-60 rounded-xl border border-dashed flex flex-col items-center justify-center text-[13px] gap-2.5 px-4 text-center ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-300'
                  : 'bg-white border-[#d1d5db] text-[#525c6b]'
              }`}
            >
              <span className="font-medium">
                {catFilter === 'Voice Cast'
                  ? `No Voice Cast tracks for ${activeProject.name} yet.`
                  : `No ${activeProject.name} sounds match your filter.`}
              </span>
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <button
                  type="button"
                  onClick={() =>
                    handleGenerateFirstSfx(
                      catFilter !== 'All' && catFilter !== 'Shortlist' ? catFilter : 'Combat SFX'
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                    darkMode
                      ? 'bg-rose-500 hover:bg-rose-600 text-white'
                      : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {activeGame === 'space-hoops'
                      ? 'Generate first Space Hoops SFX'
                      : `Generate first ${activeProject.name} SFX`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSceneFilter('all');
                    setCatFilter('All');
                    setSearchQuery('');
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer transition-colors ${
                    darkMode
                      ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                      : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                  }`}
                >
                  Clear filters
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(310px,1fr))] gap-3 pb-3">
              {filteredSounds.map((snd, idx) => {
                const isSelected = selectedIds.includes(snd.id);
                const isFocused = activeFocusId === snd.id;
                const isPlaying = playingId === snd.id;
                const isShortlisted = shortlistedIds.includes(snd.id);
                const pct = progressMap[snd.id] || 0;
                const canLayerOverMusic = snd.category !== 'Music';
                const mixBadge = getPlainMixBadge(snd);
                const takes = getSoundTakes(snd);
                const activeTake = getActiveTakeVersion(snd);
                const generatingText = generatingLabelById[snd.id];

                return (
                  <div
                    key={snd.id}
                    onClick={(e) => handleCardSelect(e, snd)}
                    className={`rounded-xl border p-3.5 transition-all cursor-pointer space-y-3 ${
                      isFocused
                        ? darkMode
                          ? 'bg-slate-900 border-rose-500 ring-2 ring-rose-500 shadow-sm'
                          : 'bg-white border-rose-500 ring-2 ring-rose-500 shadow-xs'
                        : isSelected
                          ? darkMode
                            ? 'bg-slate-900 border-slate-400 ring-1 ring-slate-400'
                            : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-xs'
                          : darkMode
                            ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                            : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                    }`}
                  >
                    {/* Top Row: Accessible Dark-Contrast Checkbox + Title + Take Chips + Status Dot */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="relative mt-0.5 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleCheckbox(snd)}
                            aria-label={`Select ${snd.name}`}
                            className={`peer appearance-none w-4.5 h-4.5 rounded-[5px] border transition-colors cursor-pointer ${
                              darkMode
                                ? 'border-slate-500 bg-transparent checked:bg-rose-500 checked:border-rose-500'
                                : 'border-slate-400 bg-white checked:bg-rose-500 checked:border-rose-500'
                            }`}
                          />
                          <Check className="w-3 h-3 stroke-[2.75] text-white pointer-events-none absolute opacity-0 peer-checked:opacity-100 transition-opacity" />
                        </label>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
                            <h3 className="text-[13px] font-semibold truncate">{snd.name}</h3>
                            {/* Selectable Version / Take Chips */}
                            <div className="inline-flex items-center gap-1 shrink-0">
                              {takes.map((ver) => {
                                const isActiveTake = ver === activeTake;
                                return (
                                  <button
                                    key={ver}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveTakeBySoundId((prev) => ({
                                        ...prev,
                                        [snd.id]: ver,
                                      }));
                                      setFocusedSoundId(snd.id);
                                    }}
                                    title={`Audition take ${ver}`}
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums transition-colors cursor-pointer ${
                                      isActiveTake
                                        ? darkMode
                                          ? 'bg-rose-700 text-white'
                                          : 'bg-[#111827] text-white'
                                        : darkMode
                                          ? 'bg-slate-800 border border-slate-600 text-slate-300 hover:text-white'
                                          : 'bg-[#f3f4f6] border border-[#d1d5db] text-[#374151] hover:text-[#111827]'
                                    }`}
                                  >
                                    {ver}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <p className={`text-[11.5px] mt-0.5 line-clamp-1 ${mutedTextCls}`}>
                            {snd.purpose}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {renderStatusDot(snd.freshness)}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleShortlist(snd.id);
                          }}
                          title={isShortlisted ? 'Remove from shortlist' : 'Star for shortlist'}
                          aria-label={isShortlisted ? 'Remove from shortlist' : 'Star for shortlist'}
                          aria-pressed={isShortlisted}
                          className={`p-1 rounded-md border transition-colors cursor-pointer ${
                            isShortlisted
                              ? darkMode
                                ? 'bg-amber-950/60 border-amber-500/60 text-amber-400'
                                : 'bg-amber-50 border-amber-200 text-amber-500'
                              : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-amber-400'
                                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280] hover:text-amber-500'
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Real Audio Play Control + Play Over Music Toggle + Waveform Bars */}
                    <div
                      className={`rounded-xl border p-2.5 flex items-center gap-2.5 ${
                        darkMode
                          ? 'bg-slate-800/80 border-slate-700'
                          : 'bg-[#f8f9fb] border-[#e5e7eb]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePlay(snd);
                        }}
                        title={isPlaying ? 'Pause preview (Space)' : 'Play audio preview (Space)'}
                        className={`w-8.5 h-8.5 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-2xs ${
                          isPlaying
                            ? 'bg-rose-500 text-white hover:bg-rose-600'
                            : darkMode
                              ? 'bg-slate-900 border border-slate-600 text-slate-100 hover:bg-slate-700'
                              : 'bg-white border border-[#e5e7eb] text-[#111827] hover:border-[#111827]'
                        }`}
                      >
                        {isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 ml-0.5" />
                        )}
                      </button>

                      {canLayerOverMusic && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = !playOverMusic;
                            setPlayOverMusic(next);
                            if (isPlaying) {
                              togglePlay(snd, next);
                            }
                          }}
                          title={`Layer this sound effect over ${activeProject.name}'s music bed`}
                          aria-pressed={playOverMusic}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            playOverMusic
                              ? darkMode
                                ? 'bg-white border-white text-slate-900'
                                : 'bg-[#111827] border-[#111827] text-white'
                              : darkMode
                                ? 'bg-slate-900 border-slate-600 text-slate-200 hover:text-white hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#374151] hover:text-[#111827]'
                          }`}
                        >
                          <Music className="w-3 h-3 shrink-0" />
                          <span>Play over music</span>
                        </button>
                      )}

                      {/* Waveform Bars */}
                      <div className="flex-1 h-8 flex items-end gap-[2.5px] px-1">
                        {WAVE_BARS.map((h, bIdx) => {
                          const barHeight = ((h + idx * 17 + bIdx * 7) % 72) + 22;
                          const filled = isPlaying && (bIdx / WAVE_BARS.length) * 100 <= pct;
                          return (
                            <div
                              key={bIdx}
                              style={{
                                height: `${barHeight}%`,
                                animationDelay: `${(bIdx % 6) * 0.11}s`,
                              }}
                              className={`flex-1 rounded-full transition-colors ${
                                isPlaying ? 'animate-soundbar' : ''
                              } ${
                                filled || isPlaying
                                  ? 'bg-rose-500'
                                  : darkMode
                                    ? 'bg-slate-500'
                                    : 'bg-[#cbd5e1]'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* Metadata Footer: Human Mix Badge + Where Used + High-Contrast "Another take" */}
                    <div className={`flex items-center justify-between text-[11px] gap-2 ${mutedTextCls}`}>
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        {snd.category === 'Voice Cast' ? (
                          <Mic className="w-3 h-3 shrink-0" />
                        ) : snd.category === 'Music' ? (
                          <Waves className="w-3 h-3 shrink-0" />
                        ) : (
                          <Volume2 className="w-3 h-3 shrink-0" />
                        )}
                        <strong
                          className={`font-medium shrink-0 ${
                            darkMode ? 'text-slate-100' : 'text-[#111827]'
                          }`}
                        >
                          {snd.category}
                        </strong>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${
                            darkMode
                              ? 'bg-slate-800 border-slate-600 text-slate-200'
                              : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                          }`}
                        >
                          {mixBadge}
                        </span>
                        <span className="truncate">· {snd.whereUsed}</span>
                      </span>

                      <button
                        type="button"
                        disabled={Boolean(generatingText)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGenerateAnotherTake(snd);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-75 ${
                          generatingText
                            ? darkMode
                              ? 'bg-rose-950/70 border-rose-500/60 text-rose-200'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                            : darkMode
                              ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700 hover:border-slate-500'
                              : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                        }`}
                      >
                        {generatingText ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{generatingText}</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Another take</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Universal Selection -> Resizable Docked Floating Prompt Box */}
        {selectedSounds.length > 0 && (
          <>
            <ResizeHandle
              side="left"
              width={rightPanelWidth}
              minWidth={310}
              maxWidth={540}
              onResize={setRightPanelWidth}
              darkMode={darkMode}
              ariaLabel="Resize sounds direction panel"
            />
            <div
              style={{ width: rightPanelWidth }}
              className="ml-2 shrink-0 min-h-0 overflow-y-auto [&>aside]:w-full"
            >
              <FloatingPromptBox
                selectedLabels={selectedSounds.map(
                  (s) => `${s.name} (${getActiveTakeVersion(s)})`
                )}
                noteText={noteText}
                onChangeNoteText={setNoteText}
                attachments={attachments}
                onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
                onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                onAddToQueue={handleQueueSound}
                canRevert={selectedSounds.some((s) => getActiveTakeVersion(s) !== 'v1')}
                revertLabel={`Revert ${selectedSounds[0] ? getActiveTakeVersion(selectedSounds[0]) : 'v2'} → v1`}
                onRevert={handleRevertSound}
                onClearSelection={() => setSelectedIds([])}
                variant="docked"
                darkMode={darkMode}
                justQueuedMsg={justQueuedMsg}
              />
            </div>
          </>
        )}
      </div>
      )}

      {viewMode === 'library' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="space-y-1 max-w-[680px]">
              <h2 className="text-[18px] font-semibold tracking-[-0.02em]">
                Pick Real Recorded Sounds First (Zero Prompt Guessing)
              </h2>
              <p className={`text-[13px] leading-snug ${mutedTextCls}`}>
                Audition curated DMCA-safe free SFX packs by ear before asking AI to invent a sound.
                Every clip below is safe for Twitch &amp; commercial games.
              </p>
            </div>
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border w-full md:w-[250px] ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-white border-[#e5e7eb] text-[#111827]'
              }`}
            >
              <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
              <input
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Search door, fire, click..."
                aria-label="Search real SFX packs"
                className="w-full text-[12px] bg-transparent outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SFX_PACK_CATEGORIES.map((cat) => {
              const active = libCatFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLibCatFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                    active
                      ? darkMode
                        ? 'bg-white border-white text-slate-900'
                        : 'bg-[#111827] border-[#111827] text-white'
                      : darkMode
                        ? 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(295px,1fr))] gap-3 pb-4">
            {filteredRealSfx.map((pack, idx) => {
              const isPlaying = playingId === pack.id;
              const isAdded = addedPackIds.includes(pack.id);
              const syntheticItem: SoundAssetItem = {
                id: pack.id,
                gameId: activeGame,
                name: `${pack.name} ${pack.synthHint}`,
                purpose: pack.description,
                category: pack.synthKind,
                audioPath: '',
                lufs: 'Balanced',
                version: 'v1',
                freshness: 'up_to_date',
                whereUsed: pack.source,
              };
              return (
                <div
                  key={pack.id}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                    darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[13px] font-semibold leading-snug">{pack.name}</h3>
                      <span
                        className={`text-[10.5px] tabular-nums px-1.5 py-0.5 rounded border shrink-0 ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-300'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                        }`}
                      >
                        {pack.duration}
                      </span>
                    </div>
                    <p className={`text-[12px] leading-snug ${mutedTextCls}`}>{pack.description}</p>
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                          darkMode
                            ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {pack.source}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-300'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                        }`}
                      >
                        {pack.license}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => togglePlay(syntheticItem)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                        isPlaying
                          ? 'bg-rose-500 border-rose-500 text-white'
                          : darkMode
                            ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                            : 'bg-[#f8f9fb] border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                      }`}
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Stop' : 'Preview'}</span>
                    </button>

                    <div className="flex-1 h-5 flex items-end gap-[2px] px-1">
                      {WAVE_BARS.slice(0, 12).map((h, bIdx) => (
                        <div
                          key={bIdx}
                          style={{ height: `${((h + idx * 13 + bIdx * 11) % 68) + 24}%` }}
                          className={`flex-1 rounded-full ${
                            isPlaying ? 'bg-rose-500' : darkMode ? 'bg-slate-600' : 'bg-[#cbd5e1]'
                          }`}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUseRealSfxPack(pack)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer shrink-0 ${
                        isAdded
                          ? darkMode
                            ? 'bg-emerald-950 border border-emerald-700 text-emerald-200'
                            : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                          : darkMode
                            ? 'bg-white text-slate-900 hover:bg-slate-200'
                            : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                      }`}
                    >
                      {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{isAdded ? 'Added' : 'Use in Game'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'voice-changer' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          <div className="max-w-[1120px] mx-auto space-y-5 pb-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-2">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-rose-500">
                  <Mic className="w-3.5 h-3.5" />
                  <span>Act Your Own Line → Swap Into Any Character Voice</span>
                </div>
                <h2 className="text-[20px] font-semibold tracking-[-0.02em]">
                  Don&apos;t love flat AI voice acting? Act it once on your mic.
                </h2>
                <p className={`text-[13px] max-w-[700px] ${mutedTextCls}`}>
                  Keep your exact pauses, laughs, yelling, and timing — then convert your voice
                  locally for free (runs on your PC or 2nd PC) or via ElevenLabs Voice Changer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('library')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Need SFX instead? Browse Real Packs</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* LEFT COLUMN: 1. Record Your Acting Take */}
              <div
                className={`lg:col-span-5 rounded-2xl border p-4 space-y-4 ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold">1. Act &amp; Record Your Line</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                      darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    Step 1 of 2
                  </span>
                </div>

                {/* Preset Dialogue Lines for Active Game */}
                <div className="space-y-1.5">
                  <label className={`text-[11.5px] font-medium ${mutedTextCls}`}>
                    Pick a line for {activeProject.name}
                  </label>
                  <div className="space-y-1.5">
                    {gameActingLines.map((preset) => {
                      const active = selectedLineId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setSelectedLineId(preset.id);
                            setCustomLineText(preset.line);
                          }}
                          className={`w-full text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer space-y-0.5 ${
                            active
                              ? darkMode
                                ? 'bg-rose-950/35 border-rose-500/70'
                                : 'bg-rose-50/70 border-rose-300'
                              : darkMode
                                ? 'bg-slate-950/60 border-slate-800 hover:border-slate-600'
                                : 'bg-[#f8f9fb] border-[#e5e7eb] hover:border-[#cbd5e1]'
                          }`}
                        >
                          <div className="text-[11px] font-semibold">{preset.character}</div>
                          <div className="text-[12.5px] font-medium leading-snug">
                            &ldquo;{preset.line}&rdquo;
                          </div>
                          <div className={`text-[11px] ${mutedTextCls}`}>{preset.direction}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editable Line Script */}
                <div className="space-y-1">
                  <label htmlFor="vc-custom-line" className={`text-[11.5px] font-medium ${mutedTextCls}`}>
                    Or edit the line you want to act
                  </label>
                  <textarea
                    id="vc-custom-line"
                    rows={2}
                    value={customLineText}
                    onChange={(e) => setCustomLineText(e.target.value)}
                    className={`w-full rounded-xl border px-3 py-2 text-[12.5px] outline-none resize-none ${
                      darkMode
                        ? 'bg-slate-950 border-slate-700 text-slate-100 focus:border-rose-500'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] focus:border-[#111827]'
                    }`}
                  />
                </div>

                {/* Active Take Waveform + Mic Record Button */}
                <div
                  className={`rounded-xl border p-3 space-y-2.5 ${
                    darkMode ? 'bg-slate-950 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="inline-flex items-center gap-1.5 font-medium truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isRecording ? 'bg-rose-500 animate-pulse' : 'bg-emerald-500'
                        }`}
                      />
                      <span className="truncate">
                        {isRecording
                          ? `Recording live... 00:${String(Math.floor(recordElapsedSec)).padStart(2, '0')}`
                          : recordedLabel}
                      </span>
                    </span>
                    {recordedAudioUrl && !isRecording && (
                      <button
                        type="button"
                        onClick={() => {
                          setRecordedAudioUrl(null);
                          setRecordedLabel('Sample Acting Take (0:04)');
                        }}
                        className={`inline-flex items-center gap-1 text-[10.5px] font-medium cursor-pointer ${mutedTextCls} hover:opacity-100`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  <div className="h-9 flex items-end gap-[3px] px-1">
                    {WAVE_BARS.map((h, i) => (
                      <div
                        key={i}
                        style={{ height: `${((h + i * 9) % 72) + 22}%` }}
                        className={`flex-1 rounded-full transition-colors ${
                          isRecording || vcPlayingSide === 'raw'
                            ? 'bg-rose-500'
                            : darkMode
                              ? 'bg-slate-600'
                              : 'bg-[#cbd5e1]'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleMicRecord}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${
                        isRecording
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : darkMode
                            ? 'bg-white text-slate-900 hover:bg-slate-200'
                            : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Stop Recording</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span>Record Your Acting Take</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlayVoiceSide('raw')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium cursor-pointer shrink-0 ${
                        vcPlayingSide === 'raw'
                          ? 'bg-rose-500 border-rose-500 text-white'
                          : darkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800'
                            : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                      }`}
                    >
                      {vcPlayingSide === 'raw' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>Listen</span>
                    </button>
                  </div>

                  {vcMicNotice && (
                    <p className={`text-[11px] leading-snug ${mutedTextCls}`}>{vcMicNotice}</p>
                  )}
                </div>
              </div>

              {/* RIGHT COLUMN: 2. Target Character Voice, Engine & Instant A/B Compare */}
              <div
                className={`lg:col-span-7 rounded-2xl border p-4 space-y-4 ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold">2. Pick Character Voice &amp; Engine</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                      darkMode
                        ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    Step 2 of 2 · Local Ready
                  </span>
                </div>

                {/* Target Character Voice Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {VOICE_TARGET_PRESETS.map((voice) => {
                    const active = selectedVoiceId === voice.id;
                    return (
                      <button
                        key={voice.id}
                        type="button"
                        onClick={() => setSelectedVoiceId(voice.id)}
                        className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                          active
                            ? darkMode
                              ? 'bg-slate-800 border-rose-500 ring-1 ring-rose-500'
                              : 'bg-white border-rose-500 ring-1 ring-rose-500 shadow-2xs'
                            : darkMode
                              ? 'bg-slate-950/60 border-slate-800 hover:border-slate-600'
                              : 'bg-[#f8f9fb] border-[#e5e7eb] hover:border-[#cbd5e1]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold">{voice.name}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                              darkMode
                                ? 'bg-slate-900 border-slate-700 text-slate-300'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                            }`}
                          >
                            {voice.toneLabel}
                          </span>
                        </div>
                        <p className={`text-[11px] leading-snug ${mutedTextCls}`}>
                          {voice.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Local & Cloud Voice Engine Selector */}
                <div className="space-y-1.5">
                  <div className={`flex items-center gap-1.5 text-[11.5px] font-medium ${mutedTextCls}`}>
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Voice Engine (local runs free on your PC or 2nd PC)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {VOICE_ENGINES.map((eng) => {
                      const active = selectedEngineId === eng.id;
                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() => setSelectedEngineId(eng.id)}
                          className={`text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer space-y-0.5 ${
                            active
                              ? darkMode
                                ? 'bg-slate-800 border-white'
                                : 'bg-[#111827] border-[#111827] text-white'
                              : darkMode
                                ? 'bg-slate-950/60 border-slate-800 hover:border-slate-600'
                                : 'bg-[#f8f9fb] border-[#e5e7eb] hover:border-[#cbd5e1]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold truncate">{eng.name}</span>
                            <span
                              className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                                active
                                  ? darkMode
                                    ? 'bg-emerald-950 text-emerald-200'
                                    : 'bg-white/15 text-white'
                                  : eng.isLocal
                                    ? darkMode
                                      ? 'bg-emerald-950/70 text-emerald-300'
                                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : darkMode
                                      ? 'bg-sky-950/70 text-sky-300'
                                      : 'bg-sky-50 text-sky-800 border border-sky-200'
                              }`}
                            >
                              {eng.badge}
                            </span>
                          </div>
                          <p
                            className={`text-[10.5px] leading-snug ${
                              active && !darkMode ? 'text-slate-300' : mutedTextCls
                            }`}
                          >
                            {eng.detail}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Emotion / Grit Quick Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className={`text-[11.5px] font-medium ${mutedTextCls}`}>Emotion / Grit</span>
                  <div
                    className={`inline-flex items-center p-0.5 rounded-lg border ${
                      darkMode ? 'bg-slate-950 border-slate-700' : 'bg-[#f3f4f6] border-[#e5e7eb]'
                    }`}
                  >
                    {(
                      [
                        { id: 'match', label: 'Match my acting 1:1' },
                        { id: 'intense', label: 'More intense' },
                        { id: 'whisper', label: 'Whispered / eerie' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setActingFeel(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          actingFeel === opt.id
                            ? darkMode
                              ? 'bg-slate-800 text-white shadow-2xs'
                              : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                            : darkMode
                              ? 'text-slate-400 hover:text-slate-200'
                              : 'text-[#6b7280] hover:text-[#111827]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Instant A/B Compare Bar + Use This Take in Game */}
                <div
                  className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    darkMode ? 'bg-slate-950 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handlePlayVoiceSide('raw')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                        vcPlayingSide === 'raw'
                          ? 'bg-rose-500 border-rose-500 text-white'
                          : darkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800'
                            : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                      }`}
                    >
                      {vcPlayingSide === 'raw' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>Play My Acting</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlayVoiceSide('converted')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                        vcPlayingSide === 'converted'
                          ? 'bg-rose-500 border-rose-500 text-white'
                          : darkMode
                            ? 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800'
                            : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                      }`}
                    >
                      {vcPlayingSide === 'converted' ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Play Character Voice</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleUseVoiceTakeInGame}
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer shrink-0 ${
                      darkMode
                        ? 'bg-rose-500 hover:bg-rose-600 text-white'
                        : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Use This Take in Game</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
