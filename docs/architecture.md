# Architecture

Angler Fills is one Next.js app. The browser never sees an API key: every Coingecko, Solana RPC and Jupiter call goes through a server route handler under `app/api/`.

## Stack

Versions checked on 8 December 2026. We use the newest release that is older than one day, because `minimumReleaseAge` in `pnpm-workspace.yaml` rejects newer ones.

| Part               | Version                                                                | Why                                                                                                               |
| ------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Next.js            | 16.5.0                                                                 | App Router: pages and server route handlers in one app. Same as Angler Terminal.                                  |
| React              | 19.3.1                                                                 | Required by Next 16.                                                                                              |
| TypeScript         | 6.0.2 (`@typescript/typescript6`)                                      | `typescript-eslint` and `eslint-config-next` accept TypeScript below 6.1 only, so TypeScript 7 is not usable yet. |
| Tailwind CSS       | 4.3.5                                                                  | Design tokens from Angler Terminal are Tailwind 4 `@theme` variables.                                             |
| zod                | 4.6.7                                                                  | Validates env and every external response at the boundary.                                                        |
| decimal.js         | 10.6.0 (added with the report math)                                    | Exact decimal money math. No float sums of prices.                                                                |
| lightweight-charts | 5.3.0 (added with the chart)                                           | Candle chart. We use it directly with the terminal's chart colors, not the vendored `@angler/charts` bundle.      |
| @solana/kit        | 8.6.0 (added with the wallet)                                          | RPC reads (transactions, fees) and transaction decoding.                                                          |
| Wallet Standard    | `@wallet-standard/app` 1.1.1, `@solana/wallet-standard-features` 1.5.0 | Wallet connect and sign without a wallet-adapter framework. Same as Angler Terminal.                              |
| lucide-react       | latest at the time it is added                                         | Icons, same as Angler Terminal.                                                                                   |
| ESLint, Prettier   | 10.16.0, 3.10.2                                                        | Lint and format.                                                                                                  |
| Vitest             | 5.1.2                                                                  | Unit tests for the math, the matching and the schemas.                                                            |
| gitleaks           | 8.30.1                                                                 | Secret scan in CI and in the pre-commit hook.                                                                     |

## Directory layout

```
app/                    pages and server route handlers
  page.tsx              spot screen
  report/page.tsx       execution-quality report
  api/                  route handlers, the only place that calls outside services
components/             UI only, typed props, no data fetching
  layout/ attribution/ spot/ chart/ wallet/ swap/ report/
hooks/                  client data access (fetch our own /api routes)
lib/
  config.ts             typed env, the only reader of process.env
  coingecko/            server client, zod schemas, one module per endpoint
  spot/                 spot screen contract shared by routes and hooks (zod schemas, URLs), chart data, formatting
  solana/               RPC client, transaction fee reader, wallet standard helpers
  jupiter/              quote and swap (server)
  report/               pure functions: matching, cost, totals, flags
  money.ts              decimal helpers
  base-units.ts         typed amount to integer base units and back, u64 bound
fixtures/               recorded responses for demo mode
scripts/                fixture recorder
```

## Data sources

Coingecko onchain API. The network id comes from `COINGECKO_NETWORK` (`solana`):

| Use                      | Endpoint                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Token search             | `/onchain/search/pools?query=&network={network}`                                                              |
| Top pools of the network | `/onchain/networks/{network}/pools?include=base_token,quote_token,dex&sort=` (recorder: picks the demo pools) |
| Pools of a token         | `/onchain/networks/{network}/tokens/{token}/pools`                                                            |
| Pool details, liquidity  | `/onchain/networks/{network}/pools/{pool}` (`reserve_in_usd`)                                                 |
| Chart and market price   | `/onchain/networks/{network}/pools/{pool}/ohlcv/{minute\|hour\|day}`                                          |
| Pool trades              | `/onchain/networks/{network}/pools/{pool}/trades`                                                             |
| Wallet swaps             | `/onchain/networks/{network}/wallets/{address}/trades` (Analyst plan)                                         |
| Token USD price now      | `/onchain/simple/networks/{network}/token_price/{addresses}` (spot screen only, never a report benchmark)     |
| SOL price at a minute    | `/onchain/networks/{network}/tokens/{SOL mint}/ohlcv/minute` (network fee in USD)                             |
| Pre-trade cost           | token price (input, output, SOL) and token pools (first pool), through `app/api/pretrade/`                    |

Every pool endpoint (search, network pools, token pools, pool details) is called with `include=base_token,quote_token,dex`, so a pool arrives with its tokens and dex in one response. Addresses go into a path only after `isAddress` from `@solana/kit` and `encodeURIComponent`; `token_price` takes at most 100 addresses per call and the client splits longer lists. OHLCV `limit` is at most 1000, so `MARKET_PRICE_MAX_GAP_MINUTES` is at most 499 (`2 x gap + 1` candles).

