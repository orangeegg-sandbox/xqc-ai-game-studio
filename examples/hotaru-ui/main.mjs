import { buildWorld, ground } from './world.mjs';
import { home, walk, interact, nearby, destination, routeToTarget, interactionPoint } from './story.mjs';
import { styleHud, hudScreen, renderHud, measureHud } from './hud.mjs';
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const fixed = params.has('capture');
const studio = params.get('studio') === '1';
const editorPort = Number(params.get('editor'));
const embedded =
  fixed && window.parent !== window && Number.isInteger(editorPort) && editorPort > 0 && editorPort <= 65535;
const hudVisible = !fixed || params.has('screen');
let scene, sceneData, design;
async function json(name) {
  const response = await fetch('./' + name, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error('Missing ' + name);
  return response.json();
}
try {
  [sceneData, design] = await Promise.all([json('scene.json'), json('ui.json')]);
  styleHud(design);
  scene = await buildWorld($('world'), sceneData);
} catch (error) {
  $('cover').lastElementChild.textContent = '無法啟動場景。請檢查 WebGL 2、ui.json 和 sprites 角色檔案。';
  throw error;
}
let intro = !fixed && design.showTitle,
  finished = false,
  rehearsing = false,
  raf = 0;
const keys = new Set(),
  dialog = document.querySelector('dialog');
const p = home(sceneData);
let t = 1.25,
  started = false,
  toastTimer = null,
  action = '',
  audio = null,
  guide = [],
  lastTime = 0,
  capturing = false;
const hint = (message) => {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 2600);
};
function chime(type) {
  if (!audio || audio.state !== 'running') return;
  const tones = {
    light: [587.33, 739.99, 880, 1174.66],
    wish: [440, 659.26, 880, 987.77, 1318.51],
    talk: [523.25, 659.26],
    close: [440],
  }[type];
  tones?.forEach((freq, i) => {
    const s = audio.currentTime + i * 0.135;
    const o = audio.createOscillator(),
      g = audio.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.08, s + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 1.2);
    o.connect(g).connect(audio.destination);
    o.start(s);
    o.stop(s + 1.25);
  });
}
async function sound() {
  if (!audio) audio = new AudioContext();
  if ($('sound').getAttribute('aria-pressed') === 'true') await audio.suspend();
  else {
    await audio.resume();
    chime('talk');
  }
  $('sound').setAttribute('aria-pressed', String(audio.state === 'running'));
}
function playInput() {
  return !fixed || rehearsing;
}
function help() {
  keys.clear();
  guide = [];
  if (dialog.open) dialog.close();
  else dialog.showModal();
  updateUI();
}
function currentAction() {
  const here = nearby(p, sceneData);
  return p.stage === 3 || here === ['交談', '點亮石燈', '許願'][p.stage] ? here : undefined;
}
function enter() {
  intro = finished = false;
  started = p.stage !== 0;
  $('game').focus({ preventScroll: true });
  updateUI();
}
function prompt() {
  if (intro || finished) {
    enter();
    chime('close');
    return;
  }
  started = true;
  guide = [];
  const completing = p.dialogue?.[1] === 'wishLine';
  const result = p.dialogue || currentAction() ? interact(p, sceneData) : null;
  if (result) chime(result);
  else if (p.stage < 3) guide = routeToTarget(p, sceneData);
  else hint('心願已送達。按 R 再走一次。');
  if (completing) finished = true;
  updateUI();
}
function reset() {
  keys.clear();
  guide = [];
  Object.assign(p, home(sceneData));
  t = 1.25;
  started = intro = finished = false;
  updateUI();
}
function state() {
  return {
    stage: p.stage,
    x: p.x,
    z: p.z,
    time: t,
    dir: p.dir,
    scene: sceneData.scene,
    seed: sceneData.seed,
    dialogue: !!p.dialogue,
  };
}
function updateUI() {
  if (!hudVisible) return;
  const screen = hudScreen(p, intro, finished);
  const can = currentAction();
  const key = [screen, p.stage, p.dialogue?.[1], can, started, !!guide.length].join();
  if (action === key) return;
  action = key;
  renderHud(design, p, screen, can, started, guide.length > 0);
  const [x, z] = destination(p, sceneData);
  const [u, v] = scene.project(x, ground(sceneData, x, z) + (p.stage === 2 ? 2.13 : 2.65), z);
  $('marker').style.left = u * 100 + '%';
  $('marker').style.top = v * 100 + '%';
}
async function photo() {
  if (!studio || capturing || dialog.open) return;
  if (fixed) {
    hint('請用 Studio 的 Play 擷取遊戲畫面。');
    return;
  }
  capturing = true;
  keys.clear();
  guide = [];
  $('hold').disabled = true;
  try {
    scene.display(p, t);
    const png = await new Promise((resolve) => scene.canvas.toBlob(resolve, 'image/png'));
    if (!png) throw Error('Could not capture');
    const response = await fetch('./frame', {
      method: 'POST',
      headers: { 'Content-Type': 'image/png', 'X-Hotaru-Frame': JSON.stringify(state()) },
      body: png,
      signal: AbortSignal.timeout(8500),
    });
    if (!response.ok) throw Error('Not available');
    hint('已截圖。返回 Studio 後即可比較。');
    if (params.has('popup')) window.close();
  } catch {
    hint('截圖未送達，請從 Studio 重新開啟試玩。');
  } finally {
    capturing = false;
    $('hold').disabled = false;
  }
}
function advance(dt) {
  if (dialog.open || capturing || intro || finished) return;
  t += dt;
  const pressed = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
  let dx = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
    dz = pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp');
  if (dx || dz) {
    started = true;
    guide = [];
  } else if (guide.length) {
    dx = guide[0][0] - p.x;
    dz = guide[0][1] - p.z;
    if (Math.hypot(dx, dz) < Math.max(0.036, dt * 3.56)) {
      guide.shift();
      dx = dz = 0;
    }
  }
  walk(p, sceneData, dx, dz, dt);
  if (guide.length && (dx || dz) && !p.walking) guide = [];
}
function draw() {
  scene.display(p, t);
  updateUI();
}
function frame(now) {
  const dt = Math.min(0.16, (now - lastTime) / 1000);
  lastTime = now;
  if (!document.hidden && !dialog.open && !capturing && !intro && !finished) {
    let rest = dt;
    while (rest > 1 / 60) {
      advance(1 / 60);
      rest -= 1 / 60;
    }
    if (rest > 0.0001) advance(rest);
    draw();
  }
  if (playInput()) raf = requestAnimationFrame(frame);
}
const movement = ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'];
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && embedded && rehearsing && !dialog.open) {
    e.preventDefault();
    window.parent.postMessage({ type: 'hotaru:stop' }, 'http://127.0.0.1:' + editorPort);
    return;
  }
  if ((embedded && !rehearsing) || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if ((e.code === 'KeyH' || (e.code === 'Escape' && !embedded)) && !e.repeat && hudVisible) {
    e.preventDefault();
    help();
    return;
  }
  if (dialog.open) return;
  if (movement.includes(e.code)) {
    e.preventDefault();
    if (intro || finished) enter();
    keys.add(e.code);
    return;
  }
  if (e.repeat || capturing) return;
  if (
    e.code === 'KeyE' ||
    ((e.code === 'Enter' || e.code === 'Space') && !(e.target instanceof HTMLButtonElement))
  ) {
    e.preventDefault();
    prompt();
  } else if (e.code === 'KeyR') reset();
  else if (e.code === 'KeyM') void sound();
  else if (e.code === 'KeyC') void photo();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  guide = [];
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  help();
});
$('begin').onclick = prompt;
$('again').onclick = () => {
  reset();
  $('game').focus();
};
$('roam').onclick = enter;
$('help').onclick = help;
$('resume').onclick = help;
$('action').onclick = prompt;
$('message').onclick = prompt;
$('marker').onclick = prompt;
$('sound').onclick = sound;
$('hold').onclick = photo;
$('hold').hidden = !studio;
$('photoHint').hidden = !studio;
for (const el of document.querySelectorAll('#pad [data-key]')) {
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    keys.add(el.dataset.key);
  };
  el.onlostpointercapture = () => keys.delete(el.dataset.key);
}
// Only a fixed preview has this state selector. Every dialogue and prop
// transition goes through the game's own interaction code.
function stage(screen) {
  if (dialog.open) dialog.close();
  clearTimeout(toastTimer);
  $('toast').hidden = true;
  keys.clear();
  guide = [];
  t = 1.25;
  action = '';
  Object.assign(p, home(sceneData));
  intro = screen === 'title';
  finished = false;
  started = !intro && screen !== 'arrival' && screen !== 'pause';
  function approach(stage) {
    const [x, z] = interactionPoint(stage, sceneData);
    Object.assign(p, { stage, x, z });
  }
  switch (screen) {
    case 'arrival':
    case 'title':
      break;
    case 'keeper':
      approach(0);
      interact(p, sceneData);
      break;
    case 'crossing':
      Object.assign(p, { stage: 1, x: 0.34, z: 1.56 });
      break;
    case 'shrine':
      Object.assign(p, { stage: 2, x: 4.73, z: 1.53 });
      break;
    case 'lit':
      approach(1);
      interact(p, sceneData);
      break;
    case 'wish':
    case 'ending':
      approach(2);
      interact(p, sceneData);
      if (screen === 'ending') {
        interact(p, sceneData);
        finished = true;
      }
      break;
    case 'pause':
      dialog.showModal();
      break;
    default:
      throw Error('Unknown interface screen');
  }
  draw();
}
function designFrame(screen, next, play = false) {
  const resetScene = screen !== hudScreen(p, intro, finished) || rehearsing || play;
  cancelAnimationFrame(raf);
  rehearsing = play;
  $('game').toggleAttribute('data-frozen', !play);
  design = next;
  styleHud(design);
  action = '';
  if (resetScene) stage(screen);
  else updateUI();
  if (play) {
    if (!dialog.open) $('game').focus({ preventScroll: true });
    lastTime = performance.now();
    raf = requestAnimationFrame(frame);
  }
  return measureHud();
}

