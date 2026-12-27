import { z } from 'zod';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';
import { artGuide, artPrompt, artColors, artRules } from './art-direction.mjs';
import { createMeshy, meshyResource, meshyTask } from './meshy.mjs';
import { pixelWork } from './pixel-worker.mjs';
import { visibility } from './audience.mjs';
import { enabled } from './connectors.mjs';
import { assetOf } from './design.mjs';
import { createGemini, agyAvailable, openAgy } from './generators.mjs';
import { blenderAvailable, buildModel, openModel, shapeSchema } from './blender.mjs';
import { saveModel, loadModel, inspectModel, modelLimit } from './models.mjs';
import { id } from './model.mjs';
import { directory, requireThat, readFile, imageLimit, writeAtomic } from './files.mjs';

export const imageProvider = z.enum(['codex', 'gemini', 'agy']);
const base = z.strictObject({ asset: id, revision: id });
const visual = base.extend({
  includeImage: z.boolean(),
  source: z.strictObject({ asset: id, version: id }).optional(),
  direction: id.optional(),
  directionImage: z.boolean().optional(),
});
const brief = visual.extend({ prompt: z.string().trim().min(1).max(8192), exception: z.boolean().optional() });
const ticketSchema = z.strictObject({
  asset: id,
  project: id,
  ticket: id,
  kind: z.enum(['sprite', 'image', 'model']),
  resource: meshyResource,
  task: meshyTask,
  prompt: z.string().max(800),
  reference: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  direction: id.optional(),
  source: visual.shape.source,
});
const schemas = {
  inspect: base.extend({ version: id }),
  pixels: visual.extend({
    side: z.int().min(8).max(128),
    depth: z.int().min(1).max(50),
    useColors: z.boolean(),
  }),
  meshy: brief.extend({
    provider: z.literal('meshy'),
    requestId: id,
    consent: z.literal(true),
    triangles: z.int().min(100).max(30000),
    model: z.enum(['gpt-image-2', 'nano-banana-2']),
  }),
  result: base.extend({ ticket: id }),
  build: base.extend({ model: shapeSchema }),
  edit: base.extend({ version: id }),
  collect: base.extend({ ticket: id }),
  handoff: brief,
  generate: brief.extend({
    requestId: id,
    consent: z.literal(true),
    provider: imageProvider,
  }),
};
const oneFile = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
export function assetService(
  store,
  jobs,
  {
    gemini = createGemini(),
    launcher = openAgy,
    modeler = buildModel,
    openBlender = openModel,
    meshy = createMeshy(),
  } = {},
) {
  const busy = new Set();
  const receiptPath = (project, ticket) =>
    join(directory(join(store.controls(project), 'asset-work')), id.parse(ticket) + '.json');
  const pathFor = (token) => join(tmpdir(), 'studio-asset-' + id.parse(token));
  function status(project) {
    const plan = project ? store.get(project).plan : undefined;
    return {
      meshy: enabled(plan, 'meshy') && meshy.available(),
      blender: enabled(plan, 'blender') && blenderAvailable(),
      codex: enabled(plan, 'codex', 'image') && !!jobs.agent.artwork && jobs.agent.available(),
      gemini: enabled(plan, 'gemini') ? gemini.model : null,
      agy: enabled(plan, 'agy', 'image') && (launcher !== openAgy || agyAvailable()),
    };
  }
  function reviewedImage(plan, asset, req, guide, policy) {
    const { source, includeImage, directionImage } = req;
    requireThat(
      [includeImage, source, directionImage].filter(Boolean).length <= 1,
      'Choose one available reference.',
      409,
    );
    let reference = directionImage ? guide?.blob : includeImage ? asset.reference : undefined;
    if (source) {
      const image = assetOf(plan, source.asset);
      const version = image?.versions.find((v) => v.id === source.version && v.format === 'png');
      requireThat(
        version && !policy.hidden.has(source.asset) && !policy.media.has(version.reference),
        'Choose one available reference.',
        409,
      );
      reference = version.blob;
    }
    requireThat(
      reference || !(includeImage || directionImage || source),
      'Choose one available reference.',
      409,
    );
    requireThat(
      !reference || !policy.media.has(reference),
      'Human-only images cannot be sent to an agent.',
      403,
    );
    return reference;
  }
  function lookup(project, req) {
    const current = store.get(project);
    requireThat(current.revision === req.revision, 'The project changed. Reopen the latest version.', 409);
    const asset = assetOf(current.plan, req.asset);
    requireThat(asset, 'Choose an existing asset.', 404);
    return { asset, plan: current.plan };
  }
  function collect(project, ticket, asset, model = false) {
    const receipt = JSON.parse(readFile(receiptPath(project, ticket), 64000));
    requireThat(
      receipt.project === project && receipt.ticket === ticket && receipt.asset === asset,
      'Choose the original asset.',
      409,
    );
    requireThat(receipt.provider === (model ? 'blender' : 'agy'), 'The asset kind changed.', 409);
    const root = pathFor(ticket),
      file = join(root, model ? 'candidate.glb' : 'candidate.png');
    requireThat(
      existsSync(root) &&
        lstatSync(root).isDirectory() &&
        !lstatSync(root).isSymbolicLink() &&
        existsSync(file) &&
        lstatSync(file).nlink === 1,
      'Save the candidate in its working folder first.',
      409,
    );
    const data = readFile(file, model ? modelLimit : imageLimit);
    const result = model ? saveModel(store.folder(project), data) : store.putImage(project, data);
    return { ...result, source: receipt.provider, prompt: receipt.prompt, reference: receipt.reference };
  }

  async function workingCopy(project, receipt, open) {
    const ticket = randomUUID(),
      root = pathFor(ticket);
    mkdirSync(root, { mode: 0o700 });
    await open(root);
    writeAtomic(receiptPath(project, ticket), JSON.stringify({ project, ticket, ...receipt }));
    return { ticket, folder: root };
  }

  // All three image entry points use the same permission check, request ID,
  // provider dispatch and candidate validation. Only Studio can name a scope.
  async function image(project, req, input, asset, signal) {
    const { plan, revision } = store.get(project);
    requireThat(revision === req.revision, 'The project changed. Reopen the latest version.', 409);
    requireThat(
      enabled(plan, req.provider, 'image'),
      'Turn on this tool in project plugins before using it.',
      403,
    );
    if (req.ticket) {
      requireThat(req.provider === 'agy', 'Choose the original asset.', 409);
      return collect(project, req.ticket, asset);
    }
    const { images } = input;
    let prompt = input.prompt;
    if (req.provider !== 'codex') {
      if (input.screen)
        prompt =
          'Create one 16:9 game UI concept for ' +
          input.screen +
          '. Keep the framing, characters and game text from the screen. Do not add editor chrome.\n' +
          prompt;
      if (input.slot)
        prompt =
          'Original pixel RPG character on transparent background, no shadows or labels. ' +
          (input.slot === 'traveler'
            ? 'Three equal cells in one row facing right, front and back.'
            : 'One full-length standing character.') +
          '\n' +
          prompt;
    }
    const provider =
      req.provider === 'gemini'
        ? gemini
        : req.provider === 'agy'
          ? {
              available: () => launcher !== openAgy || agyAvailable(),
              artwork: () =>
                workingCopy(
                  project,
                  {
                    asset,
                    provider: 'agy',
                    prompt: req.slot ? req.prompt : prompt,
                    reference: req.reference,
                  },
                  async (root) => {
                    oneFile(join(root, 'BRIEF.md'), Buffer.from(prompt));
                    if (images.length) oneFile(join(root, 'reference.png'), images[0].bytes);
                    await launcher(root);
                  },
                ),
            }
          : jobs.agent;
    const result = await jobs.artwork(project, req.requestId, { ...input, prompt }, signal, provider);
    signal.throwIfAborted();
    if (req.provider === 'agy') return result;
    requireThat(
      store.get(project).revision === req.revision,
      'The project changed. Reopen the latest version.',
      409,
    );
    if (req.provider === 'gemini' && result.encoded) return { encoded: result.encoded, media: result.media };
    return store.putImage(project, result);
  }

  async function run(project, action, body, signal) {
    requireThat(Object.hasOwn(schemas, action), 'Unknown asset operation.');
    const req = schemas[action].parse(body),
      { asset, plan } = lookup(project, req);
    requireThat(!busy.has(project), 'Another asset operation is running.', 409);
    busy.add(project);
    try {
      signal.throwIfAborted();
      const tool =
        action === 'generate'
          ? req.provider
          : ['build', 'edit'].includes(action)
            ? 'blender'
            : ['meshy', 'result'].includes(action)
              ? 'meshy'
              : null;
      requireThat(
        !tool || enabled(plan, tool, 'image'),
        'Turn on this tool in project plugins before using it.',
        403,
      );
      const isModel = asset.kind === 'model';
      const picture = asset.kind === 'image' || asset.kind === 'sprite';
      const policy = visibility(plan);
      const sending = ['generate', 'handoff', 'meshy', 'result', 'pixels', 'inspect'].includes(action);
      requireThat(
        !sending || !policy.hidden.has(asset.id),
        'Human-only items cannot be sent to an agent.',
        403,
      );
      const guide = req.direction ? artGuide(plan) : undefined;
      requireThat(
        !req.direction || (asset.kind !== 'audio' && guide?.id === req.direction),
        'The art direction changed. Reopen the prompt.',
        409,
      );
      const reference = reviewedImage(plan, asset, req, guide, policy);
      const constraints = req.prompt && asset.kind !== 'audio' ? artRules(plan, req.prompt, asset.kind + ' ' + asset.name) : undefined;
      requireThat(!!constraints?.conflicts.length === !!req.exception, 'Review the project rule for this request.', 409);
      const prompt = artPrompt(req.prompt ?? '', guide, constraints);
      requireThat(prompt.length <= 8192, 'Shorten the prompt or disable the art direction.', 413);
      const pictureBytes = reference ? store.image(project, reference) : undefined;
      if (['inspect', 'pixels', 'meshy', 'result'].includes(action)) {
        requireThat(isModel || picture, 'Choose an image, sprite or model.', 409);
        if (action === 'inspect') {
          const version = asset.versions.find((v) => v.id === req.version);
          requireThat(
            version && !policy.media.has(version.blob) && !policy.media.has(version.reference),
            'Choose an available asset.',
            409,
          );
          if (isModel) return inspectModel(loadModel(store.folder(project), version.blob));
          return await pixelWork(
            store.image(project, version.blob),
            { action: 'inspect', colors: artColors(artGuide(plan)) },
            signal,
          );
        }
        requireThat(asset.versions.length < 48, 'Choose an available asset.', 409);
        if (action === 'pixels') {
          requireThat(pictureBytes, 'Choose one available reference.', 409);
          const colors = req.useColors ? artColors(guide) : [];
          requireThat(!req.useColors || colors.length, 'The art direction changed. Reopen the prompt.', 409);
          const spec = { action: isModel ? 'relief' : 'pixel', side: req.side, depth: req.depth, colors };
          const bytes = await pixelWork(pictureBytes, spec, signal);
          signal.throwIfAborted();
          lookup(project, req);
          const result = isModel ? saveModel(store.folder(project), bytes) : store.putImage(project, bytes);
          return { ...result, source: 'local', reference, prompt: JSON.stringify(spec) };
        }
        if (action === 'meshy') {
          requireThat(
            prompt.length <= 800,
            'Meshy accepts up to 800 characters including art direction.',
            413,
          );
          return await jobs.artwork(project, req.requestId, {}, signal, {
            available: meshy.available,
            artwork: async (_, combined) => {
              const job = await meshy.create(
                { ...req, kind: asset.kind, prompt, reference: pictureBytes },
                combined,
              );
              const record = ticketSchema.parse({
                ...job,
                asset: asset.id,
                kind: asset.kind,
                project,
                ticket: req.requestId,
                prompt,
                reference,
                direction: req.direction,
                source: req.source,
              });
              oneFile(receiptPath(project, req.requestId), JSON.stringify(record));
              return { task: record.task, ticket: record.ticket };
            },
          });
        }
        const file = receiptPath(project, req.ticket);
        requireThat(
          existsSync(file),
          'No confirmed Meshy task. Check your account before creating another.',
          409,
        );
        const saved = ticketSchema.parse(JSON.parse(readFile(file, 64000)));
        requireThat(
          saved.asset === asset.id &&
            saved.kind === asset.kind &&
            saved.project === project &&
            saved.ticket === req.ticket &&
            !policy.media.has(saved.reference) &&
            !policy.hidden.has(saved.direction) &&
            (!saved.source || reviewedImage(plan, asset, saved, undefined, policy) === saved.reference) &&
            isModel === saved.resource.endsWith('3d'),
          'Choose the original asset.',
          409,
        );
        const { bytes, credits } = await meshy.collect(saved, signal);
        signal.throwIfAborted();
        lookup(project, req);
        const result = isModel ? saveModel(store.folder(project), bytes) : store.putImage(project, bytes);
        return { ...result, source: 'meshy', reference: saved.reference, prompt: saved.prompt, credits };
      }
      const files = { 'BRIEF.md': Buffer.from(prompt) };
      if (pictureBytes) files['reference.png'] = pictureBytes;
      if (action === 'handoff') {
        files['asset.json'] = Buffer.from(
          JSON.stringify(
            {
              format: 'studio-handoff-1',
              asset: asset.id,
              name: asset.name,
              kind: asset.kind,
              expected: isModel ? 'candidate.glb' : picture ? 'candidate.png' : 'candidate.wav',
            },
            null,
            2,
          ),
        );
        return Buffer.from(zipSync(files));
      }
      if (action === 'build') {
        requireThat(isModel, 'Select a model asset.');
        const bytes = await modeler(req.model, signal);
        signal.throwIfAborted();
        lookup(project, req);
        return saveModel(store.folder(project), bytes);
      }
      if (action === 'collect') {
        requireThat(isModel || picture, 'The asset kind changed.', 409);
        const result = collect(project, req.ticket, asset.id, isModel);
        requireThat(
          !asset.versions.some((v) => v.blob === result.blob),
          'That candidate is already in the library.',
          409,
        );
        return result;
      }
      if (action === 'edit') {
        const version = asset.versions.find((v) => v.id === req.version);
        requireThat(isModel && version, 'Choose a model version.');
        return await workingCopy(
          project,
          { asset: asset.id, provider: 'blender', prompt: asset.brief },
          (root) => openBlender(root, loadModel(store.folder(project), version.blob)),
        );
      }
      requireThat(picture, 'Choose an image or sprite asset.');
      return await image(
        project,
        { ...req, reference },
        { purpose: asset.kind, prompt, images: pictureBytes ? [{ bytes: pictureBytes }] : [] },
        asset.id,
        signal,
      );
    } finally {
      busy.delete(project);
    }
  }
  return { run, status, image, busy: (project) => busy.has(project) };
}
