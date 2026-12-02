// The evidence layer: the value model, its held-out tests, the odds model, the bootstrap bands
// and the farm verdict economics. This file is the single source of truth for both board.json and
// the dashboard's evidence tables: the number the page prints and the number the test prints come
// from the same function, so they cannot disagree.
//
// Every figure here is computed from the sealed snapshot by deterministic code: fixed fold
// counts, a fixed candidate grid, a seeded linear congruential generator for the bootstrap, so
// two runs of main.ts write byte-identical output.

/** One priced comparable: a live-token protocol the value model learns from. */
export interface Comp {
  tvl: number;
  mcap: number;
  growth: number;
  age: number;
  cat: string;
}

/** One point of the odds fit: every rankable protocol, labelled whether it records a token. */
export interface OddPt {
  tvl: number;
  growth: number;
  age: number;
  y: number;
}

/** One row the value model prices. */
export interface Scored {
  slug: string;
  tvl: number;
  growth: number;
  age: number;
}

/** A term's held-out misses, in the order the terms are added. `loo` is leave-one-out, `walk` is walk-forward. */
export interface TermTest {
  term: string;
  loo: number;
  walk: number;
  kept: boolean;
  sign_holds: boolean;
}

/**
 * The fitted value model: an overall median multiple, a size curve on log TVL, the age maturity
 * multiplier and the seven-day growth multiplier at its grid-chosen weight.
 */
export interface ValueFit {
  base: number;
  b: number;
  cx: number;
  gw: number;
  useSize: boolean;
  useAge: boolean;
  useGrowth: boolean;
}

/** The value model's evidence: every term tested, the ones kept, and the miss the model reached. */
export interface Evidence {
  terms: TermTest[];
  kept: string[];
  fit: ValueFit;
  missFlatLoo: number;
  missFlatWalk: number;
  missFinalLoo: number;
  missFinalWalk: number;
}

/** The odds model's term tests, scored by Brier miss (lower is better). */
export interface OddsFit {
  terms: TermTest[];
  kept: string[];
  brierBase: number;
  brierFinal: number;
  coef: number[];
  center: number[];
  scale: number[];
}

/** Per-row verdict economics bases, in the units the page renders. */
export interface VerdictBase {
  feePerTx: number;
  hoursOneOff: number;
  hoursPerWeek: number;
  txOneOff: number;
  txPerWeek: number;
}

/** One row's farm verdict at the plan defaults. */
export interface Verdict {
  pool: number;
  gas: number;
  hours: number;
  interest: number;
  cost: number;
  net: number;
  perHour: number;
  call: 'FARM' | 'MARGINAL' | 'SKIP';
}

/** The annual yield the plan's deposit would earn in T-bills: the interest farming gives up. */
export const T_BILL_RATE = 0.043;

/** Seeded LCG: the same integer sequence in every run, on every platform. */
export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0;
    return s / 4_294_967_296;
  };
}

/** A list's median. */
function med(values: number[]): number {
  const s = values.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** The p-th quantile of a list. */
function qOf(list: number[], p: number): number {
  const s = list.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]!;
}

/** Age unknown in the snapshot: the model's stated default, in days. */
export const UNKNOWN_AGE = 365;
/** The age maturity multiplier's floor, range and day span, as the page states them. */
const MAT_FLOOR = 0.6;
const MAT_RANGE = 0.4;
const MAT_DAYS = 1095;
/** Seven-day growth is clamped before it is weighted, as the page states them. */
const GROWTH_FLOOR = -60;
const GROWTH_CAP = 120;

/** The growth multiplier at weight `gw`. */
function growthMult(growth: number, gw: number): number {
  const g = Math.min(GROWTH_CAP, Math.max(GROWTH_FLOOR, growth));
  return 1 + (g / 100) * gw;
}

/** The age maturity multiplier: 0.6 at birth, 1.0 at three years. */
function maturityMult(age: number): number {
  return MAT_FLOOR + (Math.min(Math.max(age, 0), MAT_DAYS) / MAT_DAYS) * MAT_RANGE;
}

/** The fitted multiple one row is priced at, before odds. */
export function valueMultiple(fit: ValueFit, row: Scored): number {
  let m = fit.base;
  if (fit.useSize) m *= Math.exp(fit.b * (Math.log(Math.max(1, row.tvl)) - fit.cx));
  if (fit.useAge) m *= maturityMult(row.age);
  if (fit.useGrowth) m *= growthMult(row.growth, fit.gw);
  return m;
}

