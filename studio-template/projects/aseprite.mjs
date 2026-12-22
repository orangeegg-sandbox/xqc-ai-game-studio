import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { zipSync } from 'fflate';
import { checkAtlas, checkMeta, sourceLimit, verifySource } from './sprite-files.mjs';
import { readFile, requireThat, StudioError } from './files.mjs';

const invoke = promisify(execFile);
const tools = fileURLToPath(new URL('../aseprite/', import.meta.url));
const script = join(tools, 'studio.lua');
const steam = 'Steam/steamapps/common/Aseprite/Aseprite.exe';
export function executable() {
  // A reviewed local install only. No browser paths, shell lookup or installer.
  const candidates = [];
  if (process.env.STUDIO_ASEPRITE) candidates.push(process.env.STUDIO_ASEPRITE);
  else if (process.platform === 'win32') {
    candidates.push(
      'D:/SteamLibrary/steamapps/common/Aseprite/Aseprite.exe',
      join(process.env.ProgramFiles || 'C:/Program Files', 'Aseprite/Aseprite.exe'),
      join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', steam),
    );
  } else
    candidates.push(
      '/Applications/Aseprite.app/Contents/MacOS/aseprite',
      '/usr/local/bin/aseprite',
      '/usr/bin/aseprite',
    );
  return candidates.find(
    (path) =>
      path &&
      isAbsolute(path) &&
      /^aseprite(\.exe)?$/i.test(basename(path)) &&
      existsSync(path) &&
      lstatSync(path).isFile(),
  );
}
export function extension() {
  const source = (name) => readFileSync(join(tools, name), 'utf8').replaceAll('\r\n', '\n');
  const generator = source('generate.lua');
  const main = 'local studioGenerator=(function()\n' + generator + '\nend)()\n' + source('studio.lua');
  return Buffer.from(
    zipSync(
      { 'package.json': Buffer.from(source('package.json')), 'studio.lua': Buffer.from(main) },
      { mtime: new Date(2026, 11, 22) },
    ),
  );
}
const cliOptions = { windowsHide: true, shell: false, timeout: 40000, maxBuffer: 60000 };
async function status() {
  const exe = executable();
  if (!exe) return { available: false };
  try {
    const v = await invoke(exe, ['--noinapp', '--version'], { ...cliOptions, cwd: tmpdir(), timeout: 9000 });
    const version = (v.stdout + v.stderr).match(/Aseprite (\d+\.\d+(?:\.\d+){0,2})/i)?.[1];
    const [major, minor] = (version ?? '').split('.').map(Number);
    return { available: major > 1 || (major === 1 && minor >= 3), version };
  } catch {
    return { available: false };
  }
}
function needed() {
  const exe = executable();
  requireThat(exe, '找不到本機 Aseprite。請設定 STUDIO_ASEPRITE 後重開 Studio。', 503);
  return exe;
}

async function convert({ slot, layout, accent, cloth, image, document, signal }) {
  const exe = needed();
  const dir = mkdtempSync(join(tmpdir(), 'studio-actor-'));
  try {
    if (document) verifySource(document, slot);
    const action = document ? 'read' : 'generate';
    writeFileSync(join(dir, document ? 'input.aseprite' : 'input.png'), document || image, {
      flag: 'wx',
      mode: 0o600,
    });
    const args = ['--noinapp', '--batch'];
    for (const [key, val] of Object.entries({ tools, dir, slot, action, layout, accent, cloth })) {
      if (val) args.push('--script-param', key + '=' + val);
    }
    args.push('--script', script);
    signal?.throwIfAborted();
    let result;
    try {
      result = await invoke(exe, args, { ...cliOptions, signal, cwd: dir });
    } catch (e) {
      signal?.throwIfAborted();
      const output = String(e.stdout ?? '') + String(e.stderr ?? '');
      if (/TAGS:|TIMING:|EMPTY:|SIZE:|ALPHA:/.test(output))
        throw new StudioError('請保留 64 × 64 RGBA、全部標籤及每組 8 格，並檢查有沒有空白格。', 422);
      if (/SUBJECT:|BACKGROUND:|SOURCE:/.test(output))
        throw new StudioError(
          '無法辨認完整站姿。請使用透明或純色背景。旅人需橫排右側、正面、背面，村民需一張全身像。',
          422,
        );
      throw new StudioError('Aseprite 未完成轉換。請檢查版本或原稿後再試。', 422);
    }
    signal?.throwIfAborted();
    requireThat(result.stdout.includes('STUDIO_EXPORTED'), 'Aseprite 未完成匯出。', 422);
    const sheet = readFile(join(dir, 'sheet.png'), 1024 * 1024);
    // Keep the exact Ctrl+S bytes, including layer data the atlas does not use.
    const source = document ?? readFile(join(dir, 'source.aseprite'), sourceLimit);
    const meta = JSON.parse(readFile(join(dir, 'sheet.json'), 128000));
    checkAtlas(sheet, slot);
    verifySource(source, slot);
    return { sheet, source, ...checkMeta(meta, slot) };
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

function open(file) {
  const exe = needed();
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ['--noinapp', file], {
      cwd: tmpdir(),
      detached: true,
      windowsHide: false,
      shell: false,
      stdio: 'ignore',
    });
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
    child.once('error', () => reject(new StudioError('未能開啟 Aseprite。', 503)));
  });
}
export const aseprite = { open, convert, status };
