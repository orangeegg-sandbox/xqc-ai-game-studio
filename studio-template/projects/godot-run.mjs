import { spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameFile, gameText } from './engine-files.mjs';
import { imageLimit, pngInfo, readFile, requireThat, StudioError } from './files.mjs';

const probe = fileURLToPath(new URL('./godot-view.gd', import.meta.url));

// The host controls the only executable path. A project, plugin, guest,
// browser request or AI reply cannot supply commands or extra flags.
export function godotBinary(game) {
  const settings = gameText(gameFile(game.root, 'project.godot').bytes);
  const config = settings.match(/^config\/features=.*$/m)?.[0] ?? '';
  const version = config.match(/"(4\.\d+)"/)?.[1];
  const mono = config.includes('"C#"');
  const list = [];
  if (process.env.STUDIO_GODOT) list.push(process.env.STUDIO_GODOT);
  else if (process.platform === 'win32') {
    const home = join(process.env.ProgramFiles || 'C:/Program Files', 'Godot');
    for (const base of [home, 'D:/Godot', 'C:/Godot']) {
      if (!existsSync(base) || !lstatSync(base).isDirectory()) continue;
      const folders = readdirSync(base, { withFileTypes: true })
        .filter(
          (v) =>
            v.isDirectory() &&
            /^4\.\d+(\.\d+)?-stable(_mono)?$/.test(v.name) &&
            v.name.endsWith('_mono') === mono,
        )
        .map((v) => v.name)
        .sort(
          (a, b) =>
            Number(b.startsWith(version + '.') || b.startsWith(version + '-')) -
              Number(a.startsWith(version + '.') || a.startsWith(version + '-')) ||
            b.localeCompare(a, 'en', { numeric: true }),
        );
      for (const folder of folders) list.push(join(base, folder, 'Godot_v' + folder + '_win64.exe'));
      list.push(join(base, 'Godot.exe'));
    }
  } else
    list.push(
      '/Applications/Godot.app/Contents/MacOS/Godot',
      '/usr/local/bin/godot4',
      '/usr/bin/godot4',
      '/usr/bin/godot',
    );
  const exe = list.find(
    (p) =>
      p &&
      isAbsolute(p) &&
      /^godot(?:4|_v4\.[a-z0-9._-]+)?(?:\.exe)?$/i.test(basename(p)) &&
      existsSync(p) &&
      lstatSync(p).isFile(),
  );
  return exe;
}

export function godotRunEnv(dir) {
  // No API keys or Studio configuration. Keep ordinary runtime dependencies
  // and give the game temporary user storage so a playtest cannot load a save.
  const env = {};
  for (const key of [
    'SystemRoot',
    'SystemDrive',
    'WINDIR',
    'PATH',
    'ProgramFiles',
    'ProgramFiles(x86)',
    'ProgramData',
    'DOTNET_ROOT',
    'LANG',
    'LC_ALL',
    'DISPLAY',
    'XDG_RUNTIME_DIR',
    'WAYLAND_DISPLAY',
    'XAUTHORITY',
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const home = join(dir, 'profile'),
    cache = join(dir, 'cache');
  mkdirSync(home);
  mkdirSync(cache);
  return {
    ...env,
    HOME: home,
    USERPROFILE: home,
    APPDATA: home,
    LOCALAPPDATA: cache,
    XDG_CONFIG_HOME: home,
    XDG_DATA_HOME: home,
    XDG_CACHE_HOME: cache,
    TEMP: dir,
    TMP: dir,
    TMPDIR: dir,
  };
}

const missing = 'Set STUDIO_GODOT to a Godot 4 executable and restart Studio.';
const failed =
  'Godot could not run this scene. Open it in Godot first and check imports, scripts and renderer.';
const camera = 'The selected camera is not active in the game viewport.';
const resolution = 'The project rendered a different viewport size. Check its stretch and window settings.';

export async function runGodot(game, target, signal, interactive = false) {
  signal.throwIfAborted();
  const exe = godotBinary(game);
  requireThat(exe, missing, 409);
  const { path, camera: cameraPath = '', width, height, frames } = target;
  const root = mkdtempSync(join(tmpdir(), 'studio-godot-'));
  const output = join(root, 'view.png'),
    log = join(root, 'engine.log');
  let child,
    active = false;
  const cleanup = () => {
    try {
      rmSync(root, { force: true, recursive: true, maxRetries: 2 });
    } catch {}
  };
  try {
    const flags = [
      '--path',
      game.root,
      '--log-file',
      log,
      '--windowed',
      '--resolution',
      width + 'x' + height,
      ...(interactive
        ? []
        : [
            '--position',
            '-30000,-30000',
            '--audio-driver',
            'Dummy',
            '--fixed-fps',
            '60',
            '--disable-vsync',
            '--disable-crash-handler',
            '--quit-after',
            '600',
          ]),
      '--script',
      probe,
      '--',
      'res://' + path,
      cameraPath,
      interactive ? 'play' : 'capture',
      String(width),
      String(height),
      String(frames),
      output,
    ];
    child = spawn(exe, flags, {
      cwd: root,
      windowsHide: !interactive,
      env: godotRunEnv(root),
      shell: false,
      stdio: 'ignore',
    });
    const closed = new Promise((resolve) => child.once('close', (code) => resolve(code)));
    const aborted = () => child.kill();
    signal.addEventListener('abort', aborted, { once: true });
    let timeout;
    const timer = setTimeout(() => {
      timeout = true;
      child.kill();
    }, 45000);
    try {
      await new Promise((ok, fail) => {
        child.once('error', () => fail(new StudioError(failed, 409)));
        child.once('spawn', ok);
      });
      signal.throwIfAborted();
      if (interactive) {
        active = true;
        void closed.then(cleanup);
        return {
          close: () => {
            if (child.exitCode === null) child.kill();
          },
          closed,
        };
      }
      const code = await closed;
      signal.throwIfAborted();
      requireThat(!timeout, 'The engine did not finish in time.', 408);
      requireThat(
        code === 0 && existsSync(output),
        code === 4 ? camera : code === 5 ? resolution : failed,
        409,
      );
      if (existsSync(log)) {
        const text = readFile(log, 1024 * 1024).toString('utf8');
        requireThat(!/SCRIPT ERROR|Parse Error|Failed to load script|^ERROR:/im.test(text), failed, 409);
      }
      const png = readFile(output, imageLimit),
        size = pngInfo(png);
      requireThat(size.width === width && size.height === height, resolution, 409);
      return { png };
    } finally {
      signal.removeEventListener('abort', aborted);
      clearTimeout(timer);
    }
  } catch (e) {
    if (e instanceof StudioError || signal.aborted) throw e;
    throw new StudioError(failed, 409);
  } finally {
    if (!active) {
      if (child?.exitCode === null) child.kill();
      cleanup();
    }
  }
}
