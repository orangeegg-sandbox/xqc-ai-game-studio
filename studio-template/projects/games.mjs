import { loadSample, verifyMix } from './audio-files.mjs';
import { starterMix } from './sounds.mjs';
import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID as uid } from 'node:crypto';
import {
  bundledClips,
  hotaruId,
  hotaruRoot,
  hotaruPlan,
  externalScene,
  captureHotaru,
  playHotaru,
} from './hotaru.mjs';
import { hudRenderRequest, filled } from './hud.mjs';
import { artGuide, artPrompt } from './art-direction.mjs';
import { hudReview, referenceOf, screenInfo } from './hud-screens.mjs';
import { serveBundle } from './preview-host.mjs';
import { findVersion, sheetMeta } from './sprite-sheet.mjs';
import { emptyPlan, id } from './model.mjs';
import { digest, directory, locked, readFile, requireThat, StudioError, writeAtomic } from './files.mjs';
import { imageProvider } from './asset-service.mjs';
import { engineNames } from './design.mjs';
import { engineRevision, original, parseLevel, renderGame, serveGame } from './ferry-render.mjs';

export const plugin = {
  id: 'three-ferry',
  name: 'Three.js · Ferry Gate',
  version: '1.0',
  engineRevision,
  capabilities: ['play', 'capture', 'verify', 'crate-x'],
};
export const sceneFile = 'dock.scene.json';
const sizeLimit = 16000;

function exampleData() {
  const plan = emptyPlan('渡輪閘口');
  const image = readFileSync(new URL('../public/harbour-target.png', import.meta.url));
  const blob = digest(image);
  const section = {
    id: uid(),
    title: '入場地標 · 引路燈',
    text: '玩家初次抵達時，要看得清楚整盞暖黃色的引路燈。保留運鏡、角色起點、閘口和兩條通道的碰撞。木箱只作裝飾。\n\n驗收時重拍同一視角，沿東西兩條路各走一次。',
  };
  const scene = (title, kind, x, y, action) => ({
    id: uid(),
    title,
    kind,
    x,
    y,
    action,
    intent: '',
    outcome: '',
    grants: '',
    image: null,
  });
  const a = scene('雨岸 · 入場', 'choice', 0, 143, '尋找最後一班渡輪的入口。');
  const east = scene('東側貨台', 'explore', 355, 0, '沿貨箱旁的通道走近閘口。');
  const west = scene('西側票亭', 'explore', 355, 281, '經過票亭，在欄杆後面轉右。');
  const end = scene('登船', 'ending', 710, 143, '在渡輪離岸前穿過閘門。');
  const link = (from, to, label) => ({
    id: uid(),
    from: from.id,
    to: to.id,
    label,
    both: false,
    requires: '',
  });
  const target = {
    id: uid(),
    side: 'A',
    blob,
    label: '引路燈 · 目標效果',
    source: 'reference',
    created: Date.now(),
    captureId: null,
  };
  const review = {
    id: uid(),
    name: '渡輪閘口 · 入場',
    route: 'arrival',
    scenes: [a.id],
    sections: [section.id],
    versions: [target],
    target: target.id,
    active: null,
    approved: null,
    notes: [],
  };
  const card = {
    id: uid(),
    title: '抵達碼頭',
    text: '暖色燈光標示出口，其他招牌保持冷色。',
    x: 0,
    y: 0,
    image: blob,
    color: 'mint',
  };
  const detail = {
    id: uid(),
    title: '可讀性測試',
    text: '先問玩家從哪裏登船。觀察他選擇東面或西面通道的原因。',
    x: 340,
    y: 42,
    image: null,
    color: 'apricot',
  };
  plan.boards[0] = {
    ...plan.boards[0],
    title: '美術方向',
    cards: [card, detail],
    edges: [{ id: uid(), from: card.id, to: detail.id }],
  };
  return {
    plan: {
      ...plan,
      pitch: '在雨夜找到渡輪的入口，選擇一條通道趕上最後一班船。',
      audience: '第一次到訪碼頭的玩家',
      core: '辨認地標、選路、抵達閘口',
      platform: '桌面瀏覽器 · Three.js',
      question: '當木箱移開後，玩家能否從起點辨認出登船指示？',
      sections: [section],
      scenes: [a, east, west, end],
      start: a.id,
      links: [link(a, east, '向東'), link(a, west, '向西'), link(east, end, '直行'), link(west, end, '右轉')],
      reviews: [review],
    },
    images: new Map([[blob, image]]),
  };
}

