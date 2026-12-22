import { drawing } from '../../projects/board-data.mjs';
import type { Drawing, SketchMark } from './api';

export type Point = [number, number];
type DrawContext = CanvasRenderingContext2D;

function pathFor(mark: SketchMark) {
  const path = new Path2D(),
    a = mark.points[0],
    b = mark.points.at(-1)!;
  const x = a[0],
    y = a[1],
    u = b[0],
    v = b[1];
  path.moveTo(x, y);
  switch (mark.tool) {
    case 'pen':
      if (mark.points.length === 1) path.lineTo(x + 0.01, y + 0.01);
      for (let i = 1; i < mark.points.length; i++) {
        const p = mark.points[i - 1],
          q = mark.points[i];
        path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      }
      path.lineTo(u, v);
      break;
    case 'line':
      path.lineTo(u, v);
      break;
    case 'arrow': {
      path.lineTo(u, v);
      const angle = Math.atan2(v - y, u - x),
        len = Math.min(Math.hypot(u - x, v - y) * 0.42, 12 + mark.weight * 2);
      for (const dir of [-0.5, 0.5]) {
        path.moveTo(u, v);
        path.lineTo(u - Math.cos(angle + dir) * len, v - Math.sin(angle + dir) * len);
      }
      break;
    }
    case 'rect':
      path.rect(x, y, u - x, v - y);
      break;
    case 'ellipse': {
      const oval = new Path2D();
      oval.ellipse((x + u) / 2, (y + v) / 2, Math.abs(u - x) / 2, Math.abs(v - y) / 2, 0, 0, Math.PI * 2);
      return oval;
    }
  }
  return path;
}
function font(m: SketchMark) {
  return Math.min(96, Math.max(14, m.weight * 3 + 12));
}
function setText(ctx: DrawContext, m: SketchMark) {
  ctx.font = '600 ' + font(m) + 'px Inter Variable, Noto Sans TC Variable, sans-serif';
  ctx.textBaseline = 'top';
}
export function touched(ctx: DrawContext, mark: SketchMark, point: Point, tolerance: number) {
  const [x, y] = point;
  if (mark.tool === 'label') {
    setText(ctx, mark);
    const [l, t] = mark.points[0];
    return (
      x >= l - tolerance &&
      x <= l + ctx.measureText(mark.text ?? '').width + tolerance &&
      y >= t - tolerance &&
      y <= t + font(mark) + tolerance
    );
  }
  ctx.lineWidth = mark.weight + tolerance * 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return ctx.isPointInStroke(pathFor(mark), x, y);
}
export function paint(ctx: DrawContext, marks: SketchMark[], source?: HTMLImageElement, ghost?: SketchMark) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  if (source) ctx.drawImage(source, 0, 0, width, height);
  else {
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const mark of ghost ? [...marks, ghost] : marks) {
    ctx.fillStyle = mark.color;
    ctx.strokeStyle = mark.color;
    ctx.lineWidth = mark.weight;
    if (mark.tool === 'label') {
      setText(ctx, mark);
      ctx.fillText(mark.text ?? '', ...mark.points[0]);
    } else ctx.stroke(pathFor(mark));
  }
}
export function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG export failed.'))), 'image/png'),
  );
}

