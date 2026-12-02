import { readFileSync } from 'node:fs';
const appCss = readFileSync('dashboard/app.css', 'utf8');
const js = readFileSync('dashboard/app.js', 'utf8');
const html = readFileSync('dashboard/index.html', 'utf8');
const all = appCss + js + html;

// dead rules in base.css (classes/ids never used)
const src = appCss.replace(/\/\*[\s\S]*?\*\//g, '');
const re = /([^{}]+)\{([^{}]*)\}/g;
let m;
while ((m = re.exec(src))) {
  const sel = m[1].trim().replace(/\s+/g, ' ');
  const classes = [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((x) => x[1]);
  if (classes.length && classes.every((c) => !all.includes(c))) {
    console.log('BASE DEAD', Buffer.byteLength(sel + m[2]) + 4, JSON.stringify(sel));
  }
}
console.log('--- tokens unused ---');
const defRe = /(--[\w-]+)\s*:/g;
const defs = [];
while ((m = defRe.exec(appCss))) defs.push(m[1]);
const usage = appCss + js + html;
for (const d of defs) {
  const n = usage.split(d).length - 1;
  if (n === 0) console.log('UNUSED TOKEN', d);
  else if (n === 1) console.log('SINGLE-USE', d, JSON.stringify([...usage.matchAll(new RegExp('[^;{\\n]*' + d + '[^;}]*;?', 'g'))].map((x) => x[0].trim().slice(0, 90))));
}