export function createGames(store, { render = renderGame, externalRoot = hotaruRoot } = {}) {
  const previews = new Map();
  const runs = new Set();
  const gameDir = (project) => directory(join(store.folder(project), 'game'));
  const evidenceDir = (project) => directory(join(store.controls(project), 'evidence'));
  const scenePath = (project) => join(gameDir(project), sceneFile);
  const setting = (project) => join(store.controls(project), 'connection.json');
  function binding(project) {
    const file = setting(project);
    return existsSync(file) ? JSON.parse(readFile(file, 1024).toString()) : {};
  }
  const connected = (project) => binding(project).plugin === plugin.id;
  const hotaru = (project) => binding(project).plugin === hotaruId;
  function rpg() {
    const existing = store.list().find((entry) => {
      try {
        return !entry.issue && hotaru(entry.id);
      } catch {
        return false;
      }
    });
    if (existing) {
      externalScene(externalRoot);
      return store.get(existing.id);
    }
    const { plan, images } = hotaruPlan(externalRoot);
    const item = store.make(plan, images);
    writeAtomic(setting(item.id), JSON.stringify({ plugin: hotaruId }));
    return item;
  }
  function base(project) {
    requireThat(connected(project), 'Connect the Three.js fixture before running it.', 409);
    const bytes = readFile(scenePath(project), sizeLimit);
    return { bytes, build: digest(bytes), level: parseLevel(bytes) };
  }
  function external(project, plan = store.get(project).plan) {
    const overrides = {};
    for (const [slot, key] of Object.entries(plan.sprites?.equipped ?? {})) {
      if (!key) continue;
      const asset = findVersion(plan, key);
      requireThat(asset?.character.slot === slot, '角色版本與位置不符。', 409);
      const v = asset.version;
      overrides[slot] = { png: store.image(project, v.atlas), meta: sheetMeta(slot, v.times, v.layers) };
    }
    return externalScene(externalRoot, overrides, plan.hud?.applied, {
      mix: plan.sounds?.applied,
      read: (key) => loadSample(store.folder(project), key),
    });
  }
  function status(project, plan) {
    try {
      const setting = binding(project);
      if (setting.plugin === hotaruId) {
        try {
          const { build, actors, defaults, hudIcons } = external(project, plan);
          return {
            plugin: { id: hotaruId, name: 'Three.js · 螢火橋' },
            connected: true,
            build,
            hud: defaults,
            hudIcons,
            sound: hudIcons,
            actors,
            external: true,
          };
        } catch (e) {
          return { connected: true, external: true, error: e.message };
        }
      }
      if (setting.disabled === hotaruId) return { connected: false, external: true };
      if (!connected(project))
        return existsSync(join(store.folder(project), 'game', sceneFile))
          ? { connected: false, savedScene: true }
          : { connected: false };
      const { build, level } = base(project);
      return { connected: true, plugin, build, x: level.prop.crate_02.x };
    } catch {
      return {
        connected: true,
        error: 'Scene file changed or missing. Restore the approved fixture before running it.',
      };
    }
  }
  function close(project) {
    const existing = previews.get(project);
    if (existing) {
      clearTimeout(existing.timer);
      existing.game.close();
      previews.delete(project);
    }
  }
  function connect(project, enabled, imported) {
    requireThat(typeof enabled === 'boolean', 'Choose a connection status.');
    locked(store.folder(project), () => {
      const config = binding(project);
      if (config.plugin === hotaruId || config.disabled === hotaruId) {
        requireThat(imported === undefined, '不能將渡輪設定寫入外部遊戲。', 409);
        if (enabled) externalScene(externalRoot);
        writeAtomic(
          setting(project),
          JSON.stringify(enabled ? { plugin: hotaruId } : { disabled: hotaruId }),
        );
        return;
      }
      const path = scenePath(project);
      if (imported !== undefined) {
        requireThat(
          enabled && !existsSync(path),
          'An existing scene cannot be replaced by a new connection. Use a new project.',
          409,
        );
        const contents = Buffer.from(JSON.stringify(imported, null, 2) + '\n');
        requireThat(contents.length <= sizeLimit, 'This scene is too large.');
        parseLevel(contents);
        writeAtomic(path, contents);
      }
      if (enabled) {
        requireThat(existsSync(path), 'Select a compatible scene file to connect this project.', 409);
        parseLevel(readFile(path, sizeLimit));
      }
      writeAtomic(setting(project), JSON.stringify({ plugin: enabled ? plugin.id : null }));
    });
    closeProject(project);
    return status(project);
  }
  function closeProject(project) {
    close(project);
    for (const [ticket, preview] of editors) if (preview.project === project) closeHud(project, ticket);
  }
  function example() {
    const { plan, images } = exampleData();
    const item = store.make(plan, images);
    // Only explicit example creation may seed the bundled scene.
    writeAtomic(scenePath(item.id), original);
    connect(item.id, true);
    return item;
  }
  async function play(project, { route, reviewId }) {
    requireThat(['arrival', 'return'].includes(route), 'Invalid camera.');
    const isRpg = hotaru(project);
    const { plan } = store.get(project);
    const requested = reviewId ? plan.reviews.find((r) => r.id === reviewId) : undefined;
    const review =
      reviewId && !requested?.hudScreen
        ? requested
        : plan.reviews.find((r) => !r.hudScreen && r.route === route);
    // C always returns a world-only capture to the art review.
    if (isRpg) requireThat(review && review.route === route, '找不到對應的螢火橋審閱。', 409);
    const snapshot = () => (isRpg ? external(project) : base(project));
    const source = snapshot();
    const game = isRpg ? await playHotaru(source, route) : await serveGame(source.bytes);
    try {
      requireThat(
        snapshot().build === source.build && (isRpg ? hotaru(project) : connected(project)),
        'Scene changed before preview.',
        409,
      );
      close(project);
      const timer = setTimeout(() => close(project), 30 * 60 * 1000);
      timer.unref();
      previews.set(project, { game, timer, reviewId: review?.id, build: source.build });
      return {
        url: game.url + (isRpg ? '?studio=1&popup=1' : '?view=' + route),
        build: source.build,
        ticket: game.ticket,
        reviewId: review?.id,
      };
    } catch (e) {
      game.close();
      throw e;
    }
  }

  function collect(project, { ticket, revision }) {
    const session = previews.get(project);
    requireThat(
      session?.game.ticket && ticket === session.game.ticket && hotaru(project),
      '試玩連線已結束或已被取代。',
      410,
    );
    const rendered = session.game.frame();
    if (!rendered) return null;
    const item = store.get(project);
    requireThat(item.revision === revision, '企劃已更新，請重開核對。', 409);
    requireThat(
      external(project, item.plan).build === session.build,
      '場景檔案已改動，請重新試玩。未取代原圖。',
      409,
    );
    addCapture(item, session.reviewId, rendered);
    const saved = store.save(project, revision, item.plan);
    close(project);
    return describe(saved);
  }

  function proof(project, version) {
    if (!version?.captureId || version.source !== 'capture') return;
    const record = JSON.parse(
      readFile(join(evidenceDir(project), id.parse(version.captureId) + '.json'), 64000),
    );
    requireThat(
      record.version === version.id && record.blob === version.blob && record.id === version.captureId,
      'Capture metadata mismatch.',
      422,
    );
    return record;
  }
  function describe(item) {
    const proofs = {};
    for (const r of item.plan.reviews)
      for (const v of r.versions) {
        if (!v.captureId) continue;
        try {
          const actual = proof(item.id, v);
          if (actual.reviewId === r.id && actual.view === r.route) proofs[v.id] = actual;
        } catch {}
      }
    return { ...item, connection: status(item.id, item.plan), proofs };
  }
  function addCapture(item, reviewId, rendered, changedMark, side = 'B') {
    const r = item.plan.reviews.find((a) => a.id === reviewId);
    requireThat(
      r && r.route === rendered.proof.view && r.hudScreen === rendered.proof.hudScreen,
      'Review camera changed.',
      409,
    );
    requireThat(r.versions.length < 300, 'Create a new review before taking another capture.', 409);
    const { blob } = store.putImage(item.id, rendered.png);
    const created = Date.now();
    const n = r.versions.filter((v) => v.side === side).length + 1;
    const v = {
      id: uid(),
      blob,
      side,
      source: 'capture',
      created,
      captureId: uid(),
      label:
        rendered.proof.mode === 'native'
          ? [engineNames[rendered.proof.platform], rendered.proof.size.join('×'), String(n).padStart(2, '0')].join(' · ')
          : (rendered.proof.mode === 'play' ? '試玩 ' : '實機 ') +
            String(n).padStart(2, '0') +
            ' · ' +
            rendered.proof.build.slice(0, 7),
    };
    const details = { ...rendered.proof, blob, id: v.captureId, version: v.id, reviewId };
    writeAtomic(join(evidenceDir(item.id), v.captureId + '.json'), JSON.stringify(details));
    if (side === 'A') r.target = v.id;
    else r.active = v.id;
    r.versions.push(v);
    if (changedMark)
      for (const note of r.notes)
        if (note.id === changedMark && note.status === 'open') note.status = 'verify';
    return details;
  }
  async function capture(project, { revision, reviewId }, signal, costume) {
    const item = store.get(project);
    requireThat(revision === item.revision, 'The project changed. Reopen the latest version.', 409);
    const review = item.plan.reviews.find((r) => r.id === reviewId);
    requireThat(review, 'Select a review first.');
    requireThat(!runs.has(project) && runs.size < 2, 'A capture is in progress.', 409);
    runs.add(project);
    try {
      const isRpg = hotaru(project);
      if (costume) {
        const { version, slot } = costume;
        requireThat(isRpg && item.plan.sprites, '請先建立角色及連接螢火橋。', 409);
        requireThat(
          version === null || findVersion(item.plan, version)?.character.slot === slot,
          '角色類別不符。',
          422,
        );
        // This plan is a detached snapshot. Publish the selection and the
        // screenshot in one revision only after the render has succeeded.
        item.plan.sprites.equipped[slot] = version;
      }
      const snapshot = () => (isRpg ? external(project, item.plan) : base(project));
      const source = snapshot();
      const { build } = source;
      const result = isRpg
        ? await captureHotaru(source, review.route, signal, {
            screen: review.hudScreen,
            width: review.hudWidth,
          })
        : await render(source.bytes, review.route, { signal });
      signal?.throwIfAborted();
      requireThat(
        (isRpg ? hotaru(project) : connected(project)) &&
          store.get(project).revision === revision &&
          snapshot().build === build &&
          build === result.proof.build,
        'Scene changed while capturing. No new image was published.',
        409,
      );
      if (costume?.preview) return result.png;
      addCapture(item, reviewId, result);
      return describe(store.save(project, item.revision, item.plan));
    } finally {
      runs.delete(project);
    }
  }
  // UI previews are independent of Play. They cannot accept a frame, and
  // the editor can only embed a verified game on a different loopback port.
  const editors = new Map();
  function closeHud(project, ticket) {
    const live = editors.get(ticket);
    if (live?.project !== project) return;
    clearTimeout(live.timer);
    live.host.close();
    editors.delete(ticket);
  }
  async function openHud(project, port, options = {}) {
    requireThat(hotaru(project), 'Connect Hotaru Crossing first.', 409);
    const { version, audition } = z
      .strictObject({ version: id.optional(), audition: id.optional() })
      .parse(options);
    requireThat(!version || !audition, 'Choose a single preview.', 422);
    const item = store.get(project);
    const current = external(project, item.plan);
    // Preview an immutable sprite version without changing the equipped slot.
    let source = current;
    if (version) {
      const actor = findVersion(item.plan, version)?.character;
      requireThat(current.hudIcons && actor, 'This game does not support the selected animation.', 409);
      item.plan.sprites.equipped[actor.slot] = version;
      source = external(project, item.plan);
    }
    if (audition) {
      requireThat(
        current.hudIcons && item.revision === audition,
        'The game changed. Reopen the latest version.',
        409,
      );
      const mix = item.plan.sounds?.draft ?? starterMix;
      source = external(project, { ...item.plan, sounds: { applied: mix } });
    }
    requireThat(source.layout, 'Use the UI edition of Hotaru Crossing.', 409);
    requireThat(editors.size < 12, 'Close other Game UI editors first.', 409);
    const host = await serveBundle(source.files, undefined, port);
    try {
      requireThat(
        hotaru(project) && external(project).build === current.build,
        'The game changed. Reopen the project before editing its interface.',
        409,
      );
    } catch (error) {
      host.close();
      throw error;
    }
    const ticket = uid();
    const timer = setTimeout(() => closeHud(project, ticket), 30 * 60 * 1000);
    timer.unref();
    editors.set(ticket, { project, host, timer });
    return { url: host.url, ticket, build: current.build };
  }

  // Generation takes the selected game screen as a visual input. A request ID
  // is consumed before any model dispatch, including a failed turn.
  async function designArt(project, body, assets, signal) {
    const req = hudRenderRequest
      .omit({ against: true })
      .extend({
        requestId: id,
        provider: imageProvider.default('codex'),
        ticket: id.optional(),
        consent: z.literal(true),
        prompt: z.string().trim().min(1).max(1800),
        direction: z.uuid().optional(),
      })
      .parse(body);
    const { revision, screen, build, width, prompt, direction } = req;
    const item = store.get(project);
    requireThat(
      hotaru(project) && item.revision === revision,
      'The project changed. Reopen the latest version.',
      409,
    );
    const current = external(project, item.plan);
    requireThat(
      current.layout && current.build === build,
      'The game changed. Reopen the project before editing its interface.',
      409,
    );
    requireThat(!runs.has(project) && runs.size < 2, 'A capture is in progress.', 409);
    runs.add(project);
    let png;
    try {
      if (!req.ticket) ({ png } = await captureHotaru(current, 'arrival', signal, { screen, width }));
    } finally {
      runs.delete(project);
    }
    const check = () =>
      requireThat(
        hotaru(project) &&
          store.get(project).revision === revision &&
          external(project, item.plan).build === build,
        'The game or project changed. No layout was applied.',
        409,
      );
    check();
    const guide = direction ? artGuide(item.plan) : undefined;
    requireThat(!direction || guide?.id === direction, 'The art direction changed. Reopen the prompt.', 409);
    const result = await assets.image(
      project,
      req,
      {
        screen: screenInfo[screen].name,
        prompt: artPrompt(prompt, guide),
        images: png ? [{ bytes: png }] : [],
      },
      'hud:' + screen + ':' + build,
      signal,
    );
    signal.throwIfAborted();
    check();
    return result;
  }
  async function renderHud(project, body, operation, signal) {
    requireThat(['apply', 'compare', 'png', 'live'].includes(operation), 'Unknown UI operation');
    const apply = operation === 'apply',
      download = operation === 'png';
    const { revision, screen, build, width, against } = hudRenderRequest.parse(body);
    const live = operation === 'live';
    const item = store.get(project);
    requireThat(
      hotaru(project) && item.revision === revision,
      'The project changed. Reopen the latest version.',
      409,
    );
    const current = external(project, item.plan);
    requireThat(
      current.layout && build === current.build,
      'The game changed. Reopen the project before editing its interface.',
      409,
    );
    requireThat(!runs.has(project) && runs.size < 2, 'A capture is in progress.', 409);
    const existing = item.plan.reviews.find((r) => r.hudScreen === screen);
    const hasRef = !!referenceOf(existing);
    const useRef = against === 'reference' || (apply && hasRef);
    requireThat(!useRef || hasRef, 'Choose a reference for this screen.', 409);
    requireThat(!live || useRef, 'Choose a reference for this screen.', 409);
    const layout = live ? current.layout : (item.plan.hud?.draft ?? current.layout);
    requireThat(filled(layout), 'Fill in empty interface text before rendering.', 422);
    const nextPlan = {
      ...item.plan,
      hud: { ...item.plan.hud, draft: layout, applied: layout, previous: current.layout },
    };
    const next = external(project, nextPlan);
    requireThat(!apply || next.build !== current.build, 'The game already uses this layout.', 409);
    runs.add(project);
    try {
      const after = await captureHotaru(next, 'arrival', signal, { screen, width, validateAll: apply });
      if (!apply && !live) after.proof.hudDraft = true;
      signal.throwIfAborted();
      const before =
        download || useRef ? undefined : await captureHotaru(current, 'arrival', signal, { screen, width });
      signal.throwIfAborted();
      requireThat(
        hotaru(project) &&
          store.get(project).revision === revision &&
          external(project, item.plan).build === build &&
          external(project, nextPlan).build === next.build,
        'The game or project changed. No layout was applied.',
        409,
      );
      if (download) return after.png;
      // A chosen design remains the A frame until explicitly changed.
      // All prior captures and their annotations remain in this review.
      if (apply) item.plan = nextPlan;
      const review = existing ?? hudReview(screen, width);
      if (!existing) item.plan.reviews.push(review);
      review.hudWidth = width;
      requireThat(
        review.versions.length <= (before ? 298 : 299),
        'This review is full. Export a backup before continuing.',
        409,
      );
      if (before) addCapture(item, review.id, before, undefined, 'A');
      addCapture(item, review.id, after);
      return { project: describe(store.save(project, revision, item.plan)), review: review.id };
    } finally {
      runs.delete(project);
    }
  }
  function applyMix(project, body) {
    const { revision, build } = z
      .strictObject({ revision: id, build: z.string().regex(/^[a-f0-9]{64}$/) })
      .parse(body);
    const item = store.get(project);
    const p = item.plan,
      current = status(project, p);
    requireThat(
      item.revision === revision && current.build === build && current.sound && p.sounds,
      'The game or project changed. No mix was applied.',
      409,
    );
    verifyMix(p.sounds.draft, (key) => loadSample(store.folder(project), key));
    p.sounds.previous = p.sounds.applied ?? starterMix;
    p.sounds.applied = p.sounds.draft;
    requireThat(external(project, p).build !== build, 'The game already uses this mix.', 409);
    return describe(store.save(project, revision, p));
  }
  function checkClaims(project, plan, snapshot) {
    // Linked designs retain imported comparison pictures. Only new captures
    // in this profile have local proof and can support executable proposals.
    const existing = store.linked(project)
      ? [store.get(project).plan, snapshot].filter(Boolean).flatMap(p=>p.reviews)
      : [];
    for (const r of plan.reviews)
      for (const v of r.versions) {
        if (v.source !== 'capture') {
          requireThat(!v.captureId, 'Unknown image provenance.');
          continue;
        }
        if(existing.some(row=>row.id===r.id && row.versions.some(old=>
            old.id===v.id && old.source===v.source && old.blob===v.blob && old.captureId===v.captureId)))continue;
        const record = proof(project, v);
        requireThat(
          record?.reviewId === r.id && record.view === r.route && record.hudScreen === r.hudScreen,
          'Only the capture service can add a verified game view.',
          422,
        );
      }
  }
  return {
    scenePath,
    hotaru,
    bundled(project) {
      requireThat(hotaru(project), 'Connect Hotaru Crossing first.', 409);
      return bundledClips(externalRoot);
    },
    base,
    status,
    example,
    rpg,
    collect,
    play,
    connect,
    proof,
    capture,
    describe,
    close,
    closeProject,
    busy: (project) => runs.has(project),
    addCapture,
    checkClaims,
    openHud,
    closeHud,
    renderHud,
    applyMix,
    designArt,
    render,
    dispose: () => {
      for (const key of previews.keys()) close(key);
      for (const [ticket, preview] of editors) closeHud(preview.project, ticket);
    },
  };
}
