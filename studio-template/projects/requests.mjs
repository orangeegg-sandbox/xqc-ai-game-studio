import { agentPlan, visibility, privateReview, privateTarget, reusableExchange } from './audience.mjs';
import { imagePicks, selectedImages } from './board-data.mjs';
import { z } from 'zod';
import { enabled } from './connectors.mjs';
import { soundView } from './sounds.mjs';
import { agents, builtInModels, choice, findModel, chatDefault } from './chat-models.mjs';
import { digest, pngInfo, requireThat } from './files.mjs';
import {
  chatUploads,
  fileKind,
  safeDocument,
  maxChatTextBytes,
  maxChatImageBytes,
  maxChatImages,
} from './chat-files.mjs';
import { id } from './model.mjs';
import { engineRevision } from './ferry-render.mjs';
import { selectionSchema } from './targets.mjs';
import { selectionContext, selectedText } from './selection.mjs';
import { confirmedRules, ruleConflicts } from './standards.mjs';
import { focusName } from './project-skills.mjs';

const imageRequest = z.strictObject({
  version: id,
  kind: z.enum(['left', 'right']),
  data: z.string().max(11500000),
});
const requestSchema = z.strictObject({
  id,
  revision: id,
  agent: agents,
  persistClaude: z.boolean().default(false),
  generation: choice.optional(),
  projectScope: z.boolean().default(false),
  projectAccess: z.enum(['read', 'edit']).optional(),
  gameScope: id.optional(),
  placement: z
    .strictObject({
      scene: id,
      position: z.enum(['before', 'after', 'branch']),
      title: z.string().trim().min(1).max(130),
    })
    .optional(),
  mode: z.enum(['Auto', 'Plan', 'Ask']),
  files: chatUploads.default([]),
  prompt: z.string().trim().min(1).max(5000),
  consent: z.literal(true),
  edit: z.boolean(),
  textOnly: z.boolean(),
  design: z.boolean().default(false),
  direction: id.optional(),
  recall: z.boolean().default(false),
  guidance: z.boolean().default(false),
  exception: z.boolean().default(false),
  target: selectionSchema.optional(),
  reviewed: z.string().max(220000),
  reference: z
    .strictObject({ review: id, mark: id.optional(), left: id.optional(), right: id.optional() })
    .optional(),
  images: z.array(imageRequest).max(2),
  canvasImages: imagePicks.default([]),
  follow: id.optional(),
  thread: id.optional(),
  workspace: z
    .enum([
      'canvas',
      'bible',
      'gallery',
      'ui-hud',
      'systems',
      'anim-mocap',
      'kanban',
      'sounds',
      'review',
      'general',
    ])
    .optional(),
});

