import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

// One metadata exchange in a fresh directory. No user messages, tools,
// project files or model turns. Callers supply a fixed control protocol.
export async function readControl(exe, args, env, start, receive) {
  const root = mkdtempSync(join(tmpdir(), 'studio-control-'));
  try {
    const child = spawn(exe, args, {
      cwd: root,
      env,
      windowsHide: true,
      shell: false,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const closed = new Promise((resolve) => {
      child.once('error', resolve);
      child.once('close', resolve);
    });
    const stop = () => {
      if (child.exitCode === null) child.kill();
    };
    const timer = setTimeout(stop, 12000);
    try {
      const write = (packet) => child.stdin.write(JSON.stringify(packet) + '\n');
      child.stdin.on('error', () => {});
      write(start);
      let size = 0;
      for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
        if ((size += line.length) > 1_500_000) break;
        if (!line.trim()) continue;
        const result = receive(JSON.parse(line), write);
        if (result !== undefined) return result;
      }
      throw Error('No metadata response.');
    } finally {
      clearTimeout(timer);
      child.stdin.end();
      stop();
      await closed;
    }
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
