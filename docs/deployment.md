# Deployment

This document tells the person who hosts Angler Fills what the app needs. The app is one Next.js server. It has no database and no disk writes.

## Run the image

The workflow `.github/workflows/image.yml` builds the image on GitHub-hosted runners on every push to `main`. It pushes the image to GitHub Container Registry with two tags: `main` (the newest build) and `sha-<short commit>` (one per commit, for a rollback). Every commit on `main` gets its image: runs queue and are never cancelled. GitHub creates the package as private on the first push; it is made public once in the package settings (Change visibility), and from then on the host pulls it without a login. Do not build the image on the host.

```
docker pull ghcr.io/angler-network/angler-fills:main
docker run --rm -p 3000:3000 ghcr.io/angler-network/angler-fills:main
```

To pin a release, use `sha-<short commit>` instead of `main`.

- The image uses Node 24 and pnpm from corepack. It runs the Next.js standalone server as the non-root user `app` (uid 1001).
- The server listens on port **3000** (`PORT`) on all interfaces. The start command sets `HOSTNAME=0.0.0.0` itself, so a platform that sets `HOSTNAME` to the container name does not change the bind address. (Tested with `-e HOSTNAME=<name>`.)
- The health check calls `GET /api/health`. It calls no upstream service. It returns 200 when the environment is valid and 500 when it is not. Its body is `{ "status": "ok", "commit": "<sha>" }`: the commit tells which build is running. Compare it with the newest commit on `main` to see whether a redeploy is due.
- The image holds `.env.example` and starts Node with `--env-file=.env.example`. Every key has its default. A variable that you set on the container replaces the default.
- The image holds `fixtures/` as it was at build time. The `.dockerignore` file keeps `.env` files, key files, `fixtures.recording/` and `node_modules` out of the build, in every directory. It keeps `.env.example`.
- The server writes to one directory: `/app/.next/cache`. The Coingecko client no longer caches there: it keeps each answer in memory for `COINGECKO_CACHE_SECONDS` and never serves an expired one (`lib/coingecko/client.ts`; the Next data cache served the expired answer once and refreshed after it). Demo mode did not create the directory in the test. The directory belongs to `app` (uid 1001).
- With a read-only root filesystem, mount a writable directory on `/app/.next/cache`. For example: `docker run --read-only --tmpfs /app/.next/cache:uid=1001,gid=1001 ...`. The tmpfs must be owned by uid 1001. The image started, passed its health check and served `/` read-only with and without that tmpfs in demo mode. Live mode was not tested, because it needs a key.
- Set `COINGECKO_API_KEY` when you run the container, never at build time. A build argument stays in the image history.

## Environment

"Required" means the app does not start without the value. In the image every required key has its default from `.env.example`, so you set only what you want to change. The check is in `lib/config/config.ts`.

Three keys are for the fixture recorder (`pnpm fixtures:record`) only: `COINGECKO_PUBLIC_BASE_URL`, `COINGECKO_PUBLIC_API_BASE_URL` and `HEADLINE_RECORD_MAX_WINDOWS`. The app does not read them and starts without them. The recorder checks them when it starts, in `scripts/record/env.ts`, and takes their defaults from `.env.example`.

