import { lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash, randomUUID as uid } from 'node:crypto';
import { chromium } from 'playwright';
import { z } from 'zod';
import { digest, imageLimit, pngInfo, readFile, requireThat, StudioError } from './files.mjs';
import { emptyPlan } from './model.mjs';
import { checkAtlas, checkMeta, sourceLimit, verifySource } from './sprite-files.mjs';
import { serveBundle } from './preview-host.mjs';
import { starterMix } from './sounds.mjs';
import { encodeMix } from './audio-files.mjs';
import { layoutLimit, filled, hudDesign, hudScreen, hudWidths } from './hud.mjs';

export const hotaruRoot = fileURLToPath(new URL('../../../HotaruCrossing/', import.meta.url));
export const hotaruId = 'three-hotaru';
const scripts = [
  'index.html',
  'style.css',
  'main.mjs',
  'paint.mjs',
  'world.mjs',
  'actors.mjs',
  'water.mjs',
  'story.mjs',
  'vendor/three.module.min.js',
  'vendor/three.core.min.js',
];
const legacy = 'fcef7e5a37f3232092d58b773fc894af4d4f8bd39b9d6b786d9731167d3d3de6';
const reviewed = 'fdaec40573814d491d36c630b26fdc36b9b9509bc5352ba773bd7185e3d408b7';
const withHud = 'edc560f4f1446f39838dea00c046f549e5a524838c179c69a6c52c4a863048e5';
const creative = '0fcd25528a7078229cea32a657723f7d69ad1f40289d0defa53c7ba8dcdd69f7';
const levelSchema = z.strictObject({
  title: z.literal('螢火橋'),
  scene: z.literal('hotaru-crossing'),
  seed: z.number().int().nonnegative().max(999999),
  width: z.number().min(18).max(24),
  pitch: z.number().min(22).max(38),
  spawn: z.tuple([z.number().min(-8).max(-3.42), z.number().min(0.36).max(3.19)]),
  keeper: z.tuple([z.literal(-6.44), z.literal(-0.42)]),
  lantern: z.tuple([z.literal(5.86), z.literal(1.34)]),
  stream: z.tuple([z.literal(0.64), z.literal(1.56)]),
  bridge: z.tuple([z.literal(3.58), z.literal(1.12)]),
  lanternColor: z.string().regex(/^#[A-Fa-f0-9]{6}$/),
});

function folder(path) {
  const stat = lstatSync(path);
  requireThat(stat.isDirectory() && !stat.isSymbolicLink(), '請使用實際遊戲資料夾。');
}
export function externalScene(root = hotaruRoot, overrides = {}, applied, soundtrack) {
  try {
    folder(root);
    folder(join(root, 'vendor'));
    const hash = createHash('sha256');
    const files = new Map();
    for (const name of scripts) {
      const raw = readFile(join(root, name), 1024 * 1024);
      const body = raw.toString('utf8').replaceAll('\r\n', '\n');
      hash.update(name + '\0' + body + '\0');
      files.set(name, Buffer.from(body));
    }
    const core = hash.copy().digest('hex');
    if (core !== legacy && core !== reviewed) {
      // Every edition retains an exact allowlist and fingerprint. The creative
      // edition also shares one fixed synthesis module with the Sounds tab.
      try {
        const hud = readFile(join(root, 'hud.mjs'), 128000).toString('utf8').replaceAll('\r\n', '\n');
        hash.update('hud.mjs\0' + hud + '\0');
        files.set('hud.mjs', Buffer.from(hud));
        if (hash.copy().digest('hex') !== withHud) {
          const audio = readFile(join(root, 'hotaru-audio.mjs'), 64000)
            .toString('utf8')
            .replaceAll('\r\n', '\n');
          hash.update('hotaru-audio.mjs\0' + audio + '\0');
          files.set('hotaru-audio.mjs', Buffer.from(audio));
        }
      } catch {
        throw new StudioError(
          '螢火橋的程式版本與已核對的版本不符。保留原有圖片，請核對外部遊戲資料夾。',
          409,
        );
      }
    }
    const engineRevision = hash.digest('hex');
    requireThat(
      [legacy, reviewed, withHud, creative].includes(engineRevision),
      '螢火橋的程式版本與已核對的版本不符。保留原有圖片，請核對外部遊戲資料夾。',
      409,
    );
    const bytes = readFile(join(root, 'scene.json'), 8000);
    const level = levelSchema.parse(JSON.parse(bytes.toString('utf8')));
    files.set('scene.json', bytes);
    const actors = {};
    const parts = [Buffer.from(engineRevision), bytes];
    if (engineRevision !== legacy) {
      folder(join(root, 'sprites'));
      for (const slot of ['traveler', 'keeper']) {
        const png = 'sprites/' + slot + '.png',
          json = 'sprites/' + slot + '.json';
        const art = overrides[slot]?.png ?? readFile(join(root, png), 1024 * 1024);
        const meta = overrides[slot]?.meta ?? JSON.parse(readFile(join(root, json), 128000));
        checkAtlas(art, slot);
        checkMeta(meta, slot);
        const manifest = Buffer.from(JSON.stringify(meta));
        files.set(png, art);
        files.set(json, manifest);
        actors[slot] = digest(art);
        parts.push(Buffer.from(actors[slot]), Buffer.from(digest(manifest)));
      }
    } else
      requireThat(
        !Object.keys(overrides).length,
        '這一版螢火橋未支援角色圖集。請使用附有 sprites 的新版本。',
        409,
      );
    let defaults, layout;
    const hudIcons = engineRevision === creative;
    if (engineRevision === withHud || hudIcons) {
      defaults = hudDesign.parse(JSON.parse(readFile(join(root, 'ui.json'), layoutLimit)));
      layout = applied ? hudDesign.parse(applied) : defaults;
      requireThat(
        hudIcons || layout.labels.every((l) => !l.hidden && !l.icon),
        'This version of the game does not support sprite labels.',
        409,
      );
      requireThat(filled(layout), 'The game UI has empty text. Restore ui.json.', 422);
      const data = Buffer.from(JSON.stringify(layout));
      files.set('ui.json', data);
      parts.push(Buffer.from(digest(data)));
    } else requireThat(!applied, 'This edition of Hotaru Crossing does not support UI layouts.', 409);
    if (engineRevision === creative) {
      // A Studio run uses its project's saved mix, independent of any
      // standalone sounds.json a designer may have exported later.
      const mix = encodeMix(soundtrack?.mix ?? starterMix, soundtrack?.read);
      files.set('sounds.json', mix);
      parts.push(Buffer.from(digest(mix)));
    } else requireThat(!soundtrack?.mix, 'Use the audio edition of Hotaru Crossing.', 409);
    return {
      defaults,
      hudIcons,
      layout,
      actors,
      level,
      files,
      engineRevision,
      build: digest(Buffer.concat(parts)),
    };
  } catch (err) {
    if (err instanceof StudioError) throw err;
    throw new StudioError('無法讀取螢火橋。請確認 HotaruCrossing 在 Studio 旁邊，並核對 scene.json。', 409);
  }
}

// These are the two reviewed source/atlas/manifest triples supplied with
// Hotaru. A custom or mismatched document must go through normal asset import.
const originals = {
  traveler: 'd9f9eadc256f0129ac4c2db8c6ef4aafbb6c3e286d7967054db4cc0ff0fed469',
  keeper: '3dc3f71baa5d42f03d41d68bf7c0cd46bd1e3cbecd8e98f9002d4a08a1875243',
};
export function bundledClips(root) {
  const { files } = externalScene(root);
  folder(join(root, 'design'));
  folder(join(root, 'design', 'source'));
  return Object.entries(originals).map(([slot, expected]) => {
    const sheet = files.get('sprites/' + slot + '.png');
    const meta = files.get('sprites/' + slot + '.json');
    const source = readFile(join(root, 'design', 'source', slot + '.aseprite'), sourceLimit);
    requireThat(
      sheet && meta && digest(Buffer.concat([sheet, meta, source])) === expected,
      'The game sprites differ from the bundled artwork. Use Assets instead.',
      409,
    );
    verifySource(source, slot);
    return { slot, sheet, source, ...checkMeta(JSON.parse(meta), slot) };
  });
}

export function hotaruPlan(root = hotaruRoot) {
  externalScene(root);
  let image;
  try {
    folder(join(root, 'design'));
    image = readFile(join(root, 'design/concept.png'), imageLimit);
    pngInfo(image);
  } catch {
    throw new StudioError('找不到有效的 HotaruCrossing/design/concept.png。', 409);
  }
  const blob = digest(image),
    plan = emptyPlan('螢火橋 · Hotaru Crossing');
  Object.assign(plan, {
    pitch: '在秋夜把茶屋的一盞螢火帶過橋，點亮通往山神社的石燈。',
    audience: '喜歡短篇探索和日式角色扮演遊戲的玩家',
    platform: 'Desktop · Three.js',
    question: '不看指引，能否從暖色窗戶、橋面和石燈看出下一步要去哪裏？',
    core: '與燈婆婆交談，帶着螢火過橋，點亮石燈，在鳥居下許願。',
    scope: '一幕探索，沒有戰鬥。',
  });
  plan.sections = [
    {
      id: uid(),
      title: '螢火橋 · 入場構圖',
      text: '左側茶屋以暖光吸引注意。中間朱橋橫過藍綠溪流，右岸的石燈未亮，鳥居後面的石階通往神社。保持人物和行走路線清晰。',
    },
    {
      id: uid(),
      title: '從取火到許願',
      text: '對話後主角提起小燈。過橋點亮石燈，金色螢火增加。玩家可在鳥居下許願。',
    },
  ];
  plan.scenes = [
    ['茶屋接火', 'story', '找燈婆婆交談', '取火', '茶屋的暖意'],
    ['過橋點燈', 'explore', '帶螢火到對岸石燈前', '點燈', '看見石燈亮起'],
    ['鳥居許願', 'ending', '沿石階走到鳥居下許願', '', '螢火隨心願飛走'],
  ].map(([title, kind, action, grants, outcome], i) => ({
    id: uid(),
    kind,
    title,
    x: i * 302,
    y: 12,
    action,
    grants,
    outcome,
    intent: '',
    chapter: '山中小徑',
    image: i === 0 ? blob : null,
  }));
  plan.start = plan.scenes[0].id;
  plan.links = plan.scenes.slice(0, 2).map((s, i) => ({
    id: uid(),
    from: s.id,
    to: plan.scenes[i + 1].id,
    label: i === 0 ? '過橋' : '登上石階',
    both: false,
    requires: s.grants,
  }));
  const version = {
    id: uid(),
    side: 'A',
    blob,
    label: '螢火橋 · 生成概念圖',
    source: 'reference',
    created: Date.now(),
    captureId: null,
  };
  plan.reviews = [
    {
      id: uid(),
      name: '螢火橋 · 概念與實機',
      route: 'arrival',
      sections: plan.sections.map((s) => s.id),
      scenes: plan.scenes.map((s) => s.id),
      versions: [version],
      target: version.id,
      active: null,
      approved: null,
      notes: [],
    },
  ];
  const cards = [
    {
      id: uid(),
      title: '螢火橋',
      text: '入夜之前，替對岸的石燈送去螢火。先看遊戲實景，再標記最想調整的地方。',
      x: 0,
      y: 35,
      width: 294,
      kind: 'sticky_note',
      color: 'rose',
      image: null,
    },
    {
      id: uid(),
      title: '秋夜的山驛 · 概念圖',
      text: '茶屋、朱橋、鳥居。',
      x: 380,
      y: 0,
      width: 500,
      kind: 'image_ref',
      image: blob,
      color: 'mint',
    },
    {
      id: uid(),
      title: '畫面審閱',
      text: '在 Compare 對照角色情緒、橋的位置、背景層次和燈光。可在多個位置放下編號。',
      x: 0,
      y: 244,
      kind: 'idea_card',
      color: 'lilac',
      image: null,
    },
  ];
  plan.boards[0] = {
    ...plan.boards[0],
    title: '山驛 · Art direction',
    sections: [plan.sections[0].id],
    cards,
    edges: [
      { id: uid(), from: cards[0].id, to: cards[1].id },
      { id: uid(), from: cards[0].id, to: cards[2].id },
    ],
  };
  return { plan, images: new Map([[blob, image]]) };
}

const stateSchema = z.strictObject({
  scene: z.literal('hotaru-crossing'),
  seed: z.number().int(),
  time: z.number().min(0).max(86400),
  stage: z.number().int().min(0).max(3),
  dir: z.enum(['north', 'south', 'east', 'west']),
  x: z.number().min(-9).max(9.1),
  z: z.number().min(-4).max(3.4),
  dialogue: z.boolean(),
});
function receipt(source, view, raw, png, mode) {
  const s = stateSchema.parse(raw);
  const { width, height } = pngInfo(png);
  requireThat(
    width >= 320 &&
      width <= (mode === 'fixed' ? 1920 : 1600) &&
      width * 9 === height * 16 &&
      s.seed === source.level.seed,
    '遊戲畫面尺寸或版本不符。',
    409,
  );
  return {
    png,
    proof: {
      scene: s.scene,
      view,
      mode,
      build: source.build,
      engineRevision: source.engineRevision,
      engine: 'Three.js',
      actors: source.actors,
      time: s.time,
      seed: s.seed,
      stage: s.stage,
      player: { x: s.x, z: s.z, dir: s.dir },
      camera: { width: source.level.width, pitch: source.level.pitch, yaw: 0, height: 1.03 },
      size: [width, height],
      captured: Date.now(),
    },
  };
}

// The preview origin can leave one PNG in memory. It cannot call a Studio
// endpoint or select a project, a filesystem path, a note, or an AI tool.
export async function playHotaru(source, view) {
  let frame = null,
    receiving = false;
  const host = await serveBundle(source.files, async (req) => {
    requireThat(!receiving && !frame, 'Frame already received.', 409);
    receiving = true;
    try {
      const size = Number(req.headers['content-length']);
      requireThat(Number.isInteger(size) && size > 0 && size <= imageLimit, 'Image too large.', 413);
      const state = stateSchema.parse(JSON.parse(req.headers['x-hotaru-frame']));
      let total = 0;
      const chunks = [];
      for await (const chunk of req) {
        total += chunk.length;
        requireThat(total <= size, 'Image size mismatch.');
        chunks.push(chunk);
      }
      requireThat(total === size, 'Incomplete image.');
      frame = receipt(source, view, state, Buffer.concat(chunks), 'play');
    } finally {
      receiving = false;
    }
  });
  return { ...host, ticket: uid(), frame: () => frame };
}

export async function captureHotaru(
  source,
  view,
  signal,
  { screen, width = 1600, validateAll = false } = {},
) {
  if (screen) {
    hudScreen.parse(screen);
    requireThat(hudWidths.includes(width), 'Unsupported Game UI resolution.', 422);
    requireThat(source.layout, 'Use the UI edition of Hotaru Crossing.', 409);
  }
  requireThat(view === 'arrival' || view === 'return', '請選擇有效視角。');
  const host = await serveBundle(source.files);
  let browser;
  const cancel = () => {
    void browser?.close().catch(() => {});
  };
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 30000);
  try {
    signal?.throwIfAborted();
    browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 22000 });
    signal?.throwIfAborted();
    const page = await browser.newPage({
      viewport: { width, height: (width * 9) / 16 },
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e));
    await page.route('**/*', (r) => (r.request().url().startsWith(host.url) ? r.continue() : r.abort()));
    await page.goto(host.url + '?capture=' + view + (screen ? '&studio=1&screen=' + screen : ''));
    await page.waitForSelector('html[data-ready=true]', { timeout: 18000 });
    const state = await page.evaluate(() => window.hotaru.state());
    requireThat(
      (screen || state.stage === (view === 'arrival' ? 0 : 2)) && state.time === 1.25 && !errors.length,
      '外部遊戲未在指定進度就緒。',
      409,
    );
    if (screen) {
      const initial = await page.evaluate(() => window.hotaru.measure());
      requireThat(initial.screen === screen && initial.rects.length > 0, 'Incorrect game UI state.', 409);
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (const role of ['traveler', 'keeper']) {
          if (
            document.querySelector('.custom-label:not([hidden]) .' + role) ||
            (role === 'keeper' && document.querySelector('#message:not([hidden])[data-face=keeper]'))
          ) {
            const sprite = new Image();
            sprite.src = './sprites/' + role + '.png';
            await sprite.decode();
          }
        }
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
    }
    const png = await page.screenshot({ type: 'png', animations: 'disabled' });
    const result = receipt(source, view, state, png, 'fixed');
    if (screen) result.proof.hudScreen = screen;
    if (validateAll) {
      for (const width of hudWidths) {
        signal?.throwIfAborted();
        await page.setViewportSize({ width, height: (width * 9) / 16 });
        const issue = await page.evaluate(
          ({ screens, design }) => {
            for (const name of screens) {
              const m = window.hotaru.design(name, design);
              if (m.screen !== name || !m.rects.length) return { name, kind: 'missing' };
              if (m.issues.length) return { name, kind: m.issues[0].kind };
            }
          },
          { screens: hudScreen.options, design: source.layout },
        );
        if (issue) throw new StudioError(`HUD:${issue.name}:${width}:${issue.kind}`, 422);
      }
      requireThat(!errors.length, 'Game UI could not render. Nothing was applied.', 422);
    }
    signal?.throwIfAborted();
    return result;
  } catch (e) {
    if (e instanceof StudioError) throw e;
    throw new StudioError('螢火橋未能擷取。請核對 Chrome、WebGL 2 和外部場景。舊圖會保留。', 503);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    await browser?.close().catch(() => {});
    host.close();
  }
}
