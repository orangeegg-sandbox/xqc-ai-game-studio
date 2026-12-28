import { parentPort, workerData } from 'node:worker_threads';
import { StudioError } from './files.mjs';
import { createStore } from './store.mjs';
import { prepareArchive, readArchive } from './project-archive.mjs';
import { InlineLimit } from './archive-media.mjs';

function backup(store, project, plan) {
  try {
    const json = JSON.stringify(store.backup(project, plan));
    return { bytes: new TextEncoder().encode(json), inline: true };
  } catch (error) {
    if (!(error instanceof InlineLimit)) throw error;
    return prepareArchive(store, project, { draft: plan });
  }
}

// Large media validation, ZIP assembly and disk writes run off the local
// service's event loop. No credentials or provider clients enter this worker.
try {
  const { root, project, options, input, expected } = workerData;
  const store = createStore(root);
  const result = input
    ? readArchive(store, input, expected)
    : 'draft' in options
      ? backup(store, project, options.draft)
      : prepareArchive(store, project, options, expected);
  parentPort.postMessage({ result }, result.bytes ? [result.bytes.buffer] : []);
} catch (error) {
  const problem =
    error instanceof StudioError
      ? error
      : error.code === 'ENOSPC'
        ? new StudioError('Not enough disk space to restore this project.', 507)
        : new StudioError('Check the project files and try the archive again.', 422);
  parentPort.postMessage({ error: problem.message, status: problem.status });
}
