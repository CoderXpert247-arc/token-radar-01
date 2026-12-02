const fs = require('fs');
const p = 'C:/Users/HP/makefun/radar-repo/_sim/verdicts.json';
const v = JSON.parse(fs.readFileSync(p, 'utf8'));
v.push(
  { game: 'ourprior', order: 'ours=A', verdict: 'A', oursLabel: 'A', margin: 3, reason: 'crit 1: A screens reconcile end to end (lanes 758/758, eleven-step plan sums to stated cost), B plan moves $250 against a verdict computed on $1,000' },
  { game: 'ourprior', order: 'ours=B', verdict: 'B', oursLabel: 'B', margin: 3, reason: 'crit 2: B states full formula with coefficients plus LOO/walk-forward and Brier tables, A only factor chips and headline miss figures' }
);
fs.writeFileSync(p, JSON.stringify(v, null, 1));
console.log('wrote', v.length);
