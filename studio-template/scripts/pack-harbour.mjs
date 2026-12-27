import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { harbourKit } from './harbour-kit.mjs';

const path = resolve(process.argv[2] ?? '../.studio/Lantern-Harbour.zip');
const kit = harbourKit();
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, kit, { flag: 'wx', mode: 0o600 });
console.log('Saved the Studio design and game folder', path, kit.length);
