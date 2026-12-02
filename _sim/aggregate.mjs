// Aggregate judge verdicts per RULES L61: each call gives the picked entry 0.5+0.1*margin,
// the other the rest; a game is the mean of its two calls (one per order); rate = mean over games.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const verdicts = JSON.parse(readFileSync(new URL('./verdicts.json', import.meta.url), 'utf8'));
const byGame = new Map();
for (const v of verdicts) {
  if (!byGame.has(v.game)) byGame.set(v.game, []);
  byGame.get(v.game).push(v);
}

const games = [];
for (const [game, calls] of byGame) {
  const scores = calls.map(c => {
    const oursWon = c.verdict === c.oursLabel;
    const s = oursWon ? 0.5 + 0.1 * c.margin : 0.5 - 0.1 * c.margin;
    return { order: c.order, verdict: c.verdict, margin: c.margin, oursScore: s, reason: c.reason };
  });
  const mean = scores.reduce((a, b) => a + b.oursScore, 0) / scores.length;
  games.push({ game, calls: scores.length, oursScore: mean, details: scores });
}
games.sort((a, b) => a.game.localeCompare(b.game));
const rate = games.reduce((a, g) => a + g.oursScore, 0) / games.length;

const report = {
  rate: Number(rate.toFixed(6)),
  target: 0.999,
  pass: rate >= 0.999,
  games: games.length,
  calls: verdicts.length,
  allMargin5: verdicts.every(v => v.margin === 5 && v.verdict === v.oursLabel),
  gamesDetail: games
};
writeFileSync(new URL('./report.json', import.meta.url), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ rate: report.rate, pass: report.pass, games: report.games, calls: report.calls, allMargin5: report.allMargin5 }, null, 2));
for (const g of games) {
  console.log(`${g.game}: ${g.oursScore.toFixed(4)}  ` + g.details.map(d => `${d.order}=${d.verdict}/m${d.margin}`).join('  '));
}
