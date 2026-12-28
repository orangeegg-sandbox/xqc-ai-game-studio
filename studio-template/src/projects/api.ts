import { textNow } from '../language';
import { serviceText } from './serviceText';
import type { z } from 'zod';
import type { planSchema } from '../../projects/model.mjs';
export type ChatTarget = z.infer<typeof import('../../projects/targets.mjs').selectionSchema>;
export type Plan = z.infer<typeof planSchema>;
export type DesignAsset = NonNullable<Plan['assets']>[number];
export type AssetVersion = DesignAsset['versions'][number];
export type EngineProfile = NonNullable<Plan['delivery']>;
export type Section = Plan['sections'][number];
export type ScreenLayout = NonNullable<Section['layout']>;
export type ScreenLayer = ScreenLayout['layers'][number];
export type ObjectDetails = NonNullable<Section['object']>;
export type BoardType = NonNullable<Plan['boards'][number]['kind']>;
export type Board = Plan['boards'][number];
export type Card = Board['cards'][number];
export type CanvasAttachment = NonNullable<Card['attachments']>[number];
export type Drawing = NonNullable<CanvasAttachment['drawing']>;
export type SketchMark = Drawing['marks'][number];
export type CanvasComment = NonNullable<Card['comments']>[number];
export type CanvasStatus = NonNullable<Card['status']>;
export type Scene = Plan['scenes'][number];
export type Room = NonNullable<Scene['room']>;
export type Feature = Room['features'][number];
export type Intelligence = NonNullable<Plan['intelligence']>;
export type Decision = Intelligence['decisions'][number];
export type Revision = Decision['revisions'][number];
export type Link = Plan['links'][number];
export type Review = Plan['reviews'][number];
export type Version = Review['versions'][number];
export type Mark = Review['notes'][number];
export type Task = NonNullable<Plan['tasks']>[number];
export type TaskTarget = NonNullable<Task['target']>;
export type TaskIntent = Pick<Task, 'title' | 'note' | 'target' | 'sourceCards'> & { checks?: string[] };
export type SoundWorkspace = NonNullable<Plan['sounds']>;
export type Mix = SoundWorkspace['draft'];
export type SoundEvent = keyof Mix['events'];
export type Recipe = Mix['events'][SoundEvent];
export type GameLayout = NonNullable<Plan['hud']>['draft'];
export type HudScreen = NonNullable<Review['hudScreen']>;
export type Connection = {
  hud?: GameLayout;
  hudIcons?: boolean;
  sound?: boolean;
  actors?: Partial<Record<'traveler' | 'keeper', string>>;
  connected: boolean;
  savedScene?: boolean;
  external?: boolean;
  error?: string;
  build?: string;
  x?: number;
};
export type Proof = {
  hudScreen?: HudScreen;
  hudDraft?: boolean;
  id: string;
  build: string;
  engineRevision: string;
  view: 'arrival' | 'return';
  scene: string;
  size: number[];
  captured: number;
} & (
  | { mode: 'native'; platform: EngineProfile['kind']; frame: number; viewpoint: string }
  | SampleProof
);
type SampleProof = {
  time: number;
  seed: number;
  camera: { width: number; pitch: number; yaw: number; height: number };
} & (
  | { mode: 'play' | 'fixed'; stage: number; player: { x: number; z: number; dir: string } }
  | {
      mode?: undefined;
      crate: number;
      paths: Record<'east' | 'west', { won: boolean; steps: [string, number][] }>;
      light: { visible: number; lit: number; total: number; center: number[]; crateBounds: number[] };
    }
);
export type Project = {
  id: string;
  revision: string;
  updated: number;
  plan: Plan;
  connection?: Connection;
  proofs?: Record<string, Proof>;
};
export type Recent = {
  id: string;
  linked?: string;
  revision?: string;
  removed?: boolean;
  name: string;
  updated: number;
  scenes: number;
  reviews: number;
  pitch?: string;
  path?: string;
  unavailable?: boolean;
  issue?: boolean;
  recoverable?: boolean;
};
export type Change = (next: Plan, batch?: string) => void;
export const uid = () => crypto.randomUUID();
export const projectPath = (id: string) => 'projects/' + id;
export const isGuest = document.documentElement.hasAttribute('data-studio-guest');
const root = isGuest ? '/api/guest/' + location.pathname.split('/')[2] + '/' : '/api/studio/';
const baseHeaders = { 'X-Studio-Client': isGuest ? 'guest' : 'local' };
export class SharedConflict extends Error {}
let session: Promise<string> | undefined;
async function start() {
  const res = await fetch(root + 'session', { headers: baseHeaders });
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json'))
    throw Error(textNow('Open the project from the local Studio server.'));
  return (await res.json()).token as string;
}
export async function request(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
  keepalive = false,
): Promise<Response> {
  const method = body === undefined ? 'GET' : 'POST';
  const binary = body instanceof Blob;
  const data = binary ? body : JSON.stringify(body);
  for (let i = 0; i < 2; i++) {
    if (!isGuest) {
      session ??= start().catch((e) => {
        session = undefined;
        throw e;
      });
    }
    const token = await session;
    let res: Response;
    try {
      res = await fetch(root + path, {
        method,
        redirect: 'error',
        signal,
        keepalive,
        headers: {
          ...baseHeaders,
          ...(token ? { 'X-Studio-Session': token } : {}),
          ...(method === 'POST'
            ? {
                'Content-Type': binary
                  ? body.type === 'model/gltf-binary' || body.type === 'application/zip'
                    ? body.type
                    : 'image/png'
                  : 'application/json',
              }
            : {}),
        },
        body: data,
      });
    } catch {
      throw Error(textNow('Studio is offline. Check that the local server is running.'));
    }
    // Only the session guard returns 401, before a request can perform any work.
    if (res.status === 401 && isGuest) window.dispatchEvent(new Event('studio:revoked'));
    if (!isGuest && res.status === 401 && i === 0) {
      session = undefined;
      continue;
    }
    if (!res.ok) {
      const problem = await res.json().catch(() => null);
      if (res.status === 409 && problem?.conflict) throw new SharedConflict(serviceText(problem.error));
      throw Error(serviceText(problem?.error || 'Studio request failed.'));
    }
    return res;
  }
  throw Error(serviceText('Session unavailable.'));
}
export async function api<T>(path: string, body?: unknown): Promise<T> {
  return (await request(path, body)).json();
}
export function download(name: string, blob: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name.replace(/[<>:"/\\|?*]/g, '-');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export async function backup({ id, plan }: Project) {
  const res = await request(projectPath(id) + '/backup', { plan });
  const suffix = res.headers.get('Content-Type')?.startsWith('application/zip') ? '.studio.zip' : '.studio.json';
  download((plan.name || 'studio') + suffix, await res.blob());
}
export async function normalisePicture(file: File, preserveGrid = false) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 16 * 1024 * 1024)
    throw Error(textNow('Choose a PNG, JPG or WebP file up to 16 MB.'));
  const img = await createImageBitmap(file);
  try {
    // Resampling an atlas can blend neighbouring cells. Preserve the original
    // grid up to Studio's PNG limit and reject larger sheets explicitly.
    if (preserveGrid && Math.max(img.width, img.height) > 4096)
      throw Error(textNow('Choose a sheet up to 4096 pixels per side.'));
    const scale = preserveGrid ? 1 : Math.min(1, 1920 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(scale * img.width));
    canvas.height = Math.max(1, Math.round(scale * img.height));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Unable to decode image.'))), 'image/png'),
    );
    return png;
  } finally {
    img.close();
  }
}
export async function upload(project: string, file: File, preserveGrid = false) {
  return api<{ blob: string; width: number; height: number }>(
    projectPath(project) + '/images',
    await normalisePicture(file, preserveGrid),
  );
}
export const message = (error: unknown) =>
  error instanceof Error ? error.message : textNow('The operation failed. Try again.');

export function assetChoices(plan: Plan, format: AssetVersion['format']) {
  return (plan.assets ?? []).flatMap((a) =>
    a.versions.flatMap((v, index) =>
      v.format === format
        ? [{ key: v.blob, name: (a.name || v.name) + ' · v' + (index + 1), reference: v.reference }]
        : [],
    ),
  );
}