With `COINGECKO_API_KEY` the client calls `COINGECKO_PRO_BASE_URL` with the `x-cg-pro-api-key` header. Without a key the app is in demo mode. A call that gets no answer within `COINGECKO_TIMEOUT_MS` fails with a `timeout` error, and a 429 fails with a `rate_limit` error. Responses are cached on the server for `COINGECKO_CACHE_SECONDS` (minutes, not days, per the Coingecko terms).

Solana RPC (`SOLANA_RPC_URL`): `getTransaction` for each swap, to read the network fee (`meta.fee`) and to confirm the token balance changes of the wallet.

Jupiter Swap API v1 (`JUPITER_API_BASE_URL`, default `https://api.jup.ag/swap/v1`): `GET /quote` and `POST /swap` for the spot screen, through `app/api/swap/quote` and `app/api/swap/transaction`. It works without a key at a low rate limit; `JUPITER_API_KEY` is optional and raises it. No referral account, no platform fee. Max slippage Auto sends no `slippageBps`, so Jupiter's default of 50 bps applies and the card shows it; a fixed value is sent as `slippageBps`. The wallet signs and sends the transaction itself (`solana:signAndSendTransaction`). The browser's quote is not trusted: `/swap` accepts only an `ExactIn` quote whose slippage is in range and whose minimum received matches its output and slippage. A quote older than `SWAP_QUOTE_MAX_AGE_SECONDS` (counted on the client from when it arrived) cannot be signed, and one quote is sent once. Every call to Jupiter and the Solana RPC stops after `UPSTREAM_TIMEOUT_MS`. Jupiter's own error text reaches the browser only for a rejected quote request; a rate limit, a key problem or a server error becomes a fixed text.

## Demo mode

Demo mode is on when `COINGECKO_API_KEY` is empty or `DEMO_MODE=true`. The Coingecko client and the Solana transaction reader then read `fixtures/` instead of the network. A fixture file name is derived from the request path and its sorted query, so one function maps a request to a file. `fixtures/coingecko/<path>.<hash of path and sorted query>.json` holds `{ request, body }`; `fixtures/solana/<signature>.json` holds the `getTransaction` answer. `pnpm fixtures:record` (`scripts/record-fixtures.ts`, needs a key) records them from the live APIs and picks everything from Coingecko data, with no list in code: the top network pools by volume and liquidity, then a demo wallet from their recent trades (a few dozen swaps in the last 29 days across at least two tokens and two dexes), then for each swap its pool, the minute candles of both sides, the SOL candles and the Solana transaction, then the spot screen data for the picked tokens. The recorder writes into `fixtures.recording/` and replaces `fixtures/coingecko`, `fixtures/solana` and the manifest only when the whole run succeeded. `fixtures/manifest.json` records when, which wallet, tokens and pools, and how each was picked. When `DEMO_WALLET_ADDRESS` is empty the demo opens the manifest's wallet. In demo mode a request with no recorded fixture fails with a typed error that names it; the report must build its requests exactly as the recorder does, with the builders in `lib/coingecko/report-requests.ts` (`reportWalletTradesRequest`, `swapMarketRequests`, `walletWindow`) and the manifest's wallet window. The spot screen reads Coingecko through `app/api/spot/search`, `/pools` and `/candles`, which call `searchPools`, `tokenPools` and `getPoolOhlcv`; its hooks validate each answer with the schemas in `lib/spot/api.ts`. The chart intervals are the OHLCV timeframes minute, hour and day (`OHLCV_TIMEFRAMES` in `lib/coingecko/ohlcv.ts`; the type, the zod enum and the buttons derive from it). The candles are priced on the screen token's side of the pool (`token=base` or `quote`, `tokenSide` in `lib/spot/pools.ts`), and the recorder records the same side. Without `COINGECKO_API_KEY`, `pnpm fixtures:record` records the spot screen only, from Coingecko's keyless GeckoTerminal API (`COINGECKO_PUBLIC_BASE_URL`, same payloads without the `/onchain` prefix, one call every 2.5 s): the screen tokens are the default token (`DEFAULT_TOKEN_MINT`) and the base tokens of the top network pools, with the search by symbol, the pools, and the candles of every timeframe for each token's first three pools. `manifest.json` has `sources.spot` and `sources.report` (`coingecko-pro`, `geckoterminal-public` or null) and a null `wallet` when no report data was recorded; the demo report then needs `DEMO_WALLET_ADDRESS` and a key-recorded run. A run with a key records everything and replaces these files. In demo mode any search or pool without a recording answers "no recording". The spot screen's swap button is disabled in demo mode. A judge runs `cp .env.example .env.local && pnpm install && pnpm dev` and sees the demo report.

## The execution-quality report

