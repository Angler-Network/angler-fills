# Angler Fills

See what your Solana swaps really cost you.

- **Spot screen.** Find a Solana token. See its pool candles, its pools and their liquidity. Swap it from a connected wallet. Before you sign, the swap card shows the expected cost of the trade.
- **Execution report.** Connect a wallet. For each of its swaps, see the fill price, the market price at that minute, and the cost of slippage and fees in US dollars. The report totals the cost by token, by venue and by day.
- **Thin liquidity.** The report flags swaps made in thin liquidity. Every number in it can be checked from its row: the transaction, the market price source and its timestamp.

Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API x Superteam), Trading & Financial Markets track.

## Setup

You need Node 24 or newer and pnpm 12.26.0 (`corepack enable` installs the right pnpm from `package.json`).

```sh
git clone https://github.com/Angler-Network/angler-fills.git
cd angler-fills
pnpm install
cp .env.example .env.local
pnpm dev
```

Open <http://localhost:3000>.

`.env.example` lists every setting with its default and a comment. All values in it are fake. `.env.local` is ignored by Git. Never commit a key. Every setting is also described in [docs/deployment.md](docs/deployment.md).

### Demo mode (no key)

Demo mode is on when `COINGECKO_API_KEY` is empty. You can also force it with `DEMO_MODE=true`. In demo mode the server reads recorded answers from `fixtures/` and calls no Coingecko endpoint.

- **Spot screen.** It works on a small recorded set. The fixture recorder picks the set from Coingecko data: the default token and the base tokens of the top pools of the network. Any other search or token answers "no recording".
- **Swap card.** Quotes are live from Jupiter, which needs no key. The Swap button is off.
- **Report.** It needs the recording of a demo wallet.
- **Pre-trade prices.** Each price call needs a `token_price` fixture for the exact pair of tokens (the token you pay with and the token you buy). The recorder records these fixtures with the spot data. They do not depend on the demo wallet.

