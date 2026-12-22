import { writeFileSync } from 'node:fs';
import { extension } from '../projects/aseprite.mjs';

const target = new URL('../aseprite/Studio-Characters.aseprite-extension', import.meta.url);
writeFileSync(target, extension());
console.log('Studio Characters extension ready.');
