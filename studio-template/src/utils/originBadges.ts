import type { AssetOriginType, GalleryAssetItem, KanbanTask } from '../types/studio';

export interface OriginBadgeMeta {
  id: AssetOriginType;
  label: string;
  tooltip: string;
  dotCls: string;
  lightCls: string;
  darkCls: string;
}

export const ORIGIN_BADGE_MAP: Record<AssetOriginType, OriginBadgeMeta> = {
  'playable-build': {
    id: 'playable-build',
    label: 'Playable Build',
    tooltip: 'Live asset wired directly into the current playable build',
    dotCls: 'bg-emerald-500',
    lightCls: 'bg-emerald-50 border-emerald-200/90 text-emerald-800',
    darkCls: 'bg-emerald-950/70 border-emerald-700/70 text-emerald-200',
  },
  'live-gameplay': {
    id: 'live-gameplay',
    label: 'Live Gameplay',
    tooltip: 'Captured directly from interactive in-engine gameplay',
    dotCls: 'bg-sky-500',
    lightCls: 'bg-sky-50 border-sky-200/90 text-sky-800',
    darkCls: 'bg-sky-950/70 border-sky-700/70 text-sky-200',
  },
  'scripted-capture': {
    id: 'scripted-capture',
    label: 'Scripted Capture',
    tooltip: 'Captured from a deterministic in-engine camera or lighting pass',
    dotCls: 'bg-indigo-500',
    lightCls: 'bg-indigo-50 border-indigo-200/90 text-indigo-800',
    darkCls: 'bg-indigo-950/70 border-indigo-700/70 text-indigo-200',
  },
  'offline-render': {
    id: 'offline-render',
    label: 'Offline Render',
    tooltip: 'Offline turntable, raw backup, or pre-baked render (not active in-game)',
    dotCls: 'bg-amber-500',
    lightCls: 'bg-amber-50 border-amber-200/90 text-amber-900',
    darkCls: 'bg-amber-950/70 border-amber-700/70 text-amber-200',
  },
  'motion-ref': {
    id: 'motion-ref',
    label: 'Motion Ref',
    tooltip: 'Animation sheet, mocap blend, or motion study reference',
    dotCls: 'bg-violet-500',
    lightCls: 'bg-violet-50 border-violet-200/90 text-violet-800',
    darkCls: 'bg-violet-950/70 border-violet-700/70 text-violet-200',
  },
  'concept-art': {
    id: 'concept-art',
    label: 'Concept Art',
    tooltip: '2D concept, style anchor, or visual mockup (not playable yet)',
    dotCls: 'bg-slate-500',
    lightCls: 'bg-slate-100 border-slate-300/90 text-slate-700',
    darkCls: 'bg-slate-800/90 border-slate-600/80 text-slate-200',
  },
};

export function resolveAssetOrigin(asset: GalleryAssetItem): AssetOriginType {
  if (asset.originType && ORIGIN_BADGE_MAP[asset.originType]) {
    return asset.originType;
  }

  const haystack = `${asset.id} ${asset.name} ${asset.purpose || ''} ${asset.qaBadge || ''}`.toLowerCase();

  if (haystack.includes('raw') || haystack.includes('original') || haystack.includes('backup')) {
    return 'offline-render';
  }
  if (haystack.includes('walk') || haystack.includes('cycle') || haystack.includes('mocap') || haystack.includes('anim')) {
    return 'motion-ref';
  }
  if (haystack.includes('keyframe') || haystack.includes('concept') || haystack.includes('lineup') || haystack.includes('tier')) {
    return 'concept-art';
  }
  if (haystack.includes('grade') || haystack.includes('lighting')) {
    return 'scripted-capture';
  }
  if (asset.glbPath || asset.status === 'approved') {
    return 'playable-build';
  }
  return 'concept-art';
}

export function resolveTaskOrigin(task: KanbanTask): AssetOriginType {
  const explicit = task.proof?.originType ?? task.originType;
  if (explicit && ORIGIN_BADGE_MAP[explicit]) {
    return explicit;
  }

  const haystack = `${task.id} ${task.title} ${task.statusBadge}`.toLowerCase();
  if (haystack.includes('walk') || haystack.includes('crossover') || haystack.includes('anim')) {
    return 'motion-ref';
  }
  if (haystack.includes('grade') || haystack.includes('lighting') || haystack.includes('firelight')) {
    return 'scripted-capture';
  }
  if (task.column === 'done') {
    return haystack.includes('court') || haystack.includes('audio') ? 'live-gameplay' : 'playable-build';
  }
  if (task.column === 'queued') {
    return 'concept-art';
  }
  return 'playable-build';
}

export function getOriginBadgeMeta(origin: AssetOriginType): OriginBadgeMeta {
  return ORIGIN_BADGE_MAP[origin] ?? ORIGIN_BADGE_MAP['concept-art'];
}
