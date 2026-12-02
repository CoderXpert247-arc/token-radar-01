import { readFileSync } from 'node:fs';
const s = readFileSync('dashboard/app.js', 'utf8');
const lines = s.split('\n');
let commentBytes = 0, commentLines = 0, blockish = 0;
const samples = [];
for (const l of lines) {
  const t = l.trim();
  if (t.startsWith('//')) {
    commentBytes += Buffer.byteLength(l) + 1;
    commentLines++;
    if (samples.length < 40) samples.push(t);
  }
}
console.log('line comments:', commentLines, 'bytes:', commentBytes);
// inline trailing comments
let inline = 0;
for (const l of lines) {
  const i = l.indexOf('  // ');
  if (i >= 0 && !l.trim().startsWith('//')) { inline += Buffer.byteLength(l) - i; console.log('inline:', JSON.stringify(l.trim().slice(0, 90))); }
}
console.log('inline bytes:', inline);
console.log(samples.join('\n'));