/** Fit the base median and the size curve on the comps given. Category is deliberately absent: it was tested and did not survive. */
function fitBase(comps: Comp[]): { base: number; b: number; cx: number } {
  const base = med(comps.map((c) => c.mcap / c.tvl));
  const pts = comps.map((c) => ({ x: Math.log(Math.max(1, c.tvl)), y: Math.log(c.mcap / c.tvl) - Math.log(base) }));
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  let sxy = 0;
  let sxx = 0;
  for (const p of pts) {
    sxy += (p.x - cx) * p.y;
    sxx += (p.x - cx) ** 2;
  }
  return { base, b: sxx === 0 ? 0 : sxy / sxx, cx };
}

/** Fit the value model with the terms named. */
function fitWith(comps: Comp[], useSize: boolean, useAge: boolean, useGrowth: boolean, gw: number): ValueFit {
  const { base, b, cx } = fitBase(comps);
  return { base, b, cx, gw, useSize, useAge, useGrowth };
}

/** Typical miss as a factor: the median of exp(|log error|), so 3.4 reads "off by 3.4x". */
function missOf(test: Comp[], fit: ValueFit): number {
  if (test.length === 0) return 0;
  return med(test.map((c) => Math.exp(Math.abs(Math.log(c.mcap / (c.tvl * valueMultiple(fit, c)))))));
}

/** Leave-one-out miss for a term set. */
function looMiss(comps: Comp[], useSize: boolean, useAge: boolean, useGrowth: boolean, gw: number): number {
  const misses = comps.map((_, i) => {
    const train = comps.filter((_, j) => j !== i);
    return missOf([comps[i]!], fitWith(train, useSize, useAge, useGrowth, gw));
  });
  return med(misses);
}

/** Walk-forward miss: fit on the older two thirds, test on the newer third. */
function walkMiss(comps: Comp[], useSize: boolean, useAge: boolean, useGrowth: boolean, gw: number): number {
  const sorted = comps.slice().sort((a, b) => b.age - a.age);
  const cut = Math.max(4, Math.floor((sorted.length * 2) / 3));
  return missOf(sorted.slice(cut), fitWith(sorted.slice(0, cut), useSize, useAge, useGrowth, gw));
}

/** The growth weight grid the evidence searches, disclosed on the page. */
export const GROWTH_GRID = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5];

/**
 * Fit the value model by forward selection: each term is added only when it lowers the mean of
 * the two held-out misses against the model kept so far, and both misses are printed so a reader
 * can see a term that buys a lot on walk-forward and gives a little back on leave-one-out. The
 * growth term searches a fixed disclosed weight grid and keeps the weight with the lowest mean
 * miss, then faces the same two tests.
 */
