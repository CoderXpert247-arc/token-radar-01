// Scratch harness: exercises lib/stats.ts on the sealed snapshot and prints every number the
// dashboard will state, so the evidence layer can be checked before it is wired into the board.
import { readFileSync } from 'node:fs';
import { fitOdds, fitValueModel, oddsOf, bootstrap, coverage, verdictBase, type Comp, type OddPt, type Scored } from './lib/stats.ts';

const snap = JSON.parse(readFileSync('C:/Users/HP/makefun/radar-kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const hasTok = (p: any) => !(p.mcap_usd === null && p.gecko_id === null && p.symbol === null);
const asOf = Date.parse(snap.as_of + 'T00:00:00Z');
const ageOf = (p: any) => p.listed_at ? Math.max(1, Math.round((asOf - Date.parse(p.listed_at + 'T00:00:00Z')) / 86400000)) : 365;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const comps: Comp[] = snap.protocols
  .filter((p: any) => hasTok(p) && p.category !== 'CEX' && p.mcap_usd > 0 && p.tvl_usd > 0)
  .map((p: any) => ({
    tvl: p.tvl_usd, mcap: p.mcap_usd,
    growth: clamp(p.change_7d ?? 0, -60, 120), age: ageOf(p),
    cat: p.category ?? 'Uncategorised',
  }));
console.log('comps', comps.length);

const t0 = Date.now();
const ev = fitValueModel(comps);
console.log('value evidence:');
for (const t of ev.terms) console.log('  ', t.kept ? 'KEPT ' : 'drop ', t.term.padEnd(34), 'loo', t.loo.toFixed(3), 'walk', t.walk.toFixed(3));
console.log('kept:', ev.kept.join(','), '| flat', ev.missFlatLoo.toFixed(2), ev.missFlatWalk.toFixed(2), '-> final', ev.missFinalLoo.toFixed(2), ev.missFinalWalk.toFixed(2));
console.log('fit:', JSON.stringify(ev.fit));

const oddsPts: OddPt[] = snap.protocols
  .filter((p: any) => p.category !== 'CEX')
  .map((p: any) => ({ tvl: Math.max(1, p.tvl_usd ?? 1), growth: clamp(p.change_7d ?? 0, -60, 120), age: ageOf(p), y: hasTok(p) ? 1 : 0 }));
console.log('odds pts', oddsPts.length, 'rate', (oddsPts.reduce((a, b) => a + b.y, 0) / oddsPts.length).toFixed(3));
const of = fitOdds(oddsPts);
console.log('odds terms:');
for (const t of of.terms) console.log('  ', t.kept ? 'KEPT ' : 'drop ', t.term.padEnd(34), 'ten', t.loo.toFixed(4), 'walk', t.walk.toFixed(4));
console.log('odds kept:', of.kept.join(','), '| brier base', of.brierBase.toFixed(4), '-> final', of.brierFinal.toFixed(4), 'coef', of.coef.map((c) => c.toFixed(3)).join(','));
console.log('sample odds:', oddsPts.slice(0, 6).map((p) => oddsOf(of, p).toFixed(3)).join(' '));

const rows: Scored[] = comps.slice(0, 300).map((c, i) => ({ slug: 'c' + i, tvl: c.tvl, growth: c.growth, age: c.age }));
const t1 = Date.now();
const bs = bootstrap(comps, ev.fit, rows);
console.log('bootstrap ms', t1 - t0, Date.now() - t1);
console.log('band p25..p75 as multiple of tvl:', bs.p25.slice(0, 5).map((v, i) => `${(bs.p25[i]! / rows[i]!.tvl).toFixed(2)}-${(bs.p75[i]! / rows[i]!.tvl).toFixed(2)}`).join(' '));
console.log('rank range sample:', bs.rankLo.slice(0, 5).map((v, i) => `${v}-${bs.rankHi[i]}`).join(' '));
console.log('coverage p50', JSON.stringify(coverage(comps, ev.fit, 0.5)), 'p80', JSON.stringify(coverage(comps, ev.fit, 0.8)));
console.log('verdict bases eth', JSON.stringify(verdictBase(['Ethereum', 'Arbitrum'], true)), 'sol', JSON.stringify(verdictBase(['Solana'], false)));
console.log('total ms', Date.now() - t0);
