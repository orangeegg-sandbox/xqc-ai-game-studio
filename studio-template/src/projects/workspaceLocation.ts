import { useEffect, useState } from 'react';
import { isGuest, type Project } from './api';
import type { Workspace } from './workspace';
import type { StudioTab } from '../components/TopBar';
import { events } from '../../projects/hotaru-audio.mjs';

const viewKey = (project: string) => 'studio:view:' + project;
const boardKey = (project: string, board: string) => 'studio:camera:' + project + ':' + board;
const panelKey = (project: string) => 'studio:panel:' + project + ':';
const id = /^[a-z0-9_-]{1,80}$/i;
const views = ['canvas', 'bible', 'gallery', 'ui-hud', 'anim-mocap', 'sounds', 'kanban', 'systems'];

// Tabs can unmount independently. Save only deliberate width changes, so
// fitting a smaller window does not replace the user's desktop layout.
export function usePanelPreference(project: string | undefined, panel: string, fallback: number) {
  const key = project && !isGuest ? panelKey(project) + panel : undefined;
  const [preferred, set] = useState(() => {
    if (key) {
      try {
        const n = Number(localStorage.getItem(key));
        if (Number.isSafeInteger(n) && n > 0) return n;
      } catch { /* Storage is optional. */ }
    }
    return 0;
  });
  const resize = (n: number) => {
    set(n);
    if (!key) return;
    try {
      if (n) localStorage.setItem(key, String(n));
      else localStorage.removeItem(key);
    } catch { /* Keep resizing available in this tab. */ }
  };
  return [preferred || fallback, resize, () => resize(0)] as const;
}

// Store navigation only. Never retain document text, permissions, media,
// running games or a link that could perform an action on the next open.
export function resumeWorkspace({ id: project, plan }: Project) {
  const query = new URLSearchParams(location.search);
  const state = new URLSearchParams();
  if (!isGuest) {
    try {
      const value = localStorage.getItem(viewKey(project));
      if (value && value.length <= 12000) {
        for (const [key, v] of new URLSearchParams(value)) {
          if (id.test(v)) state.append(key, v);
        }
      }
    } catch {
      /* Storage can be disabled. Explicit links still work. */
    }
  }
  const manual = query.has('tab') || query.has('view');
  const tab = state.get('tab') || '';
  if (!manual && views.includes(tab)) {
    query.set('tab', tab);
    if (state.has('view')) query.set('view', state.get('view')!);
  }
  for (const k of [
    'board',
    'section',
    'screen',
    'layer',
    'asset',
    'task',
    'clip',
    'event',
    'audio',
    'scene',
    'room',
    'point',
    'rule',
    'subject',
    'report',
    'review',
    'actor',
    'version',
    'sound',
  ]) {
    if (query.has(k) || !state.has(k)) continue;
    if (
      (k === 'layer' && query.get('screen') !== state.get('screen')) ||
      (k === 'point' && query.get('scene') !== state.get('scene')) ||
      (k === 'version' && query.get('actor') !== state.get('actor'))
    )
      continue;
    query.set(k, state.get(k)!);
  }
  const board = plan.boards.find((b) => b.id === query.get('board'));
  const cards = new Set(
    query.has('card') ? query.getAll('card') : board?.id === state.get('board') ? state.getAll('card') : [],
  );
  const actor = plan.sprites?.characters.find((c) => c.id === query.get('actor'));
  const beside =
    new URLSearchParams(location.search).has('section') || (!manual && state.get('beside') === '1');
  const width = Number(state.get('width'));
  return {
    query,
    beside,
    cards: board?.cards.filter((c) => cards.has(c.id)).map((c) => c.id) ?? [],
    chapter:
      [...plan.sections, ...(plan.documents ?? [])].find((s) => s.id === query.get('section'))?.id ??
      (query.get('section') === 'overview' ? 'overview' : ''),
    actor: {
      character: actor?.id ?? '',
      version: actor?.versions.find((v) => v.id === query.get('version'))?.id ?? '',
    },
    rule: plan.rules.find((r) => r.id === query.get('rule'))?.id ?? null,
    task: plan.tasks?.find((t) => t.id === query.get('task'))?.id ?? '',
    sound: events.find((key) => key === query.get('sound')) ?? 'talk',
    width: Number.isSafeInteger(width) && width >= 302 ? width : 372,
  };
}

export function useRememberWorkspace(
  w: Workspace | undefined,
  tab: StudioTab,
  beside: boolean,
  width: number,
) {
  const params = new URLSearchParams();
  if (w && !isGuest) {
    const values = {
      tab,
      view: w.reviewOpen ? 'reviews' : tab === 'systems' ? w.storyMode : tab,
      board: w.board,
      section: w.chapter,
      beside: beside && '1',
      width: String(Math.round(width)),
      task: w.task,
      asset: w.assetLibrary && (w.asset || 'library'),
      screen: w.usesHudEditor ? w.hudScreen : w.screenDesign?.id,
      layer: w.usesHudEditor ? w.hudLayer : w.screenLayer,
      clip: w.usesClips && (w.clip?.id || 'clips'),
      sound: w.sound,
      audio: w.audioAsset?.id,
      event: w.usesMixer && (w.cue?.id || 'mixer'),
      actor: w.actorView.character,
      version: w.actorView.version,
      scene: w.scene,
      room: w.roomMode === 'room' && '1',
      point: w.point,
      rule: w.rule,
      subject: w.subject,
      report: w.insight,
      review: w.reviewId,
    };
    for (const [k, v] of Object.entries(values)) if (v && id.test(v)) params.set(k, v);
    for (const card of w.selectedCards.slice(0, 100)) if (id.test(card)) params.append('card', card);
  }
  const snapshot = params.toString();
  useEffect(() => {
    if (!w || isGuest || !snapshot) return;
    try {
      localStorage.setItem(viewKey(w.id), snapshot);
    } catch {
      /* session only */
    }
  }, [w?.id, snapshot]);
}

export function savedCamera(project: string, board: string) {
  if (isGuest) return;
  try {
    const [x, y, scale] = JSON.parse(localStorage.getItem(boardKey(project, board)) || '[]');
    if (
      [x, y, scale].every(Number.isFinite) &&
      Math.max(Math.abs(x), Math.abs(y)) < 1e7 &&
      scale >= 0.35 &&
      scale <= 1.6
    )
      return { pan: { x, y }, scale };
  } catch {
    /* fall back to Fit all */
  }
}
export function keepCamera(project: string, board: string, pan: { x: number; y: number }, scale: number) {
  if (isGuest) return;
  try {
    localStorage.setItem(boardKey(project, board), JSON.stringify([pan.x, pan.y, scale]));
  } catch {}
}

export function forgetWorkspace(project: string) {
  try {
    for (const k of [viewKey(project), 'studio:chat:' + project, 'studio:bible-panes:' + project])
      localStorage.removeItem(k);
    for (const k of Object.keys(localStorage))
      if (k.startsWith(boardKey(project, '')) || k.startsWith(panelKey(project))) localStorage.removeItem(k);
  } catch {}
}