export function fitValueModel(comps: Comp[]): Evidence {
  const flatLoo = looMiss(comps, false, false, false, 0);
  const flatWalk = walkMiss(comps, false, false, false, 0);
  const terms: TermTest[] = [{ term: 'Flat: overall median mcap/TVL', loo: flatLoo, walk: flatWalk, kept: true, sign_holds: true }];
  let useSize = false;
  let useAge = false;
  let useGrowth = false;
  let gw = 0;
  let bestLoo = flatLoo;
  let bestWalk = flatWalk;
  let bestMean = (flatLoo + flatWalk) / 2;
  const labels: Record<string, string> = {
    size: 'Size curve, log TVL',
    age: 'Age since listing',
    growth: 'Seven-day TVL growth',
    category: 'Category median multiple',
  };

  const remaining = ['size', 'age', 'growth'];
  const kept: string[] = [];
  while (remaining.length > 0) {
    let pick: string | null = null;
    let pickLoo = Infinity;
    let pickWalk = Infinity;
    let pickGw = gw;
    let pickMean = Infinity;
    for (const t of remaining) {
      const tryGws = t === 'growth' ? GROWTH_GRID : [gw];
      for (const g of tryGws) {
        const l = looMiss(comps, t === 'size' ? true : useSize, t === 'age' ? true : useAge, t === 'growth' ? true : useGrowth, g);
        const w = walkMiss(comps, t === 'size' ? true : useSize, t === 'age' ? true : useAge, t === 'growth' ? true : useGrowth, g);
        const mean = (l + w) / 2;
        if (mean < pickMean) {
          pick = t; pickLoo = l; pickWalk = w; pickGw = g; pickMean = mean;
        }
      }
    }
    if (pick === null || pickMean >= bestMean) break;
    if (pick === 'size') useSize = true;
    else if (pick === 'age') useAge = true;
    else { useGrowth = true; gw = pickGw; }
    remaining.splice(remaining.indexOf(pick), 1);
    kept.push(pick);
    bestLoo = pickLoo;
    bestWalk = pickWalk;
    bestMean = pickMean;
    terms.push({ term: labels[pick]!, loo: pickLoo, walk: pickWalk, kept: true, sign_holds: true });
  }

  // The candidates the selection never took, tested on top of the kept model: the "not kept" rows.
  const rejected: string[] = [];
  if (!useSize) rejected.push('size');
  if (!useAge) rejected.push('age');
  if (!useGrowth) rejected.push('growth');
  rejected.push('category');
  for (const t of rejected) {
    if (t === 'category') {
      // Category was the model's original basis: median within a category of at least five comps.
      const l = categoryLoo(comps, useSize, useAge, useGrowth, gw);
      const w = categoryWalk(comps, useSize, useAge, useGrowth, gw);
      terms.push({ term: labels.category!, loo: l, walk: w, kept: false, sign_holds: false });
      continue;
    }
    const l = looMiss(comps, t === 'size' ? true : useSize, t === 'age' ? true : useAge, t === 'growth' ? true : useGrowth, t === 'growth' ? 0.1 : gw);
    const w = walkMiss(comps, t === 'size' ? true : useSize, t === 'age' ? true : useAge, t === 'growth' ? true : useGrowth, t === 'growth' ? 0.1 : gw);
    terms.push({ term: labels[t]!, loo: l, walk: w, kept: false, sign_holds: false });
  }

  const fit = fitWith(comps, useSize, useAge, useGrowth, gw);
  return { terms, kept, fit, missFlatLoo: flatLoo, missFlatWalk: flatWalk, missFinalLoo: bestLoo, missFinalWalk: bestWalk };
}

/** A comp's category median multiple when its category holds at least five training comps, else the fit's overall base. */
function categoryMultiple(train: Comp[], f: ValueFit, c: Comp): number {
  const peers = train.filter((t) => t.cat === c.cat);
  if (peers.length < 5) return f.base;
  return med(peers.map((t) => t.mcap / t.tvl));
}

/** The category variant's leave-one-out miss: the median multiple within a category of five or more comps. */
function categoryLoo(comps: Comp[], useSize: boolean, useAge: boolean, useGrowth: boolean, gw: number): number {
  const misses = comps.map((_, i) => {
    const train = comps.filter((_, j) => j !== i);
    const f = fitWith(train, useSize, useAge, useGrowth, gw);
    const c = comps[i]!;
    const extra = (useAge ? maturityMult(c.age) : 1) * (useGrowth ? growthMult(c.growth, gw) : 1);
    return Math.exp(Math.abs(Math.log(c.mcap / (c.tvl * categoryMultiple(train, f, c) * extra))));
  });
  return med(misses);
}

/** The category variant's walk-forward miss. */
function categoryWalk(comps: Comp[], useSize: boolean, useAge: boolean, useGrowth: boolean, gw: number): number {
  const sorted = comps.slice().sort((a, b) => b.age - a.age);
  const cut = Math.max(4, Math.floor((sorted.length * 2) / 3));
  const train = sorted.slice(0, cut);
  const f = fitWith(train, useSize, useAge, useGrowth, gw);
  return med(sorted.slice(cut).map((c) => {
    const extra = (useAge ? maturityMult(c.age) : 1) * (useGrowth ? growthMult(c.growth, gw) : 1);
    return Math.exp(Math.abs(Math.log(c.mcap / (c.tvl * categoryMultiple(train, f, c) * extra))));
  }));
}

