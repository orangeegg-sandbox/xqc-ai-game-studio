// Run in a fresh extracted custom capture kit. Only the fixed adjacent input
// names are read, and an existing report is never replaced.
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { createReport } from './capture.mjs';

function read(name, limit = 131072) {
  const url = new URL(name, import.meta.url);
  const file = lstatSync(url);
  if (!file.isFile() || file.nlink !== 1 || file.size > limit) throw Error('Check ' + name);
  return readFileSync(url);
}
const json = (name) =>
  JSON.parse(
    read(name)
      .toString('utf8')
      .replace(/^\uFEFF/, ''),
  );
const request = json('request.json');
const actual = json('observed.json');
const report = await createReport(
  request,
  actual.scene,
  read('capture.png', 8 * 1024 * 1024),
  actual.values,
  actual.source,
);
writeFileSync(new URL('report.json', import.meta.url), JSON.stringify(report, null, 2) + '\n', {
  flag: 'wx',
});
console.log('In Studio, choose report.json and capture.png together.');