if (!hudVisible) {
  for (const el of $('game').children) if (el !== $('world')) el.hidden = true;
  if (params.get('capture') === 'return') Object.assign(p, { stage: 2, x: 4.73, z: 1.53 });
  draw();
} else if (fixed) {
  $('game').setAttribute('data-frozen', '');
  stage(params.get('screen'));
} else draw();

if (fixed) {
  window.hotaru = {
    state,
    poses: scene.poses,
    advance(frames) {
      for (let i = 0; i < frames; i++) advance(1 / 60);
      return state();
    },
    draw,
    reset,
    design: designFrame,
    measure: measureHud,
  };
}
if (embedded) {
  // The server pins this exact parent in frame-ancestors. No Studio token
  // or file path is accepted here. The preview returns only pixel bounds.
  const origin = 'http://127.0.0.1:' + editorPort;
  window.parent.postMessage({ type: 'hotaru:ready' }, origin);
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== origin) return;
    const data = event.data;
    if (data?.type === 'hotaru:pose' && !rehearsing) {
      const { slot, row, frame } = data;
      if (
        !['traveler', 'keeper'].includes(slot) ||
        !Number.isInteger(row) ||
        row < 0 ||
        row >= (slot === 'keeper' ? 1 : 16) ||
        !Number.isInteger(frame) ||
        frame < 0 ||
        frame >= 8
      )
        return;
      p.still = { slot, row, frame };
      $('game').setAttribute('data-posing', slot);
      scene.display(p, t);
      return;
    }
    if (data?.type !== 'hotaru:layout' || !Number.isSafeInteger(data.seq)) return;
    delete p.still;
    $('game').removeAttribute('data-posing');
    try {
      const measured = designFrame(data.screen, data.layout, data.play === true);
      event.source.postMessage({ type: 'hotaru:metrics', seq: data.seq, measured }, origin);
    } catch {
      event.source.postMessage({ type: 'hotaru:error', seq: data.seq }, origin);
    }
  });
}
$('cover').hidden = true;
document.documentElement.dataset.ready = scene.renderer.info.render.calls ? 'true' : 'false';
// buildWorld's observer updates the drawing buffer first. Draw after that
// resize in the same delivery pass, including while the game is paused.
new ResizeObserver(draw).observe($('world'));
if (!fixed) {
  lastTime = performance.now();
  raf = requestAnimationFrame(frame);
}
