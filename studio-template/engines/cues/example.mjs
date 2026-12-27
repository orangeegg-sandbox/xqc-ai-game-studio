import { loadCue } from './player.mjs';
const find = (id) => document.getElementById(id);
const canvas = find('sprite'),
  target = find('ui'),
  start = find('play'),
  stop = find('stop'),
  status = find('status');
try {
  const cue = await loadCue('./cue.json');
  const event = cue.data.event;
  document.title = find('name').textContent = (event ?? cue.data.clip).name || 'Game cue';
  canvas.hidden = !cue.data.clip;
  target.hidden = !event?.ui;
  cue.draw(canvas);
  start.disabled = false;
  status.textContent = 'Ready';
  const done = () => {
    status.textContent = 'Ready';
    stop.disabled = true;
  };
  start.addEventListener('click', () => {
    stop.disabled = false;
    status.textContent = 'Playing';
    cue.play({
      canvas,
      target,
      onCue: () => {
        status.textContent = 'Triggered';
      },
      onEnd: done,
    });
  });
  stop.addEventListener('click', () => {
    cue.stop();
    cue.draw(canvas);
    done();
  });
  window.addEventListener('pagehide', () => cue.dispose(), { once: true });
} catch (error) {
  status.textContent = error.message;
}
