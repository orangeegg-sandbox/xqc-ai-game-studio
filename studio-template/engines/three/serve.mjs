// Serves only this exported story and its game assets on loopback.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, lstatSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const content = new Map();
for (const name of [
  'index.html',
  'style.css',
  'main.mjs',
  'studio-game.json',
  'vendor/three.core.min.js',
  'vendor/three.module.min.js',
  'vendor/loaders/GLTFLoader.js',
  'vendor/utils/BufferGeometryUtils.js',
]) {
  content.set(name, readFileSync(join(root, name)));
}
const manifest = JSON.parse(content.get('studio-game.json'));
if (manifest.files.some((f) => f.plugin === 'lantern-guard') && !manifest.story) {
  const trial = join(root, 'trial.mjs');
  if (!lstatSync(trial).isFile()) throw Error('Missing guard test script.');
  content.set('trial.mjs', readFileSync(trial));
}
for (const file of manifest.files) {
  const path = file.path;
  if (!/^(?:[\p{L}\p{N}_ -]+\/)+studio-[\p{L}\p{N}_-]+\.(png|glb|json|wav)$/u.test(path))
    throw Error('Unknown asset path.');
  let target = root;
  for (const part of path.split('/')) {
    target = join(target, part);
    if (lstatSync(target).isSymbolicLink()) throw Error('Links are not supported.');
  }
  content.set(path, readFileSync(target));
}
const server = createServer((req, res) => {
  let path = '';
  try {
    path = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
  } catch {}
  if (
    req.method !== 'GET' ||
    req.headers.host !== '127.0.0.1:' + server.address().port ||
    !content.has(path)
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  const type = {
    js: 'text/javascript',
    mjs: 'text/javascript',
    html: 'text/html',
    css: 'text/css',
    json: 'application/json',
    glb: 'model/gltf-binary',
    png: 'image/png',
    wav: 'audio/wav',
  }[path.split('.').pop()];
  res.writeHead(200, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(content.get(path));
});
server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  console.log(url);
  if (process.platform === 'win32' && process.argv.includes('--open'))
    spawn('explorer.exe', [url], { windowsHide: true, stdio: 'ignore' }).unref();
});
