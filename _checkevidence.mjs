import { readFileSync } from 'node:fs';

const src = readFileSync('out/data.js', 'utf8');
const start = src.indexOf('{');
const end = src.lastIndexOf('}');
const data = JSON.parse(src.slice(start, end + 1));

console.log('evidence terms:');
for (const t of data.evidence.terms) {
  console.log(`  ${t.term}: loo=${t.loo} walk=${t.walk} kept=${t.kept}`);
}
console.log('odds terms:');
for (const t of data.odds.terms) {
  console.log(`  ${t.term}: loo=${t.loo} walk=${t.walk} kept=${t.kept}`);
}
console.log('kept flags:', JSON.stringify(data.evidence.terms.map((t) => t.kept)));
console.log('growth_weight:', data.evidence.growth_weight, 'size_slope:', data.evidence.size_slope);
console.log('flat vs final:', data.evidence.flat_loo, data.evidence.flat_walk, '->', data.evidence.final_loo, data.evidence.final_walk);

// Does every row's implied value recompute from the stated formula?
const m = data.model;
let mismatch = 0;
let checked = 0;
for (const r of data.rows) {
  const calc = Math.max(1, Math.round(r.tvl_usd * r.base_multiple * r.size_multiplier * r.maturity_multiplier * r.growth_multiplier));
  checked++;
  if (calc !== r.implied_value_usd) {
    mismatch++;
    if (mismatch <= 5) console.log(`  mismatch ${r.slug}: stated ${r.implied_value_usd} vs recomputed ${calc}`);
  }
}
console.log(`implied recompute: ${checked - mismatch}/${checked} rows match the printed formula`);

// Lede claim: watchlist 40/40 present
const wl = new Set(data.rows.filter((r) => r.watchlist).map((r) => r.slug));
console.log('watchlist rows on board:', wl.size, 'of', data.watchlist_size);

// plan counts
const counts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
for (const r of data.rows) counts[r.verdict.call]++;
console.log('verdict mix:', JSON.stringify(counts));

// band sanity: p10 <= p25 <= p75 <= p90, rank bands inside 1..N (data.js rows are flat)
let bandBad = 0;
for (const r of data.rows) {
  if (!(r.p10 <= r.p25 && r.p25 <= r.p75 && r.p75 <= r.p90)) bandBad++;
  if (r.rank_lo < 1 || r.rank_hi > data.rows.length || r.rank_lo > r.rank_hi) bandBad++;
}
console.log('bad bands:', bandBad);

// How far the printed (4-decimal) factors are from the stated value, in percent.
let worst = 0;
for (const r of data.rows) {
  const calc = Math.max(1, Math.round(r.tvl_usd * r.base_multiple * r.size_multiplier * r.maturity_multiplier * r.growth_multiplier));
  const off = Math.abs(calc - r.implied_value_usd) / r.implied_value_usd;
  if (off > worst) worst = off;
}
console.log('worst recompute drift from printed factors:', (worst * 100).toFixed(4) + '%');