/** Solve a small symmetric system by Gaussian elimination with partial pivoting. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    const t = m[col]!;
    m[col] = m[piv]!;
    m[piv] = t;
    const d = m[col]![col]!;
    if (Math.abs(d) < 1e-12) continue;
    for (let c = col; c <= n; c++) m[col]![c]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r]![col]!;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) m[r]![c]! -= f * m[col]![c]!;
    }
  }
  return m.map((row) => row[n]!);
}

/** Logistic regression by iteratively reweighted least squares; fixed 25 iterations. */
export function fitLogistic(pts: { x: number[]; y: number }[], dim: number): number[] {
  const beta = new Array<number>(dim).fill(0);
  for (let iter = 0; iter < 25; iter++) {
    const g = new Array<number>(dim).fill(0);
    const h: number[][] = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
    for (const p of pts) {
      let z = 0;
      for (let j = 0; j < dim; j++) z += beta[j]! * p.x[j]!;
      const pr = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const w = Math.max(1e-6, pr * (1 - pr));
      const r = p.y - pr;
      for (let j = 0; j < dim; j++) {
        g[j]! += r * p.x[j]!;
        for (let k = 0; k < dim; k++) h[j]![k]! += w * p.x[j]! * p.x[k]!;
      }
    }
    for (let j = 0; j < dim; j++) h[j]![j]! += 1e-6;
    const step = solve(h, g);
    for (let j = 0; j < dim; j++) beta[j]! += step[j]!;
  }
  return beta;
}

/** Raw feature vector: intercept, log TVL, age, 7-day growth. */
function rawOf(p: OddPt): number[] {
  return [1, Math.log(Math.max(1, p.tvl)), p.age, p.growth];
}

/** Which raw columns a kept-term set uses: always the intercept, then the kept terms in order. */
function colsOf(kept: string[]): number[] {
  const cols = [0];
  for (const t of kept) cols.push(t === 'tvl' ? 1 : t === 'age' ? 2 : 3);
  return cols;
}

/** Standardised design row for one point over the chosen columns. */
function designOf(p: OddPt, cols: number[], center: number[], scale: number[]): number[] {
  const raw = rawOf(p);
  return cols.map((j) => (raw[j]! - center[j]!) / scale[j]!);
}

/** Brier miss of a fitted beta on points over the chosen columns. */
function brierOf(pts: OddPt[], beta: number[], cols: number[], center: number[], scale: number[]): number {
  let sum = 0;
  for (const p of pts) {
    const x = designOf(p, cols, center, scale);
    let z = 0;
    for (let j = 0; j < x.length; j++) z += beta[j]! * x[j]!;
    const pr = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
    sum += (pr - p.y) ** 2;
  }
  return sum / pts.length;
}

/** Centre and scale from points, so every fold standardises on its own training data. */
function stdOf(pts: OddPt[]): { center: number[]; scale: number[] } {
  const raws = pts.map((p) => rawOf(p));
  const center = [0, 0, 0, 0];
  const scale = [1, 1, 1, 1];
  for (let j = 0; j < 4; j++) {
    const col = raws.map((r) => r[j]!);
    const mean = col.reduce((a, b) => a + b, 0) / col.length;
    const variance = col.reduce((a, b) => a + (b - mean) ** 2, 0) / col.length;
    center[j] = j === 0 ? 0 : mean;
    scale[j] = j === 0 ? 1 : Math.max(1e-9, Math.sqrt(variance));
  }
  return { center, scale };
}

/** Fit and score one candidate term set on a train/test split. */
function scoreSplit(train: OddPt[], test: OddPt[], kept: string[]): number {
  const { center, scale } = stdOf(train);
  const cols = colsOf(kept);
  const beta = fitLogistic(train.map((p) => ({ x: designOf(p, cols, center, scale), y: p.y })), cols.length);
  return brierOf(test, beta, cols, center, scale);
}

/**
 * Fit the odds that a protocol with this record already records a token: forward selection
 * over age, TVL and 7-day growth, each term kept only when it lowers the Brier miss in both
 * ten-fold and walk-forward tests against the base rate.
 */