This is the data flow the report must follow. Do not change it without updating this file.

1. **Swaps.** Read the wallet's trades from Coingecko wallet trades (`from`/`to` windows of at most 30 days, `cursor` pagination). Each trade names its `tx_hash`, `pool_address`, `pool_dex`, `block_timestamp`, the two token addresses and the two amounts. Anomalous trades are excluded (the default) and the report shows how many were excluded.
2. **Fill price.** From the trade's own amounts only: `fill = from_token_amount / to_token_amount` in the sold token per bought token. The trade's `price_*_in_usd` fields are the executed prices: they are shown, but never used as the benchmark.
3. **Market price (benchmark), fetched independently.** For each swap, the minute OHLCV candle of the same pool (`pool_address`) for each side of the trade (`token=base` and `token=quote`, `currency=usd`). The benchmark for a token is the **close of the last full minute before the swap's minute** (the swap's own minute contains the swap). If that candle is missing, use the open of the swap's own minute. If both are missing, use the nearest candle within `MARKET_PRICE_MAX_GAP_MINUTES`; past that, the swap has no benchmark and is shown as "no market price", left out of the totals and counted. A candle price that is not above zero counts as missing. The nearest rule measures the distance from the swap's minute to the time the price belongs to: a candle before the swap gives its close, which belongs to the end of that candle (start + 60 s); a candle after the swap gives its open, which belongs to its start. This way a price is never read from a candle that already contains the swap. The limit is inclusive. At equal distance the earlier price wins. If a candle timestamp appears twice, the first one is used. Each row records which rule gave its price (`prev_close`, `own_open`, `nearest`) and the candle timestamp.
4. **Cost per swap in USD.** `value_in = from_amount × benchmark(from)`, `value_out = to_amount × benchmark(to)`. `price_cost = value_in − value_out` (positive means the swap cost the wallet money; it contains price impact, slippage and the pool's LP fee). `network_fee = meta.fee lamports / 1e9 × benchmark(SOL)`, where `benchmark(SOL)` applies the same rule to the minute candles of the SOL token itself (Token OHLCV, `/onchain/networks/{network}/tokens/{SOL mint}/ohlcv/minute`), so it does not depend on the swap's pool. The SOL mint comes from `SOL_MINT`. With lamports known but no SOL candle within the gap limit, the swap is shown as "no market price" like a swap without a token benchmark. When the lamports are unknown (the transaction could not be read), the swap stays priced: the network fee is shown as "unavailable", `total_cost` is `price_cost` alone, and the swap is counted as a swap without a network fee. That is not a market-price gap, so it needs no SOL candle. A swap whose sold or bought amount is zero, negative or not a decimal is shown as "invalid amount", left out of the totals and counted apart from "no market price". It never stops the report. A route through several pools is several trades of one transaction, and the transaction pays its fee once: the first trade of a transaction that gets a market price adds `network_fee` to its cost (the carrier is chosen after pricing, so a first trade without a price does not take the fee out of the totals), and each other trade shows the same lamports as "counted on another swap" and adds nothing, so the totals count the fee once and every row can be checked against the transaction on the explorer. `total_cost = price_cost + network_fee`. `cost_bps = total_cost / value_in × 10000`. All in `decimal.js`.
5. **Thin liquidity.** Flag a swap when `value_in / pool reserve_in_usd ≥ THIN_LIQUIDITY_TRADE_SHARE`. The comparison is exact: `value_in ≥ THIN_LIQUIDITY_TRADE_SHARE × reserve_in_usd`, so a swap at exactly the threshold is flagged. Coingecko gives the pool's current liquidity, not its liquidity at the swap's time; the row says so. When the liquidity is unknown or zero, the share cannot be computed: the row shows "liquidity unknown", the flag is neither on nor off, and the swap is not counted as thin.
6. **Totals.** Sum `total_cost` and `value_in` by token, by venue (`pool_dex`) and by UTC day. The token of a swap is its non-quote side: a buy counts under the bought token, a sell under the sold token. When both or neither side is a quote asset, the bought token is used. The caller passes the set of quote-asset addresses (stablecoins and SOL); the report math holds no list. Totals are sums of the per-swap decimals, never recomputed from averages; `cost_bps` of a total is its `total_cost / value_in × 10000`. Groups by token and by venue are sorted by `total_cost`, highest first, then by key; days run oldest first. Swaps without a market price, swaps with an invalid amount, swaps without a network fee and the excluded anomalous trades are each counted and shown next to the totals.

Read path (`lib/report/ingest/`, served by `GET /api/report/[wallet]`):

- The wallet trades are read with `include_anomalous=true`, so the anomalous ones can be counted and dropped. One report reads at most `REPORT_MAX_TRADES` trades; a wallet with more is cut and the response says `truncated`. Swaps are read `REPORT_CONCURRENCY` at a time.
- Each distinct Coingecko request (pool, candle window, SOL window) is sent once per report. A finished report is kept in memory per wallet for `COINGECKO_CACHE_SECONDS` (at most `REPORT_CACHE_MAX_WALLETS` wallets), and a cursor or trade seen twice is not read twice. After the first failed read no further swap is started. A rate-limited or timed-out `getTransaction` is retried once.
- The pool's `base` and `quote` candle series are matched to the sold and bought token by the pool's token addresses. A pool or candle series that Coingecko answers with 404 leaves the swap without a market price; every other upstream error stops the report with 429 or 502.
- Demo mode uses the window recorded in `fixtures/manifest.json`, because the window is part of the request that names a fixture. `dataAsOf` is then the recording time.
- The response carries the source of every kind of price (`sources`) and, on each row, the rule and candle time of each benchmark.

Every report row shows: the transaction (linked to an explorer), the amounts, the fill price, the benchmark price with its rule and candle time, the network fee, the cost in USD and bps, and the thin-liquidity flag with the pool liquidity used. A judge can redo any number from the row.

The page (`/report/[wallet]`) draws that table and the totals from one response of `GET /api/report/[wallet]`, parsed by the hook `use-wallet-report` with the schema in `lib/report/ingest/report-schema.ts`. Components only show the response: ordering (priced rows by `total_cost`, highest first, then rows without a price), the most expensive swap (the first row, only when it cost money) and bar widths are pure functions in `lib/report/view/`. Rows without a price stay in the table with their reason. The page also shows the window, when the market data was read, whether the wallet's trades were cut off, and each price source with its note. `/report` opens the demo wallet in demo mode (its fixtures are the only data there is) and the connected wallet otherwise.

## Pre-trade cost (phase 3)

The swap card shows three things once it holds a quote, each with its source. No number comes from a list in code.

1. **Expected cost of this trade.** The report's own definition, so the card and the report measure the same thing: `value_in = inAmount × price(input token)` and `value_out = outAmount × price(output token)`, both prices from Coingecko token price (`GET /api/pretrade/prices`, one call for the input token, the output token and SOL). `price_cost = value_in − value_out`, `network_fee = NETWORK_FEE_ESTIMATE_LAMPORTS / 1e9 × price(SOL)` (the base fee of one signature, no priority fee), `total = price_cost + network_fee` and `total_bps = total / value_in × 10000`. The worst case is the same sum with `otherAmountThreshold` in place of `outAmount`. All in `decimal.js` (`lib/pretrade/expected-cost.ts`). Without a Coingecko price for either token there is no cost in USD; without a SOL price the network fee is "unavailable" and the totals leave it out.
   - `outAmount` is already after the price impact and the pool fees. Jupiter's `priceImpactPct` (shown as its magnitude, because its sign differs between endpoints) and the route fees in the quote (`feeAmount`, priced only in the input or output token; a leg paid in another token is counted as "not priced") are shown as information lines and are never added to the total. The recorded v1 quote has no route fee, so that path is tested on constructed legs only.
2. **Trade size against liquidity.** The pool is the first one Coingecko lists for the bought token (`GET /api/pretrade/pool`, `/onchain/networks/{network}/tokens/{token}/pools`, whose default order is 24h volume and liquidity). Its `reserve_in_usd` is the current liquidity, as in the report. `lib/report/thin-liquidity.ts` is the one comparison both use: the trade is thin when `value_in ≥ THIN_LIQUIDITY_TRADE_SHARE × reserve_in_usd`. When the pool has no known liquidity, the card says so and does not warn.
3. **Own past cost.** `GET /api/report/{wallet}` is read once per connected wallet. The card takes the entry of `totals.byToken` whose key is the bought token: `cost_bps` and the swap count. With no wallet, no swap in that token, or a report that cannot be read, the card shows nothing. When the bought token is a quote asset (`QUOTE_ASSET_ADDRESSES`, passed from the server), the report counts its swaps under their other side, so the section is hidden and the report is not read.

Each read is keyed on what it is about: prices on the sold and bought mints, the pool on the bought mint, the report on the wallet. A new amount, slippage or quote expiry reads none of them again, and the panel keeps the last quote, dimmed, while a new one loads.

Both new routes read through the Coingecko server client, so demo mode reads fixtures: the recorder records the price call for every spot token against each sell token, and the token pools call is the spot screen's own. A missing fixture or a Coingecko failure answers with a fixed text and the card shows "unavailable" for that part only.

## Rules that apply to every module

See `AGENTS.md`. In short: one module, one job; components do not fetch; `lib/config.ts` is the only reader of `process.env`; the only URLs outside it are fixed public links that never change per deployment (the Coingecko attribution link and explorer links), kept in `lib/links.ts`; every external response is parsed with zod; money math in decimals.
