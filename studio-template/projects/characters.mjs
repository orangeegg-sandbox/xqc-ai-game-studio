import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { zipSync } from 'fflate';
import { z } from 'zod';
import { aseprite, extension } from './aseprite.mjs';
import { findVersion, sheetMeta } from './sprite-sheet.mjs';
import { retimeSource, checkAtlas, nativeBytes, putSource, sourceLimit } from './sprite-files.mjs';
import { digest, directory, pngInfo, readFile, requireThat, writeAtomic } from './files.mjs';
import { artGuide, artPrompt, artRules } from './art-direction.mjs';
import { visibility } from './audience.mjs';
import { imageProvider, assetService } from './asset-service.mjs';
import { hash, id, slotSchema } from './model.mjs';

const reference = readFileSync(new URL('../public/hotaru-poses.png', import.meta.url));
const color = z
  .string()
  .regex(/^[0-9a-f]{6}$/i)
  .nullable()
  .default(null);
const generate = z.strictObject({
  revision: id,
  character: id.optional(),
  slot: slotSchema,
  name: z.string().trim().min(1).max(64),
  art: hash.optional(),
  reference: hash.optional(),
  accent: color,
  cloth: color,
});
const author = z.strictObject({
  provider: imageProvider.default('codex'),
  ticket: id.optional(),
  revision: id,
  requestId: id,
  slot: slotSchema,
  consent: z.literal(true),
  reference: hash.optional(),
  prompt: z.string().trim().min(1).max(1800),
  direction: id.optional(),
  exception: z.boolean().optional(),
});
const versionAction = z.strictObject({ revision: id, version: id });
const equip = z.strictObject({ revision: id, slot: slotSchema, version: id.nullable(), reviewId: id });

