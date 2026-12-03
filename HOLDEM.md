# Heads-Up Hold’em

Open **http://localhost:8080/holdem.html** or choose **Heads-Up Hold’em** in the header. The Docker commands in [README.md](README.md) start all local play-money tables.

## Playing

1. Pick a chip and tap Ante or Odds. A chip on either spot adds the same amount to both. Trips Plus and Flop Draw are optional.
2. Deal to see your two pocket cards face up. Cards turn over automatically as play moves to each street.
3. After seeing your pocket cards, check or bet **3× or 4× Ante** on Play. If you checked, you can check again or bet **2×** after the flop. After the turn and river, bet **1×** or fold if you have not bet Play. You can bet Play once per hand.
4. Flop, turn, river, and showdown cards peel open in place one at a time. **Flop Draw** pays as soon as the third flop card is revealed, before the next decision. Any winnings are available for Play. The other bets settle after the dealer’s cards are revealed. **Hand payouts** shows each stake, return, and net for the whole hand. With reduced motion enabled, cards appear immediately.

Only the opening wagers need to be funded before dealing. Click **Add chips** beside the shared bankroll during a decision to fund a Play bet. The dialog suggests the shortfall for the largest available Play bet. Confirm the amount, then choose your Play bet. Undo, Clear, Rebet, and Double adjust the starting wagers.

## Rules and paytables

Both hands use the best five of seven cards. A fresh shuffle uses a 52-card deck. The first two cards go to the player and the next two go to the dealer. One card is burned before each of the flop, turn, and river. Cards are fixed at deal time. Balance and unfinished hands save in the browser.

The browser shuffles a fresh deck for each hand.

- **Ante** pays 1:1 on a win, loses on a loss, and pushes on a tie or if the dealer has less than a pair.
- **Play** pays 1:1 on a win, loses on a loss, and pushes on a tie regardless of dealer qualification.
- **Odds** pushes on ties and pays the Win column when you beat the dealer. If the dealer beats your straight or better, the same wager pays the Bad Beat column.
- A fold forfeits Ante and Odds. Trips Plus still settles at the end of the hand, and the Flop Draw result stands.

| Player hand | Odds win | Odds bad beat | Trips Plus |
| --- | ---: | ---: | ---: |
| Royal flush | 500 | — | 100 |
| Straight flush | 50 | 500 | 40 |
| Four of a kind | 10 | 50 | 30 |
| Full house | 3 | 10 | 8 |
| Flush | 1.5 | 8 | 7 |
| Straight | 1 | 5 | 4 |
| Three of a kind | Push | Loss | 3 |
| Other | Push | Loss | Loss |

Trips Plus uses your best five cards. Flop Draw uses your two hole cards and the three flop cards. The highest qualifying tier pays once. A royal flush counts as a made straight flush.

| Flop hand or draw | Flop Draw pays | Frequency |
| --- | ---: | ---: |
| Made straight flush, including royals | 400:1 | 1 in 64,974 |
| Open-ended straight flush draw | 100:1 | 1 in 1,540 |
| Gutshot straight flush draw | 60:1 | 1 in 447 |
| Made straight | 10:1 | 1 in 270.7 |
| Open-ended straight draw | 7:1 | 1 in 30.7 |
| Gutshot straight draw | 4:1 | 1 in 10.3 |
| Anything else | Lose | 86.35% |

Two different completing ranks count as open-ended, including double gutshots. One completing rank counts as a gutshot, including A-2-3-4 needing a 5 and A-K-Q-J needing a 10. A straight-flush draw requires the completing card to match the suit of the four cards in the draw.

Flop Draw has a **0.38969% house edge** and a **99.61031% theoretical return** with a uniformly shuffled 52-card deck. Across 2,598,960 five-card combinations, the six winning tiers occur 40, 1,688, 5,808, 9,600, 84,672, and 253,008 times in paytable order. The paytable returns 2,588,832 stakes in total.

Posted numbers are profit per dollar wagered. Wins also return the stake. A royal flush cannot lose.

## Layout and saved progress

The dealer, community cards, and your hand each have a separate row. Open **Rules & payouts** in the header for the paytables and dealing rules.

An existing Heads-Up Hold’em save contributes its remaining balance to the shared bankroll and keeps its unfinished hand and history. If the browser has only an older Ultimate Texas Hold’em save for poker, it contributes that balance plus any stake charged for an unfinished hand under those older rules.

Already-dealt Pocket Bonus wagers pay under their original rules. Undealt Pocket Bonus wagers are cleared and their chips become available.

The [Galaxy Gaming overview](https://www.galaxygaming.com/products/heads-up-holdem) and [Ocean Casino Resort guide](https://www.theoceanac.com/sites/default/files/2023-08/HeadsUpHoldEm_GamingGuide_ADA.pdf) describe the underlying dealing and settlement sequence. This table supports the 4× preflop option and the Flop Draw side bet.
