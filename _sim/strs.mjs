import { readFileSync } from 'node:fs';
const s = readFileSync('dashboard/app.js', 'utf8');
const lines = s.split('\n');
const out = [];
const re = /'([^'\n\\]{20,})'|"([^"\n\\]{20,})"/g;
lines.forEach((l, i) => {
  let m;
  re.lastIndex = 0;
  while ((m = re.exec(l))) {
    const t = m[1] !== undefined ? m[1] : m[2];
    out.push([t.length, i + 1, t]);
  }
});
out.sort((a, b) => b[0] - a[0]);
let tot = 0;
for (const [l, ln, t] of out) { tot += l; console.log(ln, l, JSON.stringify(t)); }
console.log('COUNT', out.length, 'TOTAL', tot);
