const fs = require('fs');
const p = 'C:/Users/HP/makefun/radar-repo/_sim/verdicts.json';
const v = JSON.parse(fs.readFileSync(p, 'utf8'));
v.push(
  { game: 'nyx77', order: 'ours=A', verdict: 'B', oursLabel: 'A', margin: 2, reason: 'crit 4: B sortable with ten rows at a glance, A only filtering with three rows above the fold' },
  { game: 'nyx77', order: 'ours=B', verdict: 'A', oursLabel: 'B', margin: 2, reason: 'crit 2: A derives launch odds and value-if-launches with held-out checks and stated range, B on-screen derivation is a truncated formula line' },
  { game: 'starter-house2', order: 'ours=A', verdict: 'A', oursLabel: 'A', margin: 3, reason: 'crit 2: A states full formula with coefficients plus held-out validation vs flat baseline, B shows two unlabeled multipliers' },
  { game: 'starter-house2', order: 'ours=B', verdict: 'A', oursLabel: 'B', margin: 3, reason: 'crit 1: A accounts for whole snapshot in disjoint lanes with rank/rerun checks, B only asserts 40/40' }
);
fs.writeFileSync(p, JSON.stringify(v, null, 1));
console.log('wrote', v.length);
