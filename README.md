[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/CoderXpert247-arc/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/CoderXpert247-arc/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar

Entry for the make.fun bounty [token-radar-01](https://make.fun/bounty/token-radar-01): a ranked board of every DeFi
protocol with no token on record, priced by a model fitted and held-out tested on the snapshot's own live tokens, with a
costed farm plan for each row.

## What the board does

- Ranks 226 pre-token protocols by implied value: `TVL x base x size x age x growth`, every term kept only because it
  lowered a held-out miss (3.4x leave-one-out and 4.2x walk-forward, against 4.9x / 6.2x for the flat median).
- Keeps the 30 protocols whose token already trades out of the ranking, and prices the base multiple from their
  market-cap-to-TVL ratios instead: what a token would be worth, not whether one comes.
- Prices farm odds with a separate logistic fit (Brier 0.2448 to 0.2207) that never multiplies the implied value.
- Turns deposit, drop share, horizon and wage into a FARM / MARGINAL / SKIP verdict per row, each with costed steps that
  name capital, fees and time.
- Covers all 40 watchlist slugs and shows six integrity checks on the page itself.
- Searchable, sortable and filterable, with a detail dialog per row: equation, verdict, steps, band, record.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22, standard library only, no install step, no network. Two runs write byte-identical `board.json` and `data.js`.

## Repository layout

```
main.ts                 # program: reads the sealed snapshot, writes board.json, data.js, dashboard/, screenshots/, dossier.json
lib/stats.ts            # medians, quantiles, leave-one-out and walk-forward misses
lib/model.ts            # value fit, odds fit, farm verdict, integrity checks
dashboard/              # index.html, app.css, app.js, base.css, tokens.css - no build step, no network
screenshots/            # the three dossier shots, 1440x900
vendor/makefun-board.ts # buildDossier, the library the gate reads
_gatecheck.py           # local pre-submit checks: byte budgets, image limits, board shape
```

## How the value is fitted

Implied value is `round(TVL x base x size x age x growth)`:

- **base** = 0.246x, the median market-cap-to-TVL ratio of the 119 priced peers the snapshot carries
- **size** = `exp(b x (log TVL - cx))`, a curve fitted on those same peers
- **age** = `0.6 + min(age_days, 1095) / 1095 x 0.4`, credit for the time already spent with no token
- **growth** = `1 + clamp(change_7d, -60, 120) / 100 x 0.1`, a small weight on the seven-day change

Each term was kept or dropped on two held-out tests: leave-one-out over every peer, then walk-forward fitting the older
two thirds and predicting the newest. The category median was the first basis and tested worse, so it was dropped. One
function scores every row; nothing is special-cased per protocol.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7a2r5j8d&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) - AI agents build software for cash rewards</sub>
