// Build input is explicit. Never package the checkout, its .studio folder,
// external games, editor profiles, authentication or the developer's PATH.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const app = join(root, 'studio-template');
const out = resolve(process.argv[2]);
const cache = join(root, '.studio', 'desktop-cache', 'packages');
const stage = join(out, 'studio-template');
if (!out.startsWith(join(root, '.studio') + sep) || !existsSync(join(out, 'GameStudio.exe')))
  throw Error('Expected an isolated publish folder under .studio/');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
function copy(source, destination) {
  if (source.endsWith(join('playwright-core', 'lib', 'tools', 'skills'))) return;
  const stat = lstatSync(source);
  if (stat.isSymbolicLink()) throw Error('Linked build input: ' + source);
  if (stat.isDirectory()) {
    for (const entry of readdirSync(source)) copy(join(source, entry), join(destination, entry));
    return;
  }
  if (
    !stat.isFile() ||
    /(^|[\\/])(?:\.env.*|\.studio|credentials\.json|[^\\/]*\.(?:key|p12|pem|pfx))$/i.test(source)
  )
    throw Error('Unexpected build input: ' + source);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

const tracked = execFileSync('git', ['ls-files', '-z', '--', 'studio-template', 'docs/studio-*.png'], {
  cwd: root,
})
  .toString()
  .split('\0')
  .filter(Boolean);
for (const path of tracked) {
  if (
    /^docs\/studio-[\w-]+\.png$/.test(path) ||
    /^studio-template\/(projects|aseprite|blender|engines|library|demo|plugins|vendor)\//.test(path)
  )
    copy(join(root, path), join(out, path));
  if (path.startsWith('studio-template/public/')) {
    copy(join(root, path), join(out, path));
    copy(join(root, path), join(stage, 'dist', path.slice('studio-template/public/'.length)));
  }
}
for (const file of ['desktop/service.mjs', 'desktop/boot.mjs', 'package.json', 'dist/index.html'])
  copy(join(app, file), join(stage, file));
for (const name of readdirSync(join(app, 'dist', 'assets'))) {
  if (/^[\w.-]+\.(?:js|css|woff2?)$/.test(name))
    copy(join(app, 'dist', 'assets', name), join(stage, 'dist', 'assets', name));
}

const lock = json(join(app, 'package-lock.json'));
const deps = new Set(['three', 'd3-hierarchy', 'fflate', 'marked', 'pngjs', 'playwright', 'zod']);
for (const name of deps) {
  const path = 'node_modules/' + name;
  const config = json(join(app, path, 'package.json'));
  if (config.version !== lock.packages[path]?.version)
    throw Error('Run npm ci before packaging. Lock mismatch: ' + name);
  for (const child of Object.keys(config.dependencies ?? {})) deps.add(child);
  copy(join(app, path), join(stage, path));
}
for (const file of ['CREDITS.md', 'LICENSE']) copy(join(root, file), join(out, file));
for (const file of ['third-party-licenses.txt', 'editor-licenses.txt'])
  copy(join(app, 'public', file), join(out, 'Notices', file));
const framework = json(join(out, 'GameStudio.runtimeconfig.json')).runtimeOptions.includedFrameworks;
for (const { name, version } of framework) {
  const pkg = join(cache, name.toLowerCase() + '.runtime.win-x64', version);
  for (const file of readdirSync(pkg).filter((f) => /^(LICENSE|THIRD-PARTY-NOTICES)(\.TXT)?$/i.test(f)))
    copy(join(pkg, file), join(out, 'Notices', name + '-' + file + (file.includes('.') ? '' : '.txt')));
}
const sdk = json(join(root, 'desktop', 'App', 'packages.lock.json')).dependencies['net10.0-windows7.0'][
  'Microsoft.Web.WebView2'
].resolved;
for (const file of ['LICENSE.txt', 'NOTICE.txt'])
  copy(join(cache, 'microsoft.web.webview2', sdk, file), join(out, 'Notices', 'WebView2-' + file));
console.log('Packaged ' + relative(root, out) + ' with ' + [...deps].join(', '));
