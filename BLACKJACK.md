# Blackjack

Open **http://localhost:8080/blackjack.html** or choose **Blackjack** in the game selector. The table shares the local play-money bankroll with Baccarat and Heads-Up Hold’em.

## Playing

Select a chip and tap **Blackjack** to place a main wager. You can also tap **In-Between** to add a side wager. **Deal hand** shows both player cards and the dealer’s upcard. Choose from the actions shown for the active hand. Cards peel open in place one at a time. The dealer’s hole card appears when the dealer’s hand is revealed. Card slots have a consistent size, and wide card rows and split hands can scroll horizontally. With reduced motion enabled, cards appear immediately. After the round, **Round payouts** shows the stake, return, and net for each hand and the side bet.

During your turn, click **Add chips** beside the shared bankroll to fund an eligible double or split. The dialog suggests the shortfall. Confirm the amount, then choose your move.

The betting spots and hand actions sit below the cards. **New shoe** prepares a fresh six-deck shoe for the next deal. It’s available before the deal or after settlement and preserves your bets, balance, and history.

The browser shuffles each new shoe and saves the remaining cards between hands.

- In each opening deal, the first two cards go to the player. The third card is the dealer’s upcard and the fourth is the dealer’s hole card.
- An opening two-card blackjack pays **3:2**. Other wins pay **1:1**. A tie returns the stake, including when both have blackjack. An ordinary 21 loses to a dealer blackjack.
- The dealer checks for blackjack before player decisions. **Late surrender** is available only as the first action of the original hand once the dealer has checked. It returns half the original main stake.
- The dealer hits below 17 and stands on soft or hard 17 and higher.
- Cards with the same Blackjack point value may split into up to **four hands total**. Split hands use the original main stake each. A split 21 is an ordinary 21.
- Split aces get one new card per hand. A new ace may be re-split if a slot and stake are available. Split aces cannot hit or double.
- Non-ace split hands may double down on their first two cards. Double down places an added stake equal to the current hand’s stake, takes one card, and ends that hand’s turn. A double or split requires enough available chips.
- A generated six-deck shoe has 312 cards and a cut at 52 remaining. The current round finishes after crossing the cut, then the next deal shuffles a new shoe. If the shoe runs out mid-round, the round is void and all wagers are refunded.
- This table omits insurance and even money.

## In-Between

Rank order from low to high is **2 3 4 5 6 7 8 9 10 J Q K A**. Only the player's first two cards and the dealer’s original upcard count. For example, 4 and 6 with a dealer 5 is a one-card spread. The upcard must fall strictly inside the spread unless all three ranks match. Suits do not matter.

| Result | Profit odds |
| --- | ---: |
| Three-card match | 30:1 |
| One-card spread | 10:1 |
| Two-card spread | 6:1 |
| Three-card spread | 4:1 |
| Any other in-between | 1:1 |

A win returns the stake plus profit. The result is shown at the deal. Any return is credited at round settlement and is independent of the main hand, including a dealer blackjack, bust, surrender, or split. The [New York State Gaming Commission Blackjack rules](https://gaming.ny.gov/subchapter-b-casino-gaming-parts-5300-5330) describe the wager and matching paytable.

## Saved progress

The browser preserves Blackjack’s shoe, active round, wagers, history, and Game Total. Existing balances and hands at the other tables carry forward when Blackjack is added. A confirmed **Reset** clears all games and restores the single shared bankroll to $1,000.
