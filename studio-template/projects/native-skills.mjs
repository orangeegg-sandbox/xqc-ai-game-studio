import { randomUUID } from 'node:crypto';
import { lstatSync, readdirSync, unlinkSync, writeFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { z } from 'zod';
import { digest, directory, locked, readFile, requireThat, StudioError, writeAtomic } from './files.mjs';
import { localDirectory } from './locations.mjs';
import { agentPlan } from './audience.mjs';
import { skillName } from './design.mjs';
import { skillMarkdown } from './project-skills.mjs';
import { safeDocument } from './chat-files.mjs';

const destination = z.enum(['.agents', '.claude']);
const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list') }),
  z.strictObject({ action: z.literal('read'), url: z.string().max(1024) }),
  z.strictObject({
    action: z.literal('preview'),
    revision: z.uuid(),
    name: skillName,
    destination,
    remove: z.boolean(),
  }),
  z.strictObject({ action: z.literal('apply'), ticket: z.uuid() }),
]);

// A web link is normally just a citation. Downloading a user-chosen public
// Markdown file is separate from saving, activating or copying it to disk.
export function githubMarkdown(input) {
  const valid = /^https:\/\/(?:github\.com|raw\.githubusercontent\.com)\/[a-z0-9._/-]+$/iu;
  const bad = 'Choose a public GitHub Markdown file or paste the reading.';
  requireThat(
    valid.test(input) &&
      !input
        .split('/')
        .slice(3)
        .some((p) => !p || p === '.' || p === '..'),
    bad,
  );
  const url = new URL(input);
  const parts = url.pathname.slice(1).split('/');
  if (url.hostname === 'github.com') {
    requireThat(['tree', 'blob'].includes(parts[2]), bad);
    if (parts[2] === 'tree') parts.push('SKILL.md');
    parts.splice(2, 1);
  }
  requireThat(parts.length >= 4 && /\.md$/iu.test(parts.at(-1)), bad);
  return 'https://raw.githubusercontent.com/' + parts.join('/');
}

export async function readSkillSource(input, fetchFile = fetch) {
  const url = githubMarkdown(input);
  try {
    const response = await fetchFile(url, {
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(12000),
    });
    requireThat(response.ok && response.body, 'Could not load that public Markdown file.', 422);
    const buffers = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      requireThat(size <= 96 * 1024, 'Choose a Markdown file under 96 KB.', 413);
      buffers.push(chunk);
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(buffers));
    requireThat(safeDocument(text), 'Choose a non-empty UTF-8 text file.');
    return { text };
  } catch (e) {
    if (e instanceof StudioError) throw e;
    throw new StudioError('Could not load that public Markdown file.', 422);
  }
}

const entry = z.strictObject({ destination, name: skillName, hash: z.string().regex(/^[0-9a-f]{64}$/u) });
const stat = (path) => lstatSync(path, { throwIfNoEntry: false });
const stale = 'The project or skill file changed. Review the preview again.';
const unsafe = 'Use a project skill folder without links or unrelated files.';
const filename = (spec) => [spec.destination, 'skills', spec.name, 'SKILL.md'].join('/');

function skillPath(root, spec, create = false) {
  let folder = root;
  for (const part of [spec.destination, 'skills', spec.name]) {
    folder = join(folder, part);
    if (create) directory(folder);
    const info = stat(folder);
    if (info)
      requireThat(
        info.isDirectory() &&
          !info.isSymbolicLink() &&
          relative(root, realpathSync.native(folder)) === relative(root, folder),
        unsafe,
        409,
      );
  }
  // Do not activate a pre-existing agents/openai.yaml or helper scripts.
  if (stat(folder))
    requireThat(
      readdirSync(folder).every((n) => n === 'SKILL.md'),
      unsafe,
      409,
    );
  return join(folder, 'SKILL.md');
}

function existing(root, spec) {
  const path = skillPath(root, spec);
  const info = stat(path);
  if (!info) return;
  requireThat(info.isFile() && !info.isSymbolicLink() && info.nlink === 1, unsafe, 409);
  const bytes = readFile(path, 128 * 1024);
  return { hash: digest(bytes), text: bytes.toString('utf8') };
}