| Key                                     | Secret                    | Required | Default                                                                                                         |
| --------------------------------------- | ------------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| `COINGECKO_API_KEY`                     | yes                       | no       | empty (demo mode)                                                                                               |
| `COINGECKO_PRO_BASE_URL`                | no                        | yes      | `https://pro-api.coingecko.com/api/v3`                                                                          |
| `COINGECKO_NETWORK`                     | no                        | yes      | `solana`                                                                                                        |
| `DEMO_MODE`                             | no                        | no       | `false`                                                                                                         |
| `DEMO_WALLET_ADDRESS`                   | no                        | no       | empty (the wallet in `fixtures/manifest.json`)                                                                  |
| `REPORT_EXAMPLE_WALLETS`                | no                        | no       | empty (up to 3 `label:address` pairs, comma separated, shown as cards on the report page)                       |
| `UPSTREAM_TIMEOUT_MS`                   | no                        | yes      | `10000`                                                                                                         |
| `SOLANA_RPC_URL`                        | yes, if the URL has a key | yes      | `https://api.mainnet-beta.solana.com`                                                                           |
| `SOLANA_COMMITMENT`                     | no                        | yes      | `confirmed` (the level a sent swap must reach; the preflight is always `confirmed`)                             |
| `SOLANA_RPC_CONCURRENCY`                | no                        | yes      | `2` (at most 10; transactions read at the same time for the network fees)                                       |
| `SOLANA_RPC_RETRIES`                    | no                        | yes      | `3` (at most 8; tries after the first for a read the RPC limited or let time out)                               |
| `SOLANA_RPC_RETRY_BASE_DELAY_MS`        | no                        | yes      | `500` (the pause before the first retry; it doubles, with jitter)                                               |
| `SOLANA_RPC_READ_BUDGET_MS`             | no                        | yes      | `30000` (at most 120000; all the fee reads of one report together)                                              |
| `SOLANA_RPC_MIN_INTERVAL_MS`            | no                        | yes      | `400` (at most 10000; the least time between two RPC calls of the server; 0 is no pacing)                       |
| `SOLANA_RPC_TRY_TIMEOUT_MS`             | no                        | yes      | `3000` (at most 30000; how long one try of a read waits for the RPC)                                            |
| `SOLANA_FEE_CACHE_SECONDS`              | no                        | yes      | `86400` (how long a read network fee is kept; a fee never changes)                                              |
| `SOL_MINT`                              | no                        | yes      | `So11111111111111111111111111111111111111112`                                                                   |
| `JUPITER_API_BASE_URL`                  | no                        | yes      | `https://api.jup.ag/swap/v1`                                                                                    |
| `QUOTE_REFERENCE_USD`                   | no                        | yes      | `1` (USD of the reference quote a swap's cost is measured against)                                              |
| `QUOTE_REPEAT_BPS`                      | no                        | yes      | `2` (how far two quotes of the same pair a few seconds apart differ; `cost.repeatBps` of the backtest)          |
| `JUPITER_API_KEY`                       | yes                       | no       | empty (lower Jupiter rate limit)                                                                                |
| `SWAP_COMPUTE_MARGIN_PERCENT`           | no                        | yes      | `15` (compute limit = simulated units + this share + the units below)                                           |
| `SWAP_COMPUTE_MARGIN_UNITS`             | no                        | yes      | `20000`                                                                                                         |
| `SWAP_COMPUTE_MIN_UNITS`                | no                        | yes      | `200000` (Phantom's own figure, room for its guard instructions)                                                |
| `SWAP_LOADED_MARGIN_PERCENT`            | no                        | yes      | `25` (loaded account data limit = simulated bytes + this share + the bytes below)                               |
| `SWAP_LOADED_MARGIN_BYTES`              | no                        | yes      | `16384`                                                                                                         |
| `SWAP_LOADED_MIN_BYTES`                 | no                        | yes      | `1048576` (1 MiB)                                                                                               |
| `SWAP_PRIORITY_PERCENTILE`              | no                        | yes      | `75` (percentile of the recent fees on the swap's writable accounts, 1 to 100)                                  |
| `SWAP_PRIORITY_MIN_MICROLAMPORTS`       | no                        | yes      | `20000` (the lowest compute unit price)                                                                         |
| `SWAP_PRIORITY_MAX_LAMPORTS`            | no                        | yes      | `500000` (the most the priority fee may cost: 0.0005 SOL)                                                       |
| `SWAP_TRANSACTION_SIZE_MARGIN_BYTES`    | no                        | yes      | `100` (bytes left free of the 1232 of a packet, for the wallet's guard instructions)                            |
| `ANGLER_API_BASE_URL`                   | no                        | yes      | `https://api.angler.network`                                                                                    |
| `ANGLER_API_KEY`                        | yes                       | no       | empty (news is read from fixtures)                                                                              |
| `PUBLIC_APP_URL`                        | no                        | yes      | `https://fills.angler.network` (the public address: canonical links, link previews)                             |
| `APP_COMMIT`                            | no                        | no       | set by the image build to the git commit; `/api/health` reports it                                              |
| `DEMO_VIDEO_URL`                        | no                        | yes      | blank (the footer's "Watch the demo" link appears when it is set)                                               |
| `GITHUB_STARS_CACHE_SECONDS`            | no                        | yes      | `3600` (the header's star count is read from GitHub at most once per period)                                    |
| `SWAP_QUOTE_MAX_AGE_SECONDS`            | no                        | yes      | `30`                                                                                                            |
| `SWAP_COST_MEDIUM_BPS`                  | no                        | yes      | `50`                                                                                                            |
| `SWAP_COST_HIGH_BPS`                    | no                        | yes      | `150`                                                                                                           |
| `SWAP_SOL_RESERVE_LAMPORTS`             | no                        | yes      | `10000000` (0.01 SOL)                                                                                           |
| `SWAP_CONFIRM_TIMEOUT_SECONDS`          | no                        | yes      | `60` (at most 90)                                                                                               |
| `SWAP_CONFIRM_POLL_MS`                  | no                        | yes      | `1000`                                                                                                          |
| `SWAP_CONFIRM_MAX_BLOCKS_AHEAD`         | no                        | yes      | `300` (how far past the block height a swap to confirm may claim to be valid)                                   |
| `SWAP_ALLOWED_PROGRAMS`                 | no                        | yes      | Jupiter v6, Compute Budget, Token, Token-2022, ATA, System, Lighthouse                                          |
| `DEFAULT_TOKEN_MINT`                    | no                        | yes      | `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`                                                                   |
| `THIN_LIQUIDITY_TRADE_SHARE`            | no                        | yes      | `0.01`                                                                                                          |
| `MARKET_PRICE_MAX_GAP_MINUTES`          | no                        | yes      | `15` (at most 499)                                                                                              |
| `COINGECKO_CACHE_SECONDS`               | no                        | yes      | `60`                                                                                                            |
| `COINGECKO_CACHE_MAX_ENTRIES`           | no                        | yes      | `500` (optional: answers kept in memory, the oldest goes first)                                                 |
| `COINGECKO_MAX_CALLS_PER_MINUTE`        | no                        | yes      | `400` (at most 500; live calls with the key, all routes together)                                               |
| `COINGECKO_TIMEOUT_MS`                  | no                        | yes      | `10000`                                                                                                         |
| `QUOTE_ASSET_ADDRESSES`                 | no                        | yes      | USDC, USDT and wrapped SOL addresses, comma separated                                                           |
| `REPORT_MAX_TRADES`                     | no                        | yes      | `200` (at most 2000)                                                                                            |
| `REPORT_MAX_COINGECKO_CALLS`            | no                        | yes      | `120` (at most 1000)                                                                                            |
| `REPORT_CONCURRENCY`                    | no                        | yes      | `5` (at most 20)                                                                                                |
| `REPORT_CACHE_MAX_WALLETS`              | no                        | yes      | `50` (at most 500)                                                                                              |
| `REPORT_MIN_POOL_LIQUIDITY_USD`         | no                        | yes      | `1000` (a decimal above 0)                                                                                      |
| `REPORT_MAX_PRICE_DEVIATION_BPS`        | no                        | yes      | `1000` (at most 100000)                                                                                         |
| `REPORT_LIMITED_CACHE_SECONDS`          | no                        | yes      | `15` (at most 3600; how long a report that lacks limited fees stays cached)                                     |
| `REPORT_FEE_FILL_ROUNDS`                | no                        | yes      | `8` (at most 20; background reads of the fees the RPC limited; 0 is off)                                        |
| `SOL_FEE_POOL_FALLBACKS`                | no                        | yes      | `2` (at most 5)                                                                                                 |
| `HEADLINE_NEWS_DAYS`                    | no                        | yes      | `180` (at most 365; days of news a backtest reads)                                                              |
| `HEADLINE_NEWS_MAX_PAGES`               | no                        | yes      | `10` (at most 30; pages of 200 news items)                                                                      |
| `HEADLINE_MAX_COINGECKO_CALLS`          | no                        | yes      | `100` (at most 300; candle windows one backtest reads)                                                          |
| `HEADLINE_CANDLE_CONCURRENCY`           | no                        | yes      | `5` (at most 20; windows read at the same time)                                                                 |
| `HEADLINE_CHART_MARGIN_MINUTES`         | no                        | yes      | `30` (at most 120; candles read around a trade)                                                                 |
| `HEADLINE_RECORD_MAX_WINDOWS`           | no                        | no       | `60` (at most 300; candle windows the recorder reads for one token; recorder only)                              |
| `HEADLINE_MIN_TRADES`                   | no                        | yes      | `10` (under this many taken trades the page shows no PnL or hit rate)                                           |
| `HEADLINE_STUDY_HORIZONS_MINUTES`       | no                        | yes      | `5,15,60` (minutes after the entry at which the event study reads the move)                                     |
| `HEADLINE_STUDY_IMPORTANCE_BUCKETS`     | no                        | yes      | `45,60` (importance at which a new bucket of the event study starts)                                            |
| `HEADLINE_STUDY_PATH_STEP_MINUTES`      | no                        | yes      | `5` (minutes between the points of the average path)                                                            |
| `HEADLINE_LATE_ENTRY_MINUTES`           | no                        | yes      | `5` (at most 240; minutes the entry-later check moves each priced trade's entry, same exit)                     |
| `HEADLINE_RECEIVED_WITHIN_SECONDS`      | no                        | yes      | `60,300,3600` (at most 86400; lags the "Received within" card keeps headlines by)                               |
| `HEADLINE_MAX_TRADE_CHARTS`             | no                        | yes      | `60` (at most 200; trades whose candles and timeline the page gets)                                             |
| `HEADLINE_TABLE_MAX_ROWS`               | no                        | yes      | `100` (at most 1000; trade rows the page renders before "Show all")                                             |
| `HEADLINE_MAX_TRADE_CHARTS`             | no                        | yes      | `60` (at most 200; trades whose candles the page gets, newest first)                                            |
| `LANDING_FEATURE_MIN_IMPORTANCE`        | no                        | yes      | `20,40` (minimum importances the landing chooses its featured rule among)                                       |
| `LANDING_FEATURE_HOLDING_MINUTES`       | no                        | yes      | `15,60,240` (holding times the landing chooses among, at most 240)                                              |
| `LANDING_FEATURE_MAX_BACKTESTS`         | no                        | yes      | `12` (at most 30; backtests one refresh of the featured rule runs, live only)                                   |
| `HEADLINE_DEFAULT_MIN_IMPORTANCE`       | no                        | yes      | `20` (0 to 100)                                                                                                 |
| `HEADLINE_DEFAULT_SIZE_USD`             | no                        | yes      | `1000`                                                                                                          |
| `HEADLINE_DEFAULT_HOLDING_MINUTES`      | no                        | yes      | `60`                                                                                                            |
| `HEADLINE_DEFAULT_MAX_COST_BPS`         | no                        | yes      | `100`                                                                                                           |
| `HEADLINE_POLL_SECONDS`                 | no                        | yes      | `30` (10 to 3600)                                                                                               |
| `HEADLINE_POLL_LOOKBACK_MINUTES`        | no                        | yes      | `30` (at most 1440)                                                                                             |
| `HEADLINE_CACHE_MAX_TOKENS`             | no                        | yes      | `200` (at most 2000)                                                                                            |
| `HEADLINE_MIN_COIN_CONFIDENCE`          | no                        | yes      | `0.91` (above 0, at most 1; Angler's score of the coin an article needs to count)                               |
| `HEADLINE_MIN_EQUITY_CONFIDENCE`        | no                        | yes      | `0.8` (above 0, at most 1; the same, for a tokenized stock's company)                                           |
| `TOKENIZED_STOCKS`                      | no                        | yes      | `mint:TICKER:Company`, comma separated (at most 20; empty for none)                                             |
| `HEADLINE_SUGGESTED_TOKENS`             | no                        | yes      | crypto mints offered as chips in live mode, next to the tokenized stocks (at most 20)                           |
| `HEADLINE_SUGGESTED_CACHE_SECONDS`      | no                        | yes      | `3600` (seconds the headline counts of the chips are kept)                                                      |
| `HEADLINE_BACKTEST_CACHE_SECONDS`       | no                        | yes      | `1800` (seconds a backtest result is served again for the same rule)                                            |
| `HEADLINE_BACKTEST_CACHE_ENTRIES`       | no                        | yes      | `50` (backtest results kept in memory at most)                                                                  |
| `HEADLINE_WARM_AT_START`                | no                        | yes      | `true` (live mode: build the default backtest of every chip at start)                                           |
| `HEADLINE_WARM_CONCURRENCY`             | no                        | yes      | `2` (warm-up reads at the same time over the whole server; at most 4)                                           |
| `HEADLINE_WARM_DELAY_SECONDS`           | no                        | yes      | `20` (seconds after the start before the warm-up begins; at most 600)                                           |
| `HEADLINE_KEEP_WARM_RULES`              | no                        | yes      | rule query strings of the page's link, comma separated (blank for none): kept warm within the hours below       |
| `HEADLINE_KEEP_WARM_UTC_HOURS`          | no                        | yes      | `5-10` (whole UTC hours, from-to, the second not included, in which those rules are kept warm)                  |
| `HEADLINE_SUGGESTED_RETRY_SECONDS`      | no                        | yes      | `300` (a chip whose count failed waits this long before it is read again)                                       |
| `HEADLINE_STOCK_PROFILE_MIN_IMPORTANCE` | no                        | yes      | `20` (live: a tokenized stock's headline counts start here; the page says so)                                   |
| `HEADLINE_CHIP_CONCURRENCY`             | no                        | yes      | `2` (chip counts read at the same time; Angler limits bursts)                                                   |
| `HEADLINE_CHIP_WAIT_MS`                 | no                        | yes      | `500` (ms a page load waits for chip counts not read yet; the reads go on for the next load)                    |
| `RULE_LOCK_SIGNER_KEY`                  | no (blank: no lock)       | yes      | secret key of the memo wallet, the JSON array of 64 bytes `solana-keygen` writes. Secret.                       |
| `RULE_LOCK_MEMO_PROGRAM`                | no                        | yes      | `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`                                                                   |
| `RULE_LOCK_MAX_PER_DAY`                 | no                        | yes      | `200` (new memos a day; a rule locked before is reused)                                                         |
| `RULE_LOCK_CONFIRM_SECONDS`             | no                        | yes      | `20` (at most 90; past it the result shows as not locked)                                                       |
| `COINGECKO_PUBLIC_BASE_URL`             | no                        | no       | `https://api.geckoterminal.com/api/v2` (recorder only)                                                          |
| `COINGECKO_PUBLIC_API_BASE_URL`         | no                        | no       | `https://api.coingecko.com/api/v3` (recorder only)                                                              |
| `LATENCY_NEWS_CONCURRENCY`              | no                        | yes      | `2` (at most 10; coins whose news is read from Angler at the same time)                                         |
| `LATENCY_NEWS_MAX_CALLS`                | no                        | yes      | `120` (3 to 1000; Angler calls one report may spend on the news of its coins)                                   |
| `GAUGE_HORIZON_MINUTES`                 | no                        | yes      | `60` (at most 499)                                                                                              |
| `GAUGE_MIN_MOVE_BPS`                    | no                        | yes      | `100`                                                                                                           |
| `GAUGE_IMPORTANCE_BAND`                 | no                        | yes      | `10` (0 to 100)                                                                                                 |
| `GAUGE_LIQUIDITY_BAND`                  | no                        | yes      | `5` (a ratio above 1)                                                                                           |
| `GAUGE_MAX_TOKENS`                      | no                        | yes      | `8` (at most 20)                                                                                                |
| `GAUGE_MAX_ITEMS_PER_TOKEN`             | no                        | yes      | `30` (at most 200)                                                                                              |
| `GAUGE_MIN_SAMPLE`                      | no                        | yes      | `10`                                                                                                            |
| `GAUGE_CACHE_MINUTES`                   | no                        | yes      | `10`                                                                                                            |
| `GAUGE_MAX_CANDLE_CALLS`                | no                        | yes      | `60` (at most 200)                                                                                              |
| `GAUGE_LOOKBACK_DAYS`                   | no                        | yes      | `29` (at most 60)                                                                                               |
| `GAUGE_CANDLE_REACH_DAYS`               | no                        | yes      | `60` (at most 365)                                                                                              |
| `GAUGE_DEMO_AGE_MINUTES`                | no                        | yes      | `15` (recorder only)                                                                                            |
| `GAUGE_FAILURE_CACHE_SECONDS`           | no                        | yes      | `30`                                                                                                            |
| `GAUGE_MAX_UNCACHED_PER_HOUR`           | no                        | yes      | `60` (at most 10000; uncached gauge reads, all clients together)                                                |
| `SCALED_UI_ANCHOR_USDC`                 | no                        | yes      | `10` (USDC size of the Jupiter quote that anchors the unit of a scaled token price)                             |
| `SCALED_UI_UNIT_TOLERANCE_PERCENT`      | no                        | yes      | `20` (at most 99; a price is in a unit when within this share of the anchor)                                    |
| `SCALED_UI_CACHE_SECONDS`               | no                        | yes      | `60` (how long the multiplier and the anchor of a mint are kept)                                                |
| `SCALED_UI_FAILURE_CACHE_SECONDS`       | no                        | yes      | `30` (how long a failed mint or quote read is kept)                                                             |
| `CANDLE_STALE_MINUTES_1M`               | no                        | yes      | `15` (the chart is badged "Stale" past this age of the newest 1m candle at the read)                            |
| `CANDLE_STALE_MINUTES_1H`               | no                        | yes      | `180` (the same for 1h candles)                                                                                 |
| `CANDLE_STALE_MINUTES_1D`               | no                        | yes      | `2880` (the same for 1D candles)                                                                                |
| `POOL_MAX_LIQUIDITY_TO_VOLUME`          | no                        | yes      | `100` (a pool with more liquidity than this times its 24h volume is not credible)                               |
| `POOL_ACTIVE_TRADE_SHARE`               | no                        | yes      | `0.25` (a pool with this share of the busiest pool's trades is active; the main pool is the deepest active one) |
| `GAUGE_CACHE_MAX_ENTRIES`               | no                        | yes      | `200` (at most 2000)                                                                                            |

Notes:

- Most paid Solana RPC providers put the API key in the URL. If yours does, treat `SOLANA_RPC_URL` as a secret.
- Set a dedicated `SOLANA_RPC_URL` for the live report. The free endpoint `https://api.mainnet-beta.solana.com` is shared and rate limits by IP (it answers `429` past about 40 `getTransaction` calls per 10 seconds from one address). A report of an active wallet reads one transaction per swap, so on the free endpoint the report cannot read every fee in one load. Measured on 8 December from a home connection (60 calls in a row, 6 s limit per call): at 300 ms between calls 8 calls got `429` and 4 got no answer; at 1 s between calls none got `429` and 4 of 40 still got no answer. The free endpoint is for development only (https://solana.com/docs/references/clusters). The app starts the calls of all reports of one server at least `SOLANA_RPC_MIN_INTERVAL_MS` apart, with at most `SOLANA_RPC_CONCURRENCY` in flight. A `429`, a `5xx`, a timeout or a dropped connection makes every call wait (a pause that starts at `SOLANA_RPC_RETRY_BASE_DELAY_MS`, doubles with each such call in a row, has jitter and stops at the pause before the last retry, `SOLANA_RPC_RETRY_BASE_DELAY_MS` times 2 to the power of `SOLANA_RPC_RETRIES`), and the read is tried again up to `SOLANA_RPC_RETRIES` times. One try waits `SOLANA_RPC_TRY_TIMEOUT_MS` for the RPC. No call starts after `SOLANA_RPC_READ_BUDGET_MS` for the whole report. A read the RPC still does not serve after its tries does not stop the others. A read the RPC refuses (a `403` or an error body) ends the fee reads of that report: the rest make no call. A fee that was read is kept for `SOLANA_FEE_CACHE_SECONDS`, so loading the report again reads only the missing ones. The swaps without a fee show "Unavailable: the Solana RPC did not serve the read", and the summary says "The network fee of 1 swap is not in the total cost" or "The network fees of N swaps are not in the total cost", and how many transactions the RPC refused. Only a transaction the RPC answers as missing counts as "could not be read". Such a report stays in the report cache for `REPORT_LIMITED_CACHE_SECONDS` only (reloads in a row do not rebuild it), then a reload reads the missing fees. With a dedicated endpoint set `SOLANA_RPC_MIN_INTERVAL_MS` to 0 (or to the plan's limit) and raise `SOLANA_RPC_CONCURRENCY` to the plan's limit: one load then reads every fee.
- `DEMO_MODE` accepts `true`, `false` or empty.
- The app does not read the environment at build time, so one image works for every deployment.
- Keep `REPORT_CONCURRENCY` under the requests per minute of the Coingecko plan.

## Demo mode

Demo mode needs no key. It is on when `COINGECKO_API_KEY` is empty or `DEMO_MODE=true`. The server then reads `fixtures/` and calls no Coingecko endpoint. The swap button is disabled.

Demo mode reads the recorded data in `fixtures/` (`fixtures/manifest.json` names the demo wallet, tokens and pools). It is committed, so every image holds it. To refresh it, record again (next section) and commit `fixtures/`; the next push to `main` builds an image that holds the new recording. Without `fixtures/manifest.json` the report in demo mode answers with `no_demo_data`.

## Record the fixtures

You need a Coingecko key on the Analyst plan or above, because the recorder reads wallet trades.

```
cp .env.example .env.local
# put the key in .env.local as COINGECKO_API_KEY=...
pnpm install
pnpm fixtures:record
```

- `pnpm fixtures:record --headline-only` (needs both keys) adds the Headline Orders backtest of the default token to the recording already in `fixtures/` and sets `headline` in the manifest: its news of `HEADLINE_DEFAULT_MIN_IMPORTANCE` and above over `HEADLINE_NEWS_DAYS`, one candle window around each headline and the SOL price. 35 Coingecko requests for JUP on 11 December 2026. The full run records the same.
- The recorder picks the demo wallet, the pools and the tokens from live Coingecko data. It writes to `fixtures.recording/` first. It replaces `fixtures/coingecko`, `fixtures/solana` and `fixtures/manifest.json` only when the whole run succeeds.
- It also calls `SOLANA_RPC_URL` to record the swap transactions.
- Commit `fixtures/`. Do not commit `fixtures.recording/` (Git and Docker both ignore it).
- The image holds the fixtures as they were at build time. Merge the recorded fixtures to `main` to get an image that holds them.

## Memory and CPU

Measured on 8 December 2026 with the image in demo mode, no limit on the container, Node 24, Docker 29.7.2:

| Moment                                                                                               | Resident memory (RSS)  |
| ---------------------------------------------------------------------------------------------------- | ---------------------- |
| Started and healthy, no request                                                                      | 92 MB                  |
| After one request to `/`, `/?token=<mint>`, `/report`, `/report/<wallet>` and `/api/report/<wallet>` | 120 MB                 |
| After 200 more requests, up to 40 at the same time                                                   | 178 MB (peak, `VmHWM`) |

- 195 requests to `/`, `/report` and `/api/report/<wallet>`, sent at the same time, used 2.0 s of CPU in 1.9 s of wall time. One vCPU is enough for a demo. The server was idle (0.02% CPU) between requests.
- Recommended limit: **512 MB** of memory and **1 vCPU**. The measured peak is a third of that.

Not measured: the memory of a report for the recorded demo wallet (this test ran before the fixtures were committed). A live report keeps its result in memory for `COINGECKO_CACHE_SECONDS`, for at most `REPORT_CACHE_MAX_WALLETS` wallets. Measure the memory again after the fixtures are in the image, or after the first live report.

## What the public instance must add

The app limits requests per IP itself (see below) and has no TLS. Add TLS in front of it, and a per-IP limit there too if your proxy has one.

### Rate limit per IP

The app counts requests per client IP in a Next.js proxy (`proxy.ts`) and answers `429` with a `Retry-After` header and the JSON error envelope the routes already use (`{"error": "rate_limited", "message": "..."}`). The window is fixed: the first request of a client starts it, and the count starts again when `RATE_LIMIT_WINDOW_SECONDS` have passed. The counters are in memory, one set per instance, capped at `RATE_LIMIT_MAX_CLIENTS` keys. A key is one route group plus one client, so one client that uses four groups takes four keys. When the cap is full, the expired windows are dropped first, then the oldest live one (that key starts a fresh window). Run one instance: a second instance counts on its own and would need a shared store. `/api/health` and `/api/report-progress/*` (it reads memory only) are not limited.

Each route group has its own budget, in requests per client per window:

| Env key                           | Default | Paths                                                                                     |
| --------------------------------- | ------- | ----------------------------------------------------------------------------------------- |
| `RATE_LIMIT_REPORT`               | 6       | `/api/report/*`, reports that are built                                                   |
| `RATE_LIMIT_REPORT_CACHED`        | 60      | `/api/report/*`, reports served from the cache                                            |
| `RATE_LIMIT_REPORT_BUILDS_GLOBAL` | 3       | reports that are built, all clients together                                              |
| `RATE_LIMIT_SWAP`                 | 30      | `/api/swap/*`                                                                             |
| `RATE_LIMIT_BACKTEST`             | 20      | `/api/headline/backtest` (most answers come from the cache), `/api/headline/news-profile` |
| `RATE_LIMIT_GAUGE`                | 10      | `/api/gauge`                                                                              |
| `RATE_LIMIT_ARM`                  | 12      | `/api/headline/arm`, `/api/headline/replay`                                               |
| `RATE_LIMIT_GUARD`                | 6       | `/api/headline/guard`, `/api/headline/timeline`                                           |
| `RATE_LIMIT_SPOT`                 | 60      | `/api/spot/*` (search is typed, so it bursts)                                             |
| `RATE_LIMIT_PRETRADE`             | 30      | `/api/pretrade/*`                                                                         |

The first six defaults are the start values below. The spot and pretrade defaults are not from this document: each of their calls reads one pool list, one candle series or one price from Coingecko, kept in the server cache. Change all of them after you see real traffic.

**Error pages.** Behind a Cloudflare tunnel the API answers a failed upstream with 503 and a JSON body. Cloudflare replaces an origin 502 or 504 with its own page, but not 500, 501, 503 or 505 (https://developers.cloudflare.com/rules/custom-errors/). Do not add a Custom Error Rule that matches 503 for `/api/`: it would replace the JSON text that tells the page the cause. See "Status codes of the API routes" in `docs/architecture.md`.

**Client IP.** Set `RATE_LIMIT_CLIENT_IP_HEADER` to the header your proxy sets to the real client IP (`cf-connecting-ip` behind a Cloudflare tunnel). Trust it only when the proxy always sets it and the app port is reachable only through the proxy: a caller who can reach the app directly can send any value. When the header is configured but a request has none, the request counts in one shared `unknown` client (never in the caller's own `x-forwarded-for`). Only when the variable is empty does the app read the last entry of `x-forwarded-for`. Next.js fills that header with the socket address when the request has none, and a proxy appends the address it saw, so the last entry is the nearest hop. The cost of that mode: with two proxies in a chain, every client shares the nearest proxy's budget (the limit then blocks sooner, not later), and a caller who reaches the app directly can forge the header. Do not expose the app port. An IPv6 client is counted by its /64 prefix, and an IPv4-mapped IPv6 address as its IPv4. The path is decoded and its repeated slashes are collapsed before the group is chosen, so `/api/%67auge` and `/api//gauge` count as `/api/gauge`.

The paths below spend upstream calls, so they are limited. This is what one call can cost:

- `/api/report/*`. The latency section of one report spends at most `LATENCY_NEWS_MAX_CALLS` Angler calls. One report that is not in the cache reads up to `REPORT_MAX_TRADES` swaps. It sends at most `REPORT_MAX_COINGECKO_CALLS` calls to Coingecko (the wallet's pages, one pool read per pool, the candles of a pool in windows of up to 1000 minutes, the SOL pool and the candles at publication; the rest of the swaps are listed as not read) and one `getTransaction` call per transaction to the Solana RPC. The limit of `RATE_LIMIT_REPORT` is 6 reports a minute for one client, so one client can spend at most 720 Coingecko calls a minute through reports, and only with wallets that reach the budget; a wallet already in the report cache (or being built for another request) is answered before the limit counts it and costs none. The report route counts its own requests (`lib/rate-limit/report-limit.ts`); the proxy counts the other groups. The cache is per wallet, so a caller who sends a new wallet each time skips it.
- `/api/swap/*`. Each call goes to Jupiter and the Solana RPC on the server.
- **Start-up warm-up (live mode).** When a server starts (`instrumentation.ts`), it reads the headline counts of the chips and runs the default rule's backtest for each chip, one token at a time, so the first click on a chip answers from memory. At the defaults that is 8 backtests: up to 8 x 105 Coingecko calls and 8 x `HEADLINE_NEWS_MAX_PAGES` Angler calls per start, under the site-wide limit below. A backtest is then kept for `HEADLINE_BACKTEST_CACHE_SECONDS` with the read times of when it was built, and the page shows them.
- **Rules kept warm (live mode).** Within `HEADLINE_KEEP_WARM_UTC_HOURS`, each rule of `HEADLINE_KEEP_WARM_RULES` has its backtest built again every half `HEADLINE_BACKTEST_CACHE_SECONDS`, the guard inputs of its token read again every half `COINGECKO_CACHE_SECONDS`, and the headline counts of the chips and of its token every half `HEADLINE_SUGGESTED_CACHE_SECONDS` (`lib/headline/ingest/warm/keep-rules-warm.ts`). Each read runs in the background queue of the warm-up, at most `HEADLINE_WARM_CONCURRENCY` at a time, and replaces the kept answer only once it is read, so a request answers from memory and never waits on it. Each refresh logs one line with its duration. Rules that share a token and an importance share their candle reads; at the defaults that is about 32 Coingecko calls a quarter hour for the backtests and up to 2 a minute for the guard inputs, so about 1,300 calls over the five default hours. Outside the hours nothing is read for them. The Jupiter quotes of a replay are read live.
- `/api/headline/backtest`. One backtest that is not in the server cache makes up to `HEADLINE_MAX_COINGECKO_CALLS` candle-window reads (one per headline, headlines that are close share one), a token pools read, a coin read, a SOL pools read, up to `SOL_FEE_POOL_FALLBACKS` SOL candle reads and a USDC pools read (the price the quote check holds the Jupiter quote against) on the Pro key (at most about 106 calls; 32 for the default JUP rule), up to `HEADLINE_NEWS_MAX_PAGES` Angler calls (2 for JUP), and one Jupiter quote. The end of the window is cut to the minute, so repeated reads of one token within a minute hit the cache, and a caller who changes the token or the minute skips it.
- **Site-wide limit.** The per-IP limits above do not add up to a bound: one client can start `RATE_LIMIT_BACKTEST` backtests a minute, each of up to `HEADLINE_MAX_COINGECKO_CALLS` + 5 live calls (2,100 a minute at the defaults, when none is cached), more than the 500 a minute the Pro plan gives the whole key. `COINGECKO_MAX_CALLS_PER_MINUTE` (default 400) counts every live call with the key, all routes together, over the last minute. An answer the server's own cache gives is not a call and is not counted. When it is used up the next call is refused before it is made, the route answers `429` with `retry-after` and a plain text, and no result is built from part of its reads. The worst case of one request, cold: a backtest `HEADLINE_MAX_COINGECKO_CALLS` + 5 (105), a report its call budget (120, with `REPORT_MAX_COINGECKO_CALLS`), the arm and guard routes 2 per token, a spot search or chart 1 to 3.
- `/api/gauge`. One computation that is not in the server cache makes 1 token pools read and 1 Angler news read, and, when the newest news is under `GAUGE_HORIZON_MINUTES` old, 2 pool list reads, up to `GAUGE_MAX_TOKENS - 1` Angler reads and up to `GAUGE_MAX_CANDLE_CALLS` minute-candle reads on the Pro key (at most about 63 Coingecko calls). The cache holds both for `GAUGE_CACHE_MINUTES`, and a caller who changes the token skips it.
- `/api/headline/arm`. An armed tab calls it every `HEADLINE_POLL_SECONDS` (2 calls a minute at the default). One call reads the news of the token from Angler: up to `NEWS_MAX_PAGES` (3) calls, and one in the usual case. It also reads the token's pools and its coin on the Pro key (2 calls), kept per token for `COINGECKO_CACHE_SECONDS`, so about 2 Coingecko calls per token per minute however many tabs poll. `since` and `after` are held to the last `HEADLINE_POLL_LOOKBACK_MINUTES` on the server, so a caller cannot widen the read.
- `/api/headline/guard`. One trigger makes 1 token pools read and 1 token price read on the Pro key (2 calls), kept per token for `COINGECKO_CACHE_SECONDS`; a caller who changes the token skips the cache.
- `/` with `?token=<mint>`. A mint that is not a known sell token makes the server read the mint from the Solana RPC. The app does not limit this path (the limiter covers `/api/*` only), so a limit in front of the app should cover it.

Start values (change them after you see real traffic): 6 builds and 60 cached answers per minute per IP for `/api/report/*` (and 3 builds a minute for all clients together), 20 requests per minute per IP for `/api/headline/backtest` (most answers come from the cache), 10 requests per minute per IP for `/api/gauge` (the swap card asks once per token it shows; a cached token costs no upstream call, and `GAUGE_MAX_UNCACHED_PER_HOUR` bounds the uncached ones for all clients together), 12 requests per minute per IP for `/api/headline/arm` (one armed tab needs 2), 6 requests per minute per IP for `/api/headline/guard`, 30 requests per minute per IP for `/api/swap/*`. The app answers with `429`.

Also:

- Watch the Coingecko monthly credits and the RPC quota. A limit per IP does not stop many IPs.
- Run one instance, or accept that each instance has its own report cache.

### HTTPS

Terminate TLS at the proxy or the platform. Wallet extensions need a secure page (HTTPS) to connect and sign. The app itself serves plain HTTP on port 3000.

## Live smoke

The workflow `.github/workflows/live-smoke.yml` checks the public site with plain HTTP requests. It runs every 30 minutes, by hand (`workflow_dispatch`), and after each successful `Image` build on `main`. It reads the site address from the repository variable `PUBLIC_URL`. While the variable is empty, the run is skipped with a notice.

- Checks: `GET /api/health` (status `ok` and a commit), `GET /`, `GET /headline`, `GET /api/spot/search?q=JUP` (at least one pool) and `GET /api/spot/pools` for an address that is no token (404 with the app's JSON error, so a Cloudflare rule that replaces our 404 body is caught). These two are the only calls that reach Coingecko, one each per run.
- After an `Image` build, the redeploy can be late. A failed check is then tried again once, 10 minutes later. Only the checks that failed are repeated.
- A failed run opens the issue `Live smoke failed` (label `live-smoke`, opened by `github-actions[bot]`). While that issue is open, the next failed runs comment on it. The first run that passes closes every issue that matches. A cancelled run writes nothing.
- The job summary shows the commit that `/api/health` reports, the head of `main`, and whether they are the same. When they differ, a redeploy is due.

## Deployment checklist

1. Record the fixtures with a key and commit `fixtures/`.
2. Build the image: `docker build -t angler-fills .`.
3. Run it with 512 MB and 1 vCPU, port 3000, health check `GET /api/health`.
4. For the live report: set `COINGECKO_API_KEY` (and `JUPITER_API_KEY`, and a paid `SOLANA_RPC_URL` if you have one) as runtime secrets.
5. Put HTTPS in front, and set `RATE_LIMIT_CLIENT_IP_HEADER` to the header your proxy sets (`cf-connecting-ip` behind a Cloudflare tunnel).
