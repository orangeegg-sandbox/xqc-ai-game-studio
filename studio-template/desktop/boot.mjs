import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { channel } from 'node:diagnostics_channel';
import { isAbsolute } from 'node:path';
import { createDesktop } from './service.mjs';

// The inherited pipe is the only control channel. Secrets and user paths
// never appear in process arguments or in the WebView's address bar.
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
const send = (value) => process.stdout.write(JSON.stringify(value) + '\n');
let running,
  starting = false,
  closing = false,
  dialog;

function choose(signal, purpose) {
  if (closing || signal.aborted || dialog) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = randomUUID();
    const cancel = () => finish(null);
    function finish(path) {
      signal.removeEventListener('abort', cancel);
      dialog = undefined;
      resolve(path);
    }
    dialog = { id, finish };
    signal.addEventListener('abort', cancel, { once: true });
    send({ type: 'folder', id, purpose: purpose ?? 'new' });
  });
}

function stop(code = 0) {
  if (closing) return;
  closing = true;
  dialog?.finish(null);
  running?.close();
  lines.close();
  process.stdin.pause();
  process.exitCode = code;
  // Background provider or preview cleanup must not orphan the service.
  setTimeout(() => process.exit(code), 1400).unref();
}

lines.on('line', async (line) => {
  try {
    const data = JSON.parse(line);
    if (data.type === 'stop') return stop();
    if (data.type === 'folder' && dialog?.id === data.id && dialog) {
      dialog.finish(typeof data.path === 'string' && isAbsolute(data.path) ? data.path : null);
      return;
    }
    if (starting || closing || data.type !== 'start') return;
    if (
      !isAbsolute(data.storage) ||
      !Number.isInteger(data.port) ||
      (data.port !== 0 && (data.port < 1024 || data.port > 65535))
    )
      throw Error();
    starting = true;
    if (data.offline === true) {
      // In the native smoke profile both host and guest are HTTP clients.
      // The packaged Node service should only accept incoming connections.
      channel('net.client.socket').subscribe(({ socket }) => {
        socket.destroy();
        send({ type: 'error' });
        stop(1);
      });
    }
    running = await createDesktop({
      storage: data.storage,
      version: data.version,
      choose,
      port: data.port,
      offline: data.offline === true,
    });
    if (closing) {
      running.close();
      return;
    }
    send({ type: 'ready', port: running.port, key: running.key });
  } catch {
    send({ type: 'error' });
    stop(1);
  }
});
lines.once('close', () => stop());
process.stdout.once('error', () => stop());
process.once('SIGTERM', () => stop());
process.once('SIGINT', () => stop());
