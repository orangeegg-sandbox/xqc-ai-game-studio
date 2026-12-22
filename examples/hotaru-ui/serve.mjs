import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, lstatSync } from 'node:fs';
const paths = [
  'index.html',
  'style.css',
  'hud.mjs',
  'ui.json',
  'scene.json',
  'main.mjs',
  'hotaru-audio.mjs',
  'sounds.json',
  'paint.mjs',
  'story.mjs',
  'actors.mjs',
  'sprites/traveler.png',
  'sprites/traveler.json',
  'sprites/keeper.png',
  'sprites/keeper.json',
  'world.mjs',
  'water.mjs',
  'vendor/three.module.min.js',
  'vendor/three.core.min.js',
];
const types = {
  png: 'image/png',
  js: 'text/javascript',
  css: 'text/css',
  mjs: 'text/javascript',
  json: 'application/json',
  html: 'text/html',
};
const server = createServer((req, res) => {
  const path = req.url.split('?')[0].slice(1) || 'index.html';
  if (
    req.method !== 'GET' ||
    req.headers.host !== '127.0.0.1:' + server.address().port ||
    !paths.includes(path)
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    const file = new URL(path, import.meta.url);
    const stat = lstatSync(file);
    if (
      !stat.isFile() ||
      stat.isSymbolicLink() ||
      stat.size > (path === 'sounds.json' ? 10 * 1024 * 1024 : 3000000)
    )
      throw Error();
    const content = readFileSync(file);
    res.writeHead(200, {
      'Content-Type': types[path.split('.').pop()] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
server.listen(5188, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:5188/';
  console.log('Hotaru Crossing • ' + url);
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('explorer.exe', [url], { windowsHide: true, stdio: 'ignore' }).unref();
  }
});
