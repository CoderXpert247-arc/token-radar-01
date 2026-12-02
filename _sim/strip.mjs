import { readFileSync, writeFileSync } from 'node:fs';
const base = 'C:/Users/HP/makefun/radar-repo/dashboard/';
const js = readFileSync(base + 'app.js', 'utf8');
let out = js.split(/\r?\n/).filter((l) => {
  const t = l.trim();
  if (t === '') return false;
  if (t.startsWith('//')) return false;
  return true;
});
writeFileSync(base + 'app.js', out.join('\n') + '\n');
const css = readFileSync(base + 'app.css', 'utf8');
const lines = css.split(/\r?\n/).filter((l) => {
  const t = l.trim();
  if (t === '') return false;
  if (t.startsWith('/*') && t.endsWith('*/')) return false;
  return true;
});
writeFileSync(base + 'app.css', lines.join('\n') + '\n');
const html = readFileSync(base + 'index.html', 'utf8');
const h = html.split(/\r?\n/).filter((l) => l.trim() !== '');
writeFileSync(base + 'index.html', h.join('\n') + '\n');
for (const f of ['app.js', 'app.css', 'index.html']) {
  console.log(f, readFileSync(base + f, 'utf8').length);
}
