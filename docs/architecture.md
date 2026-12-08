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
  solana/               RPC client, transaction fee reader, wallet standard helpers
  jupiter/              quote and swap (server)
  report/               pure functions: matching, cost, totals, flags
  money.ts              decimal helpers
fixtures/               recorded responses for demo mode
scripts/                fixture recorder
```

## Data sources

Coingecko onchain API. The network id comes from `COINGECKO_NETWORK` (`solana`):

| Use                     | Endpoint                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| Token search            | `/onchain/search/pools?query=&network={network}`                                                          |
| Pools of a token        | `/onchain/networks/{network}/tokens/{token}/pools`                                                        |
| Pool details, liquidity | `/onchain/networks/{network}/pools/{pool}` (`reserve_in_usd`)                                             |
| Chart and market price  | `/onchain/networks/{network}/pools/{pool}/ohlcv/{minute\|hour\|day}`                                      |
| Pool trades             | `/onchain/networks/{network}/pools/{pool}/trades`                                                         |
| Wallet swaps            | `/onchain/networks/{network}/wallets/{address}/trades` (Analyst plan)                                     |
| Token USD price now     | `/onchain/simple/networks/{network}/token_price/{addresses}` (spot screen only, never a report benchmark) |
| SOL price at a minute   | `/onchain/networks/{network}/tokens/{SOL mint}/ohlcv/minute` (network fee in USD)                         |

With `COINGECKO_API_KEY` the client calls `COINGECKO_PRO_BASE_URL` with the `x-cg-pro-api-key` header. Without a key the app is in demo mode. Responses are cached on the server for `COINGECKO_CACHE_SECONDS` (minutes, not days, per the Coingecko terms).

Solana RPC (`SOLANA_RPC_URL`): `getTransaction` for each swap, to read the network fee (`meta.fee`) and to confirm the token balance changes of the wallet.

Jupiter (`JUPITER_API_BASE_URL`): quote and swap transaction for the spot screen. No referral account, no platform fee.

## Demo mode

Demo mode is on when `COINGECKO_API_KEY` is empty or `DEMO_MODE=true`. The Coingecko client and the Solana transaction reader then read `fixtures/` instead of the network. A fixture file name is derived from the request path and its sorted query, so one function maps a request to a file. `scripts/record-fixtures.ts` records them from the live APIs for the demo wallet (`DEMO_WALLET_ADDRESS`) and a few tokens. The spot screen's swap button is disabled in demo mode. A judge runs `cp .env.example .env.local && pnpm install && pnpm dev` and sees the demo report.

## The execution-quality report

This is the data flow the report must follow. Do not change it without updating this file.

1. **Swaps.** Read the wallet's trades from Coingecko wallet trades (`from`/`to` windows of at most 30 days, `cursor` pagination). Each trade names its `tx_hash`, `pool_address`, `pool_dex`, `block_timestamp`, the two token addresses and the two amounts. Anomalous trades are excluded (the default) and the report shows how many were excluded.
2. **Fill price.** From the trade's own amounts only: `fill = from_token_amount / to_token_amount` in the sold token per bought token. The trade's `price_*_in_usd` fields are the executed prices: they are shown, but never used as the benchmark.
3. **Market price (benchmark), fetched independently.** For each swap, the minute OHLCV candle of the same pool (`pool_address`) for each side of the trade (`token=base` and `token=quote`, `currency=usd`). The benchmark for a token is the **close of the last full minute before the swap's minute** (the swap's own minute contains the swap). If that candle is missing, use the open of the swap's own minute. If both are missing, use the nearest candle within `MARKET_PRICE_MAX_GAP_MINUTES`; past that, the swap has no benchmark and is shown as "no market price", left out of the totals and counted. Each row records which rule gave its price (`prev_close`, `own_open`, `nearest`) and the candle timestamp.
4. **Cost per swap in USD.** `value_in = from_amount × benchmark(from)`, `value_out = to_amount × benchmark(to)`. `price_cost = value_in − value_out` (positive means the swap cost the wallet money; it contains price impact, slippage and the pool's LP fee). `network_fee = meta.fee lamports / 1e9 × benchmark(SOL)`, where `benchmark(SOL)` applies the same rule to the minute candles of the SOL token itself (Token OHLCV, `/onchain/networks/{network}/tokens/{SOL mint}/ohlcv/minute`), so it does not depend on the swap's pool. The SOL mint comes from `SOL_MINT`. With no SOL candle within the gap limit, the swap is shown as "no market price" like a swap without a token benchmark. `total_cost = price_cost + network_fee`. `cost_bps = total_cost / value_in × 10000`. All in `decimal.js`.
5. **Thin liquidity.** Flag a swap when `value_in / pool reserve_in_usd ≥ THIN_LIQUIDITY_TRADE_SHARE`. Coingecko gives the pool's current liquidity, not its liquidity at the swap's time; the row says so.
6. **Totals.** Sum `total_cost` and `value_in` by token (the non-stable side), by venue (`pool_dex`) and by day. Totals are sums of the per-swap decimals, never recomputed from averages.

Every report row shows: the transaction (linked to an explorer), the amounts, the fill price, the benchmark price with its rule and candle time, the network fee, the cost in USD and bps, and the thin-liquidity flag with the pool liquidity used. A judge can redo any number from the row.

## Pre-trade cost (phase 3)

On the swap card: the expected cost of the trade from the quote's price impact and the pool's liquidity, and the wallet's own average `cost_bps` on that token from the report.

## Rules that apply to every module

See `AGENTS.md`. In short: one module, one job; components do not fetch; `lib/config.ts` is the only reader of `process.env`; the only URLs outside it are fixed public links that never change per deployment (the Coingecko attribution link and explorer links), kept in `lib/links.ts`; every external response is parsed with zod; money math in decimals.
