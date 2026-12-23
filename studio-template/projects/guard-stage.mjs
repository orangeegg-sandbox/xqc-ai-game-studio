// Original low-poly diorama. X runs along the bridge, +Z faces the camera.
// Each part has a local pivot shared by the Three.js and Godot runners.
export function guardStage() {
  const nodes = [],
    parts = [];
  const round = (n) => Math.round(n * 10000) / 10000;
  const xyz = (v) => v.map(round);
  const joint = (name, parent, at) => {
    nodes.push({ name, parent, at: xyz(at) });
    return name;
  };
  const root = joint('stage', '', [0, 0, 0]);
  let seed = 104;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  function mesh(parent, shape, color, x, y, z, a, b, c, roll = 0, yaw = 0, pitch = 0) {
    parts.push({
      parent,
      shape,
      color,
      at: xyz([x, y, z]),
      size: xyz([a, b, c]),
      rotation: xyz([pitch, yaw, roll]),
    });
  }
  const block = (p, ...args) => mesh(p, 'box', ...args);
  const box = (...args) => block(root, ...args);
  const rounded = (p, ...args) => mesh(p, 'rock', ...args);
  const light = (p, ...args) => mesh(p, 'light', ...args);
  const ink = '#15192e',
    shade = '$shadow',
    oak = '#493649',
    red = '#aa4841',
    gold = '#d48642',
    brass = '#dfaf68',
    warm = '$light';
  // Mountain silhouettes, a moon and the glint of the lake behind the rail.
  box(shade, 0, 6, -20, 60, 34, 0.4);
  light(root, '#ffdfac', -4.15, 4.12, -12.75, 1.75, 1.75, 0.22);
  for (let i = 0; i < 4; i++)
    box('#89819a', -4.87 - 0.32 * i, 3.6 + i * 0.068, -12.53, 1.47 - i * 0.25, 0.044, 0.06);
  for (let i = 0; i < 64; i++)
    light(
      root,
      i % 2 ? '#bbadc3' : '#7787aa',
      (random() - 0.5) * 34,
      2 + random() * 7,
      -14,
      0.036,
      0.036,
      0.04,
    );
  for (let i = 0; i < 17; i++)
    box(
      '#465279',
      (random() - 0.5) * 32,
      2 + random() * 5,
      -13.7,
      0.7 + random() * 3,
      0.035 + random() * 0.07,
      0.04,
    );
  for (let line = 0; line < 3; line++)
    for (let i = -8; i <= 8; i++) {
      const h = 2 + random() * 3.1 + Math.abs(i) * 0.16 - line * 0.56;
      mesh(
        root,
        'peak',
        ['#495379', '#374368', '#242f50'][line],
        i * 2.25,
        -1 + h * 0.17,
        -12 + line * 2,
        5 + random() * 3,
        h * 1.52,
        2,
        (random() - 0.5) * 0.39,
        random() * 2,
      );
    }
  box('#1a344d', 0, -0.91, -3, 36, 0.2, 19);
  for (let i = 0; i < 87; i++)
    box(
      i % 5 ? '#346175' : '#827285',
      (random() - 0.5) * 19,
      -0.79,
      -2 - random() * 6,
      0.07 + random() * 0.77,
      0.022,
      0.06,
    );
  function pine(x, y, z, h) {
    box('#362a38', x, y + h * 0.28, z, 0.09, h * 0.68, 0.08);
    for (let i = 0; i < 3; i++)
      mesh(
        root,
        'peak',
        ['#103745', '#155059', '#286064'][i],
        x,
        y + h * (0.39 + i * 0.195),
        z,
        h * (0.5 - i * 0.07),
        h * 0.55,
        h * (0.5 - i * 0.07),
        0,
        0.36 * i,
      );
  }
  for (let side of [-1, 1]) {
    for (let i = 0; i < 12; i++)
      pine(side * (3.87 + i * 0.57 + random() * 0.3), -0.76, -4.8 - random() * 1.84, 1.6 + random() * 2.95);
  }
  const gateX = 1.72;
  for (const x of [gateX - 1.58, gateX + 1.58]) {
    box('#733b47', x, 1.35, -6, 0.29, 4.15, 0.24);
    box('#22263a', x, 0.1, -6, 0.39, 1.3, 0.38);
    box('#b9724f', x, 2.67, -6, 0.39, 0.07, 0.33);
  }
  box('#8c3a3b', gateX, 3.08, -6, 4.46, 0.17, 0.32);
  box('#bd5e40', gateX, 3.54, -6, 5.13, 0.19, 0.42);
  box('#1f263a', gateX, 3.72, -6, 5.43, 0.19, 0.53);
  box('#bf7450', gateX, 3.29, -5.8, 0.64, 0.59, 0.1);
  box(ink, gateX, 3.3, -5.72, 0.54, 0.49, 0.08);
  for (const side of [-1, 1]) box('#23263b', gateX + side * 2.82, 3.78, -6, 0.62, 0.19, 0.54, side * 0.23);
  for (let i = -6; i <= 6; i++) {
    const x = gateX + i * 0.23,
      y = 2.43 + 0.28 * (i / 6) ** 2;
    box('#b07b5d', x, y, -5.9, 0.25, 0.042, 0.04, i * 0.06);
    if (i % 2 === 0) box('#d7b999', x, y - 0.17, -5.89, 0.085, 0.3, 0.05, -0.13);
  }
  // Timber bridge with warm trim, pegged boards and beveled rail caps.
  box('#292239', 0, -0.24, 0, 16, 0.34, 4);
  for (let i = -16; i <= 16; i++) {
    box(['#775043', '#63404a', '#67444b', '#825449'][Math.abs(i) % 4], i * 0.45, -0.08, 0, 0.44, 0.16, 3.92);
    for (const side of [-1, 1]) box('#342936', i * 0.45, 0.004, side * 1.48, 0.045, 0.022, 0.052);
    if (i % 2) box('#9c6a58', i * 0.45 + 0.1, 0.002, -0.32, 0.012, 0.012, 0.68 + random());
  }
  for (let i = -6; i <= 6; i++) {
    const x = 1.38 * i;
    box('#672f3a', x, 0.48, -1.71, 0.17, 1.05, 0.19);
    box('#241e30', x, 1.06, -1.71, 0.24, 0.16, 0.27);
    box('#b07152', x, 1, -1.71, 0.22, 0.05, 0.23);
  }
  for (const [h, w, c] of [
    [0.37, 0.09, '#412535'],
    [0.77, 0.13, '#90373a'],
    [0.86, 0.038, '#d56846'],
  ])
    box(c, 0, h, -1.73, 16, w, 0.17);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = side * (3.37 + i * 1.6),
        z = -1.59;
      box(oak, x, 1.4, z, 0.115, 2.95, 0.115);
      box('#563447', x - side * 0.31, 2.83, z, 0.91, 0.11, 0.14);
      const lx = x - side * 0.51;
      box(ink, lx, 2.67, z, 0.04, 0.4, 0.037);
      rounded(root, '#d26c42', lx, 2.34, z, 0.36, 0.5, 0.36);
      for (const y of [2.56, 2.12]) box(ink, lx, y, z, 0.28, 0.065, 0.28);
      box('#a44b3c', lx, 1.97, z, 0.053, 0.27, 0.07);
    }
    const post = side * 3.31;
    for (let i = 0; i < 4; i++)
      box(i % 2 ? ink : shade, post + side * 0.86 * i, 0.21, 1.88, 0.29, 0.85, 0.27);
    box('#342035', post + side * 1.44, 0.57, 1.88, 3.2, 0.14, 0.3);
    box('#9a5343', post + side * 1.44, 0.68, 1.88, 3.2, 0.065, 0.26);
    for (let i = 0; i < 11; i++)
      rounded(
        root,
        i % 3 ? '#142739' : '#25364a',
        side * (3.8 + random() * 1.8),
        0.57 + random() * 0.46,
        2 + random() * 0.12,
        0.83,
        0.49,
        0.53,
      );
  }
  function fighter(name, d) {
    const enemy = d < 0,
      coat = enemy ? '#a53136' : '#12717a',
      edge = enemy ? '#ed7943' : '#43c5b8',
      dark = enemy ? '#461e34' : '#102b40';
    const actor = joint(name, root, [-d * 1.58, 0, 0]);
    // A contact shadow stays on the boards when the upper body moves.
    rounded(actor, '#211d2a', 0, 0.013, 0, 1.16, 0.018, 0.63);
    for (const side of [-1, 1]) {
      const leg = joint(name + (side === 1 ? 'frontLeg' : 'backLeg'), actor, [
        side * d * 0.165,
        0.58,
        side * 0.115,
      ]);
      block(leg, ink, side * d * 0.068, -0.24, 0, 0.235, 0.5, 0.27, side * d * 0.21);
      block(leg, dark, side * d * 0.11, -0.474, 0, 0.26, 0.13, 0.3);
      block(leg, '#e1a767', side * d * 0.105, -0.393, 0, 0.256, 0.052, 0.29);
      block(leg, '#13152b', side * d * 0.117 + d * 0.048, -0.53, 0.01, 0.38, 0.099, 0.34);
    }
    const body = joint(name + 'body', actor, [0, 0.55, 0]);
    block(body, dark, 0, 0.24, 0, 0.61, 0.52, 0.51);
    block(body, coat, 0, 0.46, 0, 0.59, 0.53, 0.5);
    for (let i = 0; i < 3; i++) {
      block(body, i === 2 ? edge : coat, -d * 0.025, 0.07 - i * 0.095, 0, 0.68 + i * 0.034, 0.093, 0.56);
      block(body, dark, 0, 0.071 - i * 0.095, 0.29, 0.041, 0.09, 0.027);
    }
    block(body, brass, 0.035, 0.221, 0, 0.66, 0.1, 0.542);
    block(body, ink, d * 0.123, 0.211, 0.29, 0.146, 0.113, 0.068);
    for (let i = -1; i <= 1; i++)
      block(body, enemy ? '#d45b3b' : '#308b91', 0, 0.45 + i * 0.093, 0.258, 0.49, 0.056, 0.046);
    const head = joint(name + 'head', body, [0, 0.934, 0]);
    block(head, enemy ? '#b36f57' : '#f7bb8a', 0, 0.018, 0, 0.585, 0.481, 0.55);
    block(head, ink, d * 0.076, 0.042, 0.283, 0.49, 0.117, 0.04);
    block(head, enemy ? '#bf6244' : '#eb9067', d * 0.29, -0.04, 0.183, 0.075, 0.075, 0.13);
    for (const v of [-1, 1])
      light(head, enemy ? '#ffbd60' : '#dcfaff', d * (0.091 + 0.14 * v), 0.042, 0.306, 0.07, 0.043, 0.018);
    block(head, ink, -d * 0.142, 0.136, -0.117, 0.55, 0.49, 0.622);
    for (let i = 0; i < 3; i++)
      block(head, ink, -d * (0.3 + i * 0.032), 0.04 + i * 0.081, 0.214, 0.14, 0.22, 0.156, -d * i * 0.18);
    block(head, ink, d * 0.044, 0.25, 0, 0.691, 0.24, 0.648);
    for (let i = 0; i < 3; i++)
      block(head, shade, d * (i * 0.174 - 0.212), 0.151 + i * 0.019, 0.334, 0.161, 0.15, 0.092, -d * 0.1);
    if (enemy) {
      block(head, '#662334', 0, 0.255, 0, 0.734, 0.156, 0.68);
      block(head, '#311e31', d * 0.099, 0.17, 0, 0.9, 0.078, 0.76);
      block(head, gold, 0, 0.222, 0.401, 0.23, 0.064, 0.048);
      for (const x of [-1, 1]) block(head, brass, x * 0.174, 0.35, 0.406, 0.076, 0.39, 0.064, -x * 0.75);
      block(head, '#512337', 0.02, -0.146, 0.3, 0.56, 0.195, 0.104);
    } else {
      block(head, ink, -0.37, 0.36, 0, 0.205, 0.16, 0.325, -0.46);
      block(head, '#8c313a', -0.42, 0.391, 0, 0.089, 0.179, 0.34, -0.4);
      block(head, ink, -0.53, 0.442, 0, 0.197, 0.211, 0.325, -0.56);
    }
    block(body, enemy ? brass : '#c1373e', 0, 0.678, 0, 0.66, 0.173, 0.616);
    const scarf = joint(name + 'scarf', body, [-d * 0.262, 0.706, -0.132]);
    block(scarf, enemy ? gold : '#d03638', -d * 0.309, -0.064, 0, 0.652, 0.123, 0.129, d * 0.185);
    block(scarf, enemy ? brass : '#e4413b', -d * 0.766, -0.075, 0, 0.33, 0.098, 0.115, -d * 0.19);
    block(body, dark, -d * 0.298, 0.42, -0.133, 0.24, 0.45, 0.237, -d * 0.57);
    const arm = joint(name + 'arm', body, [d * 0.13, 0.531, 0.384]);
    block(arm, coat, 0.142 * d, -0.092, 0, 0.405, 0.276, 0.27, -d * 0.464);
    block(arm, edge, 0.34 * d, -0.146, 0, 0.084, 0.244, 0.274, -d * 0.464);
    block(arm, dark, 0.424 * d, -0.14, 0, 0.226, 0.19, 0.206, 0.11 * d);
    block(arm, '#f5b485', d * 0.555, -0.106, 0, 0.136, 0.17, 0.171);
    const blade = joint(name + 'blade', arm, [d * 0.557, -0.068, 0.024]);
    block(blade, ink, 0.02, -0.13, 0, 0.085, 0.43, 0.12);
    block(blade, brass, 0, 0.072, 0, 0.28, 0.065, 0.16);
    block(blade, enemy ? '#bfaa9f' : '#bfe7e4', 0, 0.591, 0, 0.118, 0.972, 0.07);
    light(blade, enemy ? '#ffc896' : '#98fff6', d * 0.055, 0.6, 0.04, 0.026, 0.97, 0.038);
    block(blade, '#f7ede2', -0.019, 1.105, 0, 0.089, 0.12, 0.065, -0.27 * d);
    if (enemy) {
      const lantern = joint('lamp', arm, [d * 0.54, -0.11, -0.12]);
      block(lantern, ink, 0, -0.11, 0, 0.044, 0.21, 0.052);
      light(lantern, warm, 0, -0.322, 0, 0.35, 0.336, 0.267);
      for (const y of [-0.144, -0.496]) block(lantern, ink, 0, y, 0, 0.41, 0.068, 0.31);
      for (const x of [-1, 1]) block(lantern, '#ac5526', x * 0.122, -0.315, 0.147, 0.022, 0.34, 0.025);
      block(lantern, '#da4b34', 0, -0.6, 0, 0.036, 0.162, 0.046);
    }
  }
  fighter('hero', 1);
  fighter('guard', -1);
  return { nodes, parts };
}
