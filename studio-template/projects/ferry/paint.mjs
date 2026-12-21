import * as T from './three.module.min.js';

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function paint(w, h, art) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  art(surface.getContext('2d'), w, h);
  const map = new T.CanvasTexture(surface);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function skyline(seed) {
  const rnd = seeded(seed);
  return paint(1600, 900, (c, w, h) => {
    c.scale(1, 0.59);
    const sky = c.createLinearGradient(0, 0, 0, 490);
    sky.addColorStop(0, '#0c233c');
    sky.addColorStop(0.5, '#527791');
    sky.addColorStop(0.8, '#82acb1');
    sky.addColorStop(1, '#1b495c');
    rect(c, sky, 0, 0, w, h);
    const halo = c.createRadialGradient(899, 195, 18, 899, 195, 285);
    halo.addColorStop(0, '#a6d7db86');
    halo.addColorStop(1, '#84acce00');
    rect(c, halo, 0, 0, w, h);
    c.fillStyle = '#d9ebdda0';
    c.beginPath();
    c.ellipse(890, 166, 47, 80, 0, 0, Math.PI * 2);
    c.fill();
    for (let i = 0; i < 240; i++) {
      c.fillStyle = 'rgba(120,177,191,' + rnd() * 0.052 + ')';
      c.beginPath();
      c.ellipse(rnd() * w, rnd() * 380, 20 + rnd() * 280, 2 + rnd() * 27, -0.18, 0, Math.PI * 2);
      c.fill();
    }
    for (let layer = 0; layer < 3; layer++) {
      for (let x = -20; x < w;) {
        const bw = 25 + rnd() * (43 + layer * 14);
        const y = 265 + layer * 48 - (Math.abs(x - 820) / 850) * 190 - rnd() * (layer === 0 ? 142 : 88);
        const ink = ['#47697b', '#294961', '#18334e'][layer];
        c.globalAlpha = 0.84;
        rect(c, ink, x, y, bw, 450);
        rect(c, ink, x + 6, y - 10, bw * 0.45, 11);
        rect(c, ink, x + 9, y - 42, 1, 44);
        if (rnd() < 0.4) rect(c, '#f96e7f', x + 8, y - 42, 3, 3);
        rect(c, '#0a1b3228', x, y, bw * 0.3, 450);
        for (let ey = y + 9; ey < 389; ey += 9 + layer * 3) {
          for (let ex = x + 5; ex < x + bw - 5; ex += 8 + layer) {
            if (rnd() < 0.47) continue;
            c.globalAlpha = 0.12 + rnd() * 0.55;
            rect(c, rnd() < 0.18 ? '#ffcd91' : '#9cdeec', ex, ey, 3 + layer, 4);
          }
        }
        c.globalAlpha = 1;
        x += bw + 2 + rnd() * 9;
      }
    }
    const mist = c.createLinearGradient(0, 225, 0, 390);
    mist.addColorStop(0, '#83babf00');
    mist.addColorStop(1, '#84becd7e');
    rect(c, mist, 0, 225, w, 165);
    for (let i = 0; i < 80; i++) {
      const x = rnd() * w;
      rect(c, rnd() > 0.3 ? '#c2f6e9' : '#ffc998', x, 372 - rnd() * 24, 2 + rnd() * 7, 3);
    }
    for (let i = 0; i < 12500; i++) rect(c, '#f1ffff0c', rnd() * w, rnd() * 420, 1.4, 1.5);
  });
}

export function glow() {
  return paint(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.17, '#ffffffbf');
    g.addColorStop(0.4, '#ffffff54');
    g.addColorStop(1, '#ffffff00');
    rect(c, g, 0, 0, w, h);
  });
}

export function sign(text, ink, paper, w = 512, h = 128) {
  return paint(w, h, (c, w, h) => {
    rect(c, paper, 0, 0, w, h);
    c.strokeStyle = ink;
    c.shadowColor = ink;
    c.shadowBlur = 12;
    c.lineWidth = 4;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold ' + Math.min(h * 0.68, (w / text.length) * 0.9) + 'px "Microsoft JhengHei", sans-serif';
    c.fillText(text, w / 2, h / 2 + 3, w * 0.9);
  });
}

