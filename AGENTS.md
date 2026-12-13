# Angler Fills: Agent Instructions

These instructions apply to every coding agent and contributor. Read them before you change anything.

## Product

Angler Fills is a Solana trading screen whose headline feature is **Headline Orders**: an order whose trigger is a news event, not a price. Under it are the spot screen, the pre-trade cost check and the execution-quality report. Each part keeps working on its own.

- Headline Orders. The user writes a rule: token, news importance at or above N, optional direction (news sentiment), size in USD, holding time, and the maximum cost in bps.
  - Backtest: the rule runs over the Angler news history of the token against Coingecko pool minute OHLCV. A trade enters at the close of the first candle that opens after the app could have known the news (`ingested_at`, not `published_at`) and exits at the close of the first candle after the holding time. The cost of each trade is an estimate, not a fill: the price impact of the size on the pool's liquidity, plus the network fee. Coingecko gives only today's `reserve_in_usd`, so the page labels the liquidity as today's value and shows every cost input. The page shows every trade with its article and its candles, and the totals. Inactive pools are included where Coingecko has them, and the backtest covers only the span of candles this run reads; the page states that span and what ended it.
  - Arm: while the page is open, an armed rule polls new news through a server route. When a matching news item arrives, the app prepares the Jupiter swap and asks the connected wallet to sign. Nothing runs when the tab is closed. The app never holds funds and never signs by itself.
  - Guard: the pre-trade cost and the thin-liquidity check block the trigger when the expected cost is above the rule's limit, and the app says why.
- Spot screen: find a Solana token, see its price chart on pool candles, its pools and liquidity, and swap it from a connected wallet.
- Pre-trade cost: before signing, the swap card shows the expected cost of the trade, its share of the pool, and the user's own past cost on the token.
- Execution-quality report ("how your fills went"): for each swap of a wallet, the fill price against the market price at that minute, the cost of slippage and fees in dollars, totals by token, venue and day, and the swaps made in thin liquidity.

Data:

- Coingecko API: token prices, onchain pools, pool OHLCV, pool trades, wallet trades. Coingecko data is the core of the product.
- Angler API (our hosted news API, built before the hackathon; this repo only calls it): news items with importance, coins, sentiment and ingest time, read through server routes with `ANGLER_API_KEY`. Without the key (demo mode), the backtest and the armed rule read Angler news fixtures recorded by the same script and run as the Coingecko data.
- Solana: wallet connect (Wallet Standard), onchain swap transactions, swaps through an aggregator.

Built for the Long Tail hackathon (Coingecko API x Superteam), Trading & Financial Markets track, 1 to 15 December 2026. The spot screen is adapted from our existing Angler Terminal. Headline Orders, the pre-trade cost and the execution-quality report are new.

## Hard requirements (from the track rules)

- The track's lens: are the numbers right, and is the risk handled. Every figure in the report must be reproducible from the data shown next to it: the swap transaction, the market price source and its timestamp.
- Coingecko data is attributed wherever it is shown (https://brand.coingecko.com/resources/attribution-guide).
- The README has: setup steps, `.env.example`, "How Coingecko API is used", "How Solana is used", 2 to 4 screenshots or GIFs, and what was built from 1 December onwards.
- A reader must be able to run it from the README. A demo wallet with recorded fixtures works without keys.
- No API key reaches the browser. Coingecko and Angler calls go through server routes.
- Every backtest trade is reproducible from what is shown next to it: the article and its ingest time, the entry and exit candles, and the cost inputs.

## Principles

- KISS, YAGNI, DRY. Build what the demo and the user need, nothing more. No speculative options, no abstractions with one caller.
- No god class, no god function, no god component. One module does one thing. A file over about 250 lines is a sign to split it.
- UI: small components with typed props. Pages compose components; components do not fetch data. Data access lives in hooks and server modules.
- Use the latest stable, secure versions of every tool and library. Check the current version before you add a dependency; do not trust memory.
- No hardcoded data lists, magic numbers or URLs in code. Configuration comes from env through one typed config module.
- Strict TypeScript. No `any`. Validate every external response at the boundary with a schema.
- Money math uses exact decimal or integer base units, never floating-point sums of prices.
- Comments only for a reason that the code cannot show. Never narrate code.

## Git and pull requests

- `main` is protected. Work on a branch `<type>/<short-kebab>` and open a pull request.
- Commits and PR titles: Conventional Commits, one line, 72 characters or fewer, describe the effect.
- No `Co-Authored-By`, no "Generated with", no AI footer, no emoji in commits or pull requests.
- One pull request solves one problem, with its code, tests and docs.

## Secrets

- Never commit a secret. `.env` files are ignored; `.env.example` holds fake values only.
- Run `gitleaks git --staged` (or the pre-commit hook) before every commit. A leaked key removes the entry from the hackathon.
- Never print a secret in logs, in the UI, or in a PR.

## Tests

Few tests, each able to catch a regression that matters: the slippage and cost math, the matching of a swap to its market price, the schemas of external responses. Run lint, typecheck and tests before you push.
