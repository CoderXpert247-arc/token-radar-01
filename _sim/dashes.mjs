import { readFileSync } from 'node:fs';
const files = ['dashboard/index.html', 'dashboard/app.css', 'dashboard/app.js', 'lib/model.ts', 'lib/stats.ts', 'main.ts'];
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (/[\u2014\u2013]/.test(l)) console.log(`${f}:${i + 1}: ${l.trim().slice(0, 150)}`);
  });
}
