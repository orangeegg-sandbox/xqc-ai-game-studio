import { createHarbour } from './world.mjs';
import { move } from './motion.mjs';

const params = new URL(location.href).searchParams;
const fixed = params.has('fixed');
const level = await (await fetch('./dock.scene.json')).json();
const canvas = document.querySelector('canvas');
const game = createHarbour(canvas, level);
const keys = new Set();
const end = document.querySelector('.end');
let view = params.get('view') === 'return' ? 'return' : 'arrival';
const player = { x: 0, z: 0, walk: 0, face: 0, won: false };
function reset() {
  keys.clear();
  Object.assign(player, { x: level.spawn[0], z: level.spawn[1], walk: 0, face: 0.48, won: false });
  end.hidden = true;
}
function draw(t) {
  game.render(player, view, t);
  end.hidden = !player.won;
}
function tick(dt) {
  const dx =
    Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const dz =
    Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
  if ((dx || dz) && !player.won) {
    const oldX = player.x,
      oldZ = player.z;
    move(level, player, dx, dz, dt);
    player.walk += Math.hypot(player.x - oldX, player.z - oldZ) * 4.8;
    player.face = Math.atan2(dx, dz);
  } else player.walk = 0;
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR') reset();
  if (e.code === 'KeyC' && !e.repeat) view = view === 'arrival' ? 'return' : 'arrival';
  keys.add(e.code);
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
reset();
await document.fonts.ready;
let time = 1.25;
draw(time);
if (fixed) {
  // The same movement and keyboard code runs on a controlled 60 Hz clock.
  window.ferry = {
    state: () => ({
      scene: level.scene,
      seed: level.seed,
      view,
      camera: level.cameras[view],
      time,
      player: { ...player },
      crate: level.prop.crate_02.x,
      light: game.measure(),
      size: [canvas.width, canvas.height],
    }),
    advance: (frames) => {
      for (let i = 0; i < frames; i++) tick(1 / 60);
      time += frames / 60;
      draw(time);
      return { ...player };
    },
  };
} else {
  let last = performance.now();
  function render(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    time += dt;
    tick(dt);
    draw(time);
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}
