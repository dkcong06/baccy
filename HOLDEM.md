# Heads-Up Hold’em

Open **http://localhost:8080/holdem.html** or choose **Heads-Up Hold’em** in the header. The Docker commands in [README.md](README.md) start all local play-money tables.

## Playing

1. Pick a chip and tap Ante or Odds. A chip on either spot adds the same amount to both. Trips Plus and Pocket Bonus are optional.
2. Deal to see your two pocket cards face up. Cards turn over automatically as play moves to each street.
3. After seeing your pocket cards, check or bet **3× or 4× Ante** on Play. If you checked, you can check again or bet **2×** after the flop. After the turn and river, bet **1×** or fold if you have not bet Play. You can bet Play once per hand.
4. Flop, turn, river, and showdown cards peel open in place one at a time. Bets settle after the dealer’s cards are revealed. The net appears on the felt. **Hand payouts** shows each stake, return, and net. With reduced motion enabled, cards appear immediately.

The table reserves enough chips for a 4× Play bet before dealing. Play is deducted only when bet. The reserve follows you when you switch to Baccarat and drops as the available Play multiplier drops. Undo, Clear, Rebet, and Double adjust the starting wagers.

## Rules and paytables

Both hands use the best five of seven cards. A fresh shuffle uses a 52-card deck. The first two cards go to the player and the next two go to the dealer. One card is burned before each of the flop, turn, and river. Cards are fixed at deal time. Balance and unfinished hands save in the browser.

The browser shuffles a fresh deck for each hand.

- **Ante** pays 1:1 on a win, loses on a loss, and pushes on a tie or if the dealer has less than a pair.
- **Play** pays 1:1 on a win, loses on a loss, and pushes on a tie regardless of dealer qualification.
- **Odds** pushes on ties and pays the Win column when you beat the dealer. If the dealer beats your straight or better, the same wager pays the Bad Beat column.
- A fold forfeits Ante and Odds. Both optional bonuses still settle.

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

Trips Plus uses your best five cards. Pocket Bonus uses only your two pocket cards.

| Pocket cards | Pocket Bonus |
| --- | ---: |
| Pocket aces | 30 |
| Ace with suited king, queen, or jack | 20 |
| Ace with offsuit king, queen, or jack | 10 |
| Other pair | 5 |

Posted numbers are profit per dollar wagered. Wins also return the stake. A royal flush cannot lose.

## Layout and saved progress

The supplied picture sets the betting arrangement and paytables. The dealer, community cards, and your hand each have a separate row. Open **Rules & payouts** in the header to see the payout tables and dealing rules. The reference only specifies two optional betting spots and paytables. Its footer mentions a Bonus Jackpot without providing rules for it.

An existing Heads-Up Hold’em save contributes its remaining balance to the shared bankroll and keeps its unfinished hand and history. If the browser has only an older Ultimate Texas Hold’em save for poker, it contributes that balance plus any stake charged for an unfinished hand under those older rules.

The [Galaxy Gaming overview](https://www.galaxygaming.com/products/heads-up-holdem) and [Ocean Casino Resort guide](https://www.theoceanac.com/sites/default/files/2023-08/HeadsUpHoldEm_GamingGuide_ADA.pdf) describe the underlying dealing and settlement sequence. This table uses the payout numbers from the supplied picture and adds the requested 4× preflop option.
