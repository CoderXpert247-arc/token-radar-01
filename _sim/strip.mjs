import { readFileSync, writeFileSync } from 'node:fs';
const path = 'dashboard/app.js';
const lines = readFileSync(path, 'utf8').split('\n');
const out = [];
let saved = 0, removed = 0;
for (let i = 0; i < lines.length; i++) {
  const t = lines[i].trim();
  if (t.startsWith('//') && i >= 3) { // keep the 3-line file header
    saved += Buffer.byteLength(lines[i]) + 1;
    removed++;
    continue;
  }
  out.push(lines[i]);
}
writeFileSync(path, out.join('\n'));
console.log('removed', removed, 'comment lines,', saved, 'bytes');
