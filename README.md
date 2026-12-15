# Angler Fills

- **Live:** <https://fills.angler.network>
- **Video:** <https://youtu.be/NXURGM5yym4>, the demo video (under 3 minutes). The [2:40 click path](docs/demo-script.md) walks the same live site step by step.
- **Quickstart (2 minutes):** demo mode, with no key and no wallet. In a clone, with Node 24 and pnpm (`corepack enable`):

  ```sh
  cp .env.example .env.local
  pnpm install
  pnpm dev
  ```

  Then open <http://localhost:3000>. The full steps are in [Run it without keys](#run-it-without-keys).

**Trade the headline. Keep the move.**

News-triggered orders for Solana that refuse to fire when the cost eats the edge: tested on CoinGecko minute candles, guarded before you sign, audited after.

[Live app](https://fills.angler.network) · [Demo video](https://youtu.be/NXURGM5yym4) · [2:40 click path](docs/demo-script.md) · Data by the [CoinGecko API](https://www.coingecko.com/en/api). Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Coingecko API x Superteam), Trading & Financial Markets track.

**The finding on the live app: a dated snapshot of 14 December 2026, quotes read 07:45 UTC.** Over 180 days, 33 JUP headlines of importance 20 or more had a price. The median move 60 minutes after the news was +0.03% (3.3 bps). Getting in and out with $1,000 cost 0.17% (16.5 bps) for the full round trip: a Jupiter quote buys JUP with $1,000, a second quote sells that JUP straight back, and the cost is what does not come back, pool fees and spread included, plus the network fee of each swap. The move is inside the cost, so the guard blocks all 33 trades: no edge, no trade. Taken anyway, the 33 trades would have netted −$75.58 after fees (14 of 33 gained). All of this is hypothetical and in-sample: past headlines and candles, priced at the day's route, not a realised result. JUP is featured because no rule the landing tests (each offered token at a few importance levels and holding times) beat its cost, so the landing shows the default rule of Headline orders. The numbers change with the data and the quotes (quotes a few minutes apart can differ by several bps); the page shows its sample, its window, the quote time and its sources.

<img src="docs/demo/flow.webp" width="600" alt="Animated walkthrough: on Headline orders the JUP rule is set to importance 20 or more and a 60 minute hold, the backtest shows the guard blocking every trade and the round-trip cost quoted on Jupiter, then the Swap card shows the cost of buying JUP with 17 SOL before any signature">

![The landing page: the finding of the default rule and the three ways in](docs/screenshots/landing.png)

- **Headline Orders.** An order whose trigger is a news event, not a price. Write a rule in a sentence, pick a crypto token or a tokenized stock from the chips (each with its headline count), test it on the past news of the token (each trade with its article, its candles and its cost), then arm it. The guard blocks the trigger when the expected cost is above your limit, or above the median move that the rule's own backtest measured. Your wallet signs; the app never signs by itself.
- **Swap.** Find a token, read its pools and chart, and swap it. Under the amount the card shows what the swap will cost, how big it is against the pool, and a level (low, medium, high). A thin pool turns the strip and the button red.
- **My fills.** Paste any Solana address. The report says what the wallet paid in slippage and fees, with a verdict, the cost by pool, and every swap down to its inputs.

## Try it

You need no wallet and no key.

- [/](https://fills.angler.network) is the landing page: the finding of the default rule and the ways in. [/swap](https://fills.angler.network/swap) is the swap screen. Type an amount in "You pay". The card shows the expected cost.
- [/headline](https://fills.angler.network/headline) is Headline Orders. Press "Run backtest". Each trade shows its article, its candles and its cost.
- [Replay a headline step by step](https://fills.angler.network/headline?token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&side=buy&minImportance=20&keyword=&sizeUsd=1000&holdingMinutes=60&maxCostBps=100&replay=newest) (also on the landing page, next to the featured rule) opens the default rule, runs its backtest and replays its newest headline that has both candles, with no further click. One card shows the chain with the source and time of each step: the article and when Angler read it, why it counts for the token (its coin tags and the confidence the backtest requires), the entry and exit minute candles from CoinGecko, the Jupiter quote read for the replay, the guard's decision and its reason, and the JSON answers. Nothing is sent. It works in demo mode too, on the recorded data.
- [/report](https://fills.angler.network/report) is the execution report. Paste an address, or click the example wallet: [FapK...pBxS](https://fills.angler.network/report/FapKH9zrVMQzwA4zGkXEuj5z3BGpTCbfSfHXcbmFpBxS). The page shows the source and the read time of every figure.
- [/report/tx](https://fills.angler.network/report/tx) checks one transaction. Paste a swap signature, or press "Try a sample" ([4kj4...sxr9](https://fills.angler.network/report/tx/4kj4TfMcKqBteijPEth9d17WLMMGW7zEJbXNZppkVADLnnzRXewcCFBAD39Y2B7YRc39rkCYe4QS8eHaT3o3sxr9), a SOL to JUP swap in JUP's main pool). It shows what the signer paid and received, the market price of each side at that minute, and the cost in USD and bps with the network fee split into base and priority.

## For agents and developers

The read routes answer JSON with no key and no account. [llms.txt](https://fills.angler.network/llms.txt) describes them for an agent: the parameters and their units, one example URL each, the rules of the numbers (entry and exit, cost model, the arrival-price benchmark), the error codes and the rate limits. [openapi.json](https://fills.angler.network/openapi.json) is the OpenAPI 3.1 document of every read route (the backtest, the report, the pre-trade, spot, gauge and news routes, and health), built from the zod schemas the app itself parses with. The routes that build, send or confirm a swap are not in it. Each backtest and each report on screen has a "JSON" link next to its source chips that returns the same figures. Every error is `{ "error": "<code>", "message": "...", "fields": { ... } }`. The backtest, the wallet report and the swap cost are also tools of a read-only MCP server at [/mcp](https://fills.angler.network/mcp) (see below). `robots.txt` sets `Content-Signal: search=yes, ai-input=yes, ai-train=no`, and `/sitemap.xml` lists the pages.

### MCP endpoint

`/mcp` is a read-only [Model Context Protocol](https://modelcontextprotocol.io) server (Streamable HTTP, no sessions, no key) with three tools: `backtest_headline_rule` (a news rule over the Angler headlines and CoinGecko minute candles), `wallet_execution_report` (what a wallet paid in slippage and fees) and `swap_cost_estimate` (the expected cost of a swap now). No tool signs or sends a transaction. Each reads the same server modules as the matching API route and counts against the same rate limits, so it returns the figures of the page for the same input; amounts are decimal strings with their unit in the field name (`cost_bps`, `size_usd`), and every result carries its `sources` with read times and "Data by CoinGecko". A failed call is the same `{ "error", "message", "fields" }` JSON as the API.

Add it to a client with one line, for example Claude Code:

```sh
claude mcp add --transport http angler-fills https://fills.angler.network/mcp
```

or in the configuration file of a client that reads `mcpServers`:

```json
{ "mcpServers": { "angler-fills": { "type": "http", "url": "https://fills.angler.network/mcp" } } }
```

For a local run, use `http://localhost:3000/mcp` and set `PUBLIC_APP_URL` to the same address, so the links in the results point to your app.

## Run it without keys

You need Node 24 and pnpm 12.26.0. Run `corepack enable`: it installs the pnpm version from `package.json`. Node 25 and later do not ship corepack. Run `npm i -g corepack` first, then `corepack enable`.

```sh
git clone https://github.com/Angler-Network/angler-fills.git
cd angler-fills
cp .env.example .env.local
pnpm install
pnpm dev
```

Open <http://localhost:3000> (use `localhost`, not `127.0.0.1`: the dev server only accepts the first). This is demo mode: no key is needed.

Use `pnpm dev` to run the app from a clone. `pnpm build` and `pnpm start` also run, but `next start` warns that it does not support the standalone output, and that is not how the image runs. The `Dockerfile` runs the standalone server. See [docs/deployment.md](docs/deployment.md).

`.env.example` lists every setting with its default and a comment. Every secret value in it is empty or fake. `.env.local` is ignored by Git. Never commit a key. Without `.env.local` the app does not start: it answers 500 and names the missing settings.

### Demo mode (no key)

Demo mode is on when `COINGECKO_API_KEY` is empty. You can also force it with `DEMO_MODE=true`. The server then reads recorded answers from `fixtures/` and calls no Coingecko and no Angler endpoint. `fixtures/manifest.json` says when each part was recorded, from which source, and why each token, pool and wallet was picked.

- **Spot screen.** It works on a small recorded set of tokens. Another token answers "no recording".
- **Swap card.** The quote is live from Jupiter, which needs no key and has a low rate limit, so you need an internet connection. The Swap button is off. The expected cost and the gauge are recorded.
- **Report.** `/report` opens the recorded demo wallet.
- **Headline Orders.** The backtest runs on recorded news and candles. "Arm" does not poll live news in demo mode. Use "Replay a recorded headline": it runs one recorded news item through the same matcher, a real Jupiter quote and the cost guard.

### Live mode (with keys)

Put the keys in `.env.local` and restart `pnpm dev`. The keys stay on the server. Every Coingecko and Angler call, and every Solana RPC call, goes through the server. No key reaches the browser.

| Key                 | What it does                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `COINGECKO_API_KEY` | Turns demo mode off. The wallet trades endpoint of the report needs the Analyst plan or above.                                             |
| `ANGLER_API_KEY`    | Turns on the Angler news: the backtest, the armed rule, the gauge and the news before your swaps. Without it these read the recorded news. |
| `SOLANA_RPC_URL`    | Optional. The default is the public mainnet RPC, which is slow and rate limited. Use your own RPC. If its URL holds a key, it is a secret. |
| `JUPITER_API_KEY`   | Optional. A higher Jupiter rate limit.                                                                                                     |

Click **Connect wallet** and pick a Wallet Standard wallet on Solana mainnet. Every setting is described in [docs/deployment.md](docs/deployment.md).

### Other commands

- `pnpm fixtures:record` records `fixtures/` from live data. `pnpm fixtures:record --headline-only` adds only the Headline Orders backtest data. See [docs/deployment.md](docs/deployment.md#record-the-fixtures).
- `pnpm simulate:swap [mint] [size]` proves a swap up to the signature and spends nothing. It needs `COINGECKO_API_KEY`. It takes a real Jupiter quote, builds the transaction with a public wallet as payer, and simulates it.
- `pnpm check` runs lint, the format check, the typecheck and the unit tests. Each also runs alone: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`. `pnpm format` rewrites the files with Prettier.

## Features

- **Headline Orders** (`/headline`). A rule is an order whose trigger is a news event, not a price. You set the token, whether the order buys or sells it (Buy or Sell on the page, `side` in the API, optional, default buy), the minimum news importance, the size in USD, the holding time and the maximum cost in bps.
  - **Backtest.** The rule runs over the last 180 days of Angler news of the token and the Coingecko minute candles of its main pool, one window around each headline. Every figure carries its trade count, a result under 10 trades is not shown as a result, and the page shows how far the price moved after the headlines (median, quartiles, average path) next to the cost of the round trip. A trade enters at the close of the first candle that opens after the app could have known the news (`ingested_at`, never `published_at`) and exits at the close of the first candle after the holding time. Each trade shows its article, its entry and exit candles, and the inputs of its cost.
  - **Arm.** While the page is open, an armed rule polls new news. When a story matches, the app prepares the Jupiter swap and your wallet signs it. A live arm only buys, fires once and then disarms, and never sells the position: the backtest exits after the holding time, a live trade is yours to close. Nothing runs when the tab is closed. The app never holds funds and never signs by itself.
  - **Cost guard.** The guard blocks the trade when the estimated cost, the thin pool or the quote's price impact is above your limit, and when the cost is above the median move that the rule's backtest measured after its holding time ("no edge", checked from 10 priced headlines). The page says why, with the numbers. Under 10 priced headlines the edge is not checked, and Arm stays off until you tick that you arm with the cost check only.
  - **Token picker.** You do not need a mint address. The recorded tokens are one click away. In live mode you can also search by name or symbol.
- **Spot screen** (`/swap`; `/?token=<mint>` links of earlier versions redirect there). Search a Solana token. The results are grouped by token: each token shows its symbol, its price and the liquidity of its most liquid pool, with a badge when it is not a listed coin or its pool is thin. A click opens that pool. See its pool candles (1m, 1h, 1D), its pools, their liquidity and volume. Swap it from a connected wallet.
- **Swap card.** Before you sign, the card shows the all-in expected cost of the trade in USD and bps, with its three parts: the size impact, the route's pool fees and spread, and the network fee with its priority fee. It is measured against the arrival mid of two $1 quotes, one each way, as the guard and the backtest count a swap, the size of the trade against the pool's liquidity, and your own past cost on the token. The "Am I late?" gauge shows how old the newest news on the token is and how much of the move such news usually had done by that age.
- **Execution-quality report** (`/report/<wallet>`). The page `/report` has a field for any Solana address, and shows the example wallets of `REPORT_EXAMPLE_WALLETS` as cards, each with the result `pnpm fixtures:record --examples-only` read for it (the rule that picked each wallet is in `fixtures/manifest.json`). In demo mode it opens the demo wallet. For each swap of a wallet: the fill price, the market price at that minute, the cost of slippage and fees in US dollars, and the totals by token, venue and day. The page shows token symbols. It lists the 10 tokens with the highest cost, the first 20 priced swaps, the first 20 swaps that are not in the totals, and the first 20 rows of the news table; a button under each opens the rest. "News before your swaps" lists the swaps that came within an hour of a headline, with the news before each and what the delay cost; a wallet with none gets one line. A swap with no market price, or with an unreliable one, is marked and not hidden. Every number can be checked from its row.
- **Check one transaction** (`/report/tx/<signature>`). A pasted swap signature opens its report: what the signer paid and received, from the balance changes of the transaction (native and wrapped SOL counted once, the fee left out), the CoinGecko minute price of each side in the pools of the transaction's trades, and the cost with the wallet report's math. A transaction that is not a swap, failed, or has no CoinGecko trade says so. Linked from the landing page and the report pages.
- **Source and time on every figure.** See [Source and time](#source-and-time-on-every-figure).
- **Tokenized stocks.** Token-2022 tokens with a `scaledUiAmount` multiplier show the amounts your wallet shows. See [Tokenized stocks](#tokenized-stocks-scaled-ui-amount).

## Source and time on every figure

Every figure says where it comes from and when it was read. The rule is in [docs/architecture.md](docs/architecture.md#source-and-time-on-every-figure).

- **Mode badge.** Each page has a badge next to its title: "Live", or "Demo: recorded" in demo mode.
- **Source line.** Each group of figures ends with a line: the provider (CoinGecko, Angler, Jupiter or the Solana RPC), the endpoint, and when it was read: "read 15:03:15 UTC (12 s ago)". The age keeps counting while the page is open. In demo mode the line says "recorded" and the time of the recording, and it shows no age. The CoinGecko lines carry the attribution link.
- **Read time.** The server sends the time with the answer. For Coingecko it is the time that Coingecko sent the data, not the time the server served it. The server keeps answers for up to `COINGECKO_CACHE_SECONDS`, so a cached answer shows its true age. If a read time is later than the clock of your browser, the line shows the time and no age. The report reads many Coingecko answers (the wallet's trades, pools, candles) and some come from the cache, so its line gives both ends: "read 00:49:58 to 00:50:58 UTC (oldest 2 min ago)". No swap of the report is newer than the end of that range. The Solana network fees are kept longer in the fee cache: the line shows when the oldest fee was read. The line also says when part of the figures were not read: "2 transactions not read (RPC limited)", or "news of 1 coin not read: JUP".
- **Columns.** Table headers carry the unit, for example "Market price used (USD)" or "Cost (USD, bps)".
- **Badges.** One badge component shows the state of a figure:
  - Spot: "Thin" for a pool with less liquidity than `REPORT_MIN_POOL_LIQUIDITY_USD`.
  - Swap card: the quote is "Fresh" with the seconds left, "Refreshing", "Expired" or "Failed". The checks show "Cost known" or "Cost unknown", and "Pool not thin", "Thin pool" or "Liquidity unknown". The browser counts the age of a quote from when it arrived. The server cannot check it, because a Jupiter quote has no issue time. The simulation of the transaction is the check on the server.
  - Backtest: "Taken", "Blocked by cost", "Blocked: no edge", "Skipped" or "No price" for each trade. The arm panel shows "Armed" or "Disarmed", and the trigger shows "Guard allows" or "Guard blocks".
  - Report: "Thin", "Not thin" or "Liquidity unknown" for the pool. "Fee not read" and "Fee on another swap" for the network fee; a swap line whose fee was not read carries "Fee not read" next to its cost. "Unpriced", "Invalid amount" and "Unreliable price" for a swap that is not in the totals.
- **Rows.** Each report row links its transaction (Solscan) and its pool (GeckoTerminal), and holds "Exact values" to redo the sum.

## Tokenized stocks (scaled UI amount)

A Token-2022 mint with the `scaledUiAmountConfig` extension makes a wallet show the amount on the chain times a multiplier. Tokenized stocks use it. The multiplier changes after a split or a dividend. Coingecko is not consistent here: some pools give the price per token on the chain, and others give the price per token that your wallet shows. The details are in [docs/architecture.md](docs/architecture.md#scaled-tokens-tokenized-stocks).

- **Wallet units.** The swap card shows "You receive" and "Minimum received" in the units of your wallet. A row shows the amount on the chain, the multiplier, and the product. A note names the extension and says when the mint was read.
- **Multiplier and its source.** The server reads the multiplier from the mint with `getAccountInfo`. The mint keeps only the current and the next multiplier. For a time before the last update, the report and the chart use the multiplier read today, and the row says so.
- **Pools and chart.** The server compares the price of each pool with the price of a Jupiter quote for `SCALED_UI_ANCHOR_USDC` USDC. It converts a pool that gives the price per token on the chain, and marks each pool "wallet units, converted", "wallet units" or "unit not decided". A pool marked "unit not decided" shows the Coingecko price as it is.
- **Unit not decided, with a bound.** If the multiplier is close to 1 (for example 1.0261), the two units are closer than the noise between pools, and the server cannot tell them apart. The swap card then says "unit not decided; the cost can be off by up to X%". X comes from the multiplier. A price that is near neither unit gives no cost, and the card says why.
- **Report.** The balance change of your wallet in the transaction tells which unit Coingecko used for the amounts of a swap. The report shows the amounts in the units of the wallet. The USD figures do not change, because amount times price is the same in both units. If the report cannot decide, it assumes that the amounts are on-chain amounts, converts them, and the row says so with a bound: the cost can be off by up to the worth of that side times `|1 - 1/multiplier|`, in US dollars. The bound is also on the "Cost by token", venue and day lines that hold such swaps, and in a note in the summary. If it cannot read the mint, it does not price the swap: the row says "multiplier not read", the swap is in no total, and the summary counts it. Load the report again to read the mint.
- **Demo mode.** The recorded wallet holds no scaled token, so the demo shows none.

## How Coingecko API is used

Coingecko data is the core of the product. The server calls the onchain API of the network in `COINGECKO_NETWORK` (`solana`) with the pro key. Each answer is checked against a zod schema when it arrives. Each endpoint is one module in [`lib/coingecko/`](lib/coingecko). Paths are relative to `COINGECKO_PRO_BASE_URL`.

| Endpoint                                                     | What it gives the app                                                                                      | Where it is shown                                                                                |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `/onchain/search/pools`                                      | Search by token name, symbol or address.                                                                   | Spot: search results.                                                                            |
| `/onchain/networks/{network}/tokens/{token}/pools`           | The pools of a token with liquidity and volume. The first pool is the main pool. Its price values a token. | Spot: pools table. Swap card: the pool and the prices of the cost. Backtest and guard: the pool. |
| `/onchain/networks/{network}/pools/{pool}/ohlcv/{timeframe}` | Candles of a pool in USD: `minute`, `hour`, `day`. Minute candles of each side of a swap.                  | Spot: chart. Report: market price. Backtest and gauge: entry, exit, move.                        |
| `/onchain/networks/{network}/pools/{pool}`                   | The current liquidity of a pool (`reserve_in_usd`).                                                        | Report: thin liquidity of each swap.                                                             |
| `/onchain/networks/{network}/wallets/{address}/trades`       | The swaps of a wallet: pool, venue, time, both amounts, executed prices.                                   | Report: every row.                                                                               |
| `/onchain/networks/{network}/pools/{SOL pool}/ohlcv/minute`  | The SOL price at the minute of a swap, for the network fee in USD.                                         | Report and backtest: the network fee.                                                            |
| `/onchain/simple/networks/{network}/token_price/{addresses}` | The current USD price of USDC and SOL.                                                                     | Headline guard: the pay token and the network fee.                                               |
| `/onchain/networks/{network}/trending_pools` and `/pools`    | Trending and top pools.                                                                                    | The gauge (tokens of similar liquidity) and the fixture recorder.                                |
| `/onchain/networks/{network}/pools/{pool}/trades`            | The recent trades of a pool.                                                                               | The fixture recorder: it finds the demo wallet.                                                  |
| `/coins/{coin id}`                                           | The name of the listed coin of a token, so its news can be matched.                                        | Backtest and arm.                                                                                |

- **Attribution.** Every screen that shows Coingecko data shows "by CoinGecko" with a link to <https://www.coingecko.com/en/api>: search, pools, chart, swap card, report, backtest. The component is `components/ui/attribution.tsx`. The report and the backtest also list the endpoint of each price.
- **Caching.** The server keeps each response for `COINGECKO_CACHE_SECONDS` (60 by default): minutes, not days. An answer older than that is never served: the next request waits for a new one. An open page reads again every half of that time while the tab is visible, and the badge says Stale when the newest read is older than twice the cache time. A finished report is kept in memory for that time.
- **Limits.** A call with no answer in `COINGECKO_TIMEOUT_MS` fails as a timeout. A 429 fails as a rate limit. A swap whose pool or candles Coingecko does not have is shown as "No market price" and is left out of the totals.
- **What Coingecko does not give.** Only today's liquidity of a pool, so every page that uses it says "today's value". Coingecko serves minute candles for a pool as far back as the pool trades. The backtest reads one window of candles around each headline, up to a number of Coingecko calls per run that the app sets, and states what it read.

## How Solana is used

- **Wallet connect.** Wallet Standard (`@wallet-standard/app`), with no wallet-adapter framework. The app lists the wallets that support `solana:mainnet` and version 0 transactions. It follows account changes. It never holds a private key.
- **Swap.** The server asks Jupiter Swap API v1 for a quote and the swap transaction (`app/api/swap/`). It does not trust the quote that comes back from the browser. No platform fee, no referral. Before the wallet sees the transaction, the server applies the Phantom recipe:
  1. It simulates the transaction on `SOLANA_RPC_URL`. A swap that would fail never reaches the wallet, and the page says why in plain words.
  2. It sets explicit limits from the simulation: compute units = used + 15% + 20,000 (at least 200,000), loaded account data = size + 25% + 16 KB (at least 1 MiB). It sets the compute unit price from the 75th percentile of the recent priority fees on the accounts the swap writes to, with a floor and a cap. It simulates the final bytes again.
  3. It refuses a transaction that needs a signer or a fee payer other than your wallet.
  4. The wallet signs and sends it (`solana:signAndSendTransaction`). A wallet that cannot send signs, and our server sends the signed bytes with the preflight on. The server then reads the signature on the RPC until the swap is confirmed, failed or expired. The page always shows the signature.
     The details and the evidence are in [docs/architecture.md](docs/architecture.md#swap-transaction-and-phantom).
- **Network fee.** For each swap in the report, the server calls `getTransaction` and reads `meta.fee` in lamports. A transaction with several swaps pays its fee once, and the report counts it once. The server retries a read that the RPC limits (`SOLANA_RPC_RETRIES`, with a growing pause) and stops all reads of the report when a time budget ends. A fee that was read is kept in memory (`SOLANA_FEE_CACHE_SECONDS`), because it never changes. If a fee cannot be read, the swap line shows "Fee not read" next to its cost, its detail says why, the total cost leaves that fee out, and a "Partial" chip under the total says how many fees were read and how many swaps are not priced. The server then reads the missing fees again in the background (`REPORT_FEE_FILL_ROUNDS` rounds, each paced and backed off like the first read) and the page fills in the total on its own, with no reload. A dedicated `SOLANA_RPC_URL` avoids this.
- **Rule lock.** Before a live backtest builds its result, the server writes the SHA-256 of the rule to the Memo program (`lib/headline/rule-lock/`): every parameter of the rule, the length of the news window and the code commit, as one line of JSON with a fixed key order. The memo is paid by a server wallet that holds only the fees (`RULE_LOCK_SIGNER_KEY`, about 0.000005 SOL a memo, at most `RULE_LOCK_MAX_PER_DAY` new memos a day); it sends no funds and signs nothing else. The result page shows "Rule locked before the result" with the time, the hash and a link to the memo. Open "Check the hash yourself" for the exact text that was hashed, and check it in a shell:

  ```sh
  printf '%s' '<the text the page shows>' | sha256sum
  ```

  The memo reads `angler-fills rule-lock v1 sha256:<hash>`. The same rule run again reuses its lock: the older memo still proves the rule came first. A failed or missing memo still shows the result, marked "Rule not locked" with the reason. Demo mode writes nothing on chain.

- **Token decimals.** When you open `/swap?token=<mint>`, the server calls `getAccountInfo` on the mint to read its decimals.
- **RPC advice.** The public RPC is enough for the demo. For the report of a wallet with many swaps, and for swaps, use a paid RPC in `SOLANA_RPC_URL`: the report reads one transaction per swap.

## Limits and errors

- **Expected and measured cost.** A swap made in the app keeps, in your browser, the all-in cost the card showed and the arrival mid it was measured against. Its transaction check and its row in My fills then show expected, realized against the same mid, and the difference: what the swap received against its quote, and the fee paid against the fee counted. Any other swap has no arrival mid. It is priced at the previous minute's close of its pool's CoinGecko candles, with a range from those candles' low and high. That range covers movement inside the minute only. On 14 December 2026 the candles of a thin JUP / USDC pool sat about 44 bps under the price swaps met on chain (the pool's own price from its sqrt price was 70 bps above CoinGecko's), so a $3 buy read +57 bps and its sell back -30.4 bps.
- **Priority fee in the estimate.** The card, the guard and the backtest count the priority fee the swap build adds: the 75th percentile of the recent fees on the route's pool accounts, at the 200,000-unit floor the build starts from. A route that needs more compute gets a higher limit when it is built, so its fee can be higher than the estimate.
- **Rate limits.** The app counts the requests of each client IP per route group in a fixed window (`RATE_LIMIT_WINDOW_SECONDS`, 60 by default). When a client is over its budget, the route answers `429` with a `Retry-After` header. `/api/health` and `/api/report-progress/*` have no limit. The MCP tools count against the same budgets. The counters are in memory, so run one instance. The defaults are in `.env.example`:

  | Route group                                            | Setting                    | Requests per window |
  | ------------------------------------------------------ | -------------------------- | ------------------- |
  | `/api/report/*`, a report that is built                | `RATE_LIMIT_REPORT`        | 6                   |
  | `/api/report/*`, a report from the cache               | `RATE_LIMIT_REPORT_CACHED` | 60                  |
  | `/api/swap/*`                                          | `RATE_LIMIT_SWAP`          | 30                  |
  | `/api/headline/backtest`, `/api/headline/news-profile` | `RATE_LIMIT_BACKTEST`      | 20                  |
  | `/api/gauge`                                           | `RATE_LIMIT_GAUGE`         | 10                  |
  | `/api/headline/arm`, `/api/headline/replay`            | `RATE_LIMIT_ARM`           | 12                  |
  | `/api/headline/guard`, `/api/headline/timeline`        | `RATE_LIMIT_GUARD`         | 6                   |
  | `/api/spot/*`                                          | `RATE_LIMIT_SPOT`          | 60                  |
  | `/api/pretrade/*`                                      | `RATE_LIMIT_PRETRADE`      | 30                  |

  Set `RATE_LIMIT_CLIENT_IP_HEADER` when the app is behind a proxy. See [docs/deployment.md](docs/deployment.md).

- **Status codes.** A failed route answers `{ "error": "<snake_case code>", "message": "<one sentence>", "fields": { ... } }` with a fixed message (`fields` only for a request that does not match its schema). `400` is a request that does not match its schema. `404` is a token, pool or series that Coingecko does not have, or a request with no recording in demo mode. `429` is a rate limit of the app, Coingecko or Jupiter. `503` is an upstream that times out, answers 5xx, cannot be reached or sends a body the app cannot read: it is `503` and not `502` or `504`, because Cloudflare replaces those two. `500` is a fault of the app. The table is in [docs/architecture.md](docs/architecture.md#status-codes-of-the-api-routes).
- **Plain edge states.** Each empty or failed state says what happened and why, in words. Examples: a link with a token that is no mint address; a report link that is no Solana address (`404`); "No connection. Try again." when the server cannot be reached; "This wallet does not hold enough SOL to pay the network fee."; a wallet with no swaps in the window gets one line and no empty tiles; "No tokens found."; an expired quote; "The gauge is busy. Try again in 40 min." when the gauge has used its uncached reads.

## How the numbers are made

The rules are in [docs/architecture.md](docs/architecture.md). All money math uses `decimal.js` or integer base units. No floating-point sum of prices.

- **Market price of a swap.** The close of the last full minute before the swap, from the candles of the same pool. If it is missing, the open of the swap's own minute. If that is missing too, the nearest candle within `MARKET_PRICE_MAX_GAP_MINUTES`. Past that, the swap has no market price and is counted, not hidden. The executed price of the trade is shown and is never the benchmark.
- **Cost of a swap.** `fill = sold / bought`. `price cost = sold amount x market price of the sold token - bought amount x market price of the bought token`. `network fee = lamports / 1e9 x SOL price`, shown as its base fee (5000 lamports per signature of the transaction) and its priority fee (the rest), each at the same SOL price. `total cost = price cost + network fee`. `cost in bps = total cost / sold worth x 10000`. The price cost holds price impact, slippage and the LP fee. The report does not split them: the route's pool fees leave no separate trace in the balances the transaction changes.
- **Check a row.** Open the transaction link, read the market price, rule and candle time of the row, then open "Exact values" and redo the sum.
- **Unreliable market price.** A swap is marked "Unreliable price" and is left out of the totals in two cases. The first case: a market price is older than `MARKET_PRICE_MAX_GAP_MINUTES` (default 15), or the pool has no earlier candle. The second case: the fill is more than `REPORT_MAX_PRICE_DEVIATION_BPS` (default 1000, which is 10%) away from the fill that the two market prices give, better or worse, whatever the depth of the pool. The market price is the close of the previous minute, so a pool that moved inside the minute shows a large cost that is a price move and not an execution cost. The row shows its cost and says why it is not in the totals. The summary gives the count of these swaps and their summed cost on a separate line. See the report section of the architecture document.
- **Backtest.** Entry at the close of the first candle that opens at or after the news was ingested. Exit at the close of the first candle that opens at or after the entry candle plus the holding time. Both prices traded after the news was known. The cost is today's cost, not a past fill. In live mode the server reads four Jupiter quotes: the entry at the rule's size and at $1 (`QUOTE_REFERENCE_USD`), and the exit (selling what the entry bought) at size and at about $1. The round trip is the entry plus the exit. Each swap is priced against the arrival mid of the pair, the geometric mean of the $1 quote one way and the $1 quote the other way: `1 - (out/in at size) / mid`. That holds its price impact (`1 - (out/in at size) / (out/in at $1)`, shown on its own) and its side of the route's pool fees and spread. Each swap also pays the network fee it is expected to pay: the base fee and the priority fee the swap build adds. No Coingecko price enters it, so a stablecoin priced at 1.001 by a pool cannot skew it. The page labels the quote time "Backtest quote" and says that quotes of the same pair a few minutes apart can differ by several bps. Two labelled fallbacks: without the $1 quotes, the entry quote's cost against Coingecko's prices; without any quote (demo mode, or a failed read), the pool model, constant product on today's reserve of the token's deepest credible pool. The armed guard measures the same way at the trigger. The swap card counts one swap the same way, so the card, the guard and the backtest show the same figure for the same quotes (`lib/headline/engine/card-agreement.test.ts`), and it reads the full round trip on request ("Check the round trip at this size").
- **Guard.** It blocks the trade when the estimate, the thin-pool flag or the quote's own price impact is above your limit, or when the cost is above the backtest's median move in the rule's direction (the edge check).
- **News before your swaps.** The newest article about the token that the app could have known before the swap, the delay, and the price move from its publication to your fill.
- **Gauge.** The age of the newest news on the token, and the median share of the move that past news of similar importance, on tokens of similar liquidity, had already done by that age. Under `GAUGE_MIN_SAMPLE` items it says "not enough data".

What the numbers do not cover: the pool liquidity is today's, not the liquidity at the time of the swap. The report reads the last 29 days and at most `REPORT_MAX_TRADES` trades, and says when a wallet has more. It sends at most `REPORT_MAX_COINGECKO_CALLS` calls to Coingecko; the swaps it has no calls left for are listed as not read and left out of the totals. The swap card counts the base network fee only, not the priority fee.

## Project structure

```
app/                  Next.js pages and route handlers; api/ holds the JSON routes, each a thin call into lib/
components/           React components with typed props; they fetch nothing
  ui/                 shared parts: card, badge, data table, chips, source chip, stat tile
  headline/           Headline Orders screen: rule/, backtest/, trades/, study/, arm/
  report/             wallet report: page/ shells, summary/, swaps/, latency/, and tx/ for one transaction
  swap/               the swap form; pre-trade/ holds the cost panel and its sections
  spot/ landing/ layout/ chart/ wallet/ seo/         one folder per screen or page part
hooks/                client data access through our own /api routes; the generic hooks at the root
  headline/ swap/ report/ spot/                      the hooks of one feature
lib/                  everything that is not UI
  config/             typed env: the only reader of process.env, and its parsers
  shared/             code that two or more features use: money, formatting, time, async helpers
    market/           market price, swap cost, thin liquidity, entry and exit candles
  api/                route helpers; errors/ holds the error envelope of the /api routes
  provider-read/      how a provider answer is read, live (HTTP failures) or recorded (the fixture envelope)
  coingecko/          Coingecko client; endpoints/ one module per endpoint, recording/ the demo fixtures
  angler/             Angler client; news/ the news read, window and coin match
  solana/             RPC reads and wallet send; transaction/ fees and facts, scaled-ui/ Token-2022 amounts
  jupiter/            quote and swap requests
  headline/           Headline Orders
    engine/           backtest, trade cost, edge, totals, validation
    schema/           the wire contracts: rule, request and answer schemas
    quote-check/      the cost from live quotes, checked against the pool model
    ingest/           server reads of the backtest; backtest/ builds the answer, warm/ keeps rules warm
    arm/              an armed rule: poll/ reads the news, trigger/ runs the guard and sizes the swap
    view/             display text, by topic: rule/, backtest/, trades/, study/, arm/
    study/ timeline/ rule-lock/                      post-trade studies, order timelines, the rule hash memo
  report/             execution-quality report
    math/             totals, reliability, unit bounds, latency
    schema/           the wire contracts of the report, its latency and its progress
    ingest/           server reads: solana/ fees and mints, market/ candles, latency/, cache/
    view/             display text, by topic: summary/, swaps/, latency/, tx/
    tx/               the report of one transaction
  swap/               swap requests: quote/ reads and guards a quote, transaction/ builds, simulates and sends
  spot/               spot screen: chart/ candles and intervals, pools/ the main pool and scaled prices
  pretrade/ late-gauge/ landing/ tape/               pre-trade cost, the "Am I late?" gauge, landing data, ticker tape
  mcp/ seo/ rate-limit/ github/                      MCP tools, page heads and API docs, rate limits, star count
scripts/              fixture recorder (record/, with stages/ per data source) and image checks (system-test/)
tests/                integration tests (integration/) and the helpers of every test layer (support/)
e2e/                  Playwright specs by feature (headline/, report/, swap/, spot/), site/ for the whole site, support/
fixtures/             recorded responses for demo mode: coingecko/, angler/, solana/, manifest.json
docs/                 architecture, deployment, roadmap, demo script, screenshots
```

Unit tests sit next to the file they test (`*.test.ts`). No folder holds more than about 15 source files at one level,
except four that hold one kind of file each: `tests/integration`, `tests/support`, `e2e/support` and `components/ui`.

## Tests

- **Unit** (`pnpm test`): the cost math, the matching of a swap to its market price, the limits of a swap transaction, the schemas of the external answers. Vitest.
- **Integration** (`pnpm test:integration`): every route of `app/api/` against fake upstreams, with the real config and the real fixtures. No live call.
- **End to end** (`pnpm test:e2e`): a real Chromium on the built app and the recorded fixtures, with a mock wallet. It needs `cp .env.example .env.local && pnpm build` and `pnpm exec playwright install chromium`. Every outside call is blocked.
- **System** (`scripts/system-test/system.sh`): checks the built Docker image with plain HTTP.

CI (`.github/workflows/ci.yml`) runs four jobs on every pull request: `check` (secret scan, lint, format, typecheck, unit tests), `integration`, `e2e` and `system`. `image.yml` builds the image. Each pull request must pass all four.

## What is new in this project

Each piece below was built for Angler Fills during the hackathon (1 to 15 December 2026) and exists only in this project.

| Piece                             | What it does                                                                                                                                                                                                   | Where                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Headline Orders backtest          | Runs a news rule over 180 days of a token's headlines and CoinGecko minute candles. Entry and exit at candle closes after the news was ingested; each trade shows its article, candles and cost.               | `lib/headline/`, `/headline`                                       |
| Backtest cost from Jupiter quotes | Prices the full round trip from two Jupiter quotes at the rule's size (buy, then sell straight back), pool fees and spread included, plus the network fee of each swap. The pool model is a labelled fallback. | `lib/headline/quote-check/quote-check.ts`, `lib/headline/ingest/`  |
| Cost guard                        | Blocks a trigger when the cost, the thin pool or the price impact is above the rule's limit, or when the cost is above the median move the backtest measured. The page says why.                               | `lib/headline/arm/trigger/guard.ts`, `lib/headline/engine/edge.ts` |
| Arm and replay                    | While the tab is open, an armed rule polls new news, prepares the Jupiter swap and asks the wallet to sign. Replay runs one past headline through the same matcher and guard.                                  | `lib/headline/arm/`, `/headline`                                   |
| Pre-trade cost on the swap card   | Shows the expected cost in USD and bps, the trade's share of the pool, a cost level, your own past cost on the token and the "Am I late?" gauge before you sign.                                               | `lib/pretrade/`, `lib/late-gauge/`, `/swap`                        |
| Execution-quality report          | For each swap of a wallet: the fill against the market price at that minute, the cost of slippage and fees in USD, totals by token, venue and day, and swaps in thin pools.                                    | `lib/report/`, `/report/<wallet>`                                  |
| Rule lock memo                    | Writes the SHA-256 of a rule to the Solana Memo program before a live backtest builds its result, so the rule is on chain before the result.                                                                   | `lib/headline/rule-lock/`                                          |
| MCP server                        | A read-only MCP endpoint with three tools: the backtest, the wallet report and the swap cost.                                                                                                                  | `lib/mcp/`, `/mcp`                                                 |
| Source and time on every figure   | One provenance schema in the API answers and one source chip that names the provider and the read time next to each block of figures.                                                                          | `lib/shared/provenance.ts`, `components/ui/source-chip.tsx`        |

Shared with other Angler products and not new here: the Angler news API (a hosted service this app only calls), the design tokens and the chart package `@angler-network/charts`, and the spot screen and wallet code adapted from Angler Terminal. The next section lists each reused part.

## What was built from 1 December onwards

All work in this repository was done during the hackathon. The first commit is from 8 December 2026. The parts below were reused from our existing Angler apps (angler-news and Angler Terminal, both private, built before 1 December 2026). Each part is listed with what was taken.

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
- The execution-quality report: the math in `lib/report/` and `lib/shared/money.ts` (market price per swap, cost in USD with its inputs, thin liquidity, totals by token, venue and day), the ingest of a wallet's swaps (`lib/report/ingest/`), the page at `/report/[wallet]` and the news before the swaps.
- The spot screen: token search, a token's pools, and pool candles in three timeframes, each behind a server route and a hook that checks every answer with zod.
- The swap path: quote and swap through server routes (`app/api/swap/`, `lib/jupiter/`, `lib/swap/`), the check of the quote that the browser sends back, the simulation, limits, price and confirmation of the Phantom recipe, decimal base-unit math, and the fallback send for a wallet that only signs.
- Pre-trade cost on the swap card (`lib/pretrade/`) and the "Am I late?" gauge (`lib/late-gauge/`).
- Headline Orders: the backtest engine and page (`lib/headline/`, `/headline`), arming a rule with the cost guard (`lib/headline/arm/`), and the replay of a recorded headline in demo mode.
- The redesign of 11 and 12 December: the landing page with the finding of the default rule (`components/landing/`); the backtest on 180 days with a candle window per headline, the entry and exit at a candle close that traded after the news, the event study, the average path, the funnel and a chart per trade (`lib/headline/`); the cost strip with its level on the swap card, the wallet balance, Max and the sell direction; one main-pool rule for the chart, table, card and backtest (`lib/spot/pools/main-pool.ts`); the report verdict, cost by pool, example wallet cards, the loading steps, and the Partial chip with the background read of missing fees; Headline Orders on tokenized stocks through the `equity` entity of the company (experimental).
- Source and time on every figure: one `Provenance` schema in the API answers, one `Badge`, one `ModeBadge` and one `SourceChip` component, the read time of a Coingecko answer through the server cache (`lib/coingecko/read-time.ts`), and the notices for fees and news that were not read.
- Tokenized stocks (Token-2022 scaled UI amount): the multiplier read from the mint, wallet units on the swap card, pools, chart, report and backtest, and the "unit not decided" bound (`lib/solana/scaled-ui/scaled-ui.ts`, `lib/solana/scaled-ui/scaled-unit.ts`).
- Edge states and limits: the unreliable-market-price rule, the retry and notice for network fees, status codes `404` and `503` for the routes, and a rate limit per route group.
- Deployment: a `Dockerfile` (Node 24, standalone output, non-root user, `/api/health`), `docs/deployment.md`, a per-IP rate limit, and the system checks of the image.

## Screenshots

Three more screenshots, each with its caption: the Headline Orders backtest, the swap card with a high cost and the execution report. See [docs/screenshots.md](docs/screenshots.md).

## License

MIT, except the package `@angler-network/charts` (the chart engine): it is proprietary, Copyright Angler Network, all rights reserved, installed from npm, and not covered by this repository's MIT license. See [NOTICE](NOTICE).

## Part of Angler

Angler Fills is part of [Angler](https://www.angler.network). Website: [fills.angler.network](https://fills.angler.network). News by Angler: [news.angler.network](https://news.angler.network). Sister projects: [Angler Movers](https://movers.angler.network) and [Angler Pocket](https://pocket.angler.network). Data by [CoinGecko](https://www.coingecko.com/en/api).
