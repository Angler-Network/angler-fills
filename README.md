# Angler Fills

See what your Solana swaps really cost you.

Angler Fills is a Solana spot trading screen with an execution-quality report. Connect a wallet and see every swap's fill price against the market price at that minute, the hidden cost of slippage and fees, and where you traded into thin liquidity.

> Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API x Superteam), Trading & Financial Markets track. Work in progress.

## Features

To be written as features land.

## How Coingecko API is used

To be written.

## How Solana is used

To be written.

## What is new in this repository

The code in this repository was written from 8 December 2026. Parts reused from our existing apps (built before 1 December 2026) are listed here, each with what was taken.

Reused from Angler Terminal (our private trading app):

- Wallet connect and swap card: the Wallet Standard connection logic (`hooks/use-solana-wallet.tsx`, from `solana-wallet-provider.tsx`) and the Max slippage control and swap card layout (`components/swap/`, from `swap-card.tsx`), rewritten on Jupiter Swap API v1 with decimal base-unit math. No other chains, venues, fees, referral or points code.
- Design tokens: the colors of its "deepnavy" theme, the radius and type scale, and the Sora font files (SIL OFL 1.1), in `app/globals.css` and `public/fonts/`.

Built from 8 December 2026 for the hackathon:

- Wallet connect (Wallet Standard) and a swap card on the spot page: Jupiter quote and swap through server routes, no platform fee, signed and sent by the user's wallet.
- The project setup: Next.js app, strict TypeScript, lint, tests, CI with a secret scan, typed configuration, demo mode design.
- The report math in `lib/report/` and `lib/money.ts`: market price per swap from minute candles, cost per swap in USD with its inputs, thin-liquidity flag, and totals by token, venue and day. Pure functions on decimal.js, with tests.
- The Coingecko server client in `lib/coingecko/` (one module and zod schema per endpoint, typed errors, demo mode on recorded fixtures) and the fixture recorder `pnpm fixtures:record`, which picks its tokens, pools and demo wallet from live Coingecko data. Written from scratch; nothing ported from Angler Terminal.
- Reading a wallet's swaps (`GET /api/report/[wallet]`, `lib/report/ingest/`): Coingecko wallet trades with cursor pagination and the anomalous count, the network fee of each swap from Solana `getTransaction`, the minute candles and pool liquidity of each swap, and the report math run into one typed `WalletReport`. Demo mode reads the recorded fixtures.
- The report page at `/report/[wallet]` (`components/report/`, `hooks/use-wallet-report.ts`, `lib/report/view/`): summary totals, cost by token, venue and day, and a per-swap table where each row shows its transaction, amounts, fill price, market price with rule and candle time, network fee, cost and the thin-liquidity flag. `/report` opens the demo wallet in demo mode and the connected wallet otherwise.
- Deployment: a `Dockerfile` (Node 24, Next standalone output, non-root user, `/api/health`) and `docs/deployment.md` with the port, every env key, memory and CPU needs, and what a public instance must add (rate limit, HTTPS).
- The spot screen: token search on Coingecko pool search, a token's pools with liquidity and 24h volume, and a pool candle chart on lightweight-charts with the Coingecko OHLCV timeframes (1m, 1h, 1D), each behind a server route and a hook, with the swap card for the selected token. Demo mode reads recorded fixtures through the same client.
- Pre-trade cost on the swap card (`lib/pretrade/`, `app/api/pretrade/`): the expected cost of the trade in USD and bps from the Jupiter quote and Coingecko prices, the trade size as a share of the main pool's Coingecko liquidity with the report's thin-liquidity warning, and the wallet's own past cost on the token from its report. Every number names its source.
- The SOL price of the network fee, read from the minute candles of a SOL pool chosen at report time (the highest reserve among the qualifying pools on the first page of the SOL token's pools, a quote asset with a listed coin on the other side, `lib/report/ingest/sol-fee-pool.ts`; the next ranked pool is tried when a swap has no candle in the gap, up to `SOL_FEE_POOL_FALLBACKS` pools), because the token OHLCV endpoint reads a junk pool with sparse candles.
- The execution-quality report, and everything else not listed above. Each pull request adds its line here.

## Setup

To be written: requirements, `.env.example`, running the app, demo wallet.

## Screenshots

To be added.

## License

MIT
