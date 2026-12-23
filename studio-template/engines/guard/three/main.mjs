import * as T from './vendor/three.module.min.js';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { trial } from './trial.mjs';
const by = (id) => document.getElementById(id);
async function data(file) {
  const r = await fetch('./public/assets/Story/' + file + '.json', { cache: 'no-store' });
  if (!r.ok) throw Error('Missing game data');
  return r.json();
}
const clamp = (n) => Math.max(0, Math.min(1, n));
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
function file(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
try {
  const [config, stage] = await Promise.all([data('studio-values-lantern-guard'), data('studio-stage')]);
  const values = config.values;
  if (
    config.engine !== 'three' ||
    config.format !== 'studio-values-1' ||
    config.plugin !== 'lantern-guard' ||
    ![values.key_light, values.shadows].every((s) => /^#[a-f0-9]{6}$/i.test(s))
  )
    throw Error('Wrong plugin data');
  const v = Object.freeze({ ...values });
  const { round, state, reset, press } = trial(v);
  document.documentElement.style.setProperty('--gold', v.key_light);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(35, 1, 0.1, 52);
  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: false });
  renderer.setClearColor(0x222d50);
  by('stage').append(renderer.domElement);
  const nodes = new Map(),
    base = new Map(),
    meshes = new Map();
  for (const { name, parent, at } of stage.nodes) {
    const n = new T.Group();
    n.name = name;
    n.position.fromArray(at);
    nodes.set(name, n);
    base.set(name, n.position.clone());
    (parent ? nodes.get(parent) : scene).add(n);
  }
  const colors = (c) => (c === '$light' ? v.key_light : c === '$shadow' ? v.shadows : c);
  const materials = new Map();
  for (const p of stage.parts) {
    const c = colors(p.color),
      key = p.parent + '-' + p.shape + '-' + c;
    if (!materials.has(key)) {
      const light = p.shape === 'light' || (p.parent === 'stage' && p.at[2] < -5);
      materials.set(
        key,
        light
          ? new T.MeshBasicMaterial({ color: c })
          : new T.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.89 }),
      );
    }
    const geo =
      p.shape === 'peak'
        ? new T.ConeGeometry(0.5, 1, 6)
        : p.shape === 'rock' || p.shape === 'light'
          ? new T.IcosahedronGeometry(0.5, p.shape === 'light' ? 1 : 0)
          : new T.BoxGeometry();
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.scale(...p.size);
    g.rotateX(p.rotation[0]);
    g.rotateY(p.rotation[1]);
    g.rotateZ(p.rotation[2]);
    g.translate(...p.at);
    if (!meshes.has(key)) meshes.set(key, { parent: p.parent, geos: [] });
    meshes.get(key).geos.push(g);
  }
  for (const [key, { geos, parent }] of meshes) {
    const merged = mergeGeometries(geos);
    if (!merged) throw Error('Invalid stage mesh');
    nodes.get(parent).add(new T.Mesh(merged, materials.get(key)));
    geos.forEach((g) => g.dispose());
  }
  const get = (name) => nodes.get(name);
  scene.add(new T.HemisphereLight(0xf4edff, 0xbc84ad, 1.48));
  const moon = new T.DirectionalLight(0xc6e8ff, 2.25);
  moon.position.set(-3, 6, -4);
  scene.add(moon);
  const side = new T.DirectionalLight(0xffceb3, 1.16);
  side.position.set(3.8, 2, 4);
  scene.add(side);
  const point = new T.PointLight(v.key_light, 1, 3.6, 1.3);
  get('lamp').add(point);
  point.position.set(0, -0.25, 0.26);
  const shock = new T.PointLight(0xffe39b, 0, 4);
  shock.position.set(0, 1, 1);
  scene.add(shock);
  const burstColor = new T.MeshBasicMaterial({ color: 0xffefac }),
    flecks = [];
  for (let i = 0; i < 21; i++) {
    const spark = new T.Mesh(new T.BoxGeometry(0.024, 0.126, 0.023), burstColor);
    scene.add(spark);
    spark.visible = false;
    flecks.push(spark);
  }
  const halo = new T.Mesh(
    new T.RingGeometry(0.32, 0.349, 4),
    new T.MeshBasicMaterial({ color: 0xfff7c6, side: T.DoubleSide, depthTest: false }),
  );
  halo.renderOrder = 10;
  get('lamp').add(halo);
  halo.position.set(0, -0.31, 0.28);
  const flies = [];
  for (let i = 0; i < 31; i++) {
    const f = new T.Mesh(
      new T.OctahedronGeometry(i % 3 ? 0.017 : 0.024),
      new T.MeshBasicMaterial({ color: i % 4 ? 0xffd379 : 0xffefe3 }),
    );
    scene.add(f);
    flies.push(f);
  }
  let scale = 1;
  function size() {
    const a = innerWidth / innerHeight;
    camera.aspect = a;
    camera.fov = a < 1.38 ? T.MathUtils.radToDeg(2 * Math.atan(0.438 / a)) : 35;
    camera.updateProjectionMatrix();
    const h = Math.min(760, innerHeight);
    renderer.setSize(Math.max(1, Math.round(h * a)), h, false);
  }
  addEventListener('resize', size);
  size();
  for (const button of document.querySelectorAll('button'))
    button.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') e.preventDefault();
    });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const total = v.windup_ms + v.recovery_ms;
  by('zone').style.left = (100 * v.opens_ms) / total + '%';
  by('zone').style.width = (100 * v.window_ms) / total + '%';
  by('numbers').textContent = v.opens_ms + '–' + v.windup_ms + ' ms   /   ' + v.recovery_ms + ' ms counter';
  let wins = 0,
    runs = 0,
    prior = '',
    last = -1,
    scored = false,
    sound,
    impactTime = -10000;
  function chime(high) {
    if (!sound || by('audio').getAttribute('aria-pressed') !== 'true') return;
    const t = sound.currentTime;
    for (const factor of [1, 1.52]) {
      const osc = sound.createOscillator(),
        amp = sound.createGain();
      osc.type = high ? 'sine' : 'triangle';
      osc.frequency.value = (high ? 782 : 133) * factor;
      amp.gain.setValueAtTime(0.045, t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
      osc.connect(amp).connect(sound.destination);
      osc.start(t);
      osc.stop(t + 0.31);
    }
  }
  function act(key, e) {
    const stamp = e.timeStamp;
    const start = round.start;
    press(key, stamp, scale);
    if (round.start !== start || key === 'reset') {
      scored = false;
      last = -1;
      impactTime = -10000;
      prior = '';
    }
    document.body.dataset.press = String(round.input ?? '');
    document.body.dataset.counter = String(round.strike ?? '');
  }
  by('audio').onclick = () => {
    if (!sound) sound = new AudioContext();
    sound.resume();
    const on = by('audio').getAttribute('aria-pressed') !== 'true';
    by('audio').setAttribute('aria-pressed', String(on));
    by('audio').textContent = on ? 'Sound on' : 'Sound off';
    if (on) chime(true);
  };
  by('speed').onclick = () => {
    scale = scale === 1 ? 0.5 : scale === 0.5 ? 0.25 : 1;
    reset();
    scored = false;
    prior = '';
    impactTime = -10000;
    by('speed').textContent = scale + '× speed';
  };
  by('report').onclick = () =>
    file(
      'lantern-guard-three-report.json',
      new Blob([JSON.stringify({ ...config, format: 'studio-runtime-1', values: v }, null, 2)], {
        type: 'application/json',
      }),
    );
  by('photo').onclick = () =>
    renderer.domElement.toBlob((blob) => {
      if (blob) file('lantern-guard.png', blob);
    });
  for (const [name, key] of [
    ['guard', 'guard'],
    ['counter', 'counter'],
    ['restart', 'reset'],
  ]) {
    by(name).onclick = (e) => act(key, e);
  }
  addEventListener('keydown', (e) => {
    const key = { Space: 'guard', KeyJ: 'counter', KeyR: 'reset' }[e.code];
    if (!key || e.altKey || e.metaKey || e.ctrlKey) return;
    if (
      e.code === 'Space' &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible') &&
      e.target.id !== 'guard'
    )
      return;
    e.preventDefault();
    if (!e.repeat) act(key, e);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reset();
      prior = '';
      last = -1;
      scored = false;
    }
  });
  const captions = {
    ready: ['Read the lantern', 'Start a drill. Guard when the diamond appears.'],
    prepare: ['Ready', 'Watch the guard’s hand.'],
    windup: ['Wait', 'The blade is rising.'],
    window: ['Guard now', 'Space'],
    early: ['Early guard', 'You’re protected. No opening.'],
    set: ['Guard set', 'Hold your ground.'],
    miss: ['Hit taken', '−' + v.damage + ' HP   ·   Guard before impact.'],
    block: ['Blocked', 'Too early to counter.'],
    impact: ['Perfect guard', 'Counter with J.'],
    counter: ['Counter now', 'J   ·   Strike before the guard recovers.'],
    won: ['Clean counter', 'Excellent timing.'],
    deflect: ['Deflected', 'Next time, press J after the clash.'],
  };
  function update(now) {
    const { phase, t, success, guard, counter, ended } = state(now);
    const clock = now * 0.001,
      elapsed = t - v.windup_ms;
    if (t >= 0 && last < v.windup_ms && elapsed >= 0) {
      impactTime = now;
      chime(success);
    }
    if (phase === 'won' && phase !== prior) {
      impactTime = now;
      chime(true);
    }
    if (ended && !scored) {
      scored = true;
      runs++;
      if (phase === 'won') wins++;
      round.end = now;
    }
    if (phase !== prior) {
      document.body.dataset.phase = phase;
      const [title, tip] = captions[phase];
      by('result').textContent = title;
      by('tip').textContent = tip + (ended && guard !== null ? '   ·   ' + Math.round(guard) + ' ms' : '');
      by('phase').textContent = ended ? 'Result' : t < 0 ? 'Practice' : counter >= 0 ? 'Recovery' : 'Wind-up';
      by('action').textContent = phase === 'ready' ? 'Start drill' : ended ? 'Try again' : 'Guard';
      by('score').textContent = wins + ' / ' + runs + ' counters';
      prior = phase;
    }
    last = t;
    by('hand').style.left =
      100 * clamp((t < v.windup_ms ? t : Math.max(0, counter) + v.windup_ms) / total) + '%';
    by('press').hidden = guard === null;
    if (guard !== null) by('press').style.left = (100 * guard) / total + '%';
    // Wind-up, a swift contact at t = hit, and an independent follow-through.
    const lift = ease((t + 150) / (v.windup_ms * 0.78 + 150));
    const lunge = ease((elapsed + Math.min(140, v.windup_ms * 0.38)) / Math.min(140, v.windup_ms * 0.38));
    const recoil = ease(counter / 290),
      settle = ease((counter - 150) / 300);
    const cover = guard === null ? 0 : ease((t - guard + 22) / 66) * (1 - ease((counter - 160) / 170));
    const strike =
      round.strike === null
        ? 0
        : ease((counter - round.strike) / 78) * (1 - ease((counter - round.strike - 80) / 270));
    const impact = clamp(1 - (now - impactTime) / 330);
    const lanternLit = phase === 'window' || phase === 'set';
    halo.visible = lanternLit;
    halo.scale.setScalar(1 + 0.05 * Math.sin(clock * 15));
    point.intensity = lanternLit ? 3.7 : 0.95;
    for (const [name, d] of [
      ['guard', -1],
      ['hero', 1],
    ]) {
      const isGuard = name === 'guard',
        actor = get(name),
        body = get(name + 'body');
      const movement = isGuard
        ? 0.89 * lunge * (1 - recoil) - 0.29 * strike
        : 0.28 * cover + 0.83 * strike - (phase === 'miss' ? 0.28 * impact : 0);
      actor.position.x = base.get(name).x + d * movement;
      body.position.y = 0.55 + 0.022 * Math.sin(clock * 3.4 + d) - 0.077 * Math.abs(movement);
      body.rotation.z = -d * movement * 0.24;
      get(name + 'head').rotation.z = 0.019 * Math.sin(clock * 3.7 + d);
      get(name + 'scarf').rotation.z = 0.12 * Math.sin(clock * 3 + 2 * d) - d * movement * 0.4;
      get(name + 'frontLeg').rotation.z = d * movement * 0.46;
      get(name + 'backLeg').rotation.z = -d * movement * 0.41;
      const arm = get(name + 'arm'),
        blade = get(name + 'blade');
      arm.rotation.z = isGuard
        ? -0.91 * lift + 1.02 * lunge - 0.11 * settle
        : 0.14 + 0.63 * cover - 0.66 * strike;
      blade.rotation.z = isGuard
        ? 0.46 - 0.28 * lift + 1.12 * lunge - 0.84 * settle
        : -0.42 - 0.35 * cover - 0.57 * strike;
      if (isGuard) get('lamp').rotation.z = -arm.rotation.z + 0.12 * Math.sin(clock * 2.9);
    }
    const successful = phase === 'won';
    shock.position.x = successful ? 0.4 : -0.48;
    shock.intensity = impact ** 3 * 4;
    burstColor.color.set(success ? 0xffedab : guard === null ? 0xff7953 : 0x9de9ff);
    for (let i = 0; i < flecks.length; i++) {
      const f = flecks[i];
      f.visible = impact > 0;
      if (!f.visible) continue;
      const angle = i * 2.39,
        r = (1 - impact) * (0.54 + (i % 4) * 0.18);
      f.scale.setScalar(impact);
      f.rotation.z = angle - Math.PI / 2;
      f.position.set(shock.position.x + r * Math.cos(angle), 1.11 + Math.sin(angle) * r - 0.16 * r * r, 0.63);
    }
    flies.forEach((f, i) => {
      f.position.set(
        -5 + ((i * 1.72) % 10) + 0.18 * Math.sin(clock + i),
        0.21 + ((i * 1.91) % 2.2) + 0.1 * Math.cos(clock * 0.8 + i),
        -1 - (i % 4) * 0.74,
      );
      f.scale.setScalar(0.74 + 0.24 * Math.sin(clock * 1.3 + i));
    });
    const kick = reduced ? 0 : 0.029 * impact * impact * Math.sin(now * 0.095);
    camera.position.set(kick, 2.48 + kick * 0.6, 8.55 - (reduced ? 0 : 0.16 * impact));
    camera.lookAt(0, 1.25, 0);
    renderer.render(scene, camera);
    document.documentElement.dataset.ready = 'true';
    requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
} catch (e) {
  by('result').textContent = 'Unable to start';
  by('tip').textContent = e.message;
  document.documentElement.dataset.ready = 'error';
}
