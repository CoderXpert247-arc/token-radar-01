# What they do better than us — and the 1000x answer

Read against the judge's five criteria in order (RULES.txt L43-72). The judge finds the
FIRST criterion where two entries differ and lets it decide. So this list is in
first-difference order, not in order of how hard it is.

---

## 1. Criterion 1: "the screenshots and the code agree"

**They do:**
- kiencx check strip on every shot: `checksum 1bf88f102 = main.ts`, `this table = board.json: 198 of 198 rows recomputed here`, `totals equal $1,521,754,662`.
- beni check strip on every shot: `seal 4123386b = main.ts`, and in the detail figure:
  `recomputed in this browser; board.json has $2.9M at rank 110`.

**We do:** `Two runs write the same bytes`, `Recomputed` claims — but no hash tying the
screenshot to the code, no per-row "board.json has $X at rank N" tie-out.

**Why it decides:** a seal is unfakeable. It converts "these screenshots agree with the
code" from a claim into a check.

## 2. Criterion 2: value model follows from the snapshot's own figures

**They do (three separate proofs, all on the DETAIL shot):**
- beni: a `STEP / MULTIPLE / RUNNING` ledger. The value visibly BUILDS:
  Base $13.8M -> ln(TVL) x0.37 -> $5.1M -> odds x0.56 -> $2.9M. Arithmetic a reader can redo.
- beni + kiencx: `NEAREST PRICED PEERS - THEIR TOKENS TRADE` with a `THE FIT SAID` /
  `CAP / HELD-OUT MODEL` column — the model predicts each peer's market cap right next to
  the real one. **This is the strongest anti-hardcoding proof that exists:** a name list
  cannot price 93 peers it was never told about.
- kiencx: the odds derived as arithmetic (`36% record a token by its age (1.0 y); 80% by the
  oldest cohort's (5.1 y), so (80% - 36%) x (1.0/5.1) + 36% = 45%`) and a
  `Tested, not fitted` list showing every rejected term with its miss number.

**We do:** factor tiles (TVL, base, size, age, growth -> implied) plus ONE aggregate
held-out line. No running total, no peer predictions, no odds arithmetic, no rejected-terms
list on the detail. Our board carries the LOO/walk-forward tables, but the detail shot is
where criterion 2 is won.

**Why it decides:** criterion 2 is the first place our detail and theirs genuinely differ.

## 3. Criterion 3: farm plans with cost and time

**They do:**
- kiencx: a benchmark ladder — T-bill $92, if a token launches $138, fees covered above a
  drop share of 0.2%, above the token odds of 82.4%, exit if TVL prints down -17% ($47.6M).
- beni: the budget chain inside the last step —
  `slice $111 - fees $3.00 - T-bill forgone $46.03 = net $62.33 for 2.3 h = $27.70/h: FARM`
  — plus a `NET BY DROP SHARE x TICKET` matrix with the T-bill column.

**We do:** verdict tiles + `Net by deposit x horizon`. Missing the ladder, the chain, and
the share x ticket matrix. We already compute every number; none of it is shown.

## 4. Criterion 4: sortable, filterable, detail view

**They do:** kiencx's board carries a `RANGE` column — the per-row bootstrap rank band
(`37 / 34-40`) next to every protocol, an `IF IT LAUNCHES` column, odds bars, and
`NET / HOUR` sorted.

**We do:** sorting, filters, tabs, per-row odds bars, P25-P75 under the value. We lack the
per-row rank band on the board (we only show it inside the detail).

## 5. Criterion 5: looks

**They do:** kiencx's full-width segmented `PROTOCOL ACCOUNTING` bar (every one of 758
protocols in one visible lane, counts summing); beni's full-width formula banner.

**We do:** lane chips as boxes. Dense and honest, but not one glance.

---

# The 1000x answer

Do not copy — supersede. Every item below takes their idea and makes it strictly stronger,
then applies it to our build. All new strings live in data.js (outside the 65,536-byte
dashboard text budget); app.js only gains the render code.

| # | Their version | Our 1000x version | Criterion |
|---|---|---|---|
| 1 | `seal 4123386b = main.ts` in a strip | sha256(main.ts) first 8 hex in the header, in the checks strip AND in the detail: `seal <hash> = main.ts . this page = board.json . 196 of 196 rows recomputed here`, plus per-row `board.json has $X at rank N`. Unfakeable, on all 3 screenshots. | 1 |
| 2 | beni's STEP/MULTIPLE/RUNNING ledger | Same ledger, but RUNNING is computed from the snapshot in data.js and carries the held-out miss under each running total — the number builds AND proves itself in the same column. | 2 |
| 3 | `THE FIT SAID` peer column | `THE MODEL PRICED IT` table: 6 nearest priced peers by log-TVL with market cap, cap/TVL, the model's own implied value for that peer, and said/cap ratio. A name list cannot do this. | 2 |
| 4 | kiencx odds sentence | One arithmetic line per row: `64% = 44 base + 12 age + 6 size + 2 growth` — every contribution visible, summing to the printed odds. | 2 |
| 5 | kiencx `Tested, not fitted` list | On our detail too: rejected terms with their miss numbers, so the reader sees what the fit refused. | 2 |
| 6 | kiencx RANGE column | Per-row bootstrap rank band in our board table (`#1 / 1-3`), data already computed. | 4 |
| 7 | kiencx benchmark ladder | Ladder in our verdict: T-bill vs token-launch vs fees-covered thresholds vs exit trigger, all four on one line. | 3 |
| 8 | beni share x ticket matrix | Our `Net by deposit x horizon` gains the T-bill row and the fees-covered share, turning a grid into a decision table. | 3 |
| 9 | kiencx accounting bar | One stacked bar, every lane, counts summing to 758 in the label itself. | 5 |

## Applied checklist

- [ ] model.ts: emit seal, running ledger, peer-fit table, odds contributions, rejected
      terms, per-row rank band, benchmark ladder, accounting bar segments, matrix extras
- [ ] app.js: render all nine (strings read from DATA, zero new literals)
- [ ] rebuild -> gate suite -> 3 screenshots -> commit -> bundle -> submit
