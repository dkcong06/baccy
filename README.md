# Baccy — your private casino tables

A local, play-money casino with Baccarat, Heads-Up Hold’em, Blackjack, and Switchyard. All games use chip betting and one editable bankroll. Baccarat supports peeling from every edge and corner. Blackjack and Heads-Up Hold’em peel cards open in place, one at a time. Switchyard is a 243-ways reel game with two scatter-triggered bonuses. Playing requires no account, API key, paid service, or host Node installation.

Use the game selector at the top of any table. The routes are `/` for Baccarat, `/holdem.html` for Heads-Up Hold’em, `/blackjack.html` for Blackjack, and `/switchyard.html` for Switchyard. Each game keeps its own unfinished round and history. **Game Total** shows that game's profit or loss. **Session Total** combines the profit or loss across all four games. Both totals come from saved game results. Card faces use black spades, red hearts, blue diamonds, and green clubs. See the rules and payouts for [Hold’em](HOLDEM.md), [Blackjack](BLACKJACK.md), and [Switchyard](SWITCHYARD.md). The instructions below cover baccarat.

**Edit** on any table changes the shared balance. During a Blackjack or Hold’em decision, **Add chips** tops up the balance in play money without affecting Game Total or Session Total. Undealt bets stay available to the table where they were placed. **Reset** restores the shared balance to $1,000 and clears every game’s bets, unfinished rounds, and history after confirmation.

In Hold’em, Flop Draw checks your two hole cards and the three flop cards. The payout reaches the shared bankroll when the flop finishes revealing, so it can fund Play.

On upgrade, an existing shared save keeps its bankroll and table sessions. Balances from legacy separate saves are added together once when the shared save is first written. A fresh browser starts with $1,000. Shared bankroll updates use browser locks so open tabs cannot spend the same chips.

## Run with Docker

With Docker Desktop running, open a terminal in this directory:

```powershell
docker compose up --build -d baccy
```

Open **http://localhost:8080**. The build runs syntax checks and all tests before producing the application. The port is bound to `127.0.0.1`, so it is available on this computer only. The container runs as an unprivileged user with a read-only filesystem.

```powershell
# Application status
docker compose ps

# Stop the application
docker compose down

# Rebuild and restart after source changes
docker compose up --build -d baccy

# Run checks explicitly in a container
docker compose run --build --rm --no-deps check
```

If port 8080 is occupied, change the left-hand port in `compose.yaml`, for example `127.0.0.1:8081:8080`, then open http://localhost:8081. Browser saves are specific to the address/port used.

## Playing baccarat

1. Click **Edit** by the bankroll to set $0–$1,000,000 in play money (up to two decimal places). The initial bankroll is $1,000.
2. Choose a **$1, $5, $25, $100, or $500 chip**. Click a betting area repeatedly to build the desired wager. Multiple main and side bets are supported, including side bets without a main bet.
3. Use **Undo**, **Clear**, **Double**, or **Rebet** to adjust your wagers. Bets cannot exceed your bankroll. Undo removes the most recent chip addition; Double adds the existing amount to each occupied betting area.
4. Click **Deal hand**. Wagers are deducted and locked until the hand settles.
5. Click any face-down card, or **Peel next card**. Drag inward from any of the four corners or four sides. The face appears under folded paper as you drag, and the corner ranks and suits appear when the peel is complete. Release early to let the back settle into place, or drag past the threshold and release to finish. **Enter**, **Space**, and **Quick reveal** also complete the peel.
6. Reveal the initial four cards. Required third cards appear one at a time using the standard drawing rules. **Reveal all cards** completes the hand without peeling.
7. The result shows the hand winner and your net gain/loss across every wager. Click **Next hand**, then place new chips or **Rebet**.

Balances, committed bets, the current shoe, partially revealed hands, history, and Baccarat's Game Total save automatically to this browser's local storage. Reloading resumes an unfinished hand. Storage is local to the browser; using another browser or clearing site data starts a separate session. Shuffle resets the displayed shoe history and preserves your bankroll and totals.

## Baccarat rules and payouts

The standard shoe uses eight decks and a cut at 52 cards remaining. Finish any hand that crosses the cut, then start a new shoe on the next deal. The browser shuffles shoes using a cryptographic random source and unbiased Fisher–Yates sampling. This practice table does not burn a card. The history display is a simple bead grid of recent results.

