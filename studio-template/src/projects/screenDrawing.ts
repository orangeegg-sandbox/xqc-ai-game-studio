export { makeLayer } from '../../projects/screen-layout.mjs';
import type { ScreenLayout } from './api';

export const layerNames = {
  panel: 'Panel',
  text: 'Text',
  button: 'Button',
  meter: 'Meter',
  image: 'Image',
} as const;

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
  for (const l of frame.layers) {
    if (l.hidden) continue;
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
      ctx.font = (l.bold ? 'bold ' : '') + l.fontSize + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = l.align;
      ctx.textBaseline = 'middle';
      const pad = l.kind === 'button' ? Math.min(16, width / 8) : 0;
      const start = l.align === 'left' ? x + pad : l.align === 'right' ? x + width - pad : x + width / 2;
      const lines = l.text.split('\n');
      const lineHeight = l.fontSize * 1.2;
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