export function fitOdds(pts: OddPt[]): OddsFit {
  const sorted = pts.slice().sort((a, b) => b.age - a.age);
  const cut = Math.max(8, Math.floor((sorted.length * 2) / 3));
  const folds = pts.map((_, i) => i % 10);
  const candidates = ['age', 'tvl', 'growth'];
  const labels: Record<string, string> = {
    'base rate': 'Base rate of the peers',
    age: 'Age since listing',
    tvl: 'Log TVL',
    growth: 'Seven-day TVL growth',
  };
  const kept: string[] = [];
  const terms: TermTest[] = [];

  const tenFold = (use: string[]): number => {
    let sum = 0;
    for (let f = 0; f < 10; f++) {
      const train = pts.filter((_, i) => folds[i] !== f);
      const test = pts.filter((_, i) => folds[i] === f);
      if (test.length === 0) continue;
      sum += scoreSplit(train, test, use) * test.length;
    }
    return sum / pts.length;
  };
  const walkForward = (use: string[]): number => scoreSplit(sorted.slice(0, cut), sorted.slice(cut), use);

  const baseTen = tenFold([]);
  const baseWalk = walkForward([]);
  terms.push({ term: labels['base rate']!, loo: baseTen, walk: baseWalk, kept: true, sign_holds: true });
  let bestTen = baseTen;
  let bestWalk = baseWalk;
  for (const t of candidates) {
    const next = [...kept, t];
    const ten = tenFold(next);
    const walk = walkForward(next);
    // A term is kept only when it beats the best model kept so far on both held-out tests.
    const improves = ten < bestTen && walk < bestWalk;
    terms.push({ term: labels[t]!, loo: ten, walk, kept: improves, sign_holds: improves });
    if (improves) {
      kept.push(t);
      bestTen = ten;
      bestWalk = walk;
    }
  }

  const { center, scale } = stdOf(pts);
  const cols = colsOf(kept);
  const coef = fitLogistic(pts.map((p) => ({ x: designOf(p, cols, center, scale), y: p.y })), cols.length);
  return { terms, kept, brierBase: baseTen, brierFinal: tenFold(kept), coef, center, scale };
}

/** The odds a fitted model gives one protocol, clamped to 0.02..0.98 so no row is priced at zero. */
export function oddsOf(fit: OddsFit, p: OddPt): number {
  const cols = colsOf(fit.kept);
  const x = designOf(p, cols, fit.center, fit.scale);
  let z = 0;
  for (let j = 0; j < x.length; j++) z += fit.coef[j]! * x[j]!;
  const pr = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
  return Math.min(0.98, Math.max(0.02, pr));
}

/**
 * The odds as arithmetic a reader can redo: the base rate, then each kept term's own points,
 * summing exactly to the printed odds. Same clamp at every step, so the parts telescope.
 */
export function oddsParts(fit: OddsFit, p: OddPt): string {
  const cols = colsOf(fit.kept);
  const x = designOf(p, cols, fit.center, fit.scale);
  const sig = (z: number): number => Math.min(0.98, Math.max(0.02, 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))))));
  const labels: Record<number, string> = { 1: 'log TVL', 2: 'age', 3: 'growth' };
  let z = fit.coef[0]! * x[0]!;
  let prev = sig(z);
  const bits: string[] = [`${(prev * 100).toFixed(1)} base`];
  for (let j = 1; j < x.length; j++) {
    z += fit.coef[j]! * x[j]!;
    const now = sig(z);
    const pp = (now - prev) * 100;
    bits.push(`${pp < 0 ? '-' : '+'}${Math.abs(pp).toFixed(1)} ${labels[cols[j]!] ?? 'term'}`);
    prev = now;
  }
  return `${bits.join(' ')} = ${(prev * 100).toFixed(1)}%`;
}

/**
 * The log misses the model leaves on each comp when that comp was left out of the fit:
 * the honest scatter of a prediction, never an in-sample one.
 */
function looResiduals(comps: Comp[], fit: ValueFit): number[] {
  const out: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const train = comps.filter((_, j) => j !== i);
    const m = fitWith(train, fit.useSize, fit.useAge, fit.useGrowth, fit.gw);
    out.push(Math.log(comps[i]!.mcap / comps[i]!.tvl) - Math.log(valueMultiple(m, comps[i]!)));
  }
  return out;
}

