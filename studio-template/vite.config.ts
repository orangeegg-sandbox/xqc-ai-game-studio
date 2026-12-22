import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { libraryPlugin } from './library/server.mjs';
import { demoPreviews } from './demo/previews.mjs';
import { studioPlugin } from './projects/server.mjs';

const local = {
  host: '127.0.0.1',
  strictPort: true,
  cors: false,
  headers: {
    'Content-Security-Policy': "frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), clipboard-read=()',
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), libraryPlugin(), demoPreviews(), studioPlugin()],
  // A late ZIP dependency discovery can invalidate the first request when
  // live reload is intentionally disabled. Prebundle it at startup.
  optimizeDeps: { include: ['fflate'] },
  build: { assetsInlineLimit: 0 }, // Fonts must be same-origin resources under the offline CSP.
  // The browser never needs credentials or the host's project environment.
  envDir: false,
  server: {
    ...local,
    port: 5173,
    // Avoid the inline React refresh script under the same-origin script policy.
    hmr: false,
    fs: { strict: true, allow: ['.'] },
  },
  preview: { ...local, port: 4173 },
});
