const fs = require('fs');
const p = 'C:/Users/HP/makefun/radar-repo/_sim/verdicts.json';
const v = JSON.parse(fs.readFileSync(p, 'utf8'));
v.push(
  { game: 'beni-1997', order: 'ours=A', verdict: 'A', oursLabel: 'A', margin: 3, reason: 'crit 2: A implied-value formula folds TVL/age/growth, B launchValue x launchOdds uses only TVL and years listed' },
  { game: 'beni-1997', order: 'ours=B', verdict: 'A', oursLabel: 'B', margin: 3, reason: 'crit 2: A shows full implied-value arithmetic matching its table, B formula line cut off at age= and detail never restates the figure' },
  { game: 'nous-tree', order: 'ours=A', verdict: 'A', oursLabel: 'A', margin: 3, reason: 'crit 3: A detail lists eleven numbered steps priced in dollars and minutes, B shows verdicts and tags with no per-step costs' },
  { game: 'nous-tree', order: 'ours=B', verdict: 'B', oursLabel: 'B', margin: 3, reason: 'crit 3: B detail lays out 11-step farm plan with per-step dollars/fees/minutes, A shows only verdict slogans' }
);
fs.writeFileSync(p, JSON.stringify(v, null, 1));
console.log('wrote', v.length);
