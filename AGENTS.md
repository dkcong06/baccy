# Baccy

- Keep this project local-only and use play money only.
- Use Docker for all Node tooling; do not install dependencies on the host.
- `docker compose up --build -d` builds, checks, tests, and starts the app at http://localhost:8080.
- `docker compose run --rm --no-deps check` runs syntax checks and engine tests inside the build image.
- `docker compose down` stops the app.
- Source is in `src/`; Node built-in tests are in `test/`. No external runtime dependencies.
- Keep drawing/payout logic in `src/engine.js`, wallet/session transitions in `src/session.js`, and UI in `src/app.js`.
- Heads-Up Hold’em and Blackjack have corresponding `holdem-*` and `blackjack-*` modules in `src/`. Their pages are `/holdem.html` and `/blackjack.html`. Keep the game sessions separate within the shared bankroll save in `src/shared-bankroll.js`.
- Switchyard lives at `/switchyard.html`. Its reel weights, bonus settlement, and exact RTP are in `src/switchyard-engine.js`. The rules and probability model are documented in `SWITCHYARD.md`.
- Hold’em and Blackjack rules and paytables are documented in `HOLDEM.md` and `BLACKJACK.md`. Do not silently change paytables or let future/dealer cards become visible before decisions lock.
- All monetary values in state are integer cents. Never settle before all cards are revealed.
- Read and maintain `.agent/CONTINUITY.md` for meaningful decisions and outcomes.