export function pier(seed) {
  const rnd = seeded(seed);
  return paint(1536, 768, (c, w, h) => {
    rect(c, '#213345', 0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      for (let x = y % 128 === 0 ? -96 : 0; x < w; x += 192) {
        rect(c, ['#415367', '#43576a', '#394e62', '#495b6b'][Math.floor(rnd() * 4)], x + 2, y + 2, 189, 61);
        rect(c, '#7ba1ae47', x + 2, y + 2, 188, 1);
        for (let i = 0; i < 80; i++) rect(c, '#0e253848', x + rnd() * 190, y + rnd() * 63, rnd() * 6, 1.5);
      }
    }
    for (const [x, colour] of [
      [0.15, '129,255,246'],
      [0.74, '255,191,104'],
      [0.9, '58,180,212'],
      [0.4, '122,201,240'],
    ]) {
      for (let i = 0; i < 680; i++) {
        const px = rnd() - 0.5,
          py = rnd();
        rect(
          c,
          'rgba(' + colour + ',' + rnd() * 0.45 * (1 - py) * (1 - 2 * Math.abs(px)) + ')',
          w * x + px * 260,
          py * h,
          8 + rnd() * 55,
          1 + rnd() * 5,
        );
      }
    }
    for (let i = 0; i < 95; i++) {
      const x = rnd() * w,
        y = rnd() * h;
      c.strokeStyle = '#b5e2eb38';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(x, y, rnd() * 9 + 3, rnd() * 6 + 2, 0, 0, 6);
      c.stroke();
    }
    for (let i = 0; i < 2; i++) {
      const x = 80 + i * 1360;
      for (let y = 0; y < h; y += 66) rect(c, '#e0b15d', x, y, 8, 45);
    }
    for (let x = 0; x < w; x += 36) rect(c, '#85acb9', x, h - 35, 22, 6);
    for (let i = 0; i < 2; i++) {
      c.fillStyle = '#d5decabd';
      c.save();
      c.translate(546 + i * 444, 535);
      c.beginPath();
      c.moveTo(-26, 0);
      c.lineTo(0, -64);
      c.lineTo(26, 0);
      c.lineTo(0, -20);
      c.closePath();
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 17500; i++)
      rect(c, rnd() > 0.5 ? '#0d233f29' : '#cfebed22', rnd() * w, rnd() * h, 1.5 + rnd() * 2, 1.5);
  });
}

export function timber() {
  const rnd = seeded(556);
  return paint(256, 256, (c, w, h) => {
    rect(c, '#54382c', 0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const x = 51 * i;
      rect(c, i % 2 ? '#ac7a54' : '#855b48', x, 0, 48, h);
      for (let j = 0; j < 72; j++)
        rect(c, rnd() > 0.49 ? '#34150e31' : '#ffd9902a', x + rnd() * 42, rnd() * h, rnd() * 3, rnd() * 49);
    }
    rect(c, '#dec39a', 25, 160, 80, 55);
    for (let j = 0; j < 15; j++) rect(c, '#46382b', 30 + j * 4, 170, 1 + rnd() * 2, 27);
    c.font = 'bold 40px sans-serif';
    c.fillStyle = '#ffe9bd';
    c.fillText('02', 157, 74);
    c.font = 'bold 22px sans-serif';
    c.fillText('↑ ↑', 35, 69);
  });
}

export function water(seed) {
  const rnd = seeded(seed + 42);
  return paint(1024, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#629bb4');
    g.addColorStop(0.48, '#285973');
    g.addColorStop(1, '#0a304a');
    rect(c, g, 0, 0, w, h);
    for (let i = 0; i < 8000; i++) {
      const x = rnd() * w,
        y = rnd() * h;
      const glow = Math.sin(x * 0.021) + Math.cos(x * 0.053);
      rect(
        c,
        glow < 0 ? '#9ee1e643' : glow > 1.45 ? '#fed7a14a' : '#041e3b3a',
        x,
        y,
        rnd() * 44,
        1 + rnd() * 5,
      );
    }
  });
}
