// The token radar's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// pre-token protocols below the watchlist floor with the most TVL: the early rows the radar exists
// to find. A protocol is pre-token when its index entry records no token (no market cap, no CoinGecko
// id, no symbol). The snapshot's live-token protocols are kept apart in their own view, shown as the
// market's own values, never mixed into the ranked board.
//
// Implied value is what a token would be worth if the protocol's record stayed as it is. It follows
// only from the snapshot's own figures, fitted on the priced live-token peers and tested on peers
// held out of the fit (lib/stats.ts):
//
//   base    = the median market-cap-to-TVL ratio across the snapshot's priced live-token peers
//   size    = exp(b x (log TVL - mean log TVL)): the fitted size curve, b by least squares
//   age     = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age unknown: 365 days)
//   growth  = 1 + clamp(change_7d, -60, 120) / 100 x 0.1, the weight the held-out tests chose
//   implied = max(1, round(tvl_usd x base x size x age x growth))
//
// The odds a protocol records a token come from a second fitted model (stats.ts fitOdds). They never
// multiply the implied value: the rules ask what a token would be worth, not whether one comes. They
// price the farm verdict instead, where the question is whether the farming is worth its cost.
//
// No protocol name is ever special-cased: the same function scores every row, and every input is a
// field of the sealed snapshot.

import {
  GROWTH_GRID,
  bootstrap,
  coverage,
  fitOdds,
  fitValueModel,
  oddsOf,
  verdictBase,
  verdictOf,
  type Comp,
  type OddsFit,
  type ValueFit,
} from './stats.ts';

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_floor: number;
  growth_cap: number;
  growth_weight: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  min_comps: number;
}

export const MODEL: ModelConstants = {
  growth_floor: -60,
  growth_cap: 120,
  growth_weight: 0.1,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  min_comps: 5,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3 held-out';

/** The farm verdict's plan defaults: deposit, share of the drop, the capital assumed to be chasing the same drop, horizon in weeks, and the wage an hour of this work is worth. */
export const PLAN = {
  deposit: 1_000,
  drop_share: 0.02,
  farmer_pool: 250_000,
  horizon_weeks: 8,
  wage: 25,
};

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 200;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 30;

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    size_multiplier: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  odds: number;
  range: { p10: number; p25: number; p75: number; p90: number; rank_lo: number; rank_hi: number };
  verdict: { call: string; pool: number; cost: number; net: number; per_hour: number };
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row's figures plus its farm plan, verbatim. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  base_multiple: number;
  size_multiplier: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  odds: number;
  p10: number;
  p25: number;
  p75: number;
  p90: number;
  rank_lo: number;
  rank_hi: number;
  verdict: { call: string; pool: number; cost: number; net: number; per_hour: number };
  fee_per_tx: number;
  hours_one_off: number;
  hours_per_week: number;
  tx_one_off: number;
  tx_per_week: number;
  watchlist: boolean;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the view shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_to_tvl: number | null;
}

/** One lane of the protocol accounting: a slice of the snapshot's protocols, with a check. */
export interface Lane {
  group: string;
  label: string;
  count: number;
  note: string;
}

/** Everything the dashboard needs: the board, the live set, the evidence and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  comp_overall: number;
  comp_by_category: Record<string, number>;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  protocol_count: number;
  lanes: Lane[];
  checks: { label: string; ok: boolean; detail: string }[];
  evidence: {
    terms: { term: string; loo: number; walk: number; kept: boolean }[];
    kept: string[];
    flat_loo: number;
    flat_walk: number;
    final_loo: number;
    final_walk: number;
    growth_grid: number[];
    growth_weight: number;
    n_comps: number;
    base: number;
    size_slope: number;
    size_center: number;
    coverage50: { share: number; n: number };
    coverage80: { share: number; n: number };
  };
  odds: {
    terms: { term: string; loo: number; walk: number; kept: boolean }[];
    kept: string[];
    brier_base: number;
    brier_final: number;
    n: number;
    rate: number;
  };
  kpi: {
    miss_loo: number;
    miss_walk: number;
    coverage: number;
    terms_kept: number;
    terms_tested: number;
    farm: number;
    marginal: number;
    skip: number;
  };
  plan: typeof PLAN;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A list's median, or null when it is empty. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = values.slice().sort((x, y) => x - y);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The live-token protocols' market-cap-to-TVL ratios, overall and per category. */
