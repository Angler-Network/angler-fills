# Roadmap

Deadline: 15 December 2026, 23:59 UTC. The demo path comes first; polish comes after it works end to end.

This is the original plan of 8 December 2026, kept as it was written. Two parts changed while it was built: the cost of a swap and of a backtest trade now comes from Jupiter quotes (a full round trip, pool fees and spread included; the pool-liquidity model is only the labelled fallback), and the demo is a 2:40 walk on the live site ([demo-script.md](demo-script.md)). The demo video (under 3 minutes) is at <https://youtu.be/NXURGM5yym4>. The README and [architecture.md](architecture.md) describe what the app does now.

## Phase 1: foundation (8 to 9 December)

- Next.js app, strict TypeScript, lint, format, typecheck, tests, CI on GitHub Actions, gitleaks.
- Typed config from env. Coingecko server client with schema validation. Demo mode from recorded fixtures.
- Port the Solana spot screen from Angler Terminal: token search, pool candle chart, pools, wallet connect, swap. Solana only; other chains and venues stay out.
- `docs/architecture.md`: components, data flow, why each library.

## Phase 2: execution-quality report (9 to 12 December)

- Read a wallet's swaps (Coingecko wallet trades, with the Solana transaction for each).
- Match each swap to the market price at its minute (pool OHLCV and token price history).
- Cost per swap in dollars: price impact and fees, with the inputs shown.
- Totals by token, by venue and over time. Flag swaps made in thin liquidity.

## Phase 3: risk before the next trade (12 to 13 December)

- On the swap screen, show the expected cost of the trade from the pool's liquidity, and the user's own past cost on that token.

## Phase 3b: Headline Orders (8 to 13 December, top priority, in parallel with the end of phases 2 and 3)

- Angler news client (server only, zod schemas), config `ANGLER_API_BASE_URL` and `ANGLER_API_KEY`, demo fixtures recorded by the script.
- Rule model and backtest engine: news to entry candle (first candle after `ingested_at`), exit after the holding time, estimated cost (price impact on the pool's current liquidity, labeled as today's value, plus the network fee), totals. Pure functions with tests.
- Backtest page: the rule form, every trade with its article and candles, the totals, Coingecko and Angler attribution.
- Arm and guard: a rule armed in the browser polls new news through a server route; a match prepares the Jupiter quote, runs the cost and thin-liquidity guard, and asks the wallet to sign, or shows why it is blocked.

## Phase 4: ship (13 to 15 December)

- Public deployment.
- README complete: setup, "How Coingecko API is used", "How Solana is used", screenshots, what was reused and what is new.
- 3-minute demo video: Headline Orders first (rule, backtest, armed trigger and guard), then the report and the pre-trade cost.
- Submission on Superteam Earn.
