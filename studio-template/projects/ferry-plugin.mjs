import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID as uid } from 'node:crypto';
import { emptyPlan, id } from './model.mjs';
import { digest, directory, locked, readFile, requireThat, StudioError, writeAtomic } from './files.mjs';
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

export function createFerry(store, { render = renderGame } = {}) {
  const previews = new Map();
  const runs = new Set();
  const gameDir = (project) => directory(join(store.folder(project), 'game'));
  const evidenceDir = (project) => directory(join(store.folder(project), 'evidence'));
  const scenePath = (project) => join(gameDir(project), sceneFile);
  const setting = (project) => join(store.folder(project), 'connection.json');
  function connected(project) {
    return (
      existsSync(setting(project)) &&
      JSON.parse(readFile(setting(project), 1024).toString()).plugin === plugin.id
    );
  }
  function base(project) {
    requireThat(connected(project), 'Connect the Three.js fixture before running it.', 409);
    const bytes = readFile(scenePath(project), sizeLimit);
    return { bytes, build: digest(bytes), level: parseLevel(bytes) };
  }
  function status(project) {
    try {
      if (!connected(project)) return { connected: false };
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
        if (!existsSync(path)) writeAtomic(path, original);
        parseLevel(readFile(path, sizeLimit));
      }
      writeAtomic(setting(project), JSON.stringify({ plugin: enabled ? plugin.id : null }));
    });
    close(project);
    return status(project);
  }
  function example() {
    const { plan, images } = exampleData();
    const item = store.make(plan, images);
    connect(item.id, true);
    return item;
  }
  async function play(project, route) {
    const { bytes, build } = base(project);
    requireThat(['arrival', 'return'].includes(route), 'Invalid camera.');
    const game = await serveGame(bytes);
    try {
      requireThat(base(project).build === build, 'Scene changed before preview.', 409);
      close(project);
      const timer = setTimeout(() => close(project), 30 * 60 * 1000);
      timer.unref();
      previews.set(project, { game, timer });
      return { url: game.url + '?view=' + route, build };
    } catch (e) {
      game.close();
      throw e;
    }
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
    return { ...item, connection: status(item.id), proofs };
  }
  function addCapture(item, reviewId, rendered, changedMark) {
    const r = item.plan.reviews.find((a) => a.id === reviewId);
    requireThat(r && r.route === rendered.proof.view, 'Review camera changed.', 409);
    requireThat(r.versions.length < 300, 'Create a new review before taking another capture.', 409);
    const { blob } = store.putImage(item.id, rendered.png);
    const created = Date.now();
    const n = r.versions.filter((v) => v.side === 'B').length + 1;
    const v = {
      id: uid(),
      blob,
      side: 'B',
      source: 'capture',
      created,
      captureId: uid(),
      label: '實機 ' + String(n).padStart(2, '0') + ' · ' + rendered.proof.build.slice(0, 7),
    };
    const details = { ...rendered.proof, blob, id: v.captureId, version: v.id, reviewId };
    writeAtomic(join(evidenceDir(item.id), v.captureId + '.json'), JSON.stringify(details));
    r.active = v.id;
    r.versions.push(v);
    if (changedMark)
      for (const note of r.notes)
        if (note.id === changedMark && note.status === 'open') note.status = 'verify';
    return details;
  }
  async function capture(project, { revision, reviewId }, signal) {
    const item = store.get(project);
    requireThat(revision === item.revision, 'The project changed. Reopen the latest version.', 409);
    const review = item.plan.reviews.find((r) => r.id === reviewId);
    requireThat(review, 'Select a review first.');
    requireThat(!runs.has(project) && runs.size < 2, 'A capture is in progress.', 409);
    runs.add(project);
    try {
      const { bytes, build } = base(project);
      const result = await render(bytes, review.route, { signal });
      signal?.throwIfAborted();
      requireThat(
        base(project).build === build && build === result.proof.build,
        'Scene changed while capturing. No new image was published.',
        409,
      );
      addCapture(item, reviewId, result);
      return describe(store.save(project, item.revision, item.plan));
    } finally {
      runs.delete(project);
    }
  }
  function checkClaims(project, plan) {
    for (const r of plan.reviews)
      for (const v of r.versions) {
        if (v.source !== 'capture') {
          requireThat(!v.captureId, 'Unknown image provenance.');
          continue;
        }
        const record = proof(project, v);
        requireThat(
          record?.reviewId === r.id && record.view === r.route,
          'Only the capture service can add a verified game view.',
          422,
        );
      }
  }
  return {
    scenePath,
    base,
    status,
    example,
    play,
    connect,
    proof,
    capture,
    describe,
    close,
    addCapture,
    checkClaims,
    render,
    dispose: () => {
      for (const key of previews.keys()) close(key);
    },
  };
}
