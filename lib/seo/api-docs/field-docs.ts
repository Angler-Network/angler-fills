/** What each top-level field of an answer is, for the OpenAPI document. A field added to an answer without a line here fails `openapi.test.ts`. */
type FieldDocs = Record<string, string>;

export const PROVENANCE_FIELDS: FieldDocs = {
  source: "Short name of the source.",
  endpoint: "The provider's endpoint the figures were read from.",
  readAt: "When the figures were read. In demo mode: when the recording was made.",
  newestReadAt: "Set when the figures come from several reads: `readAt` is the oldest and this is the newest.",
  servedAt: "When the server answered, by the server's clock. Absent in demo mode.",
  mode: "`live` reads the provider; `demo` serves a recording.",
  cacheSeconds:
    "Seconds the server may serve this read again, so the figures can be that much older than `readAt`. Null in demo mode.",
};

const PROVENANCE_DOC = "Source, endpoint and read time of the figures.";

export const BACKTEST_FIELDS: FieldDocs = {
  provenance: `CoinGecko read of the pool, its liquidity and the minute candles. ${PROVENANCE_DOC}`,
  poolProvenance:
    "CoinGecko read of the token's pools list, which holds the pool liquidity. The liquidity is today's value, not the value at each trade.",
  newsProvenance: "Angler read of the news the rule ran on.",
  token:
    "The token traded: mint address, symbol, the name of the listed coin the news is matched on, and for a tokenized stock the company it stands for.",
  pool: "The CoinGecko pool the trades were priced on: the most active pool with a listed coin on the other side.",
  news: "The news window and what was done with it: the span asked for and covered, the items fetched, linked to the coin and run, and why there may be none.",
  candles:
    "The span of minute candles read for the trades, in Unix seconds, and how many windows of candles the call budget allowed.",
  sol: "The SOL price the network fee is converted with, from a SOL pool candle. Null when none was read.",
  networkFeeLamports: "The network fee of one swap used in the cost estimate, in lamports.",
  minTrades: "Under this many taken trades the page shows no net PnL or hit rate.",
  suggestion: "Set when the rule listed no trade: the smallest minimum importance that gives trades. Null otherwise.",
  study:
    "The move of the price after the headlines of the rule, in basis points: median and quartiles by horizon and by importance, and the median path.",
  lateEntry:
    "Every trade with an entry and an exit price (any status) again with the entry `delayMinutes` later and the same exit, gross in the rule's direction, in bps. The late entry is the close of the CoinGecko minute candle that opens exactly `delayMinutes` after the entry candle; a headline without that candle, or whose late candle is not before the exit, is left out of both groups (`excluded`). Medians use the same quartile rule as `study`; `medianAtReceiptBps` is the entry at the first eligible close: the close of the first candle that opens at or after `ingestedAt`. `differenceOfMediansBps` is the late median minus that median, not the median of each headline's change. `readToFirstCloseSeconds` gives, over every priced trade (`n`), the median and the largest number of seconds from `ingestedAt` to the close of the entry candle (its start + 60). `flipped` counts headlines whose gross is above zero in one scenario and below zero in the other; a zero flips nothing. `rows` gives each headline's three candles and both gross values.",
  byPublisher:
    "The median gross move (bps, the rule's direction) of the trades with an entry and an exit price, first of all of them (`baseline`), then with each article domain left out in turn: per domain the headlines left out, the headlines left, the median of the rest (null when none is left) and the news ids. A domain is the link's host without `www.`; `domain` null holds the headlines with no link. Historical only: it changes no trade, total or gate.",
  receivedWithin:
    "Analysis only, it changes no trade: the trades with an entry and an exit price kept by how soon Angler received the headline after its publication (`ingestedAt` minus `publishedAt`, a lag equal to a threshold is within it). For any lag and each threshold in seconds: n, the median gross move in bps in the rule's direction and how many the rule blocked. Headlines with no publication time or a negative lag are counted apart and are in the any row only; `late` counts the rule's headlines Angler flagged late, which the engine skips. `slowest` is the compared headline with the longest lag.",
  tradeCharts: "The candles around each trade that has an entry price, by news id, for a chart.",
  articles:
    "The article behind each trade, by news id, with its ingest time (`ingestedAt`): the app could not have known the news before it.",
  result:
    "The rule as run, the pool liquidity used, every trade with its entry and exit candles and cost inputs, and the totals.",
  quoteCheck:
    "The one cost every trade pays, from today's Jupiter quotes: `quote.cost` gives the entry and the exit swap (`entryBps`, `exitBps`, network fee included) and the round trip (`roundTripBps`, their sum). With `cost.method` `sized_quotes`, each swap is measured against a reference quote of the same pair (`quote.sized`), with no CoinGecko price; `one_way_against_coingecko` is the fallback when those quotes could not be read (`quote.oneWay`). `cost.repeatBps` is how far two quotes a few seconds apart differ. `quote.status` is `not_read` with a `reason` when no quote was read (always in demo mode); only then is `estimatePerLegBps`, the pool model, set, and the trades pay it.",
  costPool:
    "The pool whose reserve the pool model prices a swap on: the deepest credible pool where the token is the base side (`chosenAs` `deepest`), not the busiest pool that gives the candles; `method` says how it was chosen.",
  lock: "The rule fixed on chain before the result was built: `document` (the exact JSON that was hashed), `hash` (its SHA-256, hex), and when `status` is `locked` the Solana memo `signature` and `lockedAt`; when `not_locked`, the `reason`.",
  timelines:
    "The moments of each priced trade that has a chart (the newest, as in `tradeCharts`), by news id: the publisher's time, when Angler received the item and the entry (the close of the entry candle), each with the seconds since the step before, the pool's price then (the close of the last full minute before it) and the move since the publisher's time in bps, in the rule's direction.",
  timelineSummary:
    "The medians of those timelines, each with its n: seconds from the publisher to Angler and from Angler to the entry, and the move already in the price at each.",
};