export function parseRequest(store, ferry, project, input, lastExchange, models) {
  const req = requestSchema.parse(input);
  requireThat(!req.gameScope || (req.thread && req.agent !== 'local' && req.projectScope &&
    req.projectAccess === 'edit' && !req.edit && !req.persistClaude && !req.placement),
    'Enable game editing in this private chat first.', 403);
  requireThat(!req.persistClaude || req.agent === 'claude', 'Only Claude Code can save a native session.');
  requireThat(req.mode !== 'Ask' || !req.edit, 'Ask mode is read-only.');
  requireThat(!req.files.length || req.agent !== 'local', 'Choose a chat model for attachments.');
  requireThat(!req.projectScope || !req.edit, 'Choose either project planning or a game edit.');
  requireThat(
    !req.projectAccess || (req.projectScope && !req.edit),
    'Project access requires project context.',
  );
  requireThat(
    req.agent !== 'local' || (req.projectScope && req.textOnly && !req.images.length && !req.edit),
    'Local planning only accepts project text.',
  );
  requireThat(
    !req.placement ||
      (req.agent === 'local' &&
        req.mode === 'Plan' &&
        req.target?.kind === 'scene' &&
        req.target.id === req.placement.scene),
    'Choose a matching scene in local Plan mode.',
  );
  const item = store.get(project);
  requireThat(
    req.agent === 'local' || enabled(item.plan, req.agent),
    req.agent === 'codex' ? 'Codex is disabled in this project.' : 'This agent is disabled in this project.',
    403,
  );
  requireThat(req.agent !== 'local' || !req.generation, 'The local planner has no model settings.');
  const generation = req.agent === 'local' ? undefined : (req.generation ?? chatDefault(req.agent));
  if (generation) {
    const row = findModel(models ?? builtInModels[req.agent], generation);
    requireThat(row, 'Select an available model and reasoning effort.', 409);
    requireThat(
      row.images || (req.textOnly && !req.canvasImages.length && !req.images.length),
      'This connection accepts text only.',
      400,
    );
  }
  requireThat(item.revision === req.revision, '企劃已更新。請重新核對畫面和要求。', 409);
  const link = req.reference;
  const policy = visibility(item.plan);
  const needsMix =
    !item.plan.sounds && (req.projectScope || req.target?.kind === 'sound') && ferry?.hotaru?.(project);
  const connection = needsMix || req.target?.kind === 'hud' ? ferry.status(project, item.plan) : undefined;
  const visible = agentPlan(soundView(item.plan, connection), policy);
  const review = link ? item.plan.reviews.find((r) => r.id === link.review) : null;
  requireThat(
    !privateTarget(policy, req.target) && !privateReview(policy, review, link),
    'Human-only items cannot be sent to an agent.',
    403,
  );
  const version = (key) => review?.versions.find((v) => v.id === key);
  const mark = review?.notes.find((n) => n.id === link?.mark);
  requireThat(
    !link ||
      (review &&
        (!link.mark || mark) &&
        (!link.left || version(link.left)) &&
        (!link.right || version(link.right))),
    'This annotation or image no longer exists.',
    409,
  );
  requireThat(req.reference || req.images.length === 0, 'Select a review first.');
  const refs = req.canvasImages;
  requireThat(
    !refs.length ||
      (!link && !req.edit && req.agent !== 'local' && !req.images.length && req.target?.kind === 'cards'),
    'Select only the intended Canvas cards.',
  );
  const photos = req.files.filter((f) => f.kind === 'image');
  requireThat(
    !req.textOnly || (!req.images.length && !refs.length && !photos.length),
    'Text only cannot carry images.',
  );
  requireThat(
    req.textOnly || req.images.length > 0 || refs.length > 0 || photos.length > 0,
    'Choose images or enable text only.',
  );
  requireThat(new Set(req.images.map((i) => i.kind)).size === req.images.length, 'Duplicate attachment.');
  if (link) {
    requireThat(!link.right || version(link.right).side === 'B', 'Invalid right version.', 409);
    requireThat(!link.left || link.left !== link.right, 'Select two different versions.', 409);
    requireThat(
      !mark || mark.version === link.left || mark.version === link.right,
      '所選標記與畫面不符。請重新開啟對照。',
      409,
    );
    if (!req.textOnly) {
      const sides = ['left', 'right'].filter((k) => link[k]);
      requireThat(
        sides.length === req.images.length && sides.every((kind, i) => req.images[i].kind === kind),
        '對照圖尚未完整載入，請重新開啟畫面。',
        409,
      );
    }
  }
  const images = req.images.map(({ version: key, kind, data }) => {
    const expected = link[kind];
    requireThat(
      expected === key && data.startsWith('data:image/png;base64,'),
      'The selected image changed.',
      409,
    );
    store.image(project, version(key).blob);
    const bytes = Buffer.from(data.slice('data:image/png;base64,'.length), 'base64');
    const info = pngInfo(bytes);
    return { kind, bytes, version: key, blob: digest(bytes), ...info };
  });
  const visuals = selectedImages(visible, req.target, refs);
  requireThat(
    new Set(refs.map((i) => i.blob)).size === refs.length && visuals.every(Boolean),
    'The selected Canvas reference changed. Reopen the card.',
    409,
  );
  let total = 0;
  for (const pic of visuals) {
    const bytes = store.image(project, pic.blob);
    total += bytes.length;
    requireThat(total <= 24 * 1024 * 1024, 'Choose fewer or smaller reference images.', 413);
    requireThat(digest(bytes) === pic.blob, 'The selected Canvas image changed.', 409);
    images.push({
      kind: pic.sketch ? 'sketch' : 'canvas',
      version: pic.media,
      card: pic.card,
      blob: pic.blob,
      bytes,
      ...pngInfo(bytes),
    });
  }
  requireThat(images.length + photos.length <= maxChatImages, 'Choose up to four images per message.', 413);
  let imageSize = images.reduce((n, img) => n + img.bytes.length, 0),
    textSize = 0;
  const seen = new Set();
  const documents = [];
  const files = req.files.map(({ name, kind, data }) => {
    requireThat(fileKind(name) === kind, 'Unsupported chat attachment.');
    const bytes = Buffer.from(data, 'base64');
    requireThat(bytes.length && bytes.toString('base64') === data, 'Invalid file content.');
    const blob = digest(bytes);
    requireThat(!seen.has(blob), 'This file is already attached.');
    requireThat(!policy.media.has(blob), 'Human-only items cannot be sent to an agent.', 403);
    seen.add(blob);
    if (kind === 'image') {
      imageSize += bytes.length;
      const info = pngInfo(bytes);
      images.push({ kind: 'upload', name, blob, bytes, ...info });
    } else {
      textSize += bytes.length;
      requireThat(textSize <= maxChatTextBytes, 'Attach at most 96 KB of text per message.', 413);
      const text = bytes.toString('utf8');
      requireThat(
        Buffer.from(text).equals(bytes) && safeDocument(text),
        'Choose a non-empty UTF-8 text file.',
      );
      documents.push({ name, text });
    }
    return { kind, name, size: bytes.length, blob, bytes };
  });
  requireThat(imageSize <= maxChatImageBytes, 'Choose fewer or smaller reference images.', 413);
  const previous = req.follow ? lastExchange(req.follow) : null;
  requireThat(
    !previous || reusableExchange(previous, item.plan, policy),
    'This earlier reply may contain human-only context.',
    403,
  );
  requireThat(!req.follow || previous?.reply, 'Previous exchange unavailable.', 409);
  requireThat(
    !previous || (previous.thread ?? project) === (req.thread ?? project),
    'Quote a reply from the current chat.',
    409,
  );
  const hud = req.target?.kind === 'hud';
  const selected = selectionContext(visible, req.target, connection);
  requireThat(!req.target || selected, 'This selection changed. Reopen it before sending.', 409);
  requireThat(
    !hud || (!req.edit && (!review || review.hudScreen === req.target.screen)),
    'Choose the matching UI screen.',
    409,
  );
  requireThat(
    !req.direction ||
      (!req.projectScope && req.target && !req.edit && visible.artDirection === req.direction),
    'The art direction changed. Reopen the prompt.',
    409,
  );
  requireThat(
    !req.recall || (!req.edit && (req.target || req.projectScope || link)),
    'Choose a context for memory.',
    409,
  );
  const guidance = req.projectScope || req.guidance;
  requireThat(!req.guidance || !req.edit, 'Choose project guidance or a direct scene edit.');
  const conflicts = guidance ? ruleConflicts(confirmedRules(visible), req.prompt, focusName(visible, req.target)) : [];
  requireThat(req.exception === !!conflicts.length, 'Review the project rule for this request.', 409);
  const selection = selectedText(
    visible,
    review,
    link,
    req.design,
    previous,
    selected,
    req.projectScope ? { prompt: req.prompt, target: req.target, access: req.projectAccess } : undefined,
    visuals,
    req.direction,
    req.recall ? { prompt: req.prompt, target: req.target } : undefined,
    files,
    guidance ? { prompt: req.prompt, target: req.target, exception: req.exception } : undefined,
  );
  requireThat(
    Buffer.byteLength(JSON.stringify(selection)) <= 150000,
    '批註文字太長。請縮短留言再送出。',
    413,
  );
  requireThat(
    JSON.stringify(selection) === req.reviewed,
    '留言、設計摘要或引用問答有變更，未送出。請重新核對。',
    409,
  );
  const { context, history } = selection;
  let base;
  if (req.edit) {
    requireThat(
      review &&
        mark &&
        mark.status !== 'resolved' &&
        link.right === review.active &&
        mark.version === review.active,
      '請先選擇目前實機圖 B 上仍未解決的批註。',
      409,
    );
    const receipt = ferry.proof(project, version(mark.version));
    requireThat(
      receipt?.reviewId === review.id &&
        receipt.view === review.route &&
        receipt.engineRevision === engineRevision,
      '需要經核實的渡輪實機畫面。請重新擷取。',
      409,
    );
    base = ferry.base(project);
    requireThat(base.build === receipt.build, '場景已變更。請重新擷取，原圖仍然保留。', 409);
    store.image(project, receipt.blob);
    const [x0, y0, x1, y1] = receipt.light.crateBounds;
    requireThat(
      mark.x >= x0 - 0.01 &&
        mark.x <= x1 + 0.01 &&
        mark.y >= y0 - 0.01 &&
        mark.y <= y1 + 0.01 &&
        mark.rx < 0.3 &&
        mark.ry < 0.4,
      '所選位置未能確定是木箱。請在 B 圖的木箱上重新標記，或改用唯讀討論。',
      409,
    );
    context.editScope = {
      file: 'dock.scene.json',
      property: 'prop.crate_02.x',
      currentX: receipt.crate,
      units: 'metres, +X is right',
      min: 3.67,
      max: 6.75,
      crateWidth: base.level.prop.crate_02.size[0],
      lampX: base.level.lamp[0],
      lampVisible: receipt.light.visible + '/' + receipt.light.total,
      preserve: 'camera, spawn, colliders, lighting, both access lanes and every other property',
    };
  }
  return {
    files,
    // Never put this internal snapshot into the record or provider payload.
    initial: req.projectScope ? item.plan : undefined,
    record: {
      id: req.id,
      project,
      revision: item.revision,
      planContent: digest(JSON.stringify(item.plan)),
      ...(item.plan.humanOnly?.length ? { audience: item.plan.humanOnly } : {}),
      agent: req.agent,
      ...(generation ? { generation } : {}),
      mode: req.mode,
      prompt: req.prompt,
      reference: link,
      target: req.target,
      context,
      images: images.map(({ bytes, ...rest }) => rest),
      follow: req.follow,
      ...(req.thread ? { thread: req.thread } : {}),
      ...(req.workspace ? { workspace: req.workspace } : {}),
      base: base?.build,
      engine: req.edit ? engineRevision : undefined,
      created: Date.now(),
      status: 'thinking',
      events: [],
    },
    input: {
      ...generation,
      ...(documents.length ? { documents } : {}),
      prompt: req.prompt,
      mode: req.mode,
      context,
      placement: req.placement,
      images,
      history,
    },
  };
}
