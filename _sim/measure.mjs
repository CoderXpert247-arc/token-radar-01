import { readFileSync, readdirSync, statSync } from 'node:fs';
const dir = 'out/dashboard';
let total = 0;
for (const f of readdirSync(dir)) {
  if (!/\.(css|js|html)$/.test(f)) continue;
  const b = statSync(dir + '/' + f).size;
  total += b;
  console.log(f, b);
}
console.log('DASHBOARD TOTAL', total, 'MARGIN', 65536 - total);
// also compute the dossier text budget the way buildDossier does
const d = JSON.parse(readFileSync('out/dossier.json', 'utf8'));
const keys = Object.keys(d);
console.log('dossier keys', keys.join(','), 'bytes', statSync('out/dossier.json').size);
