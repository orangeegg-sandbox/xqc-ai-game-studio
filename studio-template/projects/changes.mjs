import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { digest, directory, readFile, requireThat, StudioError, writeAtomic } from './files.mjs';
import { engineRevision, moved, parseLevel } from './ferry-render.mjs';
import { sceneFile } from './ferry-plugin.mjs';

function compare(expected, actual) {
  for (const key of [
    'scene',
    'view',
    'size',
    'camera',
    'player',
    'seed',
    'time',
    'engineRevision',
    'paths',
  ]) {
    requireThat(
      isDeepStrictEqual(expected[key], actual[key]),
      '鏡頭、角色或路線與基準不符。未套用修改。',
      409,
    );
  }
  requireThat(actual.paths.west.won && actual.paths.east.won, '必須能從兩條路線到達閘口。', 422);
  requireThat(actual.light.total === 15, '無法核實完整的引路燈。', 422);
}

export async function executeChange({ store, ferry, record: r, signal, emit, dir, undo }) {
  const project = r.project;
  const state = store.get(project);
  const planContent = digest(JSON.stringify(state.plan));
  requireThat(undo || planContent === r.planContent, '畫面或設計內容有變更，請重新核對。', 409);
  const review = state.plan.reviews.find((a) => a.id === r.reference?.review);
  const note = review?.notes.find((n) => n.id === r.reference.mark);
  const source = review?.versions.find((v) => v.id === r.reference.right);
  const before = ferry.base(project);
  requireThat(
    r.engine === engineRevision && state.revision === (undo ? r.restoreRevision : r.revision),
    '基準已過期，請核對最新版本。',
    409,
  );
  requireThat(before.build === (undo ? r.applied : r.base), '遊戲檔案已變更，保留手動修改。', 409);
  requireThat(review && source && note && note.version === source.id, '找不到原本的審閱及記號。', 409);
  const proof = ferry.proof(project, source);
  const reference = review.versions.find((v) => v.id === r.reference.left);
  const verifyImages = () => {
    store.image(project, source.blob);
    if (!undo && reference) store.image(project, reference.blob);
  };
  verifyImages();
  requireThat(
    proof?.build === r.base &&
      proof.view === review.route &&
      proof.reviewId === review.id &&
      proof.engineRevision === engineRevision,
    '原始擷取不再符合此次要求。',
    409,
  );
  const work = directory(join(dir, 'candidate'));
  const backup = join(dir, 'before.json');
  const output = join(work, sceneFile);
  if (!undo) {
    requireThat(
      review.active === source.id && review.active === note.version && note.status !== 'resolved',
      '請在當前實機圖上重新選擇記號。',
      409,
    );
    requireThat(Number.isFinite(r.x) && r.x > before.level.prop.crate_02.x, '需要向右移動木箱。');
    writeAtomic(backup, before.bytes);
    writeAtomic(output, moved(before.bytes, r.x));
  }
  const bytes = readFile(undo ? backup : output, 16000);
  const level = parseLevel(bytes);
  const hash = digest(bytes);
  requireThat(undo ? hash === r.base : level.prop.crate_02.x === r.x, '工作副本與要求不符。', 409);
  const rendered = await ferry.render(bytes, review.route, { signal });
  signal.throwIfAborted();
  requireThat(
    rendered.proof.build === hash && rendered.proof.crate === level.prop.crate_02.x,
    '場景版本核對失敗。',
    409,
  );
  compare(proof, rendered.proof);
  const light = rendered.proof.light;
  if (undo)
    requireThat(
      light.visible === proof.light.visible && light.lit === proof.light.lit,
      '還原畫面與原版不符。',
      409,
    );
  else requireThat(light.visible === 15 && light.lit === 15, '引路燈未完全顯示。工作副本不會套用。', 422);
  const result = ferry.addCapture(state, review.id, rendered, undo ? undefined : note.id);
  if (undo && note.status === 'verify') note.status = 'open';
  r.status = undo ? 'restoring' : 'applying';
  emit('verified', '兩條通道均通過，引路燈可見 ' + light.visible + '/15。核對檔案版本。');
  signal.throwIfAborted();
  const scene = ferry.scenePath(project);
  // The exact bytes tested in isolation become the live scene. The journal and
  // backup stay outside the runnable game for recovery if the process stops.
  const saved = store.save(project, state.revision, state.plan, (commit, nextRevision) => {
    const log = {
      job: r.id,
      operation: undo ? 'restore' : 'apply',
      before: before.build,
      after: hash,
      review: review.id,
      version: result.version,
      revision: state.revision,
      nextRevision,
    };
    writeAtomic(join(dir, undo ? 'restore.json' : 'apply.json'), JSON.stringify(log));
    requireThat(
      digest(JSON.stringify(store.get(project).plan)) === planContent,
      '工作期間專案被修改，未套用變更。',
      409,
    );
    requireThat(ferry.base(project).build === before.build, '操作期間遊戲已變更。保留新版本。', 409);
    verifyImages();
    signal.throwIfAborted();
    writeAtomic(scene, bytes);
    try {
      requireThat(digest(readFile(scene, 16000)) === hash, '遊戲有其他變更，請重新核對。', 409);
      commit();
    } catch (e) {
      if (digest(readFile(scene, 16000)) === hash) writeAtomic(scene, before.bytes);
      else throw new StudioError('儲存衝突，已保留現有檔案及工作備份。請核對版本。', 409);
      throw e;
    }
  });
  const info = {
    lastRevision: saved.revision,
    saveFrom: state.revision,
    proof: result,
    finished: Date.now(),
  };
  return undo
    ? { ...info, restored: hash, restoredVersion: result.version }
    : { ...info, applied: hash, resultVersion: result.version };
}
