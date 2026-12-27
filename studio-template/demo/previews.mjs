// The upstream checkout includes UI tour sheets, but omits its demo game
// media. Use fixed rectangular regions as offline thumbnails. Never substitute
// these illustrations for a project image, a GLB, or an engine capture.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const regions = new Map();
function add(game, sheet, bounds, names) {
  for (const name of names) regions.set('/assets/' + game + '/' + name, { sheet, bounds });
}

const lantern = 'last-lantern';
const hoops = 'space-hoops';
add(
  lantern,
  'ideas-canvas',
  [435, 349, 171, 114],
  ['concept/01-keyframe-emberfall.png', 'concept-keyframe.webp'],
);
add(lantern, 'ideas-canvas', [711, 329, 231, 148], ['concept/02-marigold-vale.png']);
add(lantern, 'ideas-canvas', [1065, 328, 84, 49], ['concept/04-frostspire-summit.png']);
add(lantern, 'ideas-canvas', [729, 682, 235, 123], ['map-blockout.webp']);
add(lantern, 'ideas-canvas', [980, 681, 234, 123], ['map-painted.webp', 'concept/03-mosswater-mire.png']);
add(lantern, 'kanban-office', [1080, 370, 186, 96], ['grade-marigold-before.webp']);
add(lantern, 'kanban-office', [1278, 370, 185, 96], ['grade-marigold-after.webp']);
add(lantern, 'systems-story', [654, 301, 161, 101], ['cutout-strawjack.webp', 'walk-cycle.webp']);
add(
  lantern,
  'ui-hud-previewer',
  [352, 353, 450, 282],
  ['layers-5-film.webp', 'layers-1-painting.webp', 'layers-3-firelight.webp'],
);
add(lantern, 'ui-hud-previewer', [699, 353, 103, 183], ['cutout-archer.webp', 'hero.webp']);
add(lantern, 'ui-hud-previewer', [438, 655, 498, 40], ['cast-lineup.webp', 'concept/05-cast-lineup.png']);
add(lantern, 'ui-hud-previewer', [400, 354, 143, 88], ['concept/06-tower-sheet.png', 'unique-towers.webp']);
add(lantern, 'ui-hud-previewer', [373, 491, 137, 146], ['tower-levels.webp']);
add(hoops, 'anim-mocap', [414, 210, 335, 360], ['mech-views.webp']);
add(hoops, '3d-gallery', [529, 149, 74, 106], ['guard-views.webp']);
add(hoops, '3d-gallery', [926, 155, 116, 91], ['ballskin_c.webp']);
add(hoops, '3d-gallery', [696, 175, 84, 79], ['court.jpg']);
add(hoops, '3d-gallery', [798, 175, 82, 60], ['fixes.jpg']);

export function demoPreviewHandler(publicDir) {
  const sources = new Map();
  return (req, res, next) => {
    const path = req.url?.split('?')[0];
    const entry = regions.get(path);
    if (!entry || req.method !== 'GET' || existsSync(join(publicDir, path))) return next();
    const {
      sheet,
      bounds: [x, y, w, h],
    } = entry;
    if (!sources.has(sheet)) {
      const file = new URL('../../docs/studio-' + sheet + '.png', import.meta.url);
      if (!existsSync(file)) return next();
      sources.set(sheet, readFileSync(file).toString('base64'));
    }
    res.writeHead(200, {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'private, max-age=300',
      'Content-Security-Policy': "default-src 'none'; img-src data:; frame-ancestors 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><title>Demo reference</title><image width="1520" height="964" href="data:image/png;base64,${sources.get(sheet)}"/></svg>`,
    );
  };
}
export function demoPreviews() {
  function install(server) {
    server.middlewares.use(demoPreviewHandler(server.config.publicDir));
  }
  return { name: 'bundled-demo-previews', configureServer: install, configurePreviewServer: install };
}
