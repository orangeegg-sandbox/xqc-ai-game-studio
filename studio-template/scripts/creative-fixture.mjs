// An original pixel-art harbour lantern, drawn directly into eight test
// frames. No image service, account, external folder or install is needed.
import { PNG } from 'pngjs';
import { cueSamples, defaultMix, encodeWav } from '../projects/hotaru-audio.mjs';

export function lanternSheet(scale = 1) {
  const size = 64,
    img = new PNG({ width: size * 8, height: size });
  const body = [
    '         333         ',
    '        34443        ',
    '        34443        ',
    '         333         ',
    '       3333333       ',
    '      312222213      ',
    '    3312222222133    ',
    '  33112222222221133  ',
    ' 3111111111111111113 ',
    '344444444444444444443',
    '333333333333333333333',
    ' 3311111111111111133 ',
    '  31556666666665513  ',
    '  31556666766665513  ',
    '  31556667776665513  ',
    '  31556677777665513  ',
    '  31556677777665513  ',
    '  31556667776665513  ',
    '  31556666766665513  ',
    '  31556666666665513  ',
    ' 3311111111111111133 ',
    '344444444444444444443',
    '333333333333333333333',
    '      333333333      ',
    '         443         ',
    '         343         ',
    '          4          ',
  ];
  const colors = ['', '783936', 'b75636', '202235', 'd1914c', 'ff9739', 'ffcb49', 'fff8c6'];
  for (let f = 0; f < 8; f++) {
    const angle = (f * Math.PI) / 4;
    function pixel(x, y, hex, a = 255) {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      const i = 4 * (x + size * f + y * img.width);
      const color = parseInt(hex, 16);
      img.data[i] = color >> 16;
      img.data[i + 1] = (color >> 8) & 255;
      img.data[i + 2] = color & 255;
      img.data[i + 3] = a;
    }
    const shift = Math.round(3 * Math.sin(angle));
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const d = Math.hypot(x - 32, y - 33 - shift);
        if (d < 29) pixel(x, y, 'ffc337', Math.round((1 - d / 29) ** 2 * (110 + 40 * Math.cos(angle))));
      }
    for (let i = 0; i < 9; i++) {
      const t = angle * 0.25 + i * 2.4,
        r = 15 + Math.sin(i) * 7 + 6;
      const x = Math.round(32 + Math.cos(t) * r),
        y = Math.round(32 + Math.sin(t) * r);
      pixel(x, y, 'f8ba58');
      if ((i + f) % 4 === 0) {
        pixel(x + 1, y, 'ffc65d');
        pixel(x - 1, y, 'ffc65d');
        pixel(x, y - 1, 'ffc65d');
        pixel(x, y + 1, 'ffc65d');
        pixel(x, y, 'fff7be');
      }
    }
    body.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (c !== ' ') pixel(x + 22, y + 18 + shift, c === '6' && f > 3 ? 'ffdf75' : colors[Number(c)]);
      }),
    );
    for (let y = 0; y < 4; y++) pixel(32 + Math.round((y * Math.cos(angle)) / 2), 45 + shift + y, 'bf5137');
  }
  if (scale === 1) return PNG.sync.write(img);
  const up = new PNG({ width: img.width * scale, height: img.height * scale });
  for (let y = 0; y < up.height; y++)
    for (let x = 0; x < up.width; x++) {
      const i = 4 * (Math.floor(x / scale) + Math.floor(y / scale) * img.width);
      up.data.writeUInt32LE(img.data.readUInt32LE(i), 4 * (x + y * up.width));
    }
  return PNG.sync.write(up);
}
export const wave = (key = 'light') => Buffer.from(encodeWav(cueSamples(key, defaultMix.events[key])));
