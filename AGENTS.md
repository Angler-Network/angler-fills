# Angler Fills: Agent Instructions

These instructions apply to every coding agent and contributor. Read them before you change anything.

## Product

Angler Fills is a Solana spot trading screen with an execution-quality report.

- Spot screen: find a Solana token, see its price chart on pool candles, its pools and liquidity, and swap it from a connected wallet.
- Execution-quality report: connect a wallet and see, for each of its swaps, the fill price against the market price at that minute, the hidden cost of slippage and fees in dollars, and the totals by token, by venue and over time. The report flags swaps that were made in thin liquidity.

Data:

- Coingecko API: token prices, onchain pools, pool OHLCV, pool trades, wallet trades. Coingecko data is the core of the product.
- Solana: wallet connect (Wallet Standard), onchain swap transactions, swaps through an aggregator.

Built for the Long Tail hackathon (Coingecko API x Superteam), Trading & Financial Markets track, 1 to 15 December 2026. The spot screen is adapted from our existing Angler Terminal. The execution-quality report is new.

## Hard requirements (from the track rules)

- The track's lens: are the numbers right, and is the risk handled. Every figure in the report must be reproducible from the data shown next to it: the swap transaction, the market price source and its timestamp.
- Coingecko data is attributed wherever it is shown (https://brand.coingecko.com/resources/attribution-guide).
- The README has: setup steps, `.env.example`, "How Coingecko API is used", "How Solana is used", 2 to 4 screenshots or GIFs, and what was built from 1 December onwards.
- A judge must be able to run it from the README. A demo wallet with recorded fixtures works without keys.
- No API key reaches the browser. Coingecko calls go through server routes.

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