export function characterService(
  store,
  games,
  jobs,
  { spriteTool = aseprite, assets = assetService(store, jobs) } = {},
) {
  const working = new Set();
  function get(project, revision) {
    const item = store.get(project);
    requireThat(item.revision === revision, '企劃已更新。請重開最新版本，原有素材保持不變。', 409);
    return item;
  }
  function versionOf(item, key) {
    const asset = findVersion(item.plan, id.parse(key));
    requireThat(asset, '這份企劃找不到指定的角色版本。', 404);
    return asset;
  }
  function workDir(project, key, create = true) {
    const base = join(store.controls(project), 'aseprite');
    if (!create && !existsSync(base)) return;
    const dir = join(directory(base), id.parse(key));
    if (!create && !existsSync(dir)) return;
    return directory(dir);
  }
  function changed(character, bytes) {
    const hash = digest(bytes);
    return !character.versions.some((v) => v.native === hash);
  }
  function inspect(project, key) {
    const { character, version } = versionOf(store.get(project), key);
    // After one sync the selected version changes, but the artist can keep
    // editing the original window. Prefer the selected copy, then newer ones.
    const candidates = [version, ...character.versions.filter((v) => v !== version).reverse()];
    for (const v of candidates) {
      const dir = workDir(project, v.id, false);
      if (!dir) continue;
      const file = join(dir, 'edit.aseprite');
      if (!existsSync(file) || !changed(character, readFile(file, sourceLimit))) continue;
      const marker = join(dir, 'studio-ready.txt');
      const pending =
        existsSync(marker) &&
        lstatSync(marker).mtimeMs >= lstatSync(file).mtimeMs &&
        readFile(marker, 96).toString() === v.id;
      return { edited: true, pending, version: v.id };
    }
    return { pending: false, edited: false };
  }
  async function status() {
    return { ...(await spriteTool.status()), ai: !!jobs.agent.artwork && jobs.agent.available() };
  }
  const artworkInfo = (project, key) =>
    join(directory(join(store.controls(project), 'character-art')), hash.parse(key) + '.json');
  async function generateArt(project, body, signal) {
    const req = author.parse(body);
    const { plan } = get(project, req.revision);
    const guide = req.direction ? artGuide(plan) : undefined;
    requireThat(
      !req.direction || guide?.id === req.direction,
      'The art direction changed. Reopen the prompt.',
      409,
    );
    requireThat(
      !req.reference || !visibility(plan).media.has(req.reference),
      'Human-only images cannot be sent to an agent.',
      403,
    );
    const images = req.reference ? [{ bytes: store.image(project, req.reference) }] : [];
    const constraints = artRules(plan, req.prompt, 'Character');
    requireThat(req.ticket || !!constraints.conflicts.length === !!req.exception, 'Review the project rule for this request.', 409);
    const result = await assets.image(
      project,
      req,
      { slot: req.slot, prompt: artPrompt(req.prompt, guide, constraints), images },
      'character:' + req.slot,
      signal,
    );
    if (!result.blob) return result;
    const { blob } = result;
    writeAtomic(
      artworkInfo(project, blob),
      JSON.stringify({
        reference: req.ticket ? result.reference : req.reference,
        prompt: req.ticket ? result.prompt : req.prompt,
        provider: req.provider,
      }),
    );
    return { art: blob };
  }
  async function operate(project, action, body, signal) {
    requireThat(!working.has(project), '角色素材正在處理，請稍候。', 409);
    working.add(project);
    try {
      signal.throwIfAborted();
      if (action === 'bundle') {
        const { revision } = z.strictObject({ revision: id }).parse(body);
        const item = get(project, revision);
        const sprites = (item.plan.sprites ??= {
          characters: [],
          equipped: { traveler: null, keeper: null },
        });
        const missing = games
          .bundled(project)
          .filter((v) => !sprites.characters.some((c) => c.slot === v.slot));
        requireThat(
          missing.length && sprites.characters.length + missing.length <= 80,
          'The bundled characters are already available.',
          409,
        );
        const art = store.putImage(project, reference).blob;
        for (const { slot, sheet, source, times, layers } of missing) {
          sprites.characters.push({
            id: randomUUID(),
            name: slot === 'traveler' ? '燈旅人 · Akari' : '燈婆婆',
            slot,
            versions: [
              {
                id: randomUUID(),
                created: Date.now(),
                art,
                atlas: store.putImage(project, sheet).blob,
                native: putSource(store.folder(project), slot, source),
                times,
                layers,
                origin: 'local',
                layout: 'hotaru',
                accent: null,
                cloth: null,
              },
            ],
          });
        }
        signal.throwIfAborted();
        return games.describe(store.save(project, revision, item.plan));
      }
      if (action === 'art') return await generateArt(project, body, signal);
      if (action === 'apply' || action === 'preview') {
        const { revision, reviewId, slot, version } = equip.parse(body);
        return await games.capture(project, { revision, reviewId }, signal, {
          slot,
          version,
          preview: action === 'preview',
        });
      }
      const input = action === 'generate' ? generate.parse(body) : versionAction.parse(body);
      const item = get(project, input.revision);
      const plan = item.plan;
      const sprites = (plan.sprites ??= { characters: [], equipped: { traveler: null, keeper: null } });
      let who, version, output;
      if (action === 'generate') {
        const { name, slot, art, character, accent, cloth } = input;
        const image = art ? store.image(project, art) : reference;
        if (input.reference) store.image(project, input.reference);
        const { width, height } = pngInfo(image);
        requireThat(width >= 12 && height >= 24, '原稿太小，請使用清晰的全身像。', 422);
        who = sprites.characters.find((c) => c.id === character);
        requireThat(!character || who?.slot === slot, '請選擇相同類型的角色。', 409);
        if (!who) {
          requireThat(sprites.characters.length < 80, '角色數量已達上限。');
          who = { id: randomUUID(), name, slot, versions: [] };
          sprites.characters.push(who);
        }
        const layout = art ? 'custom' : 'hotaru';
        output = await spriteTool.convert({ image, slot, layout, accent, cloth, signal });
        const info = art && artworkInfo(project, art);
        const ai = info && existsSync(info) ? JSON.parse(readFile(info, 16000)) : undefined;
        version = {
          origin: ai ? (ai.provider ?? 'codex') : 'local',
          art: store.putImage(project, image).blob,
          layout,
          accent,
          cloth,
          reference: ai?.reference ?? input.reference,
          prompt: ai?.prompt,
        };
      } else {
        const asset = versionOf(item, input.version);
        who = asset.character;
        const prior = asset.version;
        if (action === 'timing') {
          const draft = plan.timings?.find((d) => d.version === prior.id);
          requireThat(
            draft && draft.times.some((t, i) => prior.times[i] !== t),
            'Change the clip timing first.',
            409,
          );
          const source = retimeSource(
            nativeBytes(store.folder(project), who.slot, prior.native),
            who.slot,
            draft.times,
          );
          output = {
            sheet: store.image(project, prior.atlas),
            source,
            layers: prior.layers,
            times: draft.times,
          };
          version = { ...prior, origin: 'timing' };
          plan.timings = plan.timings.filter((d) => d !== draft);
        } else {
          const dir = workDir(project, prior.id);
          const file = join(dir, 'edit.aseprite');
          if (action === 'edit') {
            if (!existsSync(file))
              writeAtomic(file, nativeBytes(store.folder(project), who.slot, prior.native));
            else readFile(file, sourceLimit);
            writeAtomic(
              join(dir, 'studio-link.json'),
              JSON.stringify({ format: 'studio-character-edit-v1', id: prior.id, slot: who.slot }),
            );
            await spriteTool.open(file);
            return { opened: true };
          }
          requireThat(action === 'sync' && existsSync(file), '請先從 Studio 開啟 Aseprite 工作副本。', 409);
          const doc = readFile(file, sourceLimit);
          requireThat(changed(who, doc), '尚未有新修改，請先在 Aseprite 儲存。', 409);
          output = await spriteTool.convert({ slot: who.slot, document: doc, signal });
          requireThat(
            digest(readFile(file, sourceLimit)) === digest(doc),
            '轉換期間工作副本已更新，請重新同步。',
            409,
          );
          version = { ...prior, origin: 'aseprite' };
        }
      }
      signal.throwIfAborted();
      get(project, input.revision);
      requireThat(who.versions.length < 48, '這個角色已有 48 版，請新增角色。', 409);
      checkAtlas(output.sheet, who.slot);
      const v = {
        ...version,
        id: randomUUID(),
        created: Date.now(),
        native: putSource(store.folder(project), who.slot, output.source),
        layers: output.layers,
        times: output.times,
        atlas: store.putImage(project, output.sheet).blob,
      };
      who.versions.push(v);
      const saved = store.save(project, input.revision, plan);
      return { project: games.describe(saved), character: who.id, version: v.id };
    } finally {
      working.delete(project);
    }
  }
  function download(project, key, kind) {
    const { character, version: v } = versionOf(store.get(project), key);
    const { slot } = character;
    const png = store.image(project, v.atlas);
    const native = nativeBytes(store.folder(project), slot, v.native);
    checkAtlas(png, slot);
    const json = Buffer.from(JSON.stringify(sheetMeta(slot, v.times, v.layers), null, 2));
    const media = { png, json, aseprite: native };
    if (kind === 'zip')
      return Buffer.from(
        zipSync({
          ['sprites/' + slot + '.png']: png,
          ['sprites/' + slot + '.json']: json,
          ['design/' + slot + '.aseprite']: native,
          'design/poses.png': store.image(project, v.art),
        }),
      );
    return media[kind];
  }
  return { status, inspect, operate, download, extension, busy: (project) => working.has(project) };
}
