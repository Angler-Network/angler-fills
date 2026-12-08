# Roadmap

Deadline: 15 December 2026, 23:59 UTC. The demo path comes first; polish comes after it works end to end.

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

## Phase 4: ship (13 to 15 December)

- Public deployment.
- README complete: setup, "How Coingecko API is used", "How Solana is used", screenshots, what was reused and what is new.
- 3-minute demo video: connect a wallet, the report, one expensive swap explained, the pre-trade cost.
- Submission on Superteam Earn.
