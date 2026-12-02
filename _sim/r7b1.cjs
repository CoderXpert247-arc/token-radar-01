const fs = require('fs');
const p = 'C:/Users/HP/makefun/radar-repo/_sim/verdicts.json';
const v = [
  { game: 'kiencx', order: 'ours=A', verdict: 'B', oursLabel: 'A', margin: 2, reason: 'crit 2: B proves value model with LOO x2.53 vs flat x4.47, range honesty 57/78, Brier 0.215, while A headline-checks only 65% of priced peers inside its 80% band' },
  { game: 'kiencx', order: 'ours=B', verdict: 'B', oursLabel: 'B', margin: 2, reason: 'crit 4: B splits pre-token/traded with search, filters and plan sliders above a table readable at a glance, A buries its table under a third of the screen of model diagnostics' }
];
fs.writeFileSync(p, JSON.stringify(v, null, 1));
console.log('wrote', v.length);
