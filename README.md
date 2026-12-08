# Angler Fills

Trade the headline, not the candle. See what your Solana swaps really cost.

Live: <https://fills.angler.network>. Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API x Superteam), Trading & Financial Markets track.

Try it without a wallet and without a key:

- The demo wallet is `FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS`. Its report is at [/report/FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS](https://fills.angler.network/report/FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS). In demo mode, `/report` opens it by itself.
- [/headline](https://fills.angler.network/headline) runs a Headline Order backtest and replays a recorded headline through the cost guard.
- [/](https://fills.angler.network) is the spot screen with the swap card.

## Features

- **Headline Orders** (`/headline`). A rule is an order whose trigger is a news event, not a price. You set the token, the minimum news importance, the size in USD, the holding time and the maximum cost in bps. The rule has no direction input, because the Angler key of the hackathon gets no sentiment.
  - **Backtest.** The rule runs over the Angler news of the token and the Coingecko minute candles of its main pool. A trade enters at the first candle that opens after the app could have known the news (`ingested_at`, never `published_at`) and exits after the holding time. Each trade shows its article, its entry and exit candles, and the inputs of its cost.
  - **Arm.** While the page is open, an armed rule polls new news. When a story matches, the app prepares the Jupiter swap and your wallet signs it. Nothing runs when the tab is closed. The app never holds funds and never signs by itself.
  - **Cost guard.** The guard blocks the trade when the estimated cost, the thin pool or the quote's price impact is above your limit. The page says why, with the numbers.
- **Spot screen** (`/`). Search a Solana token. See its pool candles (1m, 1h, 1D), its pools, their liquidity and volume. Swap it from a connected wallet.
- **Swap card.** Before you sign, the card shows the expected cost of the trade in USD and bps, the size of the trade against the pool's liquidity, and your own past cost on the token. The "Am I late?" gauge shows how old the newest news on the token is and how much of the move such news usually had done by that age.
- **Execution-quality report** (`/report/<wallet>`). For each swap of a wallet: the fill price, the market price at that minute, the cost of slippage and fees in US dollars, and the totals by token, venue and day. The latency tax shows, for each swap, the newest news before it and what the delay cost. A swap with no market price, or with an unreliable one, is marked and not hidden. Every number can be checked from its row.

## Setup

You need Node 24 and pnpm 12.26.0. Run `corepack enable`: it installs the pnpm version from `package.json`. Node 25 and later do not ship corepack. Run `npm i -g corepack` first, then `corepack enable`.

```sh
git clone https://github.com/Angler-Network/angler-fills.git
cd angler-fills
cp .env.example .env.local
pnpm install
pnpm dev
```

Open <http://localhost:3000>. This is demo mode: no key is needed.

Use `pnpm dev` to run the app from a clone. `pnpm build` and `pnpm start` also run, but `next start` warns that it does not support the standalone output, and that is not how the image runs. The `Dockerfile` runs the standalone server. See [docs/deployment.md](docs/deployment.md).

`.env.example` lists every setting with its default and a comment. Every secret value in it is empty or fake. `.env.local` is ignored by Git. Never commit a key. Without `.env.local` the app does not start: it answers 500 and names the missing settings.

### Demo mode (no key)

Demo mode is on when `COINGECKO_API_KEY` is empty. You can also force it with `DEMO_MODE=true`. The server then reads recorded answers from `fixtures/` and calls no Coingecko and no Angler endpoint. `fixtures/manifest.json` says when each part was recorded, from which source, and why each token, pool and wallet was picked.

- **Spot screen.** It works on a small recorded set of tokens. Another token answers "no recording".
- **Swap card.** The quote is live from Jupiter, which needs no key and has a low rate limit, so you need an internet connection. The Swap button is off. The expected cost and the gauge are recorded.
- **Report.** `/report` opens the recorded demo wallet. The report holds 28 swaps.
- **Headline Orders.** The backtest runs on recorded news and candles. "Arm" does not poll live news in demo mode. Use "Replay a recorded headline": it runs one recorded news item through the same matcher, a real Jupiter quote and the cost guard.

### Live mode (with keys)

Put the keys in `.env.local` and restart `pnpm dev`. The keys stay on the server. Every Coingecko and Angler call, and every Solana RPC call, goes through the server. No key reaches the browser.

| Key                 | What it does                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `COINGECKO_API_KEY` | Turns demo mode off. The wallet trades endpoint of the report needs the Analyst plan or above.                                             |
| `ANGLER_API_KEY`    | Turns on the Angler news: the backtest, the armed rule, the gauge and the latency tax. Without it these read the recorded news.            |
| `SOLANA_RPC_URL`    | Optional. The default is the public mainnet RPC, which is slow and rate limited. Use your own RPC. If its URL holds a key, it is a secret. |
| `JUPITER_API_KEY`   | Optional. A higher Jupiter rate limit.                                                                                                     |

Click **Connect wallet** and pick a Wallet Standard wallet on Solana mainnet. Every setting is described in [docs/deployment.md](docs/deployment.md).

### Other commands

- `pnpm fixtures:record` records `fixtures/` from live data. See [docs/deployment.md](docs/deployment.md#record-the-fixtures).
- `pnpm simulate:swap [mint] [size]` proves a swap up to the signature and spends nothing. It needs `COINGECKO_API_KEY`. It takes a real Jupiter quote, builds the transaction with a public wallet as payer, and simulates it.
- `pnpm check` runs lint, the format check, the typecheck and the unit tests.

## How Coingecko API is used

Coingecko data is the core of the product. The server calls the onchain API of the network in `COINGECKO_NETWORK` (`solana`) with the pro key. Each answer is checked against a zod schema when it arrives. Each endpoint is one module in [`lib/coingecko/`](lib/coingecko). Paths are relative to `COINGECKO_PRO_BASE_URL`.

| Endpoint                                                     | What it gives the app                                                                                          | Where it is shown                                                         |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `/onchain/search/pools`                                      | Search by token name, symbol or address.                                                                       | Spot: search results.                                                     |
| `/onchain/networks/{network}/tokens/{token}/pools`           | The pools of a token with liquidity and volume. The first pool is the main pool. Also the SOL pools for a fee. | Spot: pools table. Swap card, backtest and guard: the pool.               |
| `/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}` | Candles of a pool in USD: `minute`, `hour`, `day`. Minute candles of each side of a swap.                      | Spot: chart. Report: market price. Backtest and gauge: entry, exit, move. |
| `/onchain/networks/{network}/pools/{pool}`                   | The current liquidity of a pool (`reserve_in_usd`).                                                            | Report: thin liquidity of each swap.                                      |
| `/onchain/networks/{network}/wallets/{address}/trades`       | The swaps of a wallet: pool, venue, time, both amounts, executed prices.                                       | Report: every row.                                                        |
| `/onchain/networks/{network}/pools/{SOL pool}/ohlcv/minute`  | The SOL price at the minute of a swap, for the network fee in USD.                                             | Report and backtest: the network fee.                                     |
| `/onchain/simple/networks/{network}/token_price/{addresses}` | The current USD price of the token you pay with, the token you buy and SOL.                                    | Swap card: expected cost.                                                 |
| `/onchain/networks/{network}/trending_pools` and `/pools`    | Trending and top pools.                                                                                        | The gauge (tokens of similar liquidity) and the fixture recorder.         |
| `/onchain/networks/{network}/pools/{pool}/trades`            | The recent trades of a pool.                                                                                   | The fixture recorder: it finds the demo wallet.                           |
| `/coins/{coin id}`                                           | The name of the listed coin of a token, so its news can be matched.                                            | Backtest and arm.                                                         |

- **Attribution.** Every screen that shows Coingecko data shows "by CoinGecko" with a link to <https://www.coingecko.com/en/api>: search, pools, chart, swap card, report, backtest. The component is `components/ui/attribution.tsx`. The report and the backtest also list the endpoint of each price.
- **Caching.** The server keeps each response for `COINGECKO_CACHE_SECONDS` (60 by default): minutes, not days. A finished report is kept in memory for that time.
- **Limits.** A call with no answer in `COINGECKO_TIMEOUT_MS` fails as a timeout. A 429 fails as a rate limit. A swap whose pool or candles Coingecko does not have is shown as "No market price" and is left out of the totals.
- **What Coingecko does not give.** Only today's liquidity of a pool, so every page that uses it says "today's value". The minute candles reach back about 60 days, and the backtest says which span it covers.

## How Solana is used

- **Wallet connect.** Wallet Standard (`@wallet-standard/app`), with no wallet-adapter framework. The app lists the wallets that support `solana:mainnet` and version 0 transactions. It follows account changes. It never holds a private key.
- **Swap.** The server asks Jupiter Swap API v1 for a quote and the swap transaction (`app/api/swap/`). It does not trust the quote that comes back from the browser. No platform fee, no referral. Before the wallet sees the transaction, the server applies the Phantom recipe:
  1. It simulates the transaction on `SOLANA_RPC_URL`. A swap that would fail never reaches the wallet, and the page says why in plain words.
  2. It sets explicit limits from the simulation: compute units = used + 15% + 20,000 (at least 200,000), loaded account data = size + 25% + 16 KB (at least 1 MiB). It sets the compute unit price from the 75th percentile of the recent priority fees on the accounts the swap writes to, with a floor and a cap. It simulates the final bytes again.
  3. It refuses a transaction that needs a signer or a fee payer other than your wallet.
  4. The wallet signs and sends it (`solana:signAndSendTransaction`). A wallet that cannot send signs, and our server sends the signed bytes with the preflight on. The server then reads the signature on the RPC until the swap is confirmed, failed or expired. The page always shows the signature.
     The details and the evidence are in [docs/architecture.md](docs/architecture.md#swap-transaction-and-phantom).
- **Network fee.** For each swap in the report, the server calls `getTransaction` and reads `meta.fee` in lamports. A transaction with several swaps pays its fee once, and the report counts it once. If the transaction cannot be read, the row says "Unavailable".
- **Token decimals.** When you open `/?token=<mint>`, the server calls `getAccountInfo` on the mint to read its decimals.
- **RPC advice.** The public RPC is enough for the demo. For the report of a wallet with many swaps, and for swaps, use a paid RPC in `SOLANA_RPC_URL`: the report reads one transaction per swap.

## How the numbers are made

The rules are in [docs/architecture.md](docs/architecture.md). All money math uses `decimal.js` or integer base units. No floating-point sum of prices.

- **Market price of a swap.** The close of the last full minute before the swap, from the candles of the same pool. If it is missing, the open of the swap's own minute. If that is missing too, the nearest candle within `MARKET_PRICE_MAX_GAP_MINUTES`. Past that, the swap has no market price and is counted, not hidden. The executed price of the trade is shown and is never the benchmark.
- **Cost of a swap.** `fill = sold / bought`. `price cost = sold amount x market price of the sold token - bought amount x market price of the bought token`. `network fee = lamports / 1e9 x SOL price`. `total cost = price cost + network fee`. `cost in bps = total cost / sold worth x 10000`. The price cost holds price impact, slippage and the LP fee. The report does not split them.
- **Check a row.** Open the transaction link, read the market price, rule and candle time of the row, then open "Exact values" and redo the sum.
- **Unreliable market price.** A swap is marked unreliable when its market price is old, or when its pool is thin and its fill is far from the price. The row says why, and the swap is left out of the totals. See the report section of the architecture document.
- **Backtest.** Entry at the open of the first candle at or after the news was ingested. Exit at the open of the first candle at or after the entry plus the holding time. The cost is an estimate, not a fill: the price impact of the size on today's pool liquidity (constant product) plus the network fee, for the entry and the exit swap. The page shows every input.
- **Guard.** It blocks the trade when the estimate, the thin-pool flag or the quote's own price impact is above your limit.
- **Latency tax.** The newest article about the token that the app could have known before the swap, the delay, and the price move from its publication to your fill.
- **Gauge.** The age of the newest news on the token, and the median share of the move that past news of similar importance, on tokens of similar liquidity, had already done by that age. Under `GAUGE_MIN_SAMPLE` items it says "not enough data".

What the numbers do not cover: the pool liquidity is today's, not the liquidity at the time of the swap. The report reads the last 29 days and at most `REPORT_MAX_TRADES` trades, and says when a wallet has more. The swap card counts the base network fee only, not the priority fee.

## Tests

- **Unit** (`pnpm test`): the cost math, the matching of a swap to its market price, the limits of a swap transaction, the schemas of the external answers. Vitest.
- **Integration** (`pnpm test:integration`): every route of `app/api/` against fake upstreams, with the real config and the real fixtures. No live call.
- **End to end** (`pnpm test:e2e`): a real Chromium on the built app and the recorded fixtures, with a mock wallet. It needs `cp .env.example .env.local && pnpm build` and `pnpm exec playwright install chromium`. Every outside call is blocked.
- **System** (`scripts/system/system.sh`): checks the built Docker image with plain HTTP.

CI (`.github/workflows/ci.yml`) runs four jobs on every pull request: `check` (secret scan, lint, format, typecheck, unit tests), `integration`, `e2e` and `system`. `image.yml` builds the image. Each pull request must pass all four.

## What is new in this repository

All work in this repository was done from 8 December 2026. The first commit is from that day. The parts below were reused from our existing Angler apps (angler-news and Angler Terminal, both private, built before 1 December 2026). Each part is listed with what was taken.

Reused from Angler Terminal:

- Wallet connect and swap card: the Wallet Standard connection logic (`hooks/use-solana-wallet.tsx`, from `solana-wallet-provider.tsx`) and the Max slippage control and swap card layout (`components/swap/`, from `swap-card.tsx`), rewritten on Jupiter Swap API v1 with decimal base-unit math. No other chains, venues, fees, referral or points code.
- The Phantom recipe: the ideas and the figures of its `docs/venues/jupiter.md`, not the code. Simulate every transaction on our RPC, set explicit limits and a price from the simulation, let the wallet sign and send. It clears Phantom's "Request blocked, this dApp could be malicious" warning. It is rewritten on Kit's compute budget helpers and our swap routes.
- Spot screen look: the layout (chart and pools next to the swap card). The data, routes, hooks and logic of the spot screen are new.
- Design tokens: the colors of its "deepnavy" theme, the radius and type scale, and the Sora font files (SIL OFL 1.1), in `app/globals.css` and `public/fonts/`.

Reused from angler-news:

- The Angler logo, resized to the app icons `app/icon.png`, `app/apple-icon.png` and `app/favicon.ico`. Phantom shows it in its approval dialogs.
- The chart wrapper (`components/chart/pool-chart.tsx`).
- The chart engine `@angler-network/charts`, our GPU candle chart in a worker, installed from npm. The package is proprietary (Copyright Angler Network, all rights reserved) and is not covered by the MIT license below.

Used as a service, not as code: the Angler API, our hosted news API (built before 1 December 2026). This repository only calls it from server routes, for news items with importance, coins, sentiment and ingest time. No Angler API code is in this repository. The demo fixtures hold a small set of its news items, recorded by the fixture script.

Built from 8 December 2026 for the hackathon:

- The project setup: Next.js app, strict TypeScript, lint, tests, CI with a secret scan, typed configuration, demo mode on recorded fixtures.
- The Coingecko server client in `lib/coingecko/` (one module and zod schema per endpoint, typed errors) and the fixture recorder `pnpm fixtures:record`, which picks its tokens, pools and demo wallet from live Coingecko data. Written from scratch.
- The execution-quality report: the math in `lib/report/` and `lib/money.ts` (market price per swap, cost in USD with its inputs, thin liquidity, totals by token, venue and day), the ingest of a wallet's swaps (`lib/report/ingest/`), the page at `/report/[wallet]` and the latency tax.
- The spot screen: token search, a token's pools, and pool candles in three timeframes, each behind a server route and a hook that checks every answer with zod.
- The swap path: quote and swap through server routes (`app/api/swap/`, `lib/jupiter/`, `lib/swap/`), the check of the quote that the browser sends back, the simulation, limits, price and confirmation of the Phantom recipe, decimal base-unit math, and the fallback send for a wallet that only signs.
- Pre-trade cost on the swap card (`lib/pretrade/`) and the "Am I late?" gauge (`lib/gauge/`).
- Headline Orders: the backtest engine and page (`lib/headline/`, `/headline`), arming a rule with the cost guard (`lib/headline/arm/`), and the replay of a recorded headline in demo mode.
- Deployment: a `Dockerfile` (Node 24, standalone output, non-root user, `/api/health`), `docs/deployment.md`, a per-IP rate limit, and the system checks of the image.

## Screenshots

Spot screen and swap card, with the pre-trade cost and the gauge:

![Spot screen and swap card with the expected cost of the trade and the Am I late gauge](docs/screenshots/spot-swap-card.png)

Execution-quality report of the demo wallet: totals, cost by token, venue and day, and the swaps:

![Execution-quality report of the demo wallet](docs/screenshots/report.png)

Headline Orders backtest: the rule, the totals and each trade with its article, candles and cost:

![Headline Orders backtest with its trades](docs/screenshots/headline-backtest.png)

Headline Order guard: a recorded headline matches the rule and the guard blocks the trade, with the numbers:

![Headline Order cost guard blocking a trade](docs/screenshots/headline-guard.png)

The screenshots are from the end-to-end run in demo mode (recorded data), 8 December 2026.

## License

MIT, except the package `@angler-network/charts` (the chart engine): it is proprietary, Copyright Angler Network, all rights reserved, installed from npm, and not covered by this repository's MIT license.
