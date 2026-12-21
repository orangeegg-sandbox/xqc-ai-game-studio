import * as T from './three.module.min.js';
import { seeded, skyline, glow, sign, pier, timber, water } from './paint.mjs';

export function createHarbour(canvas, level) {
  const gfx = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
  gfx.setSize(1600, 900, false);
  const scene = new T.Scene();
  scene.background = skyline(level.seed);
  const camera = new T.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 70);
  scene.fog = new T.FogExp2(0x395778, 0.015);
  const sky = new T.HemisphereLight(0xcdeeff, 0xb5bfff, 1.38);
  const key = new T.DirectionalLight(0xffe7d5, 1.65);
  key.position.set(6, 11, 10);
  scene.add(sky, key);
  const edge = new T.DirectionalLight(0x8ccaff, 1.9);
  edge.position.set(-4, 6, -6);
  scene.add(edge);
  const matCache = new Map();
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 12, 9),
    plane = new T.PlaneGeometry(1, 1);
  const glowMap = glow();
  const material = (color) => {
    if (color?.isMaterial) return color;
    if (!matCache.has(color)) matCache.set(color, new T.MeshLambertMaterial({ color, flatShading: true }));
    return matCache.get(color);
  };
  const unlit = (color) => new T.MeshBasicMaterial({ color, fog: false });
  function mesh(parent, shape, pos, dims, color) {
    const m = new T.Mesh(shape, material(color));
    m.position.set(...pos);
    m.scale.set(...dims);
    parent.add(m);
    return m;
  }
  const box = (p, x, y, z, w, h, d, k) => mesh(p, cube, [x, y, z], [w, h, d], k);
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  function panel(p, x, y, z, w, h, map) {
    return mesh(p, plane, [x, y, z], [w, h, 1], new T.MeshBasicMaterial({ map, side: T.DoubleSide }));
  }
  function bulb(p, x, y, z, w, h, color, power) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glowMap,
        color,
        transparent: true,
        opacity: power,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(w, h, 1);
    p.add(sprite);
    return sprite;
  }
  function tube(p, points, r, col) {
    const curve = new T.CatmullRomCurve3(points.map((coords) => new T.Vector3(...coords)));
    return mesh(p, new T.TubeGeometry(curve, 18, r, 5, false), [0, 0, 0], [1, 1, 1], col);
  }
  const shade = new T.MeshBasicMaterial({
    color: 0x030d21,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  function shadow(p, x, z, w, d) {
    return mesh(p, ball, [x, 0.008, z], [w, 0.012, d], shade);
  }
  const [lx, ly, lz] = level.lamp;
  const metal = 0x273345,
    iron = 0x111e2f,
    cap = 0x576a75,
    stripe = 0xeaa04c;
  const aqua = unlit(0x7cf7ee),
    warm = unlit(0xffc36d),
    cream = unlit(0xffefab);
  // Beyond the fixed walkable pier: a ferry, distant water, and a dock across the bay.
  const bay = panel(scene, 0, -0.81, -1, 65, 28, water(level.seed));
  bay.rotation.x = -Math.PI / 2;
  const ferry = group(scene, -1.58, -0.68, -8.65);
  box(ferry, 0, 0, 0, 8.4, 1.5, 2.1, 0x15324b);
  box(ferry, 0, 0.48, 0, 8.6, 0.2, 2.2, 0xc9cbc4);
  box(ferry, 0, 1.1, 0, 7.8, 1.1, 1.8, 0x838f90);
  box(ferry, 0, 1.66, 0, 8.1, 0.13, 2.1, 0x183246);
  box(ferry, -1, 2, 0, 2.2, 0.7, 1.45, 0xadbec1);
  for (let i = -4; i <= 4; i++) box(ferry, i * 0.82, 1.22, 0.92, 0.53, 0.48, 0.08, i % 3 ? 0x213756 : warm);
  box(ferry, -1, 2, 0.74, 1.9, 0.3, 0.05, 0x1d3448);
  box(ferry, -1.25, 2.76, 0, 0.045, 1.08, 0.05, metal);
  bulb(ferry, -1.25, 3.3, 0, 0.45, 0.45, 0xff6244, 0.83);
  box(ferry, -1, 2.38, 0, 2.5, 0.14, 1.64, 0x203746);
  for (let i = -3; i <= 3; i++) {
    box(ferry, i * 0.9, 0.72, 1.12, 0.048, 0.55, 0.05, 0x57717c);
    if (i % 2 === 0)
      mesh(ferry, new T.TorusGeometry(0.245, 0.084, 7, 16), [i * 0.9, 0.38, 1.18], [1, 1, 1], iron);
  }
  box(ferry, 0, 0.97, 1.15, 6.12, 0.056, 0.08, 0x95a5ac);
  box(ferry, -3, 1.98, 0, 0.45, 0.78, 0.56, 0x263045);
  box(ferry, -3, 2.12, 0, 0.48, 0.16, 0.6, 0xc05c42);
  panel(ferry, 1.38, 1.77, 0.98, 1.75, 0.32, sign('NIGHT LINE', '#e6e4ba', '#26324e', 400, 85));
  ferry.scale.setScalar(0.62);
  ferry.rotation.y = -0.14;
  const pierTop = panel(scene, 0, 0, 0.4, 15.6, 8.4, pier(level.seed));
  pierTop.rotation.x = -Math.PI / 2;
  box(scene, 0, -0.37, 0.4, 15.7, 0.7, 8.4, 0x2b4050);
  for (let i = 0; i < 2; i++) {
    const x = i ? 7.58 : -7.58;
    for (let z = -3.5; z < 5; z += 1.9) {
      box(scene, x, 0.55, z, 0.16, 1.1, 0.16, metal);
      box(scene, x, 0.95, z, 0.18, 0.18, 0.18, stripe);
    }
    for (const height of [0.38, 1.1]) box(scene, x, height, 0.4, 0.11, 0.08, 8.4, cap);
  }
  for (const x of [-6.4, -3.8, -1.2, 1.4, 4, 6.6]) {
    box(scene, x, -0.45, 4.52, 0.28, 1.12, 0.34, metal);
    box(scene, x, 0.15, 4.52, 0.31, 0.13, 0.37, cap);
    box(scene, x, 0.04, 4.78, 0.38, 0.05, 0.04, 0x91b4c1);
  }
  // The center rail is a gameplay obstacle. It leaves a walkable lane on each side.
  const divider = level.colliders[0];
  shadow(scene, 0, divider.z, 1.84, 0.76);
  box(scene, 0, 0.34, divider.z, divider.width, 0.68, divider.depth, 0x435467);
  box(scene, 0, 0.65, divider.z, 3, 0.1, 1.1, cap);
  box(scene, 0, 0.42, 1.075, 2.97, 0.28, 0.06, iron);
  for (let i = -6; i <= 6; i++)
    box(scene, i * 0.22, 0.42, 1.112, 0.085, 0.265, 0.01, stripe).rotation.z = -0.36;
  for (let i = 0; i < 6; i++) {
    const x = -1.22 + i * 0.48;
    const hoop = mesh(scene, new T.TorusGeometry(0.28, 0.06, 6, 18), [x, 0.82, 0.53], [1.14, 1, 1], metal);
    hoop.rotation.y = 0.34;
  }
  // Ticket kiosk with wet awning, ticket barriers, lighted clock and service windows.
  const booth = group(scene, -5.47, 0, -2.6);
  box(booth, 0, 1.52, 0, 4.08, 3.04, 2.72, metal);
  box(booth, 0, 1.86, 1.36, 3.78, 1.47, 0.06, 0x152739);
  for (let i = -2; i <= 2; i++) {
    box(booth, i * 0.69, 1.82, 1.41, 0.58, 1.12, 0.05, 0x42737d);
    box(booth, i * 0.69, 2.16, 1.46, 0.54, 0.37, 0.04, unlit(0x91ddda));
    box(booth, i * 0.69 - 0.27, 1.72, 1.45, 0.04, 0.65, 0.05, 0x617b7e);
  }
  for (const side of [-1, 1]) {
    box(booth, side * 1.92, 1.63, 1.43, 0.19, 3.36, 0.15, 0x485867);
    box(booth, side * 1.92, 0.37, 1.46, 0.24, 0.74, 0.19, 0x1b2839);
  }
  for (let i = 0; i < 7; i++) box(booth, 0, 0.19 + i * 0.115, 1.386, 3.57, 0.057, 0.06, 0x344456);
  box(booth, 0, 1.09, 1.46, 3.78, 0.14, 0.46, cap);
  box(booth, 0, 3.2, 0, 4.32, 0.39, 3.35, iron);
  for (let i = -8; i <= 8; i++) box(booth, i * 0.244, 3.39, 0, 0.09, 0.08, 3.34, 0x30465a);
  panel(booth, 0, 3.02, 1.73, 3.5, 0.75, sign('渡  輪    F E R R Y', '#a2fff3', '#114c5b'));
  box(booth, 0, 2.54, 1.53, 3.5, 0.06, 0.06, aqua);
  bulb(booth, 0, 2.6, 1.6, 5, 1.4, 0x36e8e6, 0.33);
  panel(booth, 1.04, 1.62, 1.49, 0.82, 0.4, sign('TICKETS', '#fff5be', '#193949', 320, 124));
  box(booth, -1.48, 1.39, 1.52, 0.46, 0.49, 0.25, 0x324357);
  box(booth, -1.48, 1.45, 1.66, 0.3, 0.16, 0.04, aqua);
  // Departure platform. The warm lantern is the critical wayfinding cue.
  const gate = group(scene, level.gate[0], 0, lz);
  for (const side of [-1, 1]) {
    box(gate, side * 1.65, 1.83, 0, 0.22, 3.63, 0.25, iron);
    box(gate, side * 1.65, 0.4, 0, 0.33, 0.84, 0.33, cap);
    for (const y of [0.74, 2.73]) box(gate, side * 1.65, y, 0, 0.25, 0.2, 0.29, stripe);
  }
  box(gate, 0, 3.14, 0, 3.74, 0.86, 0.44, metal);
  box(gate, 0, 3.58, 0, 4, 0.14, 0.75, iron);
  panel(gate, 0, 3.15, 0.23, 3.45, 0.61, sign('03   登 船  ↑', '#abe9e3', '#142f40', 630, 116));
  for (let i = 0; i < 4; i++) {
    const x = -3.64 + i * 1.08;
    box(gate, x, 0.65, 0, 0.095, 1.3, 0.12, metal);
    box(gate, x, 1.2, 0, 0.13, 0.24, 0.15, cap);
  }
  box(gate, -2.6, 1.26, 0, 2.92, 0.1, 0.1, cap);
  box(gate, -2.6, 0.56, 0, 2.92, 0.09, 0.09, metal);
  for (const x of [-1.18, 1.15]) {
    box(gate, x, 0.53, 0, 0.46, 1.08, 0.76, 0x405766);
    box(gate, x, 1.09, 0, 0.51, 0.1, 0.78, 0x748381);
    box(gate, x, 0.83, 0.39, 0.32, 0.11, 0.03, aqua);
  }
  const lamp = group(scene, lx, ly, lz + 0.31);
  const lens = box(lamp, 0, 0, 0, 0.44, 0.84, 0.31, cream);
  for (const y of [-0.48, 0.48]) box(lamp, 0, y, 0, 0.63, 0.13, 0.41, 0x936035);
  for (const x of [-0.28, 0.28]) box(lamp, x, 0, 0.19, 0.045, 0.97, 0.05, 0x735236);
  bulb(lamp, 0, 0, 0.3, 3.34, 3.34, 0xffaa49, 0.7);
  const amber = new T.PointLight(0xffb65d, 10.5, 5.4, 1.6);
  amber.position.set(lx - 0.25, ly, lz + 0.84);
  scene.add(amber);
  const spill = new T.PointLight(0x4fd7e6, 9, 6, 1.7);
  spill.position.set(-4, 1.6, -0.5);
  scene.add(spill);
  // The only file-controlled decorative prop. The separate cargo strip owns collision.
  const data = level.prop.crate_02;
  const crate = group(scene, data.x, 0, data.z);
  const [cw, ch, cd] = data.size;
  const boards = new T.MeshLambertMaterial({ map: timber() });
  shadow(crate, 0, 0.15, 1.17, 1.06);
  box(crate, 0, ch / 2, 0, cw, ch, cd, boards);
  const frameCol = 0x573b32;
  for (const side of [-1, 1]) {
    for (const z of [-cd / 2, cd / 2])
      box(crate, side * (cw / 2 - 0.035), ch / 2, z, 0.12, ch + 0.04, 0.12, frameCol);
    box(crate, 0, ch / 2 + side * (ch / 2 - 0.065), cd / 2, cw, 0.16, 0.14, frameCol);
    box(crate, 0, ch / 2 + side * (ch / 2 - 0.062), -cd / 2, cw, 0.15, 0.14, frameCol);
    box(crate, (side * cw) / 2, ch / 2, 0, 0.09, 0.13, cd, frameCol);
    const dx = cw - 0.18,
      dy = ch - 0.24;
    box(crate, 0, ch / 2, cd / 2 + 0.07, 0.136, Math.hypot(dx, dy), 0.12, 0x75503b).rotation.z =
      side * Math.atan2(dx, dy);
  }
  box(crate, 0, ch * 0.5, cd / 2 + 0.13, cw + 0.06, 0.15, 0.08, 0x3d373b);
  // Distant rigging frames the sky without covering either route.
  for (const x of [-7.45, 7.46]) {
    box(scene, x, 3.36, -3.61, 0.18, 6.71, 0.24, iron);
    box(scene, x, 5.62, -3.61, 0.76, 0.12, 0.2, cap);
    box(scene, x, 5.79, -3.61, 0.2, 0.21, 0.25, warm);
  }
  for (let i = 0; i < 3; i++)
    tube(
      scene,
      [
        [-8, 5.6 + i * 0.14, -3.65],
        [-2.8, 4.41 + i * 0.32, -3.5],
        [3, 4.46 + i * 0.45, -3.34],
        [8, 6.11 + i * 0.21, -3.61],
      ],
      0.03,
      iron,
    );
  for (let j = 0; j < 2; j++) {
    const x = j ? 6.36 : -6.24;
    box(scene, x, 1.32, 5.28, 0.19, 3, 0.19, iron);
    box(scene, x, 2.9, 5.28, 0.33, 0.12, 0.25, cap);
    const side = j ? 1 : -1;
    tube(
      scene,
      [
        [x, 2.67, 5.28],
        [x + side * 1.5, 2.12, 5.24],
        [x + side * 3.5, 2.8, 5.37],
      ],
      0.05,
      metal,
    );
    tube(
      scene,
      [
        [x, 1.6, 5.26],
        [x + side * 1.7, 1.25, 5.09],
        [x + side * 3.6, 1.84, 5.28],
      ],
      0.044,
      metal,
    );
  }
  // Raincoat, hood, satchel and boots on a jointed low-poly courier.
  const root = group(scene);
  shadow(root, 0, 0, 0.48, 0.26);
  const hero = group(root);
  const jacket = 0xc26326;
  const legs = [],
    arms = [];
  for (const side of [-1, 1]) {
    const leg = group(hero, side * 0.124, 0.64, 0);
    box(leg, 0, -0.26, 0, 0.164, 0.51, 0.185, 0x202741);
    box(leg, 0, -0.51, 0.045, 0.192, 0.195, 0.31, 0x11182c);
    legs.push(leg);
    const arm = group(hero, side * 0.288, 1.15, 0);
    box(arm, 0, -0.225, 0, 0.165, 0.52, 0.18, jacket).rotation.z = side * 0.15;
    box(arm, side * 0.035, -0.47, 0, 0.16, 0.17, 0.18, 0x211f30);
    arms.push(arm);
  }
  mesh(hero, new T.CylinderGeometry(0.24, 0.37, 0.68, 8), [0, 0.903, 0], [1, 1, 0.77], jacket);
  mesh(hero, new T.CylinderGeometry(0.304, 0.33, 0.075, 8), [0, 0.786, 0], [1, 1, 0.78], 0xeabc73);
  mesh(hero, ball, [0, 1.42, -0.012], [0.32, 0.349, 0.322], 0xe99332);
  mesh(hero, ball, [0, 1.42, 0.18], [0.264, 0.278, 0.173], 0x332332);
  mesh(hero, ball, [0, 1.406, 0.263], [0.206, 0.182, 0.126], 0xba7b58);
  for (const x of [-0.09, 0.09]) box(hero, x, 1.44, 0.39, 0.03, 0.056, 0.02, 0x22202e);
  box(hero, 0, 1.27, 0.21, 0.48, 0.13, 0.286, 0x216075);
  box(hero, 0, 1.58, 0.283, 0.444, 0.08, 0.18, 0x402e39);
  box(hero, 0, 1, -0.216, 0.44, 0.48, 0.2, 0x1f4453);
  box(hero, 0, 1.075, -0.33, 0.34, 0.06, 0.06, aqua);
  box(hero, 0, 1.01, 0.222, 0.067, 0.68, 0.07, 0x4a3430).rotation.z = -0.71;
  const rnd = seeded(level.seed + 65);
  const rain = new Float32Array(6 * 640);
  const drops = [];
  for (let i = 0; i < rain.length; i += 6)
    drops.push([rnd() * 25 - 12.5, rnd() * 12, rnd() * 14 - 6, rnd() * 0.25 + 0.065]);
  const rainGeom = new T.BufferGeometry();
  rainGeom.setAttribute('position', new T.BufferAttribute(rain, 3));
  const lines = new T.LineSegments(
    rainGeom,
    new T.LineBasicMaterial({ color: 0xc5efff, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  lines.frustumCulled = false;
  scene.add(lines);

  function render(p, view, t) {
    const { yaw, pitch, width, height } = level.cameras[view];
    const a = (yaw * Math.PI) / 180,
      b = (pitch * Math.PI) / 180;
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = (width * 9) / 32;
    camera.bottom = -camera.top;
    camera.position.set(Math.sin(a) * 18, height + Math.tan(b) * 18, Math.cos(a) * 18);
    camera.lookAt(0, height, 0);
    camera.updateProjectionMatrix();
    root.position.set(p.x, 0.008, p.z);
    hero.rotation.y = p.face;
    hero.position.y = Math.abs(Math.sin(p.walk)) * 0.055;
    for (let i = 0; i < 2; i++) {
      const phase = Math.sin(p.walk) * (i ? -1 : 1);
      legs[i].rotation.x = phase * 0.59;
      arms[i].rotation.x = phase * -0.43;
    }
    for (let i = 0; i < drops.length; i++) {
      const [x, offset, z, len] = drops[i];
      const y = 11 - ((offset + t * (6 + len * 11)) % 12);
      rain.set([x + y * 0.28, y, z, x + (y - len) * 0.28, y - len, z], i * 6);
    }
    rainGeom.attributes.position.needsUpdate = true;
    ferry.position.y = -0.74 + 0.04 * Math.sin(1.6 * t);
    bay.rotation.z = a;
    bay.position.z = view === 'return' ? 0.8 : -1;
    gfx.render(scene, camera);
  }

  function measure() {
    const ctx = gfx.getContext(),
      ray = new T.Raycaster(),
      rgba = new Uint8Array(4);
    let visible = 0,
      lit = 0,
      total = 0;
    const points = [];
    const world = (point) => point.applyMatrix4(lens.matrixWorld).project(camera);
    for (const y of [-0.38, -0.18, 0, 0.18, 0.38])
      for (const x of [-0.32, 0, 0.32]) {
        const point = world(new T.Vector3(x, y, 0.5));
        ray.setFromCamera(point, camera);
        const covered = ray.intersectObject(crate, true).length > 0;
        const u = (1 + point.x) / 2,
          v = (1 - point.y) / 2;
        const inside = u > 0 && u < 1 && v > 0 && v < 1;
        ctx.readPixels(
          Math.floor(u * 1600),
          899 - Math.floor(v * 900),
          1,
          1,
          ctx.RGBA,
          ctx.UNSIGNED_BYTE,
          rgba,
        );
        if (inside && !covered) visible++;
        if (inside && rgba[0] > 210 && rgba[1] > 174 && rgba[2] > 75) lit++;
        total++;
        points.push([u, v]);
      }
    const corners = [
      [-0.5, 0, -0.5],
      [0.5, 0, -0.5],
      [-0.5, 1, 0.5],
      [0.5, 1, 0.5],
    ].map(([x, y, z]) =>
      new T.Vector3(x * cw, y * ch, z * cd).applyMatrix4(crate.matrixWorld).project(camera),
    );
    const xs = corners.map((p) => (1 + p.x) / 2),
      ys = corners.map((p) => (1 - p.y) / 2);
    return {
      visible,
      lit,
      total,
      center: points[7],
      crateBounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    };
  }
  return { render, measure };
}
