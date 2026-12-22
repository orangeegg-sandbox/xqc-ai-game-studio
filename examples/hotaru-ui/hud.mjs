// The live game, the frozen editor and Studio's screenshot verification use this renderer.
const $ = (id) => document.getElementById(id);
const game = $('game');
const menu = document.querySelector('dialog');
const fixedWidgets = [...document.querySelectorAll('[data-ui]')];
const objectiveKeys = ['arrival', 'crossing', 'shrine', 'complete'];
const interactions = { 交談: 'talk', 點亮石燈: 'ignite', 許願: 'pray' };

function position(el, widget) {
  const { x, y, scale } = widget;
  if (![x, y, scale].every(Number.isFinite)) throw Error('Invalid UI position');
  // X and Y interpolate the available space, not the centre of the box.
  // Both endpoints remain inside the safe margin even after a translation.
  el.style.left = 2 + 0.96 * x + '%';
  el.style.top = 3 + 0.94 * y + '%';
  el.style.transform = 'translate(' + -x + '%,' + -y + '%)';
  el.style.setProperty('--scale', String(scale / 100));
}
export function styleHud(design) {
  if (design.format !== 'hotaru-ui-1' || !Number.isFinite(design.textScale)) throw Error('Invalid UI format');
  game.dataset.theme = design.theme;
  game.dataset.accent = design.accent;
  game.style.setProperty('--text', String(design.textScale / 100));
  for (const el of game.querySelectorAll('[data-copy]')) {
    const text = design.copy[el.dataset.copy];
    if (typeof text !== 'string') throw Error('Missing UI text');
    el.textContent = text;
  }
  const { copy } = design;
  for (const [id, label, key] of [
    ['sound', copy.audioHint, 'M'],
    ['help', copy.helpHint, 'H'],
    ['hold', copy.captureHint, 'C'],
  ]) {
    $(id).setAttribute('aria-label', label);
    $(id).title = label + ' · ' + key;
  }
  $('marker').setAttribute('aria-label', copy.approach);
  game.setAttribute('aria-label', copy.title);
  game.dataset.longtitle = String([...copy.title].length > 5);
  for (const el of game.querySelectorAll('.custom-label')) el.remove();
  for (const label of design.labels) {
    if (label.hidden) continue;
    const el = document.createElement('div');
    el.dataset.ui = label.id;
    el.dataset.on = label.screen;
    el.className =
      'custom-label ' + (label.style === 'plate' ? 'plate' : label.style === 'seal' ? 'seal' : 'plain');
    if (label.iconOnly) {
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', label.text);
      el.classList.add('icon-only');
    } else el.textContent = label.text;
    // A known sprite or a fixed RGBA cell. No external URLs or markup.
    if (label.icon === 'traveler' || label.icon === 'keeper' || label.icon === 'lantern') {
      const icon =
        label.icon === 'lantern'
          ? document.querySelector('#task .badge svg').cloneNode(true)
          : document.createElement('i');
      icon.classList.add('label-art', label.icon);
      icon.setAttribute('aria-hidden', 'true');
      el.prepend(icon);
    } else if (label.icon?.rgba) {
      if (label.icon.rgba.length !== 12288) throw Error('Invalid UI image');
      const bytes = Uint8ClampedArray.from(atob(label.icon.rgba), (c) => c.charCodeAt(0));
      if (bytes.length !== 48 * 48 * 4) throw Error('Invalid UI image');
      const image = document.createElement('canvas');
      image.width = image.height = 48;
      image.className = 'label-art';
      image.setAttribute('aria-hidden', 'true');
      image.getContext('2d').putImageData(new ImageData(bytes, 48, 48), 0, 0);
      el.prepend(image);
    }
    position(el, label);
    (label.screen === 'pause' ? menu : game).append(el);
  }
}
export function hudScreen(p, intro, finished) {
  if (menu.open) return 'pause';
  if (intro) return 'title';
  if (finished) return 'ending';
  if (p.dialogue)
    return p.dialogue[0] === 'keeperName' ? 'keeper' : p.dialogue[0] === 'shrineName' ? 'wish' : 'lit';
  return ['arrival', 'crossing', 'shrine', 'shrine'][p.stage];
}
export function renderHud(design, p, screen, can, started, walkingToTarget) {
  game.dataset.screen = screen;
  const { copy, widgets } = design;
  for (const el of fixedWidgets) {
    const id = el.dataset.ui;
    const placement = design.placements.find((p) => p.screen === screen && p.widget === id);
    position(el, placement ?? widgets[id]);
  }
  const title = screen === 'title',
    ending = screen === 'ending',
    paused = screen === 'pause';
  const exploring = !title && !paused && !ending && !p.dialogue;
  $('shade').hidden = !title && !ending;
  $('intro').hidden = $('begin').hidden = !title;
  $('ending').hidden = !ending;
  $('options').hidden = paused || ending;
  $('task').hidden = !exploring || !!widgets.objective.hidden;
  $('instruction').textContent = copy[objectiveKeys[p.stage]];
  [...$('steps').children].forEach((dot, i) => dot.classList.toggle('on', p.stage >= i));
  $('message').hidden = !p.dialogue || paused;
  if (p.dialogue) {
    const [person, line] = p.dialogue;
    $('name').textContent = copy[person] ?? person;
    $('line').textContent = copy[line] ?? line;
    $('message').dataset.face = person === 'keeperName' ? 'keeper' : 'lantern';
  }
  $('action').hidden = !exploring || (!can && p.stage === 3) || walkingToTarget;
  $('action').querySelector('span').textContent = can ? (copy[interactions[can]] ?? can) : copy.approach;
  $('hint').hidden = !exploring || started || !!widgets.hint.hidden;
  $('pad').hidden = !exploring;
  $('marker').hidden = !exploring || p.stage === 3 || !design.waypoints;
  for (const el of game.querySelectorAll('.custom-label')) el.hidden = el.dataset.on !== screen;
}

export function measureHud() {
  const host = game.getBoundingClientRect();
  const rects = [],
    issues = [];
  for (const node of game.querySelectorAll('[data-ui]')) {
    const b = node.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    const id = node.dataset.ui;
    const r = { id, x: b.left - host.left, y: b.top - host.top, w: b.width, h: b.height };
    if (
      r.x < -0.5 ||
      r.y < -0.5 ||
      r.x + r.w > host.width + 0.5 ||
      r.y + r.h > host.height + 0.5 ||
      node.scrollHeight > node.clientHeight + 2 ||
      node.scrollWidth > node.clientWidth + 2
    )
      issues.push({ kind: 'overflow', ids: [id] });
    for (const prev of rects) {
      if (
        Math.min(r.x + r.w, prev.x + prev.w) - Math.max(r.x, prev.x) > 1 &&
        Math.min(r.y + r.h, prev.y + prev.h) - Math.max(r.y, prev.y) > 1
      )
        issues.push({ kind: 'overlap', ids: [prev.id, id] });
    }
    rects.push(r);
  }
  return { screen: game.dataset.screen, width: host.width, height: host.height, rects, issues };
}