<!-- TODO(#11): remove this note when fixtures/manifest.json and the demo wallet fixtures are committed. -->

> **Status.** The recording of the demo wallet is not in the repository yet. Until it is, `/report` in demo mode says "Demo mode has no recorded wallet". A swap card price shows "unavailable" when its pair has no `token_price` fixture. To see the report today, use live mode.
>
> The spot fixtures in the repository were recorded without a key, from the keyless public API of GeckoTerminal, a Coingecko product. The manifest (`fixtures/manifest.json`) names the source of each part. They use the same response format. A run of `pnpm fixtures:record` with a key replaces them.

### Live mode (with a key)

1. Put your Coingecko key in `.env.local`: `COINGECKO_API_KEY=...`. The wallet trades endpoint needs the Analyst plan or above.
2. Run `pnpm dev`.
3. Click **Connect wallet** and pick a wallet that supports Wallet Standard on Solana mainnet. Open **Execution report**.
4. Optional: set `SOLANA_RPC_URL` to a paid RPC, and `JUPITER_API_KEY` for a higher Jupiter rate limit. If your RPC URL contains a key, treat the URL as a secret.

The key stays on the server. Every Coingecko call goes through a route handler under `app/api/`. No key is sent to the browser.

### Record the fixtures

```sh
pnpm fixtures:record
```

The recorder picks its tokens, pools and demo wallet from live Coingecko data, then writes `fixtures/`. With a Coingecko key on the Analyst plan or above in `.env.local`, it records everything, including the demo wallet and its swap transactions (it calls `SOLANA_RPC_URL` for them). With no key, it records the spot screen only, from the keyless GeckoTerminal API. Commit `fixtures/` after a run. The details are in [docs/deployment.md](docs/deployment.md#record-the-fixtures).

### Other commands

- `pnpm check` runs lint, format check, typecheck and tests.
- `pnpm build` builds the app.
- `docker build -t angler-fills .` builds the image. See [docs/deployment.md](docs/deployment.md).

## How Coingecko API is used

Coingecko data is the core of the product. The server calls the onchain API of the network in `COINGECKO_NETWORK` (`solana`) with the pro key. Each call is checked against a zod schema when it arrives. Paths below are relative to `COINGECKO_PRO_BASE_URL`.

| Endpoint                                                     | What it gives the app                                                                                                                                                        | Where it is shown                                                  |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `/onchain/search/pools`                                      | Search by token name, symbol or address.                                                                                                                                     | Spot screen: search results.                                       |
| `/onchain/networks/{network}/tokens/{token}/pools`           | The pools of a token, with liquidity and 24h volume. The first pool is the main pool of the token.                                                                           | Spot screen: pools table. Swap card: trade size against liquidity. |
| `/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}` | Candles of one pool in USD. Timeframes `minute`, `hour` and `day` for the chart. Minute candles of each side of a swap (`token=base` or `token=quote`) for the market price. | Spot screen: chart. Report: "Market price used" of each row.       |
| `/onchain/networks/{network}/pools/{pool}`                   | The current liquidity of the pool (`reserve_in_usd`).                                                                                                                        | Report: "Thin liquidity" of each row.                              |
| `/onchain/networks/{network}/wallets/{address}/trades`       | The swaps of a wallet: pool, venue, time, both token amounts, executed prices and the anomalous flag. Paged with a cursor.                                                   | Report: every row, and the count of excluded anomalous trades.     |
| `/onchain/networks/{network}/tokens/{SOL mint}/ohlcv/minute` | The SOL price at the minute of the swap, to convert the network fee to USD.                                                                                                  | Report: "Network fee" of each row.                                 |
| `/onchain/simple/networks/{network}/token_price/{addresses}` | The current USD price of the token you pay with, the token you buy and SOL.                                                                                                  | Swap card: expected cost of this trade.                            |
| `/onchain/networks/{network}/pools`                          | The top pools of the network by 24h volume.                                                                                                                                  | Nowhere. The fixture recorder uses it to pick the demo pools.      |
| `/onchain/networks/{network}/pools/{pool}/trades`            | The recent trades of a pool.                                                                                                                                                 | Nowhere. The fixture recorder uses it to find the demo wallet.     |

Pool lists are called with `include=base_token,quote_token,dex`. The code for each endpoint is one module in [`lib/coingecko/`](lib/coingecko).

- **Attribution.** Each screen that shows Coingecko data carries a "by CoinGecko" link to <https://www.coingecko.com/en/api>: the search results, the pools table, the chart, the swap card, and the report header and sources. The component is `components/attribution/coingecko-attribution.tsx`.
- **Caching.** The server keeps each response for `COINGECKO_CACHE_SECONDS` (60 seconds by default). A finished report is also kept in memory for that time.
- **Limits.** A call that gets no answer within `COINGECKO_TIMEOUT_MS` fails with a timeout. A 429 fails as a rate limit. A swap whose pool or candles Coingecko does not have is shown as "No market price" and is left out of the totals.

## How Solana is used

- **Wallet connect.** The app uses Wallet Standard (`@wallet-standard/app`) with no wallet-adapter framework. It lists the wallets that support `solana:mainnet`, `standard:connect` and `solana:signAndSendTransaction` for version 0 transactions. It follows account changes through `standard:events`. The app never holds a private key.
- **Swap.** The server asks Jupiter Swap API v1 for a quote and for the swap transaction, through `app/api/swap/quote` and `app/api/swap/transaction`. The server does not trust the quote the browser sends back. It accepts only an `ExactIn` quote with a slippage in range and a minimum received that matches the output and the slippage. The app sends no platform fee and no referral account. The wallet signs and sends the transaction (`solana:signAndSendTransaction`). The card then shows the signature with a link to the explorer.
- **Network fee.** For each swap in the report, the server calls `getTransaction` on `SOLANA_RPC_URL` and reads `meta.fee` in lamports. A rate-limited or timed-out call is tried once more. If the transaction cannot be read, the row shows the fee as "Unavailable" and its cost does not include it. A transaction with several swaps pays its fee once, and the report counts it once.
- **Token decimals.** When you open `/?token=<mint>`, the server calls `getAccountInfo` on the mint to read its decimals. The swap amount is then converted to integer base units.

## How a number in the report is checked

Every row of the report shows the inputs of its cost. To check a row:

1. Open the transaction link of the row. The explorer shows the fee in lamports and the token amounts.
2. Read the market price of each token in the row. The row names the rule that chose it and the time of the candle. The section "Where the numbers come from" at the bottom of the page lists the Coingecko endpoint of each price. Call it and find the candle.
3. Open "Exact values" in the Cost cell. It shows each figure as an exact decimal. Redo the sum:
   - sold worth = sold amount x market price of the sold token
   - bought worth = bought amount x market price of the bought token
   - price cost = sold worth - bought worth
   - total cost = price cost + network fee
   - cost in bps = total cost / sold worth x 10000

The rules are in [docs/architecture.md](docs/architecture.md#the-execution-quality-report): which candle is the market price, what happens when a candle is missing, how a fee is counted once, and when a swap is flagged as thin liquidity. The math uses `decimal.js`. It never adds floating-point prices.

### What the numbers do not cover

- The price cost contains price impact, slippage and the pool's LP fee. The report does not split them.
- The market price is normally the close of the last full minute before the swap, from the candles of the same pool. If that candle is missing, the report uses the open of the swap's own minute. If that is missing too, it uses the nearest candle within `MARKET_PRICE_MAX_GAP_MINUTES`. Past that, the swap has no market price and is left out of the totals.
- Coingecko gives the pool liquidity now, not at the time of the swap. The row says so.
- The report reads the last 29 days and at most `REPORT_MAX_TRADES` trades. The page says when a wallet has more.
- The swap card prices a trade with the Coingecko token price now. The report uses minute candles. The two use the same cost formula, but not the same price source. The card counts the base network fee only (`NETWORK_FEE_ESTIMATE_LAMPORTS`), with no priority fee.

## What is new in this repository

All work in this repository was done from 8 December 2026. The first commit is from that day. The parts listed under "Reused" were adapted from Angler Terminal, our private trading app, which we built before 1 December 2026. Each part is listed once, with what was taken.

Reused from Angler Terminal:

- Wallet connect and swap card: the Wallet Standard connection logic (`hooks/use-solana-wallet.tsx`, from `solana-wallet-provider.tsx`) and the Max slippage control and swap card layout (`components/swap/`, from `swap-card.tsx`), rewritten on Jupiter Swap API v1 with decimal base-unit math. No other chains, venues, fees, referral or points code.
- Spot screen: the look and the layout (chart and pools next to the swap card) and the chart styling on lightweight-charts, with the colors read from the theme tokens (`components/spot/`, `components/chart/`). The data, routes, hooks and logic of the spot screen are new (see below).
- Design tokens: the colors of its "deepnavy" theme, the radius and type scale, and the Sora font files (SIL OFL 1.1), in `app/globals.css` and `public/fonts/`.

Built from 8 December 2026 for the hackathon:

- The Jupiter swap path: quote and swap through server routes on Swap API v1 (`app/api/swap/`, `lib/jupiter/`), the check of the quote that the browser sends back (`lib/swap/`), decimal base-unit math (`lib/base-units.ts`), no platform fee, signed and sent by the user's wallet.
- The project setup: Next.js app, strict TypeScript, lint, tests, CI with a secret scan, typed configuration, demo mode design.
- The report math in `lib/report/` and `lib/money.ts`: market price per swap from minute candles, cost per swap in USD with its inputs, thin-liquidity flag, and totals by token, venue and day. Pure functions on decimal.js, with tests.
- The Coingecko server client in `lib/coingecko/` (one module and zod schema per endpoint, typed errors, demo mode on recorded fixtures) and the fixture recorder `pnpm fixtures:record`, which picks its tokens, pools and demo wallet from live Coingecko data. Written from scratch; nothing ported from Angler Terminal.
- Reading a wallet's swaps (`GET /api/report/[wallet]`, `lib/report/ingest/`): Coingecko wallet trades with cursor pagination and the anomalous count, the network fee of each swap from Solana `getTransaction`, the minute candles and pool liquidity of each swap, and the report math run into one typed `WalletReport`. Demo mode reads the recorded fixtures.
- The report page at `/report/[wallet]` (`components/report/`, `hooks/use-wallet-report.ts`, `lib/report/view/`): summary totals, cost by token, venue and day, and a per-swap table where each row shows its transaction, amounts, fill price, market price with rule and candle time, network fee, cost and the thin-liquidity flag. `/report` opens the demo wallet in demo mode and the connected wallet otherwise.
- Deployment: a `Dockerfile` (Node 24, Next standalone output, non-root user, `/api/health`) and `docs/deployment.md` with the port, every env key, memory and CPU needs, and what a public instance must add (rate limit, HTTPS).
- The data and logic of the spot screen: token search on Coingecko pool search, a token's pools with liquidity and 24h volume, and pool candles in the Coingecko OHLCV timeframes (1m, 1h, 1D) priced on the side of the token on screen. Each has a server route (`app/api/spot/`), a hook that checks every answer with zod, and money kept as decimal strings (`lib/spot/`, `hooks/`). Demo mode reads a small set of fixtures that the recorder picks and records through the same client.
- Pre-trade cost on the swap card (`lib/pretrade/`, `app/api/pretrade/`): the expected cost of the trade in USD and bps from the Jupiter quote and Coingecko prices, the trade size as a share of the main pool's Coingecko liquidity with the report's thin-liquidity warning, and the wallet's own past cost on the token from its report. Every number names its source.
- Documentation: this README, `docs/architecture.md` (data flow and report rules) and `docs/roadmap.md`.

## Screenshots

<!-- TODO(#11): add 2 to 4 screenshots or GIFs: the spot screen, the report summary, one report row with "Exact values" open, the pre-trade cost on the swap card. Store them in docs/images/ and link them here. -->

Screenshots are not added yet.

## License

MIT
