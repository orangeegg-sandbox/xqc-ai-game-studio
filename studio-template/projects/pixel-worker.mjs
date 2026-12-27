import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { StudioError } from './files.mjs';
import { makePixels } from './pixel-assets.mjs';

if (!isMainThread && workerData?.task === 'studio-pixels') {
  try {
    const result = makePixels(Buffer.from(workerData.bytes), workerData.options);
    parentPort.postMessage({ result });
  } catch (e) {
    parentPort.postMessage({ error: e instanceof StudioError ? e.message : 'Invalid image data.' });
  }
}

export function pixelWork(bytes, options, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pixel-worker.mjs', import.meta.url), {
      workerData: { task: 'studio-pixels', bytes, options },
      execArgv: [],
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: 144, maxYoungGenerationSizeMb: 32 },
    });
    let settled = false;
    const done = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (err) reject(err);
      else resolve(result);
      void worker.terminate();
    };
    const cancel = () => done(signal.reason);
    const failed = () => done(new StudioError('Could not process this image. Try a smaller PNG.', 422));
    const timer = setTimeout(failed, 20000);
    worker.once('message', ({ result, error }) => {
      if (error) done(new StudioError(error, 422));
      else done(null, options.action === 'inspect' ? result : Buffer.from(result));
    });
    worker.once('error', failed);
    worker.once('exit', failed);
    signal.addEventListener('abort', cancel, { once: true });
  });
}
