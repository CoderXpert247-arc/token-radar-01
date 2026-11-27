import { readFileSync } from 'node:fs';

const rows = JSON.parse(readFileSync('out/board.json', 'utf8')).rows;
const bad = [];
let maxLen = 0;
let steps = 0;
for (const r of rows) {
  if (r.farm_steps.length < 3 || r.farm_steps.length > 12) bad.push(`${r.slug} count ${r.farm_steps.length}`);
  for (const s of r.farm_steps) {
    steps++;
    maxLen = Math.max(maxLen, s.length);
    if (s.length < 20 || s.length > 600) bad.push(`${r.slug} len ${s.length}`);
    if (!s.includes(' Cost: ')) bad.push(`${r.slug} nocost: ${s.slice(0, 70)}`);
    if (!s.includes('. Time: ')) bad.push(`${r.slug} notime: ${s.slice(0, 70)}`);
  }
}

// The exact splitStep from dashboard/app.js.
function splitStep(s) {
  var at = s.indexOf(' Cost: ');
  if (at < 0) return { text: s, cost: '', time: '' };
  var rest = s.slice(at + 7);
  var tAt = rest.indexOf('. Time: ');
  if (tAt < 0) return { text: s.slice(0, at), cost: rest.replace(/\.$/, ''), time: '' };
  return { text: s.slice(0, at), cost: rest.slice(0, tAt), time: rest.slice(tAt + 8).replace(/\.$/, '') };
}
let noChip = 0;
const samples = [];
for (const r of rows) {
  for (const s of r.farm_steps) {
    const p = splitStep(s);
    if (!p.cost || !p.time) {
      noChip++;
      if (samples.length < 3) samples.push(`${r.slug}: ${JSON.stringify(p)}`);
    }
  }
}

const html = readFileSync('out/dashboard/index.html', 'utf8');
const lede = (html.match(/<p class="lede">([^<]+)/) ?? [, ''])[1];

console.log(`rows ${rows.length}, steps ${steps}, max step length ${maxLen}`);
console.log(`gate/coverage problems: ${bad.length}`, bad.slice(0, 8));
console.log(`steps missing a cost or time chip: ${noChip}`, samples);
console.log(`old false claim still present: ${html.includes('at or above the snapshot')}`);
console.log(`lede: ${lede}`);
