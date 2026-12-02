import { readFileSync } from 'node:fs';
const css = readFileSync('dashboard/app.css', 'utf8');
const js = readFileSync('dashboard/app.js', 'utf8') + readFileSync('dashboard/index.html', 'utf8');

// 1. CSS comments other than the stamp
const commentRe = /\/\*[\s\S]*?\*\//g;
let m;
while ((m = commentRe.exec(css))) {
  const t = m[0];
  if (/Hallmark/.test(t)) continue;
  console.log('CSS COMMENT', t.length, JSON.stringify(t.slice(0, 90)));
}

// 2. class selectors never referenced
const classRe = /\.(-?[_a-zA-Z][\w-]*)/g;
const seen = new Map();
while ((m = classRe.exec(css))) {
  const c = m[1];
  seen.set(c, (seen.get(c) || 0) + 1);
}
let waste = 0;
for (const [c, n] of seen) {
  const used = js.includes(c);
  if (!used) {
    // find the rule text length
    const ruleRe = new RegExp('[^{}]*\\.' + c + '[^{}]*\\{[^}]*\\}', 'g');
    let r, len = 0;
    while ((r = ruleRe.exec(css))) len += r[0].length;
    console.log('UNUSED CLASS .'+c, 'rules~'+len, 'count'+n);
    waste += len;
  }
}
console.log('unused class bytes ~', waste);
