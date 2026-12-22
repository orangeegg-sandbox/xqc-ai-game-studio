import * as T from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
const $ = (id) => document.getElementById(id);
const screen = $('world');
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(1.75, devicePixelRatio));
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
screen.append(renderer.domElement);
const world = new T.Scene(),
  camera = new T.PerspectiveCamera(39, 1, 0.05, 100);
const actors = new T.Group();
world.add(actors, new T.HemisphereLight(0xffedcf, 0x345d70, 1.65));
const sun = new T.DirectionalLight(0xffdb91, 3.2);
sun.position.set(2.5, 5, 2.8);
sun.castShadow = true;
sun.shadow.normalBias = 0.014;
sun.shadow.bias = -0.00035;
sun.shadow.mapSize.set(1024, 1024);
world.add(sun);
const rim = new T.DirectionalLight(0x9fd9ff, 1.75);
rim.position.set(-3, 1, -3);
world.add(rim);
const floor = new T.Mesh(new T.CircleGeometry(5, 48), new T.ShadowMaterial({ opacity: 0.42 }));
floor.receiveShadow = true;
floor.rotation.x = -Math.PI / 2;
world.add(floor);
camera.position.set(2.8, 2.1, 5.7);
camera.lookAt(0, 1.35, 0);
new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = screen;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.setViewOffset(w, h, w < 640 ? 0 : -0.205 * w, w < 640 ? h * 0.25 : 0, w, h);
  camera.updateProjectionMatrix();
}).observe(screen);
const loader = new GLTFLoader();
const cache = new Map();
const files = new Map();
let path = [],
  serial = 0,
  audio;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
renderer.setAnimationLoop((time) => {
  actors.rotation.y = reduced ? 0 : Math.sin(time * 0.00042) * 0.32;
  renderer.render(world, camera);
});
function error(text) {
  $('error').textContent = text;
  $('error').hidden = false;
}
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function track(file) {
  if (audio) {
    audio.pause();
    audio = null;
  }
  $('sound').hidden = !file;
  $('sound').setAttribute('aria-pressed', 'false');
  if (file) {
    audio = new Audio(file.path);
    audio.loop = !!file.loop;
    audio.onended = () => $('sound').setAttribute('aria-pressed', 'false');
  }
}
$('sound').onclick = async () => {
  if (!audio) return;
  if (audio.paused) await audio.play();
  else audio.pause();
  $('sound').setAttribute('aria-pressed', String(!audio.paused));
};
const { story, files: assets } = await (await fetch('studio-game.json')).json();
for (const file of assets) if (file.asset && file.kind !== 'timings') files.set(file.asset, file);
const lookup = new Map(story.scenes.map((s) => [s.id, s]));
async function model(file, index, n, token) {
  if (!cache.has(file.path)) cache.set(file.path, loader.loadAsync(file.path));
  const root = (await cache.get(file.path)).scene.clone(true);
  if (token !== serial) return;
  const bounds = new T.Box3().setFromObject(root),
    size = bounds.getSize(new T.Vector3()),
    center = bounds.getCenter(new T.Vector3());
  const ratio = Math.min(
    2.92 / Math.max(size.y, 0.01),
    3.34 / (n * Math.max(Math.hypot(size.x, size.z), 0.01)),
  );
  const group = new T.Group();
  root.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  group.add(root);
  group.scale.setScalar(ratio);
  group.position.set(
    ((index - (n - 1) / 2) * 4) / n - center.x * ratio,
    -bounds.min.y * ratio,
    -center.z * ratio,
  );
  actors.add(group);
  document.documentElement.dataset.models = String(actors.children.length);
}
function show() {
  const current = lookup.get(path.at(-1)),
    items = new Set(path.map((id) => lookup.get(id).grants).filter(Boolean));
  const token = ++serial;
  $('error').hidden = true;
  $('back').disabled = path.length < 2;
  $('inventory').replaceChildren(...Array.from(items, (k) => element('span', k)));
  $('count').textContent =
    String(story.scenes.indexOf(current) + 1).padStart(2, '0') + ' / ' + story.scenes.length;
  $('chapter').textContent = current.kind;
  $('title').textContent = current.title;
  $('action').textContent = current.action;
  $('result').textContent = current.outcome;
  $('routes').replaceChildren();
  current.exits.forEach((exit, i) => {
    const locked = exit.requires && !items.has(exit.requires);
    const button = element(
      'button',
      String(i + 1) +
        '　' +
        (exit.label || lookup.get(exit.to).title) +
        (locked ? ' · Requires ' + exit.requires : ' →'),
    );
    button.disabled = !!locked;
    button.onclick = () => {
      path.push(exit.to);
      show();
    };
    $('routes').append(button);
  });
  if (!current.exits.length)
    $('routes').append(
      element('span', current.kind === 'ending' ? 'End of this route' : 'No outgoing route'),
    );
  const used = current.assets.map((id) => files.get(id)).filter(Boolean);
  const art = used.find((f) => f.kind === 'image') ?? used.find((f) => f.kind === 'sprite');
  $('art').hidden = !art;
  if (art) $('art').src = art.path;
  track(used.find((f) => f.kind === 'audio') ?? assets.find((f) => f.event === 'music'));
  actors.clear();
  document.documentElement.dataset.models = '0';
  const models = used.filter((f) => f.kind === 'model').slice(0, 6);
  models.forEach((file, i) =>
    model(file, i, models.length, token).catch(() => error('Model could not be loaded.')),
  );
  document.documentElement.dataset.scene = current.id;
}
$('back').onclick = () => {
  if (path.length > 1) {
    path.pop();
    show();
  }
};
$('restart').onclick = () => {
  path = [story.start];
  show();
};
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Backspace') $('back').click();
  if (e.key.toLowerCase() === 'r') $('restart').click();
  if (/^[1-9]$/.test(e.key)) $('routes').querySelectorAll('button')[Number(e.key) - 1]?.click();
});
$('restart').click();