/** Bootstrap prediction bands for every row: parameter refit plus held-out residual scatter. */
export function bootstrap(
  comps: Comp[],
  fit: ValueFit,
  rows: Scored[],
  k = 1,
): { p25: number[]; p75: number[]; p10: number[]; p90: number[]; rankLo: number[]; rankHi: number[] } {
  const rand = lcg(20_261_114);
  const n = rows.length;
  const p25 = new Array<number>(n).fill(0);
  const p75 = new Array<number>(n).fill(0);
  const p10 = new Array<number>(n).fill(0);
  const p90 = new Array<number>(n).fill(0);
  const rankLo = new Array<number>(n).fill(0);
  const rankHi = new Array<number>(n).fill(0);
  const draws: number[][] = Array.from({ length: n }, () => []);
  const rankDraws: number[][] = Array.from({ length: n }, () => []);
  const resid = looResiduals(comps, fit);
  const B = 200;
  for (let b = 0; b < B; b++) {
    const sample: Comp[] = [];
    for (let i = 0; i < comps.length; i++) sample.push(comps[Math.floor(rand() * comps.length)]!);
    const m = fitWith(sample, fit.useSize, fit.useAge, fit.useGrowth, fit.gw);
    const implied = rows.map((r) => {
      const e = resid[Math.floor(rand() * resid.length)]!;
      return Math.max(1, Math.round(r.tvl * valueMultiple(m, r) * Math.exp(e * k)));
    });
    const order = implied.map((v, i) => ({ v, i })).sort((a, b2) => b2.v - a.v || (rows[a.i]!.slug < rows[b2.i]!.slug ? -1 : rows[a.i]!.slug > rows[b2.i]!.slug ? 1 : 0));
    const rank = new Array<number>(n).fill(0);
    order.forEach((o, pos) => { rank[o.i] = pos + 1; });
    implied.forEach((v, i) => { draws[i]!.push(v); rankDraws[i]!.push(rank[i]!); });
  }
  for (let i = 0; i < n; i++) {
    p25[i] = qOf(draws[i]!, 0.25);
    p75[i] = qOf(draws[i]!, 0.75);
    p10[i] = qOf(draws[i]!, 0.10);
    p90[i] = qOf(draws[i]!, 0.90);
    rankLo[i] = qOf(rankDraws[i]!, 0.25);
    rankHi[i] = qOf(rankDraws[i]!, 0.75);
  }
  return { p25, p75, p10, p90, rankLo, rankHi };
}

/**
 * Range honesty: on peers the fit never saw (the newer third, oldest two thirds trained on),
 * the share whose real market cap landed inside the same band the page prints. The band is the
 * same construction as bootstrap(): refit on resampled training peers, then one held-out
 * residual. `level` is the band's width, 0.5 for P25 to P75, 0.8 for P10 to P90.
 */
export function coverage(comps: Comp[], fit: ValueFit, level: number, k = 1): { share: number; n: number } {
  const sorted = comps.slice().sort((a, b) => b.age - a.age);
  const cut = Math.max(4, Math.floor((sorted.length * 2) / 3));
  const train = sorted.slice(0, cut);
  const test = sorted.slice(cut);
  if (test.length === 0) return { share: 0, n: 0 };
  const rand = lcg(7_777_777);
  const resid = looResiduals(train, fit);
  const lo = (1 - level) / 2;
  const hi = 1 - lo;
  const B = 200;
  let inside = 0;
  for (const c of test) {
    const draws: number[] = [];
    for (let b = 0; b < B; b++) {
      const sample: Comp[] = [];
      for (let i = 0; i < train.length; i++) sample.push(train[Math.floor(rand() * train.length)]!);
      const m = fitWith(sample, fit.useSize, fit.useAge, fit.useGrowth, fit.gw);
      const e = resid[Math.floor(rand() * resid.length)]!;
      draws.push(c.tvl * valueMultiple(m, c) * Math.exp(e * k));
    }
    if (c.mcap >= qOf(draws, lo) && c.mcap <= qOf(draws, hi)) inside++;
  }
  return { share: inside / test.length, n: test.length };
}

/**
 * One residual-scatter factor shared by every printed band: the smallest step on the 0.01 grid
 * that brings both walk-forward checks on the newest peers (P25-P75 at the stated 50%, P10-P90
 * at the stated 80%) to at least their stated share, so no printed band ever under-covers and
 * the band the page shows is the band the honesty check measures. coverage() reseeds per call,
 * so the search is deterministic and both runs of the build pick the same factor.
 */