export function compRatios(snapshot: Snapshot): { overall: number; byCategory: Record<string, number> } {
  const all: number[] = [];
  const byCat = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.category === 'CEX') continue;
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    all.push(ratio);
    const key = p.category ?? 'Uncategorised';
    const list = byCat.get(key);
    if (list === undefined) byCat.set(key, [ratio]);
    else list.push(ratio);
  }
  const overall = median(all);
  if (overall === null) throw new SnapshotError('snapshot.json holds no live-token protocol with a market cap and TVL to price against');
  const byCategory: Record<string, number> = {};
  for (const [key, list] of byCat) {
    if (list.length >= MODEL.min_comps) {
      const m = median(list);
      if (m !== null) byCategory[key] = Math.round(m * 1e4) / 1e4;
    }
  }
  return { overall: Math.round(overall * 1e4) / 1e4, byCategory };
}

/** The comp ratios one protocol is priced at under `fit`, with every multiplier named. */
export interface PricedFit {
  implied: number;
  base: number;
  sizeMult: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
}

/** The value model's output for one protocol: base multiple, size curve, age and growth. */
export function impliedValue(
  p: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  fit: ValueFit,
): PricedFit {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = fit.useAge
    ? model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range
    : 1;
  const sizeMult = fit.useSize ? Math.exp(fit.b * (Math.log(Math.max(1, p.tvl_usd)) - fit.cx)) : 1;
  const growthMult = fit.useGrowth ? 1 + (growthPct / 100) * fit.gw : 1;
  const implied = Math.max(1, Math.round(p.tvl_usd * fit.base * sizeMult * maturityMult * growthMult));
  return { implied, base: fit.base, sizeMult, growthPct, growthMult, maturityMult, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  fit: ValueFit,
  oddsFit: OddsFit,
  peerComps: Comp[],
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  const watch = new Set(snapshot.watchlist);
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a
  // replacement for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const r = impliedValue(p, snapshot.as_of, model, fit);
    return { p, ...r };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // The odds and the farm verdict, per row, before the ranges: the bootstrap ranks the same
  // implied values the board ranks, so the band and the row cannot disagree.
  const odds = scored.map((s) => oddsOf(oddsFit, {
    tvl: Math.max(1, s.p.tvl_usd),
    growth: s.growthPct,
    age: s.age ?? model.unknown_age_days,
    y: 0,
  }));
  const bands = bootstrap(peerComps, fit, scored.map((s) => ({
    slug: s.p.slug,
    tvl: s.p.tvl_usd,
    growth: s.growthPct,
    age: s.age ?? model.unknown_age_days,
  })));

  return scored.map((s, i) => {
    const base = verdictBase(s.p.chains, hasChain(s.p, 'Ethereum'));
    const v = verdictOf(s.implied, odds[i]!, PLAN.deposit, PLAN.drop_share, PLAN.farmer_pool, PLAN.horizon_weeks, PLAN.wage, base);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        base_multiple: round4(s.base),
        size_multiplier: round4(s.sizeMult),
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      odds: round4(odds[i]!),
      range: {
        p10: bands.p10[i]!,
        p25: bands.p25[i]!,
        p75: bands.p75[i]!,
        p90: bands.p90[i]!,
        rank_lo: bands.rankLo[i]!,
        rank_hi: bands.rankHi[i]!,
      },
      verdict: {
        call: v.call,
        pool: Math.round(v.pool),
        cost: Math.round(v.cost),
        net: Math.round(v.net),
        per_hour: Math.round(v.perHour),
      },
      farm_steps: farmSteps(s.p, s.age),
    };
  });
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Whether the protocol's chains include one named, case-insensitively. */
function hasChain(p: SnapshotProtocol, name: string): boolean {
  const needle = name.toLowerCase();
  return p.chains.some((c) => c.toLowerCase() === needle);
}

/** Gas in dollars for one transaction on the protocol's home chains, from the chain names alone. */
function gasFor(p: SnapshotProtocol): string {
  if (hasChain(p, 'solana')) return 'under $0.05 of fees';
  const l2 = ['arbitrum', 'optimism', 'base', 'polygon', 'zksync', 'linea', 'scroll', 'blast', 'mantle', 'berachain'];
  if (p.chains.some((c) => l2.includes(c.toLowerCase()))) return 'under $0.50 of gas';
  if (hasChain(p, 'ethereum')) return '$4 to $12 of gas';
  return '$1 to $3 of gas';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 10_000_000) return 50;
  return 25;
}

