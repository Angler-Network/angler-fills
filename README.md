# Angler Fills

Trade the headline, not the candle.

**Headline Orders** (in progress) are orders whose trigger is a news event, not a price. Write a rule (token, news importance, direction, size, holding time, maximum cost) and backtest it on past news against Coingecko minute candles, with an estimated cost for each trade. Then arm it: while the page is open, a matching story makes the app prepare the swap, and your wallet signs. A cost guard blocks the trade when the market is too thin for your limit.

Built and working today: a Solana spot screen, a pre-trade cost check on every swap, and an execution-quality report that shows how your fills went. The "Features" list below names only what is built; Headline Orders joins it as each part lands.

> Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API x Superteam), Trading & Financial Markets track. Work in progress.

## Features

To be written as features land.

## How Coingecko API is used

To be written.

## How Solana is used

To be written.

## What is new in this repository

The code in this repository was written from 8 December 2026. Parts reused from our existing apps (built before 1 December 2026) are listed here, each with what was taken.

Reused from our existing Angler apps (angler-news and Angler Terminal, both private):

- Wallet connect and swap card: the Wallet Standard connection logic (`hooks/use-solana-wallet.tsx`, from `solana-wallet-provider.tsx`) and the Max slippage control and swap card layout (`components/swap/`, from `swap-card.tsx`), rewritten on Jupiter Swap API v1 with decimal base-unit math. No other chains, venues, fees, referral or points code.
- The Phantom recipe, ported from Angler Terminal (its `docs/venues/jupiter.md`; the ideas and the figures, not the code, which is rewritten on Kit's compute budget helpers and our swap routes): every swap transaction is simulated on our RPC before the wallet sees it, and a failing one never reaches the wallet; it is rebuilt with explicit limits sized from that simulation (compute units: used + 15% + 20,000, at least 200,000; loaded account data: size + 25% + 16 KB, at least 1 MiB) and a compute unit price from the 75th percentile of the recent fees on its writable accounts; and the wallet signs and sends it itself (`solana:signAndSendTransaction`). It clears Phantom's "Request blocked, this dApp could be malicious" warning. See "Swap transaction and Phantom" in `docs/architecture.md`.
- Brand mark: the Angler logo from our news site (built before 1 December 2026), resized to the app icons `app/icon.png`, `app/apple-icon.png` and `app/favicon.ico`. Phantom shows it in its approval dialogs.
- The chart wrapper (`components/chart/pool-chart.tsx`, from the chart wrapper of angler-news) and the chart engine `@angler-network/charts`, our GPU candle chart in a worker, installed from npm. The package is proprietary (Copyright Angler Network, all rights reserved) and is not covered by the MIT license below.
- Design tokens: the colors of its "deepnavy" theme, the radius and type scale, and the Sora font files (SIL OFL 1.1), in `app/globals.css` and `public/fonts/`.

Used as a service, not as code: the Angler API, our hosted news API (built before 1 December 2026). This repository only calls it from server routes for news items with importance, coins, sentiment and ingest time. No Angler API code is in this repository. The demo fixtures hold a small set of its news items, recorded by the fixture script.

Built from 8 December 2026 for the hackathon:

- Wallet connect (Wallet Standard) and a swap card on the spot page: Jupiter quote and swap through server routes, no platform fee, signed and sent by the user's wallet.
- The project setup: Next.js app, strict TypeScript, lint, tests, CI with a secret scan, typed configuration, demo mode design.
- The report math in `lib/report/` and `lib/money.ts`: market price per swap from minute candles, cost per swap in USD with its inputs, thin-liquidity flag, and totals by token, venue and day. Pure functions on decimal.js, with tests.
- The Coingecko server client in `lib/coingecko/` (one module and zod schema per endpoint, typed errors, demo mode on recorded fixtures) and the fixture recorder `pnpm fixtures:record`, which picks its tokens, pools and demo wallet from live Coingecko data. Written from scratch; nothing ported from Angler Terminal.
- Reading a wallet's swaps (`GET /api/report/[wallet]`, `lib/report/ingest/`): Coingecko wallet trades with cursor pagination and the anomalous count, the network fee of each swap from Solana `getTransaction`, the minute candles and pool liquidity of each swap, and the report math run into one typed `WalletReport`. Demo mode reads the recorded fixtures.
- The report page at `/report/[wallet]` (`components/report/`, `hooks/use-wallet-report.ts`, `lib/report/view/`): summary totals, cost by token, venue and day, and a per-swap table where each row shows its transaction, amounts, fill price, market price with rule and candle time, network fee, cost and the thin-liquidity flag. `/report` opens the demo wallet in demo mode and the connected wallet otherwise.
- Deployment: a `Dockerfile` (Node 24, Next standalone output, non-root user, `/api/health`) and `docs/deployment.md` with the port, every env key, memory and CPU needs, and the per-IP rate limit the app applies, and what a public instance must add (HTTPS, the client IP header).
- The spot screen: token search on Coingecko pool search, a token's pools with liquidity and 24h volume, and a pool candle chart on our own chart engine `@angler-network/charts` with the Coingecko OHLCV timeframes (1m, 1h, 1D), each behind a server route and a hook, with the swap card for the selected token. Demo mode reads recorded fixtures through the same client.
- Pre-trade cost on the swap card (`lib/pretrade/`, `app/api/pretrade/`): the expected cost of the trade in USD and bps from the Jupiter quote and Coingecko prices, the trade size as a share of the main pool's Coingecko liquidity with the report's thin-liquidity warning, and the wallet's own past cost on the token from its report. Every number names its source.
- "Am I late?" gauge on the swap card (`lib/gauge/`, `app/api/gauge/`): the age of the newest Angler news on the token and the median share of the move that past news of similar importance, on tokens of similar liquidity, had already done by that age, with the sample size; under `GAUGE_MIN_SAMPLE` it says "not enough data".
- The SOL price of the network fee, read from the minute candles of a SOL pool chosen at report time (the highest reserve among the qualifying pools on the first page of the SOL token's pools, a quote asset with a listed coin on the other side, `lib/report/ingest/sol-fee-pool.ts`; the next ranked pool is tried when a swap has no candle in the gap, up to `SOL_FEE_POOL_FALLBACKS` pools), because the token OHLCV endpoint reads a junk pool with sparse candles.
- The Headline Orders backtest page at `/headline` (`app/api/headline/backtest`, `lib/headline/ingest/`, `lib/headline/view/`, `components/headline/`): the rule form, a server route that reads the token's Angler news, its main pool's minute candles and a SOL price, runs the backtest engine, and a table of every trade with its article and ingest time, the entry and exit candles, and the estimated and realised cost with every input. Coingecko and Angler are attributed on the page. Demo mode reads the recorded fixtures.
- Arming a Headline Order on `/headline` (`app/api/headline/arm`, `replay`, `guard`, `lib/headline/arm/`, `hooks/use-headline-arm.ts`): while the page is open, the last rule run polls new Angler news; a match gets a real Jupiter quote for the rule's size and the cost guard (the backtest engine's estimate, the thin-liquidity flag and the quote's own price impact); if the guard allows it, the connected wallet is asked to sign, and if not, the page shows why with the numbers. The app never signs by itself, and nothing runs when the tab is closed. In demo mode, "Replay a recorded headline" runs one recorded news item through the same guard (the default minimum importance is 30, which the recorded JUP news inside the candle span reaches, so the backtest and Replay show trades with the defaults). `pnpm simulate:swap` proves the swap up to the signature with a public wallet (no spending).
- The latency tax section of the report (`lib/report/latency.ts`, `lib/report/ingest/latency.ts`, `components/report/latency-section.tsx`): for each swap, the newest Angler article about its token ingested before the swap, the delay, and the cost of the price move since its publication, each with its article, times and candle. Swaps with no news are listed, not dropped.
- The execution-quality report, and everything else not listed above. Each pull request adds its line here.

## Setup

To be written: requirements, `.env.example`, running the app, demo wallet.

## Screenshots

To be added.

## License

MIT, except the package `@angler-network/charts` (the chart engine): it is proprietary, Copyright Angler Network, all rights reserved, installed from npm, and not covered by this repository's MIT license.
