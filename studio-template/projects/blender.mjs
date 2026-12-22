import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync, mkdtempSync, rmSync, existsSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { requireThat, readFile, StudioError } from './files.mjs';
import { inspectModel, modelLimit } from './models.mjs';

const script = fileURLToPath(new URL('../blender/studio_bridge.py', import.meta.url));
export const shapeSchema = z.strictObject({
  shape: z.enum(['gate', 'lantern', 'chest', 'altar']),
  palette: z.enum(['cedar', 'indigo', 'vermilion']),
  height: z.number().min(0.25).max(16),
});
function executable() {
  const roots = [
    join(process.env.ProgramFiles || 'C:/Program Files', 'Blender Foundation'),
    'D:/Program Files/Blender Foundation',
  ];
  const paths = process.env.STUDIO_BLENDER
    ? [process.env.STUDIO_BLENDER]
    : process.platform === 'win32'
      ? roots.flatMap((dir) =>
          ['5.1', '5.0', '4.5', '4.4', '4.3', '4.2'].map((v) => join(dir, 'Blender ' + v, 'blender.exe')),
        )
      : ['/usr/bin/blender', '/usr/local/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender'];
  return paths.find(
    (f) => isAbsolute(f) && /^blender(\.exe)?$/i.test(basename(f)) && existsSync(f) && lstatSync(f).isFile(),
  );
}
const flags = [
  '--factory-startup',
  '--disable-autoexec',
  '--offline-mode',
  '--python-exit-code',
  '1',
  '--python',
  script,
];
function needed() {
  const path = executable();
  requireThat(path, 'Blender is unavailable. Import a GLB or set STUDIO_BLENDER on the Studio host.', 503);
  return path;
}
export function blenderAvailable() {
  return !!executable();
}
export function buildModel(input, signal) {
  return runBlender({ mode: 'build', ...shapeSchema.parse(input) }, signal);
}
export function modelToFbx(bytes, signal) {
  inspectModel(bytes);
  return runBlender({ mode: 'fbx' }, signal, bytes);
}
async function runBlender(config, signal, input) {
  const exe = needed();
  const root = mkdtempSync(join(tmpdir(), 'studio-model-'));
  try {
    if (input) writeFileSync(join(root, 'input.glb'), input, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(root, 'request.json'), JSON.stringify(config), {
      flag: 'wx',
      mode: 0o600,
    });
    try {
      await promisify(execFile)(exe, ['--background', ...flags], {
        cwd: root,
        timeout: 60000,
        maxBuffer: 2000000,
        windowsHide: true,
        shell: false,
        signal,
      });
    } catch (e) {
      signal?.throwIfAborted();
      throw new StudioError('Blender could not build this model. Check the installed version.', 422);
    }
    signal?.throwIfAborted();
    if (config.mode === 'fbx') {
      const fbx = readFile(join(root, 'candidate.fbx'), modelLimit * 3);
      requireThat(fbx.toString('ascii', 0, 18) === 'Kaydara FBX Binary', 'Invalid Blender export.', 422);
      return fbx;
    }
    const model = readFile(join(root, 'candidate.glb'), modelLimit);
    inspectModel(model);
    return model;
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 80 });
  }
}
export async function openModel(root, bytes) {
  const exe = needed();
  inspectModel(bytes);
  writeFileSync(join(root, 'request.json'), JSON.stringify({ mode: 'edit' }), { flag: 'wx', mode: 0o600 });
  writeFileSync(join(root, 'input.glb'), bytes, { flag: 'wx', mode: 0o600 });
  await new Promise((resolve, reject) => {
    const child = spawn(exe, flags, {
      cwd: root,
      windowsHide: false,
      detached: true,
      shell: false,
      stdio: 'ignore',
    });
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
    child.once('error', () => reject(new StudioError('Could not open Blender.', 503)));
  });
}
