import { readFileSync } from 'node:fs';
const s = readFileSync('dashboard/app.js', 'utf8');
// find real string literals: quote pairs whose content has no quote and contains a space or comma-word
const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g;
const out = [];
let m;
while ((m = re.exec(s))) {
  const t = m[1] !== undefined ? m[1] : m[2];
  if (t.length >= 18 && /[,.:; ]/.test(t) && !/^\s*(function|return|var|if)\b/.test(t)) {
    const line = s.slice(0, m.index).split('\n').length;
    out.push([t.length, line, t]);
  }
}
out.sort((a, b) => b[0] - a[0]);
let tot = 0;
for (const [l, ln, t] of out) { tot += l; console.log(ln, l, JSON.stringify(t.slice(0, 100))); }
console.log('COUNT', out.length, 'TOTAL', tot);
