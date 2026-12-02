import { readFileSync } from 'node:fs';
const js = readFileSync('dashboard/app.js', 'utf8');
const lines = js.split('\n');

// 1. getElementById cost
const gi = js.split('document.getElementById(').length - 1;
console.log('getElementById x' + gi, '=', gi * 24, 'bytes; helper would save ~', gi * 24 - 70);

// 2. static visible literals >= 12 with line numbers (single-line, no concat on that line)
const re = /'([^'\n]{12,})'/g;
lines.forEach((l, i) => {
  if (l.includes('+')) return; // skip concat lines
  let m; re.lastIndex = 0;
  while ((m = re.exec(l))) {
    const t = m[1];
    if (!/[a-z] [a-z]/i.test(t)) continue; // want phrases
    console.log('L' + (i + 1), t.length, JSON.stringify(t));
  }
});

// 3. repeated CSS selector prefixes
const css = readFileSync('dashboard/app.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const sels = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim().replace(/\s+/g, ' ')).filter((s) => s && !s.startsWith('@'));
const groups = new Map();
for (const s of sels) {
  const parts = s.split(',').map((x) => x.trim());
  for (const p of parts) {
    const k = p.replace(/[:.][\w-]+.*/g, (x) => x[0]); // rough
    groups.set(p, (groups.get(p) || 0) + 1);
  }
}
const dup = [...groups.entries()].filter(([, n]) => n > 1).sort((a, b) => b[0].length * (b[1] - 1) - a[0].length * (a[1] - 1));
console.log('--- repeated selectors ---');
for (const [s, n] of dup.slice(0, 25)) console.log(n, JSON.stringify(s));
