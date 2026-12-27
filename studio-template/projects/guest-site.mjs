import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rm, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { readFile, requireThat, StudioError } from './files.mjs';

// Serve only the compiled application. Never proxy Vite, serve a directory,
// copy publicDir, read a path from a request or open a port on the LAN.
export async function guestSite() {
  const { build } = await import('vite');
  const result = await build({
    root: fileURLToPath(new URL('../', import.meta.url)),
    logLevel: 'error',
    publicDir: false,
    // The parent can be Vite's development server. Pair the production
    // JSX transform and runtime without changing the host process environment.
    esbuild: { jsxDev: false },
    define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, sourcemap: false },
  });
  const files = new Map();
  for (const item of result.output) {
    if (item.fileName === 'index.html' || /^assets\/[\w.-]+\.(js|css|woff2?)$/.test(item.fileName))
      files.set('/' + item.fileName, Buffer.from(item.type === 'chunk' ? item.code : item.source));
  }
  const html = files.get('/index.html').toString().replace('<html ', '<html data-studio-guest ');
  files.delete('/index.html');
  for (const name of ['third-party-licenses.txt', 'editor-licenses.txt'])
    files.set('/' + name, readFile(new URL('../public/' + name, import.meta.url), 1024 * 1024));
  return (path) => (path === '/' ? Buffer.from(html) : files.get(path));
}

function executable() {
  const win = process.platform === 'win32';
  const name = win ? 'cloudflared.exe' : 'cloudflared';
  const paths = (process.env.PATH ?? '').split(delimiter).filter(isAbsolute);
  if (win)
    for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']])
      if (base) paths.unshift(join(base, 'cloudflared'));
  return paths.map((dir) => join(dir, name)).find((path) => existsSync(path));
}

// Quick Tunnels use a fresh hostname for each invitation. Ignore existing
// tunnel tokens, local configuration, custom ingress rules and provider keys.
export async function quickTunnel(origin, signal, onExit) {
  const binary = executable();
  requireThat(binary, 'Install cloudflared on the host to share over the internet.', 409);
  const cwd = mkdtempSync(join(tmpdir(), 'studio-tunnel-'));
  const env = { HOME: cwd, USERPROFILE: cwd };
  for (const key of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'PATH', 'LANG'])
    if (process.env[key]) env[key] = process.env[key];
  const config = join(cwd, 'config.yml');
  const clean = () => rm(cwd, { recursive: true, force: true, maxRetries: 3 }, () => {});
  let child;
  try {
    writeFileSync(config, '{}\n', { flag: 'wx' });
    child = spawn(binary, ['tunnel', '--config', config, '--no-autoupdate', '--url', origin], {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const failed = new StudioError(
      'Could not start the HTTPS link. Check cloudflared and your network.',
      503,
    );
    const stop = () => {
      if (child.exitCode === null) child.kill();
    };
    process.once('exit', stop);
    signal.addEventListener('abort', stop, { once: true });
    return await new Promise((resolve, reject) => {
      let link;
      const timer = setTimeout(() => {
        reject(failed);
        stop();
      }, 30000);
      child.once('error', () => reject(failed));
      child.once('close', () => {
        process.off('exit', stop);
        signal.removeEventListener('abort', stop);
        clearTimeout(timer);
        clean();
        if (link) onExit();
        else reject(failed);
      });
      for (const input of [child.stdout, child.stderr])
        createInterface({ input }).on('line', (line) => {
          const match = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=[\s/|]|$)/);
          if (match && !link) {
            link = match[0];
            clearTimeout(timer);
            resolve(link);
          }
        });
    });
  } catch (error) {
    if (!child) clean();
    throw error;
  }
}