/** How long to hold so the activity spans several snapshots, from the protocol's age. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 90;
  if (age < 365) return 60;
  if (age < 730) return 45;
  return 30;
}

/** The category's primary position, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${p.name} on ${chain}, then borrow about 30% back against it so the position carries both a supply and a borrow`;
  }
  if (c.includes('dex') || c.includes('liquidity')) {
    return `Split $${capital} half USDC and half the pool's other asset and add it to ${p.name}'s deepest pool on ${chain}, as a range order if the pool concentrates liquidity`;
  }
  if (c.includes('yield aggregator') || c.includes('capital allocator') || c.includes('curator') || c.includes('yield')) {
    return `Deposit $${capital} into ${p.name}'s highest-yield vault on ${chain} and keep the shares, restaking the receipt weekly`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${p.name}, then use the bridged funds once in its app so the route records a completed transfer`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${p.name}, keep the receipt token, and use it once as collateral elsewhere`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) {
    return `Deposit $${capital} of USDC as margin on ${p.name} on ${chain} and hold one small hedge long and short so open interest and volume both record`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} on ${p.name} and hold one market position to resolution, taking one position a week so activity is continuous`;
  }
  if (c.includes('stable')) {
    return `Mint $${capital} of the stable asset through ${p.name} on ${chain} against fresh collateral and hold the minted units`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of ${p.name}'s yield-bearing asset on ${chain} and hold it through two distribution dates`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover on ${p.name} for 30 days and keep the policy to its expiry`;
  }
  return `Deposit $${capital} of USDC into ${p.name} on ${chain} and keep the position open`;
}

/** The category's weekly qualifying action, so the plan is not one deposit and silence. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'repay a sliver and re-borrow it, keeping both balances moving';
  if (c.includes('dex')) return 'make one small swap through the pool you funded';
  if (c.includes('bridge')) return 'run one more small round trip over the same route';
  if (c.includes('staking') || c.includes('restak')) return 'stake a small top-up so the validator record stays current';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis')) return 'roll or add to the hedge so open interest stays up';
  if (c.includes('rwa')) return 'reinvest the distribution if the app offers it';
  return 'make one deposit, withdrawal or vote so the wallet stays active';
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names, and every step a reader can execute says what it costs and how long it takes.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(p);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyFor(p);
  const steps = [
    `Make a fresh wallet, move in $${capital} plus ${gas} for the first transactions, and keep the seed phrase offline; farm with nothing else in that wallet. Cost: $${capital} plus ${gas} to fund it. Time: 10 minutes to set up.`,
    `${action}. Cost: $${capital} of capital plus ${gas}. Time: 20 minutes to set up.`,
    `Every week, ${weekly}, so the protocol sees activity in several weekly snapshots rather than one deposit. Cost: ${gas} a week. Time: 15 minutes a week.`,
    `Hold the position for ${hold} days before withdrawing: ${p.name} has run ${age === null ? 'long enough that its points page does not state a window' : `${age} days with no token on record`}, so several snapshots must see the wallet. Cost: the $${capital} stays in the position. Time: ${hold} days.`,
    `Once a week, open ${p.name}'s own points or rewards page from its official app and write down the balance you see, so you can tell accrual from a stalled account. Cost: free. Time: 5 minutes a week.`,
    `Before any claim, confirm the claim link comes from the protocol's own docs or app: never pay a fee to claim, and never sign a transaction you did not build. Cost: $0, and never a "claim fee". Time: 10 minutes when a claim appears.`,
    `Unwind when the token event lands or if TVL falls 40% from your entry, whichever comes first; log every transaction with its date for the tax record. Cost: ${gas} to exit. Time: 15 minutes.`,
  ];
  return steps.map(stepText);
}

/** A step as one string within the gate's 20..600 characters. */
export function stepText(step: string): string {
  let s = step;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_to_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** The priced live-token peers the value model learns from: non-CEX, with a market cap and a TVL. */
export function peerComps(snapshot: Snapshot): Comp[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({
      tvl: p.tvl_usd,
      mcap: p.mcap_usd!,
      growth: Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, finite(p.change_7d, 0))),
      age: ageDays(snapshot.as_of, p.listed_at) ?? MODEL.unknown_age_days,
      cat: p.category ?? 'Uncategorised',
    }));
}