// A portable design can contain a skill but can never grant permission to
// install, replace or remove one. Ownership receipts live in this profile.
function inventory(store, project) {
  const root = localDirectory(store.folder(project));
  requireThat(relative(homedir(), root) !== '', 'Choose a project folder outside the user profile root.');
  const key = digest(JSON.stringify([project, root, store.linked(project)]));
  const dir = join(store.base, '.skill-links');
  const path = join(dir, key + '.json');
  if (stat(dir)) localDirectory(dir);
  const records = stat(path)
    ? z
        .array(entry)
        .max(256)
        .parse(JSON.parse(readFile(path, 65536)))
    : [];
  return {
    root,
    records,
    write(list) {
      directory(dir);
      writeAtomic(path, JSON.stringify(z.array(entry).max(256).parse(list)));
    },
  };
}

function preview(store, project, spec) {
  const item = store.get(project);
  requireThat(item.revision === spec.revision, stale, 409);
  const { root, records } = inventory(store, project);
  const prior = records.find((r) => filename(r) === filename(spec));
  const file = existing(root, spec);
  requireThat(
    !file || (prior && file.hash === prior.hash),
    'A different SKILL.md already exists. Studio left it untouched.',
    409,
  );
  const skill = agentPlan(item.plan).intelligence?.skills?.find(
    (s) => s.name === spec.name && s.mode !== 'off',
  );
  requireThat(spec.remove ? prior : skill, 'Choose an enabled project skill or an installed copy.', 409);
  requireThat(
    spec.remove || !/[<>]/u.test(skill.description),
    'Remove angle brackets from the skill description before installing.',
    422,
  );
  requireThat(!store.firstSync(project) || spec.remove, 'Review and sync this linked project first.', 409);
  const next = spec.remove ? '' : skillMarkdown(skill);
  return { root, path: filename(spec), prior: file?.text ?? '', next, remove: spec.remove };
}

export function nativeSkills(store, session, project, input, fetchFile) {
  const req = request.parse(input);
  if (req.action === 'read') return readSkillSource(req.url, fetchFile);
  if (req.action === 'list') {
    const { root, records } = inventory(store, project);
    const skills = agentPlan(store.get(project).plan).intelligence?.skills ?? [];
    return records.map(({ destination, name, hash }) => {
      const spec = { destination, name };
      const skill = skills.find((s) => s.name === name && s.mode !== 'off');
      let state = 'changed';
      try {
        const disk = existing(root, spec);
        state = !disk
          ? 'missing'
          : disk.hash !== hash
            ? 'changed'
            : skill && digest(skillMarkdown(skill)) === hash
              ? 'installed'
              : 'outdated';
      } catch {
        /* An unrelated folder is never a write or removal target. */
      }
      return { ...spec, state, path: filename(spec) };
    });
  }
  if (req.action === 'preview') {
    delete session.skillPreview;
    const data = preview(store, project, req);
    const ticket = randomUUID();
    session.skillPreview = {
      ticket,
      project,
      spec: req,
      proof: digest(JSON.stringify(data)),
      expires: Date.now() + 300000,
    };
    return { ticket, ...data };
  }
  const pending = session.skillPreview;
  delete session.skillPreview;
  requireThat(
    pending?.ticket === req.ticket && pending.project === project && pending.expires > Date.now(),
    stale,
    409,
  );
  const spec = pending.spec;
  return locked(store.folder(project), () => {
    const data = preview(store, project, spec);
    requireThat(pending.proof === digest(JSON.stringify(data)), stale, 409);
    const { root, records, write } = inventory(store, project);
    const keep = records.filter((r) => filename(r) !== data.path);
    const path = skillPath(root, spec, !spec.remove);
    const verify = () => requireThat(existing(root, spec)?.hash === digest(data.prior), stale, 409);
    if (spec.remove) {
      if (data.prior) {
        verify();
        unlinkSync(path);
      }
      write(keep);
    } else {
      requireThat(keep.length < 256, 'Remove an older native copy first.');
      if (!data.prior) writeFileSync(path, data.next, { flag: 'wx', mode: 0o600 });
      else if (data.prior !== data.next) writeAtomic(path, data.next, { beforeReplace: verify });
      write([...keep, { name: spec.name, destination: spec.destination, hash: digest(data.next) }]);
    }
    return { path: data.path, removed: spec.remove };
  });
}