All odds below are **profit odds**, with the winning stake returned in addition. Player and Banker main bets push on any tie. Money is accounted for in integer cents; chip wagers are whole dollars, so half-pay Banker wins are exact.

| Bet | Winning condition | Profit |
| --- | --- | --- |
| Player | Player total exceeds Banker | 1:1 |
| Banker | Banker total exceeds Player, except a 6 | 1:1 |
| Banker on 6 | Banker wins with a total of 6 | 1:2 |
| Tie | Equal totals | 8:1 |
| Player / Banker Pair | First two cards have the same rank on that side | 11:1 |
| Super Six | Banker wins with a 6, with two or three cards | 12:1 |
| Player / Banker Dragon Bonus | Natural win on the selected side | 1:1 |
| Dragon Bonus | Natural tie | Push |
| Dragon Bonus | Non-natural win by 9 / 8 / 7 points | 30:1 / 10:1 / 6:1 |
| Dragon Bonus | Non-natural win by 6 / 5 / 4 points | 4:1 / 2:1 / 1:1 |
| Dragon Bonus | Any other result | Loss |

A natural win takes priority over the Dragon Bonus margin table. An ordinary non-natural tie loses both Dragon Bonus bets. Super Six is separate from the half-pay rule on a main Banker bet. Side bets settle independently.

The first two cards go to Player and the next two go to Banker. Aces count as 1, 2–9 at face value, and 10/J/Q/K as 0. Totals are modulo 10. An initial 8 or 9 stops both hands. Otherwise Player draws on 0–5. When Player stands, Banker draws on 0–5. When Player draws, Banker draws as follows:

| Banker initial total | Player third-card values that cause Banker to draw |
| --- | --- |
| 0–2 | All |
| 3 | All except 8 |
| 4 | 2–7 |
| 5 | 4–7 |
| 6 | 6–7 |
| 7 | None |

Rule references checked 2026-11-24:

- [The Venetian: Baccarat and no-commission rules](https://www.venetianlasvegas.com/resort/casino/table-games/how-to-play-baccarat.html)
- [Potawatomi: Dragon Bonus payout table](https://www.potawatomi.com/casino/table-games/how-to-play/baccarat)
- [Washington State Gambling Commission: Super Six description, section 7.2](https://wsgc.wa.gov/sites/default/files/2025-02/3187%20Baccarat%20-%20Approval%20Letter%20ETG%20%28updated%29signed_0.pdf)

Casino variants differ; the selected payout table above is also available in **Rules & payouts** inside the game.

## Implementation and checks

- `src/engine.js`: shoe generation, drawing rules, and payout calculations.
- `src/session.js`: chip ledger, bankroll, reveal gating, and one-time settlement.
- `src/app.js`: browser UI, persistence, card art, and pointer/keyboard peeling.
- `src/style.css`: responsive felt table and card/chip presentation.
- `server.js`: dependency-free Node static server, security headers, `/health`, and game assets.
- `test/engine.test.js`: drawing-table coverage, side-bet edge cases, accounting, reveal order, reload recovery, and 10,000 randomized hands.
- `src/holdem-engine.js`: five/seven-card poker evaluation, single-deck dealing, and all Hold’em payouts.
- `src/holdem-session.js`: Hold’em wagers, stage decisions, reveal gating, and settlement.
- `src/holdem-app.js`, `src/holdem.html`, `src/holdem.css`: Hold’em interface and persistence.
- `src/cards.js`: shared card art for Hold’em and Blackjack.
- `src/blackjack-engine.js`, `src/blackjack-session.js`, `src/blackjack-app.js`: Blackjack rules, round state, and interface. See `test/blackjack.test.js` for deterministic rule and payout cases.
- `src/shared-bankroll.js`: shared balance, per-table reservations, storage, and global reset.
- `test/holdem.test.js`: exact poker category and Flop Draw counts across all 2,598,960 five-card hands, kicker comparisons, qualification, side bets, fold behavior, each raise path, opening-wager accounting, and saved-hand recovery.

`npm run lint` uses Node's built-in syntax checker on all JavaScript files, `npm test` uses Node's built-in test runner, and `npm run build` copies the static application to `dist/`. These run inside the Docker build. The games run without external JavaScript dependencies, fonts, or network requests to external services. Rules links only leave the app when clicked.

Practice game state lives in the browser. Local saves are editable by the browser owner and are not designed for real-money play or shared multiplayer balances.