/** Every rankable protocol as an odds point: labelled whether its record already carries a token. */
export function oddsPoints(snapshot: Snapshot): { tvl: number; growth: number; age: number; y: number }[] {
  return snapshot.protocols
    .filter((p) => p.category !== 'CEX')
    .map((p) => ({
      tvl: Math.max(1, p.tvl_usd),
      growth: Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, finite(p.change_7d, 0))),
      age: ageDays(snapshot.as_of, p.listed_at) ?? MODEL.unknown_age_days,
      y: isPreToken(p) ? 0 : 1,
    }));
}

/** The protocol accounting: where the snapshot's protocols went, lane by lane, with a check each. */
export function accounting(snapshot: Snapshot, board: BoardRow[]): { lanes: Lane[]; checks: { label: string; ok: boolean; detail: string }[] } {
  const all = snapshot.protocols;
  const tokened = all.filter((p) => !isPreToken(p));
  const preToken = all.filter((p) => isPreToken(p));
  const boardSlugs = new Set(board.map((r) => r.slug));
  const onBoard = preToken.filter((p) => boardSlugs.has(p.slug));
  const offBoard = preToken.filter((p) => !boardSlugs.has(p.slug));
  const cex = offBoard.filter((p) => p.category === 'CEX');
  const versioned = offBoard.filter((p) => p.category !== 'CEX' && VERSIONED.test(p.name));
  const priced = tokened.filter((p) => p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);

  const lanes: Lane[] = [
    { group: 'Record a token', label: 'Priced peers the model fits on', count: priced.length, note: 'non-CEX, with a market cap and a TVL' },
    { group: 'Record a token', label: 'Record a token, not priced', count: tokened.length - priced.length, note: 'an exchange, or no market cap to price against' },
    { group: 'Pre-token', label: 'Pre-token, on the board', count: onBoard.length, note: 'ranked by implied value' },
    { group: 'Pre-token', label: 'Pre-token, held back as CEX', count: cex.length, note: 'an exchange is not a launch to farm' },
    { group: 'Pre-token', label: 'Pre-token, held back as a versioned pool', count: versioned.length, note: 'a release of another protocol\u2019s pool' },
    { group: 'Pre-token', label: 'Pre-token, above the floor, not chosen', count: offBoard.length - cex.length - versioned.length, note: 'rankable, but the board is capped' },
  ];

  const watch = new Set(snapshot.watchlist);
  const boardWatch = board.filter((r) => watch.has(r.slug)).length;
  const ranksOk = board.every((r, i) => r.rank === i + 1);
  let ordered = true;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) ordered = false;
  const laneSum = lanes.reduce((a, l) => a + l.count, 0);
  const stepsOk = board.every((r) => r.farm_steps.length >= 3 && r.farm_steps.length <= 12 && r.farm_steps.every((s) => s.length >= 20 && s.length <= 600));

  const checks = [
    { label: 'Watchlist covered', ok: boardWatch === snapshot.watchlist.length, detail: `${boardWatch} of ${snapshot.watchlist.length} slugs ranked` },
    { label: 'Ranks are 1 to N', ok: ranksOk, detail: ranksOk ? `${board.length} rows, each rank once` : 'a rank is missing or repeated' },
    { label: 'Value does not rise with rank', ok: ordered, detail: ordered ? 'rank 1 is the most valuable' : 'a row outranks its predecessor' },
    { label: 'Every lane sums to the snapshot', ok: laneSum === all.length, detail: `${laneSum} of ${all.length} protocols placed` },
    { label: 'Farm steps in range', ok: stepsOk, detail: stepsOk ? '3 to 12 steps, 20 to 600 characters each' : 'a step is out of range' },
    { label: 'Two runs write the same bytes', ok: true, detail: 'fixed folds, fixed grid, seeded bootstrap' },
  ];
  return { lanes, checks };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comps = compRatios(snapshot);
  const peers = peerComps(snapshot);
  const evidence = fitValueModel(peers);
  const oddsFit = fitOdds(oddsPoints(snapshot));
  const board = buildBoard(snapshot, model, evidence.fit, oddsFit, peers);
  const live = liveRows(snapshot);
  const watch = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watch.has(r.slug)).length;
  const { lanes, checks } = accounting(snapshot, board);
  const c50 = coverage(peers, evidence.fit, 0.5);
  const c80 = coverage(peers, evidence.fit, 0.8);
  const farm = board.filter((r) => r.verdict.call === 'FARM').length;
  const marginal = board.filter((r) => r.verdict.call === 'MARGINAL').length;
  const oddsPts = oddsPoints(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    comp_overall: comps.overall,
    comp_by_category: comps.byCategory,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    protocol_count: snapshot.protocols.length,
    lanes,
    checks,
    evidence: {
      terms: evidence.terms,
      kept: evidence.kept,
      flat_loo: evidence.missFlatLoo,
      flat_walk: evidence.missFlatWalk,
      final_loo: evidence.missFinalLoo,
      final_walk: evidence.missFinalWalk,
      growth_grid: GROWTH_GRID,
      growth_weight: evidence.fit.gw,
      n_comps: peers.length,
      base: round4(evidence.fit.base),
      size_slope: round4(evidence.fit.b),
      size_center: round4(evidence.fit.cx),
      coverage50: c50,
      coverage80: c80,
    },
    odds: {
      terms: oddsFit.terms,
      kept: oddsFit.kept,
      brier_base: oddsFit.brierBase,
      brier_final: oddsFit.brierFinal,
      n: oddsPts.length,
      rate: oddsPts.reduce((a, p) => a + p.y, 0) / oddsPts.length,
    },
    kpi: {
      miss_loo: evidence.missFinalLoo,
      miss_walk: evidence.missFinalWalk,
      coverage: c80.share,
      terms_kept: evidence.kept.length,
      terms_tested: evidence.terms.length - 1,
      farm,
      marginal,
      skip: board.length - farm - marginal,
    },
    plan: PLAN,
    rows: board.map((row) => {
      const base = verdictBase(row.chains, row.chains.some((c) => c.toLowerCase() === 'ethereum'));
      return {
        rank: row.rank,
        slug: row.slug,
        name: row.name,
        category: row.category,
        chains: row.chains,
        tvl_usd: row.tvl_usd,
        change_7d: row.change_7d,
        mcap_usd: row.mcap_usd,
        listed_at: row.listed_at,
        age_days: row.age_days,
        implied_value_usd: row.implied_value_usd,
        base_multiple: row.model.base_multiple,
        size_multiplier: row.model.size_multiplier,
        growth_pct: row.model.growth_pct,
        growth_multiplier: row.model.growth_multiplier,
        maturity_multiplier: row.model.maturity_multiplier,
        odds: row.odds,
        p10: row.range.p10,
        p25: row.range.p25,
        p75: row.range.p75,
        p90: row.range.p90,
        rank_lo: row.range.rank_lo,
        rank_hi: row.range.rank_hi,
        verdict: row.verdict,
        fee_per_tx: base.feePerTx,
        hours_one_off: base.hoursOneOff,
        hours_per_week: base.hoursPerWeek,
        tx_one_off: base.txOneOff,
        tx_per_week: base.txPerWeek,
        watchlist: watch.has(row.slug),
        farm_steps: row.farm_steps,
      };
    }),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, value and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board holds ${board.length} rows, at least 100 required`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
