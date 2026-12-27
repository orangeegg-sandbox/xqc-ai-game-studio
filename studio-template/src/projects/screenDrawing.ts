export { makeLayer } from '../../projects/screen-layout.mjs';
import { inside, paintedLayers, safeBounds } from '../../projects/screen-layout.mjs';
import type { ScreenLayer, ScreenLayout } from './api';

export const layerNames = {
  panel: 'Panel',
  text: 'Text',
  button: 'Button',
  meter: 'Meter',
  image: 'Image',
} as const;

type Caption = Extract<ScreenLayer, { kind: 'text' | 'button' }>;
type Metrics = { size: number; overflow: boolean; pad: number; lines: string[] };
const measurements = new WeakMap<Caption, Metrics>();
let measure: CanvasRenderingContext2D;
function font(l: Caption, size: number) {
  return (l.bold ? 'bold ' : '') + size + 'px "Segoe UI", system-ui, sans-serif';
}

// Only authored lines are broken. Measure the actual glyphs including CJK
// fallback, then find the largest readable size without changing the source.
export function labelMetrics(l: Caption) {
  const cached = measurements.get(l);
  if (cached) return cached;
  measure ??= document.createElement('canvas').getContext('2d')!;
  const lines = l.text.split(/\r?\n/);
  const pad = l.kind === 'button' ? Math.min(16, l.width / 8) : 0;
  const fits = (size: number) => {
    if (size * 1.2 * lines.length > l.height) return false;
    measure.font = font(l, size);
    return lines.every((line) => measure.measureText(line).width <= l.width - 2 * pad);
  };
  let size = l.fontSize;
  if (l.autoFit && !fits(size)) {
    let low = 8,
      high = size - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (fits(middle)) low = middle + 1;
      else high = middle - 1;
    }
    size = Math.max(8, high);
  }
  const result = { size, pad, lines, overflow: !fits(size) };
  measurements.set(l, result);
  return result;
}

export type Check = {
  id: string;
  name: string;
  issue:
    | 'Text is clipped'
    | 'Outside the safe area'
    | 'Constrained to fit'
    | 'Button is covered'
    | 'Button is invisible'
    | 'Small button target';
};

// Test the same hit rectangles as Preview. Sweep the horizontal strips to
// detect several buttons hiding one together without rasterising a canvas.
function covered(l: ScreenLayer, above: ScreenLayer[]) {
  const right = l.x + l.width,
    bottom = l.y + l.height;
  const blocks = above
    .filter(
      (v) =>
        v.kind === 'button' &&
        v.target &&
        v.x < right &&
        v.x + v.width > l.x &&
        v.y < bottom &&
        v.y + v.height > l.y,
    )
    .sort((a, b) => a.y - b.y);
  if (!blocks.length) return false;
  const starts = [l.x, ...blocks.map((b) => b.x + b.width).filter((x) => x < right)];
  return starts.every((x) => {
    let y = l.y;
    for (const b of blocks) if (b.x <= x && b.x + b.width > x && b.y <= y) y = Math.max(y, b.y + b.height);
    return y >= bottom;
  });
}
export function screenChecks(frame: ScreenLayout, constrained: Set<string>) {
  const rows: Check[] = [];
  const safe = safeBounds(frame);
  const layers = paintedLayers(frame) as ScreenLayer[];
  for (const [i, l] of layers.entries()) {
    const issue = (issue: Check['issue']) =>
      rows.push({ id: l.id, name: l.name || layerNames[l.kind], issue });
    if (constrained.has(l.id)) issue('Constrained to fit');
    if (['button', 'text', 'meter'].includes(l.kind) && !inside(l, safe)) issue('Outside the safe area');
    if ('text' in l && labelMetrics(l).overflow) issue('Text is clipped');
    if (l.kind === 'button' && l.target) {
      if (!l.opacity) issue('Button is invisible');
      if (covered(l, layers.slice(i + 1))) issue('Button is covered');
      if (Math.min(l.width, l.height) < 32) issue('Small button target');
    }
  }
  return rows;
}

// The work surface, interactive preview, PNG and review all use these exact
// pixels. Selection outlines and resize handles are separate DOM controls.
export function drawScreen(
  canvas: HTMLCanvasElement,
  frame: ScreenLayout,
  images: Map<string, HTMLImageElement>,
) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = frame.background;
  ctx.fillRect(0, 0, frame.width, frame.height);
  for (const l of paintedLayers(frame) as ScreenLayer[]) {
    const { x, y, width, height } = l;
    ctx.save();
    ctx.globalAlpha = l.opacity / 100;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 'radius' in l ? l.radius : 0);
    ctx.clip();
    if ('fill' in l) {
      ctx.fillStyle = l.fill;
      ctx.fillRect(x, y, width, height);
    }
    if (l.kind === 'meter') {
      ctx.fillStyle = l.color;
      ctx.fillRect(x, y, (width * l.value) / 100, height);
    }
    if (l.kind === 'image') {
      const img = images.get(l.blob);
      if (img) {
        const ratio = (l.fit === 'contain' ? Math.min : Math.max)(
          width / img.naturalWidth,
          height / img.naturalHeight,
        );
        const w = img.naturalWidth * ratio,
          h = img.naturalHeight * ratio;
        ctx.drawImage(img, x + (width - w) / 2, y + (height - h) / 2, w, h);
      }
    }
    if ('text' in l) {
      ctx.fillStyle = l.color;
      const { size, pad, lines } = labelMetrics(l);
      ctx.font = font(l, size);
      ctx.textAlign = l.align;
      ctx.textBaseline = 'middle';
      const start = l.align === 'left' ? x + pad : l.align === 'right' ? x + width - pad : x + width / 2;
      const lineHeight = size * 1.2;
      for (const [i, line] of lines.entries())
        ctx.fillText(line, start, y + height / 2 + (i - (lines.length - 1) / 2) * lineHeight);
    }
    ctx.restore();
  }
}

export function screenPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG export failed.'))), 'image/png'),
  );
}
