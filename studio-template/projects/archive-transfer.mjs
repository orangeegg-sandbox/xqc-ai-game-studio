import { Worker } from 'node:worker_threads';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';
import { z } from 'zod';
import { id } from './model.mjs';
import { requireThat, StudioError } from './files.mjs';
import { portableLimit } from './archive-limits.mjs';

const operation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('review'), revision: id, versions: z.boolean(), chats: z.boolean() }),
  z.strictObject({ action: z.literal('download'), ticket: id }),
]);
const stale = 'The project or archive changed. Review it again.';
const expires = () => Date.now() + 300000;

async function receive(req) {
  requireThat(req.headers['content-type'] === 'application/zip', 'Choose a .studio.zip file.', 415);
  const size = Number(req.headers['content-length']);
  requireThat(
    Number.isSafeInteger(size) && size > 0 && size <= portableLimit,
    'Choose a project archive up to 384 MiB.',
    413,
  );
  // Browser Blob requests include the exact length. Transfer the one bounded
  // allocation to the worker instead of copying large chunks several times.
  const input = new Uint8Array(size);
  let sent = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    requireThat(sent + chunk.length <= size, 'The archive transfer was interrupted.', 400);
    input.set(chunk, sent);
    sent += chunk.length;
  }
  requireThat(sent === size, 'The archive transfer was interrupted.', 400);
  return input;
}

function work(root, req) {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new StudioError('Check the project files and try the archive again.', 422));
    const worker = new Worker(new URL('./archive-worker.mjs', import.meta.url), {
      execArgv: [],
      env: {},
      workerData: { root, ...req },
      transferList: req.input ? [req.input.buffer] : [],
    });
    worker.once('error', failed);
    worker.once('exit', failed);
    worker.once('message', ({ result, error, status }) => {
      if (error) reject(new StudioError(error, status));
      else resolve(result);
    });
  });
}

export function archiveTransfer(store) {
  const root = dirname(store.base);
  let active = false;
  // Bound peak memory across sessions, including a large file still arriving.
  async function one(fn) {
    requireThat(!active, 'Another archive is in progress. Try again when it finishes.', 409);
    active = true;
    try {
      return await fn();
    } finally {
      active = false;
    }
  }
  function exporting(session, project, data, ready) {
    return one(async () => {
      const op = operation.parse(data);
      const binding = store.linked(project);
      const prior = session.archiveExport;
      delete session.archiveExport;
      ready();
      let result;
      if (op.action === 'review') {
        result = await work(root, { project, options: op });
        const ticket = randomUUID();
        session.archiveExport = {
          project,
          binding,
          ticket,
          options: op,
          expires: expires(),
          fingerprint: result.fingerprint,
        };
        result = { ...result.summary, ticket };
      } else {
        requireThat(
          prior?.ticket === op.ticket &&
            prior.expires > Date.now() &&
            prior.project === project &&
            prior.binding === binding,
          stale,
          409,
        );
        result = await work(root, { project, options: prior.options, expected: prior.fingerprint });
      }
      ready();
      requireThat(store.linked(project) === binding, stale, 409);
      return result;
    });
  }
  function importing(session, req, approved) {
    return one(async () => {
      const prior = session.archiveImport;
      delete session.archiveImport;
      if (approved) requireThat(prior?.ticket === approved && prior.expires > Date.now(), stale, 409);
      const input = await receive(req);
      if (approved) {
        requireThat(prior.expires > Date.now(), stale, 409);
        return work(root, { input, expected: prior.fingerprint });
      }
      const { summary, fingerprint } = await work(root, { input });
      const ticket = randomUUID();
      session.archiveImport = { ticket, fingerprint, expires: expires() };
      return { ...summary, ticket };
    });
  }
  // Existing quick backup / conflict recovery can include unsaved edits. It
  // cannot opt into chat, versions or any other stored data from the host.
  const draft = (project, plan) => one(() => work(root, { project, options: { draft: plan } }));
  return { exporting, importing, draft };
}
