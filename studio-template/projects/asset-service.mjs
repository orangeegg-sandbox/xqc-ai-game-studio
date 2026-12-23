import { z } from 'zod';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { zipSync } from 'fflate';
import { artGuide, artPrompt } from './art-direction.mjs';
import { visibility } from './audience.mjs';
import { enabled } from './connectors.mjs';
import { assetOf } from './design.mjs';
import { createGemini, agyAvailable, openAgy } from './generators.mjs';
import { blenderAvailable, buildModel, openModel, shapeSchema } from './blender.mjs';
import { saveModel, loadModel, modelLimit } from './models.mjs';
import { id } from './model.mjs';
import { directory, requireThat, readFile, imageLimit, writeAtomic } from './files.mjs';

const base = z.strictObject({ asset: id, revision: id });
const brief = base.extend({
  prompt: z.string().trim().min(1).max(8192),
  includeImage: z.boolean(),
  direction: id.optional(),
  directionImage: z.boolean().optional(),
});
const schemas = {
  build: base.extend({ model: shapeSchema }),
  edit: base.extend({ version: id }),
  collect: base.extend({ ticket: id }),
  handoff: brief,
  generate: brief.extend({
    requestId: id,
    consent: z.literal(true),
    provider: z.enum(['codex', 'gemini', 'agy']),
  }),
};
const oneFile = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
export function assetService(
  store,
  jobs,
  { gemini = createGemini(), launcher = openAgy, modeler = buildModel, openBlender = openModel } = {},
) {
  const busy = new Set();
  const receiptPath = (project, ticket) =>
    join(directory(join(store.folder(project), 'asset-work')), id.parse(ticket) + '.json');
  const pathFor = (token) => join(tmpdir(), 'studio-asset-' + id.parse(token));
  function status(project) {
    const plan = store.get(project).plan;
    return {
      blender: enabled(plan, 'blender') && blenderAvailable(),
      codex: enabled(plan, 'codex') && !!jobs.agent.artwork && jobs.agent.available(),
      gemini: enabled(plan, 'gemini') ? gemini.model : null,
      agy: enabled(plan, 'agy') && agyAvailable(),
    };
  }
  function lookup(project, req) {
    const current = store.get(project);
    requireThat(current.revision === req.revision, 'The project changed. Reopen the latest version.', 409);
    const asset = assetOf(current.plan, req.asset);
    requireThat(asset, 'Choose an existing asset.', 404);
    return { asset, plan: current.plan };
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
        action === 'generate' ? req.provider : ['build', 'edit'].includes(action) ? 'blender' : null;
      requireThat(!tool || enabled(plan, tool), 'Turn on this tool in project plugins before using it.', 403);
      const isModel = asset.kind === 'model';
      const picture = asset.kind === 'image' || asset.kind === 'sprite';
      const policy = visibility(plan);
      const sending = action === 'generate' || action === 'handoff';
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
      requireThat(
        !req.directionImage || (guide?.blob && !req.includeImage),
        'Choose one available reference.',
        409,
      );
      const reference = req.directionImage ? guide.blob : req.includeImage ? asset.reference : undefined;
      requireThat(
        !reference || !policy.media.has(reference),
        'Human-only images cannot be sent to an agent.',
        403,
      );
      const prompt = artPrompt(req.prompt ?? '', guide);
      requireThat(prompt.length <= 8192, 'Shorten the prompt or disable the art direction.', 413);
      const image = reference ? store.image(project, reference) : undefined;
      const files = { 'BRIEF.md': Buffer.from(prompt) };
      if (image) files['reference.png'] = image;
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
        const receipt = JSON.parse(readFile(receiptPath(project, req.ticket), 48000));
        requireThat(
          receipt.asset === asset.id && receipt.project === project && receipt.ticket === req.ticket,
          'Choose the original asset.',
          409,
        );
        requireThat(
          (isModel && receipt.provider === 'blender') || (picture && receipt.provider === 'agy'),
          'The asset kind changed.',
          409,
        );
        const root = pathFor(req.ticket),
          file = join(root, isModel ? 'candidate.glb' : 'candidate.png');
        requireThat(
          existsSync(root) &&
            lstatSync(root).isDirectory() &&
            !lstatSync(root).isSymbolicLink() &&
            existsSync(file) &&
            lstatSync(file).nlink === 1,
          'Save the candidate in its working folder first.',
          409,
        );
        const data = readFile(file, isModel ? modelLimit : imageLimit);
        const result = isModel ? saveModel(store.folder(project), data) : store.putImage(project, data);
        requireThat(
          !asset.versions.some((v) => v.blob === result.blob),
          'That candidate is already in the library.',
          409,
        );
        return { ...result, source: receipt.provider, prompt: receipt.prompt, reference: receipt.reference };
      }
      const ticket = randomUUID(),
        root = pathFor(ticket);
      const launch = async (provider) => {
        mkdirSync(root, { mode: 0o700 });
        if (provider === 'agy') {
          for (const [key, data] of Object.entries(files)) oneFile(join(root, key), data);
          await launcher(root);
        } else {
          const version = asset.versions.find((v) => v.id === req.version);
          requireThat(isModel && version, 'Choose a model version.');
          await openBlender(root, loadModel(store.folder(project), version.blob));
        }
        writeAtomic(
          receiptPath(project, ticket),
          JSON.stringify({
            project,
            ticket,
            asset: asset.id,
            provider,
            prompt: prompt || asset.brief,
            reference,
          }),
        );
        return { ticket, folder: root };
      };
      if (action === 'edit') return await launch('blender');
      requireThat(picture, 'Choose an image or sprite asset.');
      const input = { purpose: asset.kind, prompt, images: image ? [{ bytes: image }] : [] };
      const provider =
        req.provider === 'gemini'
          ? gemini
          : req.provider === 'agy'
            ? { available: () => true, artwork: () => launch('agy') }
            : jobs.agent;
      const result = await jobs.artwork(project, req.requestId, input, signal, provider);
      if (req.provider === 'agy') return result;
      signal.throwIfAborted();
      lookup(project, req);
      if (req.provider === 'gemini' && result.encoded)
        return { encoded: result.encoded, media: result.media };
      return store.putImage(project, result);
    } finally {
      busy.delete(project);
    }
  }
  return { run, status };
}
