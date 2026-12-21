import { sources } from '../library/catalog.mjs';
import { lookup } from '../library/lookup.mjs';

const usage = `Search local reference material. Omit the collection to search all three.

  node scripts/library.mjs [texel|blueprint|web] <keywords...>
  node scripts/library.mjs [texel|blueprint|web] --read <entry-id>

All words must match. Try "water reflection", "鏡頭震動" or "無障礙".
Use --read with the collection and ID shown in a result to read its full text.`;

try {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help')) console.log(usage);
  else {
    const collection = Object.hasOwn(sources, args[0]) ? args.shift() : undefined;
    const read = args[0] === '--read';
    if (read && args.length !== 2) throw Error(usage);
    console.log(lookup(read ? { collection, id: args[1] } : { collection, query: args.join(' ') }));
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
