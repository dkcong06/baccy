# Switchyard

Switchyard is an original, play-money five-reel game at `/switchyard.html`.

Choose a $1, $5, $25, $100, or $500 chip to set the total stake, then spin. The wager is deducted and any return credited when the reels appear. The shared bankroll, any unfinished bonus, the last eight results, and Switchyard's Game Total save in the browser. Reset clears the bonus and history alongside the other games.

## Rules and payouts

Each spin shows three symbols on each of five reels. A paying symbol must appear on at least three consecutive reels from the left. Multiply its count on each matching reel to determine the number of winning ways. Each symbol pays at its longest match only. Wilds appear on reels 2–4 and substitute for any paying symbol.

Count all 15 symbols on a paid spin, including multiple scatters on one reel.

| Scatter trigger | Feature | Free-spin multipliers in order |
| --- | --- | --- |
| 5 or more Signals | Signal Run | 1×, 1×, 2×, 2×, 3× |
| 3 or more Wrenches | Express Repair | 2×, 3×, 5× |

When both trigger, Signal Run plays first and Express Repair follows. Both features use the original stake, and free spins cannot retrigger either feature. Any base payout from the triggering spin is still credited. Previously awarded spins keep their stake and remaining multipliers after the update.

### Building awards

Each newly awarded feature starts at Timber Shelter with zero parts. Every Signal and Wrench on its free spins adds one part. The highest tier reached pays once on the final free spin of that feature, in addition to reel wins. The building award uses the original wager without the free-spin multiplier. When both features trigger, each starts a fresh building.

| Tier | Signal Run parts | Express Repair parts | Award per $1 wagered |
| --- | ---: | ---: | ---: |
| Timber Shelter | 0 | 0 | $0.25 |
| Platform Station | 6 | 4 | $0.50 |
| Brick Depot | 11 | 7 | $1.00 |
| Grand Terminal | 16 | 11 | $3.00 |

### Reel payouts

Amounts are total returns per winning way per $1 of total stake.

| Symbol | 3 reels | 4 reels | 5 reels |
| --- | ---: | ---: | ---: |
| Bolt | $0.07 | $0.18 | $0.39 |
| Track | $0.12 | $0.27 | $0.87 |
| Wheel | $0.16 | $0.44 | $1.53 |
| Lantern | $0.44 | $1.00 | $3.11 |
| Engine | $0.68 | $1.81 | $8.88 |

## Theoretical return

The edge is **0.3998%**, equivalent to **99.6002% RTP**, including free spins and building awards across all offered stakes. Individual sessions will vary.

Every cell independently draws one of 40 equally likely tickets. The weights for Bolt, Track, Wheel, Lantern, Engine, Signal, Wild, and Wrench are `[11, 9, 7, 5, 2, 4, 0, 2]` on each outer reel and `[10, 9, 7, 5, 2, 4, 1, 2]` on each inner reel. The engine uses the browser’s cryptographic RNG with rejection sampling.

For a given paying symbol, let `p[j]` be the probability of that symbol or a Wild in one cell on reel `j`. The expected number of ways for an exact `k`-reel match is the product of `3*p[j]` over the first `k` reels. For a 3- or 4-reel match, multiply by `(1-p[k+1])^3` to require that the next reel has zero matches. Multiply by the corresponding paytable amount and sum over symbols and lengths to obtain the base return.

Each scatter count follows a binomial distribution with 15 draws. Signal has probability `4/40` per cell and triggers about 1.2720% of paid spins. Wrench has probability `2/40` per cell and triggers about 3.6200% of paid spins. The features add nine and ten base-spin equivalents respectively. Each free-spin cell has a `6/40` chance of contributing a part, giving 75 independent draws for Signal Run and 45 for Express Repair. Both features pay when their triggers overlap, so the total return is the base return plus each feature’s trigger probability times its expected reel and building payouts. The app computes this ratio with integer arithmetic and rounds it for display.
