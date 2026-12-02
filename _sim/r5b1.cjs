const fs = require('fs');
const p = 'C:/Users/HP/makefun/radar-repo/_sim/verdicts.json';
const v = [
  { game: 'kiencx', order: 'ours=A', verdict: 'A', oursLabel: 'A', margin: 2, reason: 'crit 2: A prints the value formula tied to TVL/growth/age and splits pre-token vs already-trades, B only lists pre-token rows' },
  { game: 'kiencx', order: 'ours=B', verdict: 'B', oursLabel: 'B', margin: 2, reason: 'crit 2/4: B states an explicit formula and separates pre-token with a first-class toggle, A is a wall of fine print' },
  { game: 'kevin', order: 'ours=A', verdict: 'B', oursLabel: 'A', margin: 2, reason: 'crit 4: B sortable with inline farm plan and rich detail, A dominated by model panels with only three rows visible' },
  { game: 'kevin', order: 'ours=B', verdict: 'A', oursLabel: 'B', margin: 2, reason: 'crit 1: A ranks many pre-token protocols with value/odds/verdict/plan and tabs reconcile 758 records, B shows only a handful of rows' }
];
fs.writeFileSync(p, JSON.stringify(v, null, 1));
console.log('wrote', v.length);
