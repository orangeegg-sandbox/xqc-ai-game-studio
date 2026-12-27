import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { harbourKit } from './harbour-kit.mjs';

const path = resolve(process.argv[2] ?? '../.studio/Lantern-Harbour.zip');
const kit = harbourKit();
writeFileSync(path, kit, { flag: 'wx', mode: 0o600 });
console.log('Saved the Studio design and game folder', path, kit.length);
