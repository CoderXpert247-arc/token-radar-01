import { readFileSync } from 'node:fs';
const css = readFileSync('dashboard/app.css', 'utf8');
const js = readFileSync('dashboard/app.js', 'utf8');
const html = readFileSync('dashboard/index.html', 'utf8');
const all = js + html;

// strip comments
const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
// split into rules (skip @media blocks by handling recursively-ish: treat @media content as rules too)
const rules = [];
const re = /([^{}]+)\{([^{}]*)\}/g;
let m;
while ((m = re.exec(src))) {
  const sel = m[1].trim().replace(/\s+/g, ' ');
  const body = m[2];
  if (!sel || sel.startsWith('@')) continue;
  rules.push([sel, body]);
}
let dead = 0;
for (const [sel, body] of rules) {
  // every class mentioned in the selector
  const classes = [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((x) => x[1]);
  const ids = [...sel.matchAll(/#([-\w]+)/g)].map((x) => x[1]);
  if (classes.length === 0 && ids.length === 0) continue;
  const missing = classes.filter((c) => !all.includes(c));
  const missingIds = ids.filter((i) => !all.includes(i));
  if (missing.length === classes.length || (classes.length === 0 && missingIds.length)) {
    const len = Buffer.byteLength(sel + body) + 4;
    dead += len;
    console.log('DEAD', len, JSON.stringify(sel.slice(0, 90)));
  } else if (missing.length) {
    console.log('PARTIAL', JSON.stringify(sel.slice(0, 90)), 'missing:', missing.join(','));
  }
}
console.log('dead bytes', dead);

// unused functions in app.js
const fnRe = /function\s+([A-Za-z_$][\w$]*)\s*\(/g;
const fns = [];
while ((m = fnRe.exec(js))) fns.push([m[1], m.index]);
console.log('--- functions ---');
for (const [name, idx] of fns) {
  const uses = js.split(name).length - 1;
  if (uses <= 1) console.log('UNUSED FN', name, 'at', idx);
}
