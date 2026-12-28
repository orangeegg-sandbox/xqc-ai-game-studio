import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { StudioError } from './files.mjs';

// The picker runs on the machine that owns the files. No browser-supplied
// value is interpolated into a shell command or an executable name.
const picker = String.raw`
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition ([IO.File]::ReadAllText($env:STUDIO_PICKER_SOURCE))
[System.Windows.Forms.Application]::EnableVisualStyles()
$owner = [System.Windows.Forms.Form]::new()
try {
  $owner.TopMost = $true
  $owner.Text = $env:STUDIO_PICKER_TITLE
  $owner.FormBorderStyle = 'None'
  $owner.Opacity = 0
  $owner.Width = 1
  $owner.Height = 1
  $owner.StartPosition = 'CenterScreen'
  $owner.Show()
  $chosen = [ExplorerFolderPicker]::Show($owner.Handle, $owner.Text)
  if ($chosen) { [Console]::Write($chosen) }
} finally {
  $owner.Dispose()
}
`;

export const desktop = {
  choose:
    process.platform === 'win32'
      ? async (signal, purpose) => {
          const executable = join(
            process.env.SystemRoot,
            'System32',
            'WindowsPowerShell',
            'v1.0',
            'powershell.exe',
          );
          try {
            const title = purpose === 'engine'
              ? 'Studio - Choose an existing game folder'
              : purpose === 'studio'
                ? 'Studio - Choose an existing Studio project folder'
                : 'Studio - Choose a parent folder for the new project';
            const { stdout } = await promisify(execFile)(
              executable,
              ['-NoProfile', '-NonInteractive', '-STA', '-Command', picker],
              {
                windowsHide: true, timeout: 300000, maxBuffer: 16384, signal,
                env: {
                  ...process.env,
                  STUDIO_PICKER_SOURCE: fileURLToPath(new URL('../../desktop/ExplorerFolderPicker.cs', import.meta.url)),
                  STUDIO_PICKER_TITLE: title,
                },
              },
            );
            return stdout || null;
          } catch {
            if (signal?.aborted) return null;
            throw new StudioError('The folder picker could not open. Paste a folder path instead.', 409);
          }
        }
      : undefined,
  async reveal(path) {
    const program =
      process.platform === 'win32'
        ? join(process.env.SystemRoot, 'explorer.exe')
        : process.platform === 'darwin'
          ? '/usr/bin/open'
          : '/usr/bin/xdg-open';
    try {
      await new Promise((ok, fail) => {
        // Explorer itself is the requested interactive window. Hiding it
        // can silently open a folder with no visible view on Windows.
        const child = spawn(program, [path], { stdio: 'ignore', shell: false });
        child.once('error', fail);
        child.once('spawn', () => {
          child.unref();
          ok();
        });
      });
    } catch {
      throw new StudioError('Could not open the file manager. Copy the project path instead.', 409);
    }
  },
};
