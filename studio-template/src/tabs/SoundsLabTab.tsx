import { useText } from '../language';
import { workspaceCovered } from '../utils/workspaceFocus';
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
} from 'lucide-react';
import type { GameId, GameProjectMeta, SoundAssetItem } from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { ResizeHandle } from '../components/ResizeHandle';

type SoundCatFilter = 'All' | 'Shortlist' | SoundAssetItem['category'];

interface SoundsLabTabProps {
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  activeProject: GameProjectMeta;
  highlightSoundId?: string | null;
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
  masterMuted,
  onToggleMasterMute,
  darkMode,
  onAddToReviewQueue,
}) => {
  const ui = useText();
  // Custom sounds generated live in session (isolated per game)
  const [generatedSounds, setGeneratedSounds] = useState<SoundAssetItem[]>([]);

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
  const takeGenTimersRef = useRef<number[]>([]);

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
      if (audioToastTimerRef.current) {
        window.clearTimeout(audioToastTimerRef.current);
      }
      for (const id of takeGenTimersRef.current) {
        window.clearTimeout(id);
      }
      takeGenTimersRef.current = [];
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
      if (workspaceCovered()) return;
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

    const takeTimer = window.setTimeout(() => {
      takeGenTimersRef.current = takeGenTimersRef.current.filter((id) => id !== takeTimer);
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
    takeGenTimersRef.current.push(takeTimer);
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
          <span>{ui('Up to date')}</span>
        </span>
      );
    }
    if (freshness === 'updating') {
      return (
        <span className={labelCls}>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          <span>{ui('Updating')}</span>
        </span>
      );
    }
    return (
      <span className={labelCls}>
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>{ui('Needs look')}</span>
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
      {sidebarOpen && (
        <>
        <aside
          aria-label={ui('Sounds navigation and filters')}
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
                {ui('Sounds')}
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title={ui('Collapse sidebar')}
                aria-label={ui('Collapse sidebar')}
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
                placeholder={ui('Search sounds...')}
                aria-label={ui('Search sounds')}
                className={`w-full text-[12px] bg-transparent outline-none ${
                  darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={ui('Clear sound search')}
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
                {ui('Scenes / Places')}
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => setSceneFilter('all')}
                  className={railBtnCls(sceneFilter === 'all')}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{ui('All scenes')}</span>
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
                {ui('Categories')}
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
          ariaLabel={ui('Resize sounds sidebar')}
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
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title={ui('Expand sounds sidebar')}
                aria-label={ui('Expand sounds sidebar')}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{ui('Filters')}</span>
              </button>
            )}

            <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold ${darkMode ? 'text-slate-100' : 'text-[#111827]'}`}>
              <Waves className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>{ui('Sounds Lab')}</span>
            </span>

            <span className={`text-[12px] font-medium truncate ${mutedTextCls}`}>
              {filteredSounds.length} {filteredSounds.length === 1 ? ui('sound') : ui('sounds')}
              {sceneFilter !== 'all' ? ` · ${sceneFilter}` : ''}
              {catFilter !== 'All' ? ` · ${catFilter}` : ''}
            </span>

            {hasActiveFilter && (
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
                {ui('Reset')}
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
                title={masterMuted ? ui('Unmute Studio audio') : ui('Mute Studio audio')}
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
                <span>{masterMuted ? ui('Unmute') : ui('Mute')}</span>
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={masterMuted ? 0 : volumePct}
                aria-label={ui('Audio volume')}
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
                {ui('Space')}
              </kbd>
              <span>{ui('Quick audition')}</span>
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
            aria-label={ui('Dismiss audio notice')}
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
            {ui('Studio audio is currently muted.')}
          </span>
          <button
            type="button"
            onClick={() => {
              if (volumePct === 0) setVolumePct(80);
              onToggleMasterMute();
            }}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
          >
            {ui('Unmute Audio')}
          </button>
        </div>
      )}

      {/* Main Content: Game Sounds Audition & Feedback */}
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
                      ? ui('Generate first Space Hoops SFX')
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
                  {ui('Clear filters')}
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
                          title={isShortlisted ? ui('Remove from shortlist') : ui('Star for shortlist')}
                          aria-label={isShortlisted ? ui('Remove from shortlist') : ui('Star for shortlist')}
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
                        title={isPlaying ? ui('Pause preview (Space)') : ui('Play audio preview (Space)')}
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
                          <span>{ui('Play over music')}</span>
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
                            <span>{ui('Another take')}</span>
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
              ariaLabel={ui('Resize sounds direction panel')}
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
      </div>
    </div>
  );
};
