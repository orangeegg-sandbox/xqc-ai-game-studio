import { execFile } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, isAbsolute, normalize } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { requireThat, StudioError, readFile, imageLimit, pngInfo } from './files.mjs';
import { modelLimit, inspectModel } from './models.mjs';

const execute = promisify(execFile);
export const meshyResource = z.enum(['text-to-image', 'image-to-image', 'text-to-3d', 'image-to-3d']);
export const meshyTask = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{7,95}$/);
const unavailable = 'Install Meshy CLI 0.8.6 or later in the 0.8 series and sign in on the host.';
const uncertain = 'Meshy did not confirm submission. Check the Meshy account before creating another task.';
const pending = 'The Meshy task may still be running. Use Check result to resume it.';
const failed = 'Meshy could not produce a supported result. Check this task in Meshy.';
const noKey = 'Sign in to Meshy on the host before generating.';
function installed(env) {
  const files = env.STUDIO_MESHY_CLI
    ? [normalize(env.STUDIO_MESHY_CLI)]
    : [
        ...(env.APPDATA ? [join(env.APPDATA, 'npm/node_modules/meshy-cli/dist/index.js')] : []),
        '/usr/local/lib/node_modules/meshy-cli/dist/index.js',
        '/opt/homebrew/lib/node_modules/meshy-cli/dist/index.js',
      ];
  for (const file of files) {
    try {
      if (!isAbsolute(file) || !existsSync(file) || !lstatSync(file).isFile()) continue;
      const pkg = JSON.parse(readFile(join(dirname(dirname(file)), 'package.json'), 65536));
      if (
        pkg.name === 'meshy-cli' &&
        /^0\.8\.\d+$/.test(pkg.version) &&
        Number(pkg.version.split('.')[2]) >= 6 &&
        file === join(dirname(dirname(file)), 'dist/index.js')
      )
        return file;
    } catch {}
  }
}
function environment(host) {
  const result = { NO_COLOR: '1' };
  for (const key of [
    'SystemRoot',
    'WINDIR',
    'HOME',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'XDG_CONFIG_HOME',
    'TEMP',
    'TMP',
    'LANG',
    'MESHY_CONFIG_DIR',
    'MESHY_API_KEY',
    'MESHY_CREDENTIALS_PATH',
  ])
    if (host[key]) result[key] = host[key];
  return result;
}
function outcome(text, code, submitting) {
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch {}
  if (code === 3) throw new StudioError(noKey, 409);
  if (code === 9) throw new StudioError('Meshy reported insufficient credits.', 409);
  if (code === 8 && !submitting) throw new StudioError(pending, 409);
  requireThat(
    envelope?.schema_version === 'meshy.cli/v1' && envelope.ok === true && code === 0 && envelope.result,
    submitting ? uncertain : failed,
    502,
  );
  return envelope.result;
}
// Host-only CLI, never an arbitrary executable selected by the browser. Pass
// the brief through a private JSON file rather than the process command line.
export function createMeshy(host = process.env, invoke = execute) {
  const cli = installed(host);
  const available = () => !!cli;
  async function command(work, args, signal, submitting = false) {
    requireThat(cli, unavailable, 503);
    signal.throwIfAborted();
    const options = {
      cwd: work,
      env: environment(host),
      windowsHide: true,
      shell: false,
      timeout: submitting ? 120000 : 940000,
      signal,
      maxBuffer: 1024 * 1024,
    };
    let code = 0,
      out;
    try {
      out = await invoke(process.execPath, [cli, ...args, '--format', 'json', '--no-update-check'], options);
    } catch (e) {
      signal.throwIfAborted();
      code = e.code ?? -1;
      out = e;
    }
    return outcome(out.stdout, code, submitting);
  }
  return {
    available,
    async create({ requestId, kind, prompt, reference, triangles, model }, signal) {
      const mesh = kind === 'model';
      const resource = (reference ? 'image' : 'text') + (mesh ? '-to-3d' : '-to-image');
      const work = mkdtempSync(join(tmpdir(), 'studio-meshy-'));
      try {
        const args = [
          resource,
          'create',
          '--async',
          '--operation-id',
          z.uuid().parse(requestId),
          '--data',
          '@brief.json',
        ];
        writeFileSync(
          join(work, 'brief.json'),
          JSON.stringify(mesh && reference ? { texture_prompt: prompt } : { prompt }),
          { flag: 'wx', mode: 0o600 },
        );
        if (reference) {
          pngInfo(reference);
          writeFileSync(join(work, 'reference.png'), reference, { flag: 'wx', mode: 0o600 });
          args.push(mesh ? '--image-url' : '--reference-image-urls', 'reference.png');
        }
        if (mesh) {
          if (!reference) args.push('--mode', 'preview');
          else args.push('--should-texture', 'true', '--texture-resolution', '2k', '--enable-pbr', 'false');
          args.push(
            '--model-type',
            'smart-topology',
            '--ai-model',
            'meshy-t2.5',
            '--target-polycount',
            String(triangles),
            '--target-formats',
            'glb',
          );
        } else args.push('--ai-model', model, '--remove-background', String(kind === 'sprite'));
        const result = await command(work, args, signal, true);
        const id = meshyTask.safeParse(result.submission?.task_id);
        requireThat(result.submission?.state === 'accepted' && id.success, uncertain, 502);
        return { task: id.data, resource };
      } finally {
        rmSync(work, { recursive: true, force: true, maxRetries: 3 });
      }
    },
    async collect({ resource, task }, signal) {
      meshyResource.parse(resource);
      meshyTask.parse(task);
      const mesh = resource.endsWith('3d');
      const work = mkdtempSync(join(tmpdir(), 'studio-meshy-'));
      const name = mesh ? 'candidate.glb' : 'candidate.png';
      try {
        const result = await command(
          work,
          [resource, 'wait', task, '--timeout', '900', '--output', name],
          signal,
        );
        const row = result.task;
        requireThat(row?.status === 'SUCCEEDED' && (row.id ?? row.task_id) === task, failed, 502);
        const file = join(work, name);
        requireThat(existsSync(file) && lstatSync(file).isFile() && lstatSync(file).nlink === 1, failed, 502);
        const bytes = readFile(file, mesh ? modelLimit : imageLimit);
        if (mesh) inspectModel(bytes);
        else pngInfo(bytes);
        return { bytes, credits: Number.isFinite(row.consumed_credits) ? row.consumed_credits : null };
      } finally {
        rmSync(work, { recursive: true, force: true, maxRetries: 3 });
      }
    },
  };
}