// A starter made from the same editable paths as a user sketch. Each line,
// arrow, building and label can be erased or replaced individually.
export function villageSketch(zh = false): Drawing {
  const marks: SketchMark[] = [];
  const blue = '#25778f',
    mint = '#60866a',
    ink = '#314b56',
    tan = '#d8b484',
    red = '#bf5e3c';
  const shape = (tool: SketchMark['tool'], points: Point[], color: string, weight: number, text?: string) =>
    marks.push({
      tool,
      points: points.map(([x, y]) => [Math.round(x), Math.round(y)]),
      color,
      weight,
      ...(text ? { text } : {}),
    });
  const label = (en: string, tc: string, x: number, y: number, color = ink, size = 4) =>
    shape('label', [[x, y]], color, size, zh ? tc : en);
  const pen = (points: Point[], c = ink, w = 4) => shape('pen', points, c, w);
  const box = (x: number, y: number, r: number, b: number, c = ink, w = 4) =>
    shape(
      'rect',
      [
        [x, y],
        [r, b],
      ],
      c,
      w,
    );
  const line = (x: number, y: number, r: number, b: number, c = ink, w = 4) =>
    shape(
      'line',
      [
        [x, y],
        [r, b],
      ],
      c,
      w,
    );
  const circle = (x: number, y: number, r: number, c = ink, w = 4) =>
    shape(
      'ellipse',
      [
        [x - r, y - r],
        [x + r, y + r],
      ],
      c,
      w,
    );
  const arrow = (x: number, y: number, r: number, b: number, c = red, w = 5) =>
    shape(
      'arrow',
      [
        [x, y],
        [r, b],
      ],
      c,
      w,
    );
  label('Willowbank', '柳岸村', 48, 40, ink, 10);
  label('ARRIVAL STUDY   /   01', '進村構圖   /   01', 52, 104, mint, 2);
  const river: Point[] = [
    [0, 320],
    [136, 358],
    [228, 509],
    [412, 568],
    [564, 712],
    [684, 750],
  ];
  for (const delta of [-24, 24])
    pen(
      river.map(([x, y]) => [Math.max(0, x + delta / 2), Math.min(750, y - delta)]),
      '#c2e6eb',
      61,
    );
  for (const delta of [-56, 56])
    pen(
      river.map(([x, y]) => [Math.max(0, x + delta / 2), Math.min(750, y - delta)]),
      blue,
      3,
    );
  for (let i = 0; i < 4; i++)
    pen(
      [
        [44 + i * 18, 326],
        [67 + i * 18, 344],
        [81 + i * 18, 339],
      ],
      blue,
      2,
    );
  pen(
    [
      [353, 549],
      [382, 566],
      [401, 560],
    ],
    blue,
    3,
  );
  label('River', '河道', 63, 449, blue);
  const road: Point[] = [
    [63, 688],
    [207, 548],
    [365, 420],
    [474, 350],
    [692, 350],
    [896, 252],
    [1095, 148],
  ];
  pen(road, '#f3dfbd', 56);
  pen(road, tan, 3);
  pen(
    [
      [605, 345],
      [557, 216],
      [541, 150],
    ],
    tan,
    6,
  );
  pen(
    [
      [715, 349],
      [833, 500],
      [972, 509],
    ],
    tan,
    6,
  );
  pen(
    [
      [704, 474],
      [600, 490],
      [487, 471],
      [417, 386],
    ],
    mint,
    4,
  );
  for (let i = 0; i < 10; i++) line(130 + i * 15, 553 - i * 13, 187 + i * 15, 615 - i * 13, '#966c4d', 3);
  line(124, 549, 273, 422, ink, 5);
  line(186, 620, 335, 493, ink, 5);
  label('Arrival', '入口', 48, 697, red);
  arrow(87, 665, 151, 607);
  label('Bridge', '木橋', 307, 586);
  arrow(337, 581, 278, 522, ink, 3);
  function house(x: number, y: number, w: number, h: number) {
    box(x, y, x + w, y + h, ink, 4);
    line(x, y, x + w / 2, y + h / 2, red, 3);
    line(x + w, y, x + w / 2, y + h / 2, red, 3);
    line(x + w / 2, y + h / 2, x + w / 2, y + h, red, 4);
    line(x + w / 2 - 9, y + h, x + w / 2 + 9, y + h, '#fdf7e8', 6);
  }
  house(396, 195, 95, 72);
  house(576, 154, 88, 63);
  house(696, 170, 86, 65);
  house(892, 376, 94, 74);
  house(1018, 393, 86, 64);
  house(876, 551, 87, 71);
  label('Homes', '民居', 432, 128);
  label('Market', '市集', 955, 313);
  circle(650, 351, 85, ink);
  circle(650, 351, 36, blue);
  circle(650, 351, 25, blue, 2);
  label('Village square', '村莊廣場', 554, 452);
  arrow(420, 382, 538, 349);
  arrow(751, 324, 846, 268);
  box(901, 64, 1039, 173, red, 5);
  box(927, 83, 1015, 143, ink);
  line(886, 55, 1053, 55, ink, 7);
  line(970, 170, 970, 189, red, 6);
  label('Shrine', '神社', 927, 19);
  arrow(912, 222, 953, 188);
  for (const [x, y, r] of [
    [331, 261, 27],
    [265, 225, 23],
    [318, 177, 28],
    [849, 90, 36],
    [768, 78, 25],
    [1087, 591, 37],
    [1044, 648, 26],
    [1004, 602, 22],
    [732, 590, 29],
    [786, 623, 31],
    [801, 570, 22],
  ]) {
    circle(x, y, r, mint, 4);
    pen(
      [
        [x - 5, y + 12],
        [x, y - 10],
        [x + 9, y + 4],
      ],
      mint,
      3,
    );
  }
  label('Can you spot the shrine from the bridge?', '從木橋能看見神社嗎？', 724, 708, red, 3);
  return drawing.parse({ width: 1200, height: 750, marks });
}
