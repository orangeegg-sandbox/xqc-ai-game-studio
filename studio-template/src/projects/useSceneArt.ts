import { useEffect, useMemo, useState } from 'react';
import { projectPath, request, type Plan } from './api';
import { useImageUrls } from './ui';
import { resolvedFeature, objectInfo } from '../../projects/objects.mjs';
import { candidateFor } from '../../projects/design.mjs';

// A pinned scene image always wins. Otherwise show a local thumbnail of
// the selected asset. Changing the chosen version refreshes both workspaces.
export function useSceneArt(
  project?: string,
  plan?: Plan,
  room?: string,
  mode: 'scene' | 'cards' | 'objects' = 'scene',
) {
  const placements = plan?.scenes.find((s) => s.id === room)?.room?.features;
  const chosen = useMemo(() => {
    const result = new Map<string, { key: string; model: boolean }>();
    if (mode === 'objects') {
      for (const s of plan?.sections ?? []) {
        if (!s.object?.asset) continue;
        const v = candidateFor(plan?.assets?.find((a) => a.id === s.object?.asset));
        if (v && v.format !== 'wav') result.set(s.id, { key: v.blob, model: v.format === 'glb' });
      }
      return result;
    }
    if (plan && mode === 'cards')
      for (const b of plan.boards)
        for (const c of b.cards) {
          if (!c.reference) continue;
          const src = objectInfo(plan, c.reference);
          const asset = src?.asset && plan.assets?.find((a) => a.id === src.asset);
          const choice = asset && candidateFor(asset);
          if (choice && choice.format !== 'wav')
            result.set(c.id, { key: choice.blob, model: choice.format === 'glb' });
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
        if (!result.has(scene) || a.kind === 'model')
          result.set(scene, { key: v.blob, model: a.kind === 'model' });
    }
    return result;
  }, [plan?.assets, plan?.sections, mode === 'cards' ? plan?.boards : undefined, room, placements, mode]);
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
    if (!project || !hashes) {
      set({});
      return;
    }
    const ctrl = new AbortController();
    async function run() {
      const { getGlbSnapshot } = await import('../components/glbThumbnailEngine');
      for (const hash of hashes.split('/')) {
        if (ctrl.signal.aborted) break;
        const res = await request(projectPath(project!) + '/models/' + hash, undefined, ctrl.signal);
        const url = URL.createObjectURL(await res.blob());
        try {
          const result = await getGlbSnapshot(url, project + ':' + hash);
          if (!ctrl.signal.aborted) set((old) => ({ ...old, [hash]: result.dataUrl }));
        } catch {
          // An unsupported GPU can still open the graph and its text.
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    }
    void run().catch(() => {});
    return () => ctrl.abort();
  }, [project, hashes]);
  return useMemo(() => {
    const urls: Record<string, string> = {};
    for (const [id, v] of chosen) {
      const url = v.model ? models[v.key] : images[v.key];
      if (url) urls[id] = url;
    }
    for (const entry of plan?.storyboard ?? []) if (urls[entry.scene]) urls[entry.card] = urls[entry.scene];
    return urls;
  }, [models, images, chosen, plan?.storyboard]);
}