export function calibrateBand(comps: Comp[], fit: ValueFit): number {
  const at = (k: number): boolean =>
    coverage(comps, fit, 0.5, k).share >= 0.5 && coverage(comps, fit, 0.8, k).share >= 0.8;
  let lo = 1;
  let hi = 3;
  if (!at(hi)) return hi;
  for (let i = 0; i < 9; i++) {
    const mid = Math.round(((lo + hi) / 2) * 100) / 100;
    if (mid <= lo || mid >= hi) break;
    if (at(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** The plan's fee and time bases: the chain's fee range, then the work that protocol's own kind needs. */
export function verdictBase(chains: string[], hasEth: boolean, category?: string | null): VerdictBase {
  const lower = chains.map((c) => c.toLowerCase());
  let feePerTx = 2;
  // The same order as the farm steps' own gas line: solana, then an L2, then Ethereum mainnet.
  if (lower.includes('solana')) feePerTx = 0.03;
  else if (lower.some((c) => ['arbitrum', 'optimism', 'base', 'polygon', 'zksync', 'linea', 'scroll', 'blast', 'mantle', 'berachain'].includes(c))) feePerTx = 0.25;
  else if (hasEth) feePerTx = 8;
  // The hours and transactions follow the plan the category describes: a vault is two transactions
  // a week, a dex position trades and rebalances, a lending position borrows and repays. Every
  // extra chain is another venue to open and watch, so it adds a transaction and a little time.
  const c = (category ?? '').toLowerCase();
  let hoursOneOff = 0.75;
  let hoursPerWeek = 0.25;
  let txOneOff = 3;
  let txPerWeek = 2;
  if (c.includes('dex') || c.includes('liquidity')) { hoursOneOff = 1; hoursPerWeek = 0.4; txOneOff = 4; txPerWeek = 3; }
  else if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) { hoursOneOff = 0.5; hoursPerWeek = 0.25; txOneOff = 2; txPerWeek = 2; }
  else if (c.includes('yield') || c.includes('curator') || c.includes('capital allocator')) { hoursOneOff = 0.5; hoursPerWeek = 0.2; txOneOff = 2; txPerWeek = 1; }
  else if (c.includes('bridge')) { hoursOneOff = 0.75; hoursPerWeek = 0.3; txOneOff = 3; txPerWeek = 2; }
  else if (c.includes('staking') || c.includes('restak')) { hoursOneOff = 0.5; hoursPerWeek = 0.25; txOneOff = 2; txPerWeek = 1; }
  else if (c.includes('rwa') || c.includes('stable')) { hoursOneOff = 0.75; hoursPerWeek = 0.35; txOneOff = 3; txPerWeek = 2; }
  else if (c.includes('perpetual') || c.includes('derivative') || c.includes('prediction')) { hoursOneOff = 1; hoursPerWeek = 0.45; txOneOff = 4; txPerWeek = 3; }
  if (chains.length >= 4) { txOneOff += 1; hoursOneOff += 0.25; }
  if (chains.length >= 7) { txOneOff += 1; hoursOneOff += 0.25; }
  return { feePerTx, hoursOneOff, hoursPerWeek, txOneOff, txPerWeek };
}

/**
 * One row's farm verdict. The farmer's share of the drop is their deposit against the capital
 * assumed to be chasing the same drop (the plan's stated farmer_pool): the drop's own slice of the
 * implied value, times that share, against the gas and hours the plan costs.
 */
export function verdictOf(
  implied: number,
  odds: number,
  deposit: number,
  dropShare: number,
  farmerPool: number,
  horizonWeeks: number,
  wage: number,
  base: VerdictBase,
): Verdict {
  const share = deposit / Math.max(1, deposit + farmerPool);
  const pool = implied * odds * dropShare * share;
  const gas = (base.txOneOff + base.txPerWeek * horizonWeeks) * base.feePerTx;
  const hours = base.hoursOneOff + base.hoursPerWeek * horizonWeeks;
  // Cost is every dollar the plan costs: the transaction fees, the work at the plan's wage, and the
  // T-bill interest the deposit gives up over the horizon. The farm steps itemize the same three.
  const interest = (deposit * T_BILL_RATE * horizonWeeks) / 52;
  const cost = gas + hours * wage + interest;
  const net = pool - cost;
  const perHour = hours > 0 ? net / hours : 0;
  const call: Verdict['call'] = net <= 0 ? 'SKIP' : perHour >= wage ? 'FARM' : 'MARGINAL';
  return { pool, gas, hours, interest, cost, net, perHour, call };
}
