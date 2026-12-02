import { readFileSync } from 'node:fs';
const s = readFileSync('dashboard/app.css', 'utf8');
const lines = s.split('\n');
let blank = 0, dbl = 0, trail = 0, longest = [];
lines.forEach((l, i) => {
  if (!l.trim()) blank++;
  if (/ {2,}(?=[^ ])/.test(l)) { dbl++; console.log('DBLSPACE', i + 1, JSON.stringify(l.slice(0, 120))); }
  if (/[ \t]+$/.test(l)) { trail++; console.log('TRAILWS', i + 1, JSON.stringify(l)); }
  longest.push([Buffer.byteLength(l), i + 1]);
});
longest.sort((a, b) => b[0] - a[0]);
console.log('blank lines', blank, 'double-space lines', dbl, 'trailing ws', trail);
console.log('longest lines:');
for (const [n, ln] of longest.slice(0, 8)) console.log(' ', ln, n, JSON.stringify(lines[ln - 1].slice(0, 140)));
