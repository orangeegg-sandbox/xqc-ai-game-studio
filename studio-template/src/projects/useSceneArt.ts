import { useEffect, useMemo, useState } from 'react';
import { projectPath, request, type Board, type Plan } from './api';
import { useImageUrls } from './ui';
import { resolvedFeature, objectInfo } from '../../projects/objects.mjs';
import { candidateFor } from '../../projects/design.mjs';

// A pinned scene image always wins. Otherwise show a local thumbnail of
// the selected asset. Changing the chosen version refreshes both workspaces.
export function useSceneArt(
  project?: string,
  plan?: Plan,
  scope?: string | Pick<Board, 'cards'> | Pick<Plan, 'sections'>,
) {
  const room = typeof scope === 'string' ? scope : undefined;
  const cards = typeof scope === 'object' && 'cards' in scope ? scope.cards : undefined;
  const sections = typeof scope === 'object' && 'sections' in scope ? scope.sections : undefined;
  const placements = plan?.scenes.find((s) => s.id === room)?.room?.features;
  const chosen = useMemo(() => {
    const result = new Map<string, { key: string; model: boolean }>();
    if (sections) {
      for (const s of sections) {
        if (!s.object?.asset) continue;
        const v = candidateFor(plan?.assets?.find((a) => a.id === s.object?.asset));
        // ObjectBadge already owns the selected PNG and inline fallback.
        if (v?.format === 'glb') result.set(s.id, { key: v.blob, model: true });
      }
      return result;
    }
    let scenes: Set<string> | undefined;
    if (plan && cards) {
      // The minimap and text search include all cards, but must never trigger
      // a model download or render thumbnails for the other boards.
      for (const c of cards) {
        if (!c.reference) continue;
        const src = objectInfo(plan, c.reference);
        const asset = src?.asset && plan.assets?.find((a) => a.id === src.asset);
        const choice = asset && candidateFor(asset);
        // ObjectCard already loads the linked image if there is no override.
        if (choice && (choice.format === 'glb' || (choice.format === 'png' && c.image)))
          result.set(c.id, { key: choice.blob, model: choice.format === 'glb' });
      }
      const ids = new Set(cards.map((c) => c.id));
      scenes = new Set(plan.storyboard?.filter((e) => ids.has(e.card)).map((e) => e.scene));
      if (!scenes.size) return result;
    }
    for (const a of plan?.assets ?? []) {
      const v = candidateFor(a);
      if (!v || a.kind === 'audio') continue;
      if (room) {
        for (const f of placements ?? [])
          if (resolvedFeature(plan, f).asset === a.id)
            result.set(f.id, { key: v.blob, model: a.kind === 'model' });
        continue;
      }
      for (const scene of a.scenes)
        if ((!scenes || scenes.has(scene)) && (!result.has(scene) || a.kind === 'model'))
          result.set(scene, { key: v.blob, model: a.kind === 'model' });
    }
    return result;
  }, [plan?.assets, plan?.sections, plan?.storyboard, room, placements, sections, cards]);
  const hashes = Array.from(
    new Set(
      Array.from(chosen.values())
        .filter((v) => v.model)
        .map((v) => v.key),
    ),
  )
    .sort()
    .join('/');
  const images = useImageUrls(
    project,
    Array.from(chosen.values())
      .filter((v) => !v.model)
      .map((v) => v.key),
  );
  const [models, set] = useState<Record<string, string>>({});
  useEffect(() => {
    const wanted = new Map(
      hashes
        .split('/')
        .filter(Boolean)
        .map((hash) => [project + ':' + hash, hash]),
    );
    set((old) =>
      Object.keys(old).some((key) => !wanted.has(key))
        ? Object.fromEntries(Object.entries(old).filter(([key]) => wanted.has(key)))
        : old,
    );
    if (!project || !wanted.size) return;
    const ctrl = new AbortController();
    async function run() {
      const { getCachedGlbSnapshot, getGlbSnapshot } = await import('../components/glbThumbnailEngine');
      for (const [key, hash] of wanted) {
        if (ctrl.signal.aborted) break;
        let url: string | undefined;
        try {
          let result = getCachedGlbSnapshot(key);
          if (!result) {
            const res = await request(projectPath(project!) + '/models/' + hash, undefined, ctrl.signal);
            const blob = await res.blob();
            if (ctrl.signal.aborted) break;
            url = URL.createObjectURL(blob);
            result = await getGlbSnapshot(url, key);
          }
          const { dataUrl } = result;
          if (!ctrl.signal.aborted) set((old) => (old[key] === dataUrl ? old : { ...old, [key]: dataUrl }));
        } catch {
          // An unsupported GPU can still open the graph and its text.
        } finally {
          if (url) URL.revokeObjectURL(url);
        }
      }
    }
    void run().catch(() => {});
    return () => ctrl.abort();
  }, [project, hashes]);
  return useMemo(() => {
    const urls: Record<string, string> = {};
    for (const [id, v] of chosen) {
      const url = v.model ? models[project + ':' + v.key] : images[v.key];
      if (url) urls[id] = url;
    }
    for (const entry of plan?.storyboard ?? []) if (urls[entry.scene]) urls[entry.card] = urls[entry.scene];
    return urls;
  }, [project, models, images, chosen, plan?.storyboard]);
}
