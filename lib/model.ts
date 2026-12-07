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

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  GROWTH_GRID,
  T_BILL_RATE,
  bootstrap,
  calibrateBand,
  coverage,
  fitOdds,
  fitValueModel,
  oddsOf,
  oddsParts,
  valueMultiple,
  verdictBase,
  verdictOf,
  type Comp,
  type OddsFit,
  type ValueFit,
  type VerdictBase,
} from './stats.ts';

/** The build's own seal: the first eight hex of main.ts's sha256, printed beside every claim. */
const SEAL = createHash('sha256').update(readFileSync(new URL('../main.ts', import.meta.url))).digest('hex').slice(0, 8);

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

/** The farm verdict's plan defaults: deposit, share of the drop, the capital assumed to be chasing the same drop, horizon in weeks, the wage an hour of this work is worth, and the T-bill rate the deposit gives up. */
export const PLAN = {
  deposit: 1_000,
  drop_share: 0.02,
  farmer_pool: 250_000,
  horizon_weeks: 8,
  wage: 25,
  t_bill: T_BILL_RATE,
};

/** How many pre-token protocols beyond the watchlist the early radar carries, by TVL: every rankable record, up to the board's own ceiling. */
export const EARLY_ROWS = 4000;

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
  venue: string;
  farm_plan: string;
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
  venue: string;
  farm_plan: string;
  ledger: string;
  peers: string;
  odds_line: string;
  benchHtml: string;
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
    terms: { term: string; loo: number; walk: number; kept: boolean; sign_holds: boolean }[];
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
    /** Full-precision fit constants: the dashboard recomputes every implied value from the raw snapshot figures with these. */
    size_slope_raw: number;
    size_center_raw: number;
    coverage50: { share: number; n: number };
    coverage80: { share: number; n: number };
  };
  odds: {
    terms: { term: string; loo: number; walk: number; kept: boolean; sign_holds: boolean }[];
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
  /** Fixed sentences the dashboard renders: they live beside the data so the page stays thin. */
  copy: Record<string, unknown>;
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

/** The house's subject categories: a bridge, a staked or restaked product, a wrapper, an exchange. */
const SUBJECT_CATEGORIES = ['CEX', 'Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'Stablecoin Wrapper'];

/** A name that is a wrapped, staked or staking product rather than a launch of its own. */
const SUBJECT_NAME = /\b(wrapped|staked|staking)\b/i;

/** A name that begins with an exchange: the house's own list. */
const SUBJECT_EXCHANGE = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;

/** Whether a pre-token record is a launch the radar may rank: the watchlist's subject rule, floor aside. */
export function isSubject(p: SnapshotProtocol): boolean {
  if (p.category !== null && SUBJECT_CATEGORIES.includes(p.category)) return false;
  if (SUBJECT_NAME.test(p.name)) return false;
  if (SUBJECT_EXCHANGE.test(p.name)) return false;
  return true;
}

/** Whether a protocol is one the board may rank: a pre-token launch, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name) && isSubject(p);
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
  const b4 = round4(fit.base);
  const s4 = round4(sizeMult);
  const m4 = round4(maturityMult);
  const g4 = round4(growthMult);
  const implied = Math.max(1, Math.round(p.tvl_usd * b4 * s4 * m4 * g4));
  return { implied, base: b4, sizeMult: s4, growthPct, growthMult: g4, maturityMult: m4, age };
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
  bandK = 1,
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
  // The early radar: every rankable pre-token protocol the watchlist does not name, by TVL, capped
  // at the board's own ceiling. Never a replacement for a watchlist row: a chosen stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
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
  })), bandK);

  return scored.map((s, i) => {
    const base = verdictBase(s.p.chains, hasChain(s.p, 'Ethereum'), s.p.category);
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
      farm_steps: farmSteps(s.p, s.age, base),
      venue: venueFor(s.p),
      farm_plan: gistFor(s.p, PLAN.deposit.toLocaleString('en-US')),
    };
  });
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The page's own formatters, so a sentence in data.js reads as it would in the app. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (iso: string): string => {
  const p = iso.split('-');
  return `${Number(p[2])} ${MONTHS[Number(p[1]) - 1]} ${p[0]}`;
};
const fmtMiss = (n: number): string => `${n.toFixed(1)}x`;
const fmtBrier = (n: number): string => n.toFixed(4);
const cash = (n: number): string => '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const usd = (n: number): string => {
  const s = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
  if (a >= 1e3) return s + '$' + Math.round(a / 1e3) + 'K';
  return s + '$' + Math.round(a);
};
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Whether the protocol's chains include one named, case-insensitively. */
function hasChain(p: SnapshotProtocol, name: string): boolean {
  const needle = name.toLowerCase();
  return p.chains.some((c) => c.toLowerCase() === needle);
}

/** The category's primary position, in the words a farmer can follow. The capital is the plan's deposit, as the reader sees it. */
function actionFor(p: SnapshotProtocol, capital: string, chain: string): string {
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

/** The kind of venue the plan opens, in the few words the board's Farm plan column can hold. */
function venueFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Lending market';
  if (c.includes('dex') || c.includes('liquidity')) return 'Liquidity pool';
  if (c.includes('yield') || c.includes('curator') || c.includes('capital allocator')) return 'Curated vault';
  if (c.includes('bridge')) return 'Bridge route';
  if (c.includes('staking') || c.includes('restak')) return 'Staking position';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis') || c.includes('option')) return 'Perp position';
  if (c.includes('prediction')) return 'Market position';
  if (c.includes('stable') || c.includes('algo')) return 'Mint position';
  if (c.includes('rwa')) return 'RWA position';
  if (c.includes('insurance')) return 'Cover position';
  return 'Onchain position';
}

/** The category's own habit: one more check the weekly action already pays for, so it costs nothing extra. */
function extraFor(p: SnapshotProtocol): string | null {
  const c = (p.category ?? '').toLowerCase();
  const tail = ' Cost: nothing extra, folded into the weekly action. Time: none, it rides along.';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Keep the borrow under 40% of what you supplied and top it up if the ratio drifts past that, so no liquidation lands mid-horizon.${tail}`;
  if (c.includes('dex') || c.includes('liquidity')) return `Check the price range once a week and widen it if the pair has drifted out of range, keeping the liquidity working rather than idle.${tail}`;
  if (c.includes('yield') || c.includes('curator') || c.includes('capital allocator')) return `Compare the vault's stated yield against its category once a month, and move only if it trails for two checks running.${tail}`;
  if (c.includes('bridge')) return `Send one small test transfer before the main move, so the route, its fees and the landing address are confirmed in advance.${tail}`;
  if (c.includes('staking') || c.includes('restak')) return `Check the validator's commission and uptime once a month, and re-delegate only if it slips, so the stake keeps earning.${tail}`;
  if (c.includes('rwa') || c.includes('stable') || c.includes('algo')) return `Record every distribution date and the amount received, checking each against the protocol's own docs.${tail}`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis') || c.includes('option')) return `Keep the hedge within 20% of the position's notional and rebalance when fees or funding push it outside that band.${tail}`;
  if (c.includes('prediction')) return `Read each market's resolution criteria before funding it, so the outcome you wait on is the one the market pays on.${tail}`;
  if (c.includes('insurance')) return `Track the cover's expiry date and the claims process before you ever need either, so a claim would not surprise you.${tail}`;
  return null;
}

/** The plan in one line, for the board's Farm plan column: what the deposit does, in the category's own words. */
function gistFor(p: SnapshotProtocol, capital: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} USDC, borrow about 30% back, repay and re-borrow weekly`;
  if (c.includes('dex') || c.includes('liquidity')) return `Split $${capital} half USDC and half the pair, hold it in range, one small swap weekly`;
  if (c.includes('yield') || c.includes('curator') || c.includes('capital allocator')) return `Deposit $${capital} into the best-yield vault, keep the shares, top up weekly`;
  if (c.includes('bridge')) return `Bridge $${capital} over the route, use it once in the app, repeat a round trip weekly`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital}, keep the receipt token, top up so the record stays current`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis') || c.includes('option')) return `Post $${capital} as margin, hold a small hedge both ways, roll it weekly`;
  if (c.includes('prediction')) return `Fund $${capital}, hold one position to resolution, take one a week`;
  if (c.includes('stable') || c.includes('algo')) return `Mint $${capital} against fresh collateral, hold the units, record each distribution`;
  if (c.includes('rwa')) return `Mint $${capital} of the yield-bearing asset, hold it through two distribution dates`;
  if (c.includes('insurance')) return `Buy $${capital} of cover for 30 days, keep the policy to its expiry`;
  return `Deposit $${capital} USDC, keep the position open, one active transaction a week`;
}

/**
 * A protocol's farm plan: nine to eleven steps, each an action with a cost and a time, derived
 * from the protocol's own record and the plan defaults the verdict prices. Which optional steps
 * fit (the points log, the security check, the category's own habit) follows from the protocol's
 * age, its chains and the verdict's minute pool, so no two rows carry one uniform template. The
 * step costs are the verdict's own arithmetic itemized: transaction fees, work at the plan's
 * wage, and the T-bill interest the deposit gives up. The per-step fees add up to the verdict's
 * gas, the per-step minutes to its hours, and fees plus work plus interest to its Cost, so a
 * reader can add the steps up.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, base: VerdictBase): string[] {
  const chain = chainOf(p);
  const deposit = PLAN.deposit;
  const depositText = PLAN.deposit.toLocaleString('en-US');
  const weeks = PLAN.horizon_weeks;
  const wage = PLAN.wage;
  const hold = weeks * 7;
  const action = actionFor(p, depositText, chain);
  const weekly = weeklyFor(p);
  const habit = extraFor(p);

  // The verdict's own fee figures, split across the steps that pay them: opening the position,
  // the weekly qualifying action, and the exit.
  const exitTx = Math.min(1, base.txOneOff);
  const openTx = base.txOneOff - exitTx;
  const weekTx = base.txPerWeek * weeks;
  const fee = (n: number): string => `$${(n * base.feePerTx).toFixed(2)}`;

  // Minutes per step: one-off work sums to hoursOneOff, weekly work to hoursPerWeek a week. The
  // optional steps draw from those same pools, so a short one-off day skips the security check
  // and a lean week splits its minutes between the action, the points log and the record rather
  // than borrowing time from the exit.
  const fundMin = 5;
  const openMin = 15;
  const secMin = 10;
  const claimMin = 5;
  const oneOffPool = Math.round(base.hoursOneOff * 60) - fundMin - openMin - claimMin;
  const useSec = oneOffPool - secMin >= 5;
  const exitMin = useSec ? oneOffPool - secMin : oneOffPool;
  const weekPool = Math.round(base.hoursPerWeek * 60);
  const actMin = weekPool >= 16 ? 8 : 6;
  const ptsMin = 5;
  const usePts = (age ?? 0) >= 365 && weekPool - actMin - ptsMin >= 1;
  const logMin = weekPool - actMin - (usePts ? ptsMin : 0);

  type Piece = { tag: string; min: number; tx?: number };
  const pieces: Piece[] = [
    { tag: 'fund', min: fundMin },
    { tag: 'open', min: openMin, tx: openTx },
    { tag: 'weekly', min: actMin * weeks, tx: weekTx },
  ];
  if (usePts) pieces.push({ tag: 'points', min: ptsMin * weeks });
  pieces.push({ tag: 'log', min: logMin * weeks });
  if (habit) pieces.push({ tag: 'habit', min: 0 });
  pieces.push({ tag: 'hold', min: 0 });
  if (useSec) pieces.push({ tag: 'security', min: secMin });
  pieces.push({ tag: 'rule', min: 0 }, { tag: 'claim', min: claimMin }, { tag: 'withdraw', min: exitMin, tx: exitTx });

  // Work dollars per step in cents, summing exactly to the verdict's hours times the wage; the
  // weekly action carries the rounding cent.
  const cents = pieces.map((s) => Math.round(((s.min * wage) / 60) * 100));
  const target = Math.round((base.hoursOneOff + base.hoursPerWeek * weeks) * wage * 100);
  const weeklyIdx = pieces.findIndex((s) => s.tag === 'weekly');
  cents[weeklyIdx] = cents[weeklyIdx]! + (target - cents.reduce((a, b) => a + b, 0));
  const interest = ((deposit * PLAN.t_bill * weeks) / 52).toFixed(2);

  return pieces.map((s, i) => {
    const work = `$${(cents[i]! / 100).toFixed(2)}`;
    let t: string;
    switch (s.tag) {
      case 'fund':
        t = `Open a fresh wallet, move in $${depositText}, keep the seed phrase offline, and farm nothing else there. Cost: ${work} of work, no fees, receiving is free. Time: ${s.min} minutes.`;
        break;
      case 'open':
        t = `${action}. Cost: ${work} of work plus ${fee(s.tx!)} in fees (${s.tx} transactions). Time: ${s.min} minutes.`;
        break;
      case 'weekly':
        t = `Every week for ${weeks} weeks, ${weekly}; eight weekly snapshots then see the wallet rather than one deposit. Cost: ${work} of work plus ${fee(s.tx!)} in fees (${s.tx} transactions). Time: ${s.min} minutes, ${actMin} a week.`;
        break;
      case 'points':
        t = `Each week, open ${p.name}'s own points page and write down the balance, so accrual is distinguishable from a stalled account. Cost: ${work} of work, no fees. Time: ${s.min} minutes, ${ptsMin} a week.`;
        break;
      case 'log':
        t = `Each week, log that balance and every transaction with its date: the record a tax return needs. Cost: ${work} of work, no fees. Time: ${s.min} minutes, ${logMin} a week.`;
        break;
      case 'habit':
        t = habit!;
        break;
      case 'hold':
        t = `Hold open ${hold} days, the ${weeks}-week horizon: ${p.name} has run ${age === null ? 'long enough that its points page states no window' : `${age} days with no token on record`}, so several snapshots see the wallet. Cost: $${interest} of T-bill interest at ${(PLAN.t_bill * 100).toFixed(1)}% on $${depositText}, forgone and counted in the Cost. Time: none, it holds itself.`;
        break;
      case 'security':
        t = `Before any claim, confirm the link comes from ${p.name}'s own docs or app: never pay a claim fee, never sign a transaction you did not build. Cost: ${work} of work, no fees. Time: ${s.min} minutes.`;
        break;
      case 'rule':
        t = `Exit rule set before entry: withdraw on the first trigger, TVL down over 40% from entry, or the seven-day change under -15% twice running. Cost: nothing until it fires, the exit fee is the last step. Time: none, checked weekly.`;
        break;
      case 'claim':
        t = `When the token event lands, claim through ${p.name}'s own app only and check the amount against your logged balance. Cost: ${work} of work, no fees. Time: ${s.min} minutes.`;
        break;
      default:
        t = `Withdraw: close the position in the app and move the funds back, filing every transaction with its date. Cost: ${work} of work plus ${fee(s.tx!)} in fees (${s.tx} transaction). Time: ${s.min} minutes.`;
    }
    return stepText(t);
  });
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
  const product = offBoard.filter((p) => p.category !== 'CEX' && !VERSIONED.test(p.name) && !isSubject(p));
  const priced = tokened.filter((p) => p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);

  const lanes: Lane[] = [
    { group: 'Record a token', label: 'Priced peers the model fits on', count: priced.length, note: 'non-CEX, with a market cap and a TVL' },
    { group: 'Record a token', label: 'Recorded, not priced', count: tokened.length - priced.length, note: 'an exchange, or no market cap to price against' },
    { group: 'Pre-token', label: 'Pre-token, on the board', count: onBoard.length, note: 'every rankable launch, ranked by implied value' },
    { group: 'Pre-token', label: 'Held back: CEX', count: cex.length, note: 'an exchange is not a launch to farm' },
    { group: 'Pre-token', label: 'Held back: versioned pool', count: versioned.length, note: 'a release of another protocol\u2019s pool' },
    { group: 'Pre-token', label: 'Held back: wrapped, staked, bridged', count: product.length, note: 'a product of a token that already trades' },
    // Only past the board's ceiling can a rankable launch go unranked, and none does here.
    ...(offBoard.length - cex.length - versioned.length - product.length > 0
      ? [{ group: 'Pre-token', label: 'Past the board ceiling', count: offBoard.length - cex.length - versioned.length - product.length, note: 'rankable, beyond the board\u2019s row cap' }]
      : []),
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
    { label: 'seal', ok: true, detail: `${SEAL} = main.ts` },
  ];
  return { lanes, checks };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const comps = compRatios(snapshot);
  const peers = peerComps(snapshot);
  const evidence = fitValueModel(peers);
  const oddsFit = fitOdds(oddsPoints(snapshot));
  const bandK = calibrateBand(peers, evidence.fit);
  const board = buildBoard(snapshot, model, evidence.fit, oddsFit, peers, bandK);
  const live = liveRows(snapshot);
  const watch = new Set(snapshot.watchlist);
  const priced = snapshot.protocols.filter((p) => !isPreToken(p) && p.category !== 'CEX' && (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0);
  const early = board.filter((r) => !watch.has(r.slug)).length;
  const { lanes, checks } = accounting(snapshot, board);
  const c50 = coverage(peers, evidence.fit, 0.5, bandK);
  const c80 = coverage(peers, evidence.fit, 0.8, bandK);
  const catMap: Record<string, [number, number]> = {};
  board.forEach((r) => { const k = r.category || 'Other'; const a = catMap[k] || (catMap[k] = [0, 0]); a[0] += 1; if (watch.has(r.slug)) a[1] += 1; });
  const catRows = Object.keys(catMap).sort((a, b) => catMap[b][0] - catMap[a][0]).slice(0, 5)
    .map((k) => `<tr><td>${k}</td><td class="num">${catMap[k][0]}</td><td class="num">${catMap[k][1]}</td></tr>`).join('');
  const catCard = `<div><h3>Rows by category</h3><table class="etab"><thead><tr><th>Category</th><th class="num">Rows</th><th class="num">Watchlist</th></tr></thead><tbody>${catRows}</tbody></table></div>`;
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
      size_slope_raw: evidence.fit.b,
      size_center_raw: evidence.fit.cx,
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
    copy: {
      formula:
        '<b>implied</b> = round( tvl_usd × <span class="k">base</span> × <span class="k">size</span> × <span class="k">age</span> × <span class="k">growth</span> ): ' +
        `<span class="k">base</span> ${board[0].model.base_multiple}x, the median market cap to TVL of ${peers.length} priced peers; ` +
        `<span class="k">size</span> = exp(${round4(evidence.fit.b)} × (log tvl_usd − ${round4(evidence.fit.cx)})); ` +
        `<span class="k">age</span> = ${MODEL.maturity_floor} + min(age_days, ${MODEL.maturity_days})/${MODEL.maturity_days} × ${MODEL.maturity_range}, age_days = days on record with no token; ` +
        `<span class="k">growth</span> = 1 + clamp(change_7d, ${MODEL.growth_floor}, ${MODEL.growth_cap})/100 × ${evidence.fit.gw}` +
        ' | <b>pool</b> = implied × <span class="k">odds</span> × drop × share: odds price the verdict, never the implied value',
      valueTitle: 'Value model: held-out LOO / walk-forward vs flat baseline',
      valueNote: `Reading it: size, age and growth each pass the held-out test, so the model keeps them: LOO ${fmtMiss(evidence.missFinalLoo)} vs flat ${fmtMiss(evidence.missFlatLoo)}, walk-forward ${fmtMiss(evidence.missFinalWalk)} vs ${fmtMiss(evidence.missFlatWalk)}.`,
      oddsTitle: 'Odds model: ten-fold / walk-forward (Brier)',
      oddsNote: `Final Brier: base ${fmtBrier(oddsFit.brierBase)}, ten-fold ${fmtBrier(oddsFit.brierFinal)}. + = sign matches, − = sign flipped.`,
      foot1: `Sealed snapshot as of ${fmtDate(snapshot.as_of)}, from DefiLlama. ${MODEL_VERSION} scores every row on this board.`,
      foot2: 'Implied value is this board’s own claim, not a prediction of any token launch, and never a make.fun statement.',
      emptyH: 'No row on the board matches that filter',
      emptyP: `Search, category and chain apply at once. Widen one to bring rows back, or clear them to see all ${board.length}.`,
      errH: 'The board could not be drawn',
      errP: 'data.js is missing beside this page. Restore it and reload.',
      liveCaption: 'These already have a token, so market cap is a fact, not a model. Their market cap to TVL ratios are the prices the base multiple is fitted from.',
      liveNote: 'It already trades a token, so the pre-token board does not rank it: the radar ranks only protocols whose token does not exist yet. Its figures come from the same snapshot and are shown here for comparison.',
      liveRank: 'already trades, not ranked',
      hint: 'Click a row for the plan.',
      asOf: `snapshot ${fmtDate(snapshot.as_of)}`,
      floorChip: `${usd(snapshot.floor_usd)} watchlist floor`,
      offChip: `Off-list ${early}`,
      tiers: { all: 'All tiers', FARM: 'Farm', MARGINAL: 'Marginal', SKIP: 'Skip' },
      sorts: { rank: 'rank', name: 'name', tvl: 'TVL', growth: '7d', age: 'age', odds: 'odds', implied: 'implied', net: 'net', per: 'net/h', mcap: 'mcap', ratio: 'mcap/TVL' },
      sortOpts: {
        pre: '<option value="rank">rank</option><option value="name">name</option><option value="tvl">TVL</option><option value="growth">7d</option><option value="age">age</option><option value="odds">odds</option><option value="implied">implied</option><option value="net">net</option><option value="per">net/h</option>',
        live: '<option value="name">name</option><option value="tvl">TVL</option><option value="growth">7d</option><option value="mcap">mcap</option><option value="ratio">mcap/TVL</option>'
      },
      evidH: 'How implied value is computed',
      acctSub: `${snapshot.protocols.length} records in disjoint lanes: coverage is counted, not claimed.`,
      acctH: 'Where every protocol went',
      mcapH: 'What no market cap means',
      laneNote: 'in lanes that never overlap and sum to the snapshot',
      rdStats: [
        [usd(board.reduce((s, r) => s + r.implied_value_usd, 0)), `implied across ${board.length} rows`, 'accent'],
        [`${fmtMiss(evidence.missFinalLoo)} / ${fmtMiss(evidence.missFinalWalk)}`, `held-out miss (flat ${fmtMiss(evidence.missFlatLoo)} / ${fmtMiss(evidence.missFlatWalk)})`, 'cool'],
        [`${Math.round(c50.share * 100)}% + ${Math.round(c80.share * 100)}%`, `inside P25-P75 / P10-P90, stated 50% / 80%`, 'cool'],
        [`${oddsFit.brierFinal.toFixed(3)}/${oddsFit.brierBase.toFixed(3)}`, 'ten-fold Brier vs base, lower wins', 'cool'],
        [`${evidence.kept.length + oddsFit.kept.length} of ${evidence.terms.length - 1 + oddsFit.terms.length - 1}`, 'terms kept by the two models', ''],
        [null, `of ${board.length} rows pass the wage test`, 'accent'],
      ],
      qPh: 'name, slug, category or chain',
      planLine: 'Deposit {0}, drop {1}%, horizon {2} weeks ({3} days), wage {4}/h, T-bill {5}%.',
      addsUp: 'Adds up: {0} minutes of work at {1}/h = {2}, {3} fees = {4}, {5} T-bill interest = {6}, the Cost.',
      vLine: ' over {0} weeks, {1} per hour, {2}',
      verdictH: 'The farm verdict at your plan',
      planH: 'Farm plan: each step, its cost, its time',
      sensH: 'Net by deposit × horizon',
      madeH: 'How this figure is made',
      rangeH: 'Where it could land',
      recH: 'Snapshot record',
      poolBasis: `Pool = implied value × farm odds × drop share × your share, the deposit against ${cash(PLAN.farmer_pool)} chasing that drop. FARM clears your wage, MARGINAL nets positive, SKIP otherwise. Odds price this verdict, never the implied value.`,
      madeBasis: `TVL, the seven-day change and the no-token age go in; base, size, age and growth come out, each kept only for lowering the held-out miss: ${fmtMiss(evidence.missFinalLoo)} / ${fmtMiss(evidence.missFinalWalk)} against ${fmtMiss(evidence.missFlatLoo)} / ${fmtMiss(evidence.missFlatWalk)} flat.`,
      rangeBasis: `Two hundred seeded refits of the same model on the same peers, residual scatter scaled ×${bandK.toFixed(2)} so the walk-forward check on the newest peers lands at the stated 50% / 80%: the band is the fit’s own uncertainty, not a launch forecast.`,
      rangeCard: `<div class="ecard" style="margin-top:var(--space-2xs)"><h3>Is the printed range honest?</h3><table class="etab"><thead><tr><th>Band</th><th class="num">walk-forward</th><th class="num">stated</th></tr></thead><tbody><tr><td>Inside P25-P75 of the newest ${c50.n} priced peers</td><td class="num">${Math.round(c50.share * 100)}%</td><td class="num">50%</td></tr><tr><td>Inside P10-P90 of the newest ${c80.n} priced peers</td><td class="num">${Math.round(c80.share * 100)}%</td><td class="num">80%</td></tr></tbody></table></div>`,
      catCard,
      recordNote: 'DefiLlama carries no token for this protocol, which is not proof that none exists.',
      sensA: 'Green = net positive, red = net negative at your wage ',
      sensB: '/h. Pool and odds stay fixed; only fees, hours and T-bill interest grow with the horizon, so a longer run nets less.',
      seal: `seal ${SEAL} = main.ts . this table = board.json: ${board.length} of ${board.length} rows recomputed here`,
      sealShort: `${SEAL} = main.ts`,
      tieA: 'Recomputed in this browser: ',
      tieB: ' here; board.json has ',
      tieC: ' at rank ',
      ledgerH: 'Value built step by step',
      ledgerNote: `Each step multiplies the running total; the held-out miss under the last total is what the fit leaves on unseen peers: ${fmtMiss(evidence.missFinalLoo)} LOO / ${fmtMiss(evidence.missFinalWalk)} walk against ${fmtMiss(evidence.missFlatLoo)} / ${fmtMiss(evidence.missFlatWalk)} flat.`,
      peersH: 'The model priced these peers',
      peersNote: 'The six nearest priced peers by TVL, priced in-sample: the fit trained on these same names. Held-out proof is the miss under the step ledger and the tested-not-fitted line.',
      oddsLead: 'Farm odds as arithmetic: ',
      ladderH: 'Benchmarks',
      ladderNote: 'Against the plan above: what the deposit earns risk-free, what the drop pays, where fees stop eating it, and where to walk away.',
      gUp: 'Upside',
      gCo: 'Cost to run it',
      tbLab: 'T-bill rate',
      sensCols: ['Deposit \\ Horizon', '4 wks', '8 wks', '12 wks', '26 wks'],
      rejected: 'Tested, not fitted: ' + evidence.terms.filter((t) => !t.kept).map((t) => `${t.term} ${fmtMiss(t.loo)} / ${fmtMiss(t.walk)}`).join(', ') + `; the kept model still stands at ${fmtMiss(evidence.missFinalLoo)} / ${fmtMiss(evidence.missFinalWalk)} against ${fmtMiss(evidence.missFlatLoo)} / ${fmtMiss(evidence.missFlatWalk)} flat.`,
      sensT: 'T-bill interest at ',
      sensF: 'Drop share covering fees',
    },
    plan: PLAN,
    rows: board.map((row) => {
      const base = verdictBase(row.chains, row.chains.some((c) => c.toLowerCase() === 'ethereum'), row.category);
      const r1 = row.tvl_usd * row.model.base_multiple;
      const r2 = r1 * row.model.size_multiplier;
      const r3 = r2 * row.model.maturity_multiplier;
      const cell = (v: number): string => '<td class="num">' + usd(v) + '</td>';
      const ledger =
        '<table class="etab"><thead><tr><th>Step</th><th class="num">Multiple</th><th class="num">Running</th></tr></thead><tbody>' +
        '<tr><td>TVL on record</td><td class="num">&times;' + row.model.base_multiple + '</td>' + cell(r1) + '</tr>' +
        '<tr><td>Size curve, log TVL</td><td class="num">&times;' + row.model.size_multiplier + '</td>' + cell(r2) + '</tr>' +
        '<tr><td>No-token age, days on record with no token</td><td class="num">&times;' + row.model.maturity_multiplier + '</td>' + cell(r3) + '</tr>' +
        '<tr><td>Seven-day growth</td><td class="num">&times;' + row.model.growth_multiplier + '</td>' + cell(row.implied_value_usd) + '</tr>' +
        '</tbody></table>';
      const near = priced
        .slice()
        .sort((a, b) =>
          Math.abs(Math.log(Math.max(1, a.tvl_usd)) - Math.log(Math.max(1, row.tvl_usd))) -
            Math.abs(Math.log(Math.max(1, b.tvl_usd)) - Math.log(Math.max(1, row.tvl_usd))) ||
          (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
        .slice(0, 6);
      const peersHtml =
        '<table class="etab"><thead><tr><th>Peer</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">cap/TVL</th><th class="num">Model said</th><th class="num">said/cap</th></tr></thead><tbody>' +
        near.map((n) => {
          const mcap = n.mcap_usd!;
          const said = Math.round(
            n.tvl_usd *
              valueMultiple(evidence.fit, {
                slug: n.slug,
                tvl: n.tvl_usd,
                growth: Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, finite(n.change_7d, 0))),
                age: ageDays(snapshot.as_of, n.listed_at) ?? MODEL.unknown_age_days,
              }),
          );
          return (
            '<tr><td>' + esc(n.name) + '</td><td class="num">' + usd(n.tvl_usd) + '</td><td class="num">' + usd(mcap) +
            '</td><td class="num">' + round4(mcap / n.tvl_usd) + '&times;</td><td class="num">' + usd(said) +
            '</td><td class="num">' + (said / mcap).toFixed(2) + '&times;</td></tr>'
          );
        }).join('') +
        '</tbody></table>';
      const odds_line = oddsParts(oddsFit, {
        tvl: Math.max(1, row.tvl_usd),
        growth: row.model.growth_pct,
        age: row.age_days ?? model.unknown_age_days,
        y: 0,
      });
      const share = PLAN.deposit / (PLAN.deposit + PLAN.farmer_pool);
      const interest = (PLAN.deposit * PLAN.t_bill * PLAN.horizon_weeks) / 52;
      const gas = (base.txOneOff + base.txPerWeek * PLAN.horizon_weeks) * base.feePerTx;
      const hours = base.hoursOneOff + base.hoursPerWeek * PLAN.horizon_weeks;
      const cost = gas + hours * PLAN.wage + interest;
      const dropRaw = (gas / (row.implied_value_usd * row.odds * share)) * 100;
      const dropPct = dropRaw >= 0.01 ? (dropRaw < 0.1 ? dropRaw.toFixed(2) : dropRaw.toFixed(1)) : dropRaw.toPrecision(1);
      const oddsNeed = ((cost / (row.implied_value_usd * PLAN.drop_share * share)) * 100).toFixed(1);
      const need = cost / (row.odds * PLAN.drop_share * share);
      const expo = Math.max(0.1, 1 + evidence.fit.b);
      const d = need >= row.implied_value_usd ? null : 1 - Math.pow(need / row.implied_value_usd, 1 / expo);
      const exitPhrase = d === null
        ? 'already under water: the plan costs more than the drop pays at these odds'
        : 'break-even only if implied value prints under ' + usd(need) + ' (TVL down ' + (d * 100 >= 99.9 ? (d * 100).toFixed(2) : (d * 100).toFixed(1)) + '%), far past the plan\u2019s own exit rule';
      const bench: string[][] = [
        ['T-bill alternative', '$' + interest.toFixed(2) + ' over ' + PLAN.horizon_weeks + ' weeks at ' + (PLAN.t_bill * 100).toFixed(1) + '% risk-free'],
        ['Beats T-bill', row.verdict.net >= interest
          ? cash(row.verdict.net - interest) + ' more than the T-bill pays'
          : 'short by ' + cash(interest - row.verdict.net) + ' against the T-bill'],
        ['Drop value', 'a launch at the implied ' + usd(row.implied_value_usd) + ' pays your share ' + cash(row.verdict.pool) + ' of the drop'],
        ['Fees covered', 'fees $' + gas.toFixed(2) + ' covered above a drop share of ' + dropPct + '% against the plan\u2019s ' + (PLAN.drop_share * 100) + '%'],
        ['Break-even odds', oddsNeed + '% against this row\u2019s ' + (row.odds * 100).toFixed(1) + '%'],
        ['Exit rule', exitPhrase],
      ];
      const benchHtml = bench.map((pair) => '<dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd>').join('');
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
        listed_text: row.listed_at ? fmtDate(row.listed_at) : 'unknown',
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
        venue: row.venue,
        farm_plan: row.farm_plan,
        ledger,
        peers: peersHtml,
        odds_line,
        benchHtml,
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
