import type { Workspace } from './workspace';
import { uid, type AssetVersion, type DesignAsset } from './api';
import { textNow } from '../language';

export type CandidateResult = {
  blob: string;
  triangles?: number;
  source?: AssetVersion['source'];
  prompt?: string;
  reference?: string;
};

// Library and batch imports both append to the latest draft. Reusing media
// never changes an existing export decision or creates a duplicate candidate.
export function registerCandidate(
  w: Workspace,
  asset: DesignAsset,
  result: CandidateResult,
  origin: AssetVersion['source'],
  name: string,
  prompt = '',
  reference?: string,
  credit = '',
) {
  const current = w.editor.latest.current.plan.assets?.find((a) => a.id === asset.id);
  if (!current || current.kind !== asset.kind || !result.blob)
    throw Error(textNow('Choose an available asset.'));
  const duplicate = current.versions.find((v) => v.blob === result.blob);
  if (duplicate) return { version: duplicate, added: false };
  if (current.versions.length >= 48) throw Error(textNow('Choose an available asset.'));
  const version: AssetVersion = {
    id: uid(),
    created: Date.now(),
    blob: result.blob,
    source: result.source ?? origin,
    format: asset.kind === 'model' ? 'glb' : asset.kind === 'audio' ? 'wav' : 'png',
    name: name.slice(0, 160),
    prompt: result.prompt ?? prompt,
    reference: result.reference ?? reference,
    credit,
  };
  w.edit((plan) => ({
    ...plan,
    assets: plan.assets?.map((a) => (a.id === current.id ? { ...a, versions: [...a.versions, version] } : a)),
  }));
  return { version, added: true };
}