export const REPORT_FIELDS: FieldDocs = {
  wallet: "The wallet the report is for.",
  network: "The CoinGecko network id the report was read for.",
  mode: "`live` reads the providers; `demo` reads recordings.",
  window: "UTC minutes, `YYYY-MM-DDTHH:MM`, as sent to CoinGecko: the span of swaps read.",
  dataAsOf: "The newest CoinGecko read of the report, an ISO 8601 UTC time: no swap is newer.",
  provenance: "Where each kind of figure was read and when: CoinGecko, the Solana RPC and Angler.",
  counts:
    "How many trades were read and how many are rows of the report, whether the wallet has more than one report reads, and the CoinGecko calls spent.",
  feesFilling:
    "True while the server reads, in the background, the network fees the Solana RPC limited. Ask again for the complete report.",
  rows: "One row per swap: the transaction, the amounts, the fill price, the benchmark price with its rule and candle time, the fee, the cost in USD and basis points, and the thin-liquidity flag.",
  totals:
    "Sums of the priced swaps overall, by token, by pool, by venue and by UTC day, and the counts of the swaps that are left out of them and why.",
  tokenSymbols: "The symbol of each token of the swaps, by address, where CoinGecko names one.",
  costLevels:
    "The cost levels the page colours a cost rate by, in basis points: below `mediumBps` low, up to `highBps` medium, above it high. A negative cost (better than the market price) is a gain.",
  latency:
    "The news before each swap and what the delay cost. Unavailable when the news could not be read: the rest still holds.",
  sources: "Where each kind of price comes from, so a row can be redone from the same data.",
};

export const MAIN_POOL_FIELDS: FieldDocs = {
  provenance: `CoinGecko read of the token's pools list. ${PROVENANCE_DOC}`,
  thinLiquidityTradeShare:
    "A trade at this share of the pool's liquidity or more is thin. A decimal string, 0.01 is 1%.",
  pool: "The pool CoinGecko ranks first for the token, with its reserve in USD as a decimal string. Null when the token has no pool.",
};
