import { MAIN_POOL_FIELDS } from "./field-docs";

// What each top-level field of the smaller read answers is, for the OpenAPI document. A field added to an answer without
// a line here fails `openapi.test.ts`.

type FieldDocs = Record<string, string>;

export const NEWS_PROFILE_FIELDS: FieldDocs = {
  provenance: "Angler read of the news the counts are of. In demo mode: when the recording was made.",
  token: "The token the counts are for: mint address and symbol.",
  window: "The news window counted, ISO 8601 UTC times.",
  floor: "The lowest importance in the counts: 0 live, the importance the recording was made for in demo mode.",
  total: "Headlines linked to the token in the window.",
  highest: "The highest importance among them. Null with none.",
  buckets: "Headlines in each tenth of the importance scale (0 to 9, 10 to 19, and so on), lowest first.",
  byImportance:
    "Headlines at each importance from 0 to 100 (the index is the importance), so a minimum can be counted exactly.",
  unavailable: "Why there is no news to count, when there is none to read. Null otherwise.",
  candidates: "The tokens the page offers, with their headline count in the window, most first.",
};

export const ORDER_TIMELINE_FIELDS: FieldDocs = {
  steps:
    "The moments of the order (published, received, matched, sent, landed; one not recorded has no time), each with the seconds since the step before, the pool's price then and the move since the publisher's time in bps, in the order's direction.",
  pool: "The pool whose minute candles price the moments. Null when the token has none.",
  provenance: "CoinGecko read of the pool's minute candles.",
};

export const GUARD_FIELDS: FieldDocs = {
  ...MAIN_POOL_FIELDS,
  networkFeeLamports: "The network fee of one swap used in the cost estimate, in lamports.",
  costPool:
    "The pool the cost and the thin-liquidity check are measured on: the deepest credible pool of the token, as in the backtest. Null when none qualifies: the main pool is then used.",
  payPriceUsd: "CoinGecko USD price of USDC, the token an armed rule pays with. Null when CoinGecko gives none.",
  solPriceUsd: "CoinGecko USD price of SOL, for the network fee. Null when CoinGecko gives none.",
};

export const TRADE_PRICES_FIELDS: FieldDocs = {
  provenance: "CoinGecko read of the prices.",
  pricePools:
    "The pool each price comes from (input, output, SOL), with the start of its newest minute candle. Null when the token has no priced pool.",
  inputPriceUsd: "USD per raw unit of the token sold, the unit of a quote's amounts. Null when CoinGecko has none.",
  outputPriceUsd: "USD per raw unit of the token bought. Null when CoinGecko has none.",
  inputScaledUi: "Set for a scaled UI amount token sold: the unit decided for its price and the multiplier behind it.",
  outputScaledUi: "The same for the token bought.",
  solPriceUsd: "USD price of SOL, for the network fee. Null when CoinGecko has none.",
  networkFeeEstimateLamports: "The network fee of one swap, in lamports, from configuration.",
};

export const POOLS_FIELDS: FieldDocs = {
  provenance: "CoinGecko read of the pools.",
  thinPoolLiquidityUsd:
    "A pool with less liquidity than this (USD, decimal string) is too thin for its price to count.",
  maxLiquidityToVolume:
    "A pool that lists more liquidity than this times its 24 hour volume is flagged as not credible and is never the main pool.",
  activeTradeShare:
    "A pool with at least this share of the busiest pool's 24 hour trades is active. The main pool is the deepest active one.",
  pools: "The pools, as CoinGecko lists them: address, name, venue, both tokens, prices, liquidity, volume and trades.",
};

export const CANDLES_FIELDS: FieldDocs = {
  provenance: "CoinGecko read of the pool's candles.",
  staleAfterSeconds: "The chart counts as stale when its newest candle is older than this at the time of the read.",
  candles: "The candles: start time in Unix seconds, open, high, low, close and volume as decimal strings.",
};

export const GAUGE_FIELDS: FieldDocs = {
  status:
    "`ready` with a sample, `past_horizon` when the newest news is older than the horizon, `no_news`, `no_pool`, or `news_unavailable`.",
  asOf: "The time of the gauge, ISO 8601 UTC. In demo mode: the time of the recording.",
  symbol: "The token's symbol.",
  newest: "The newest news item of the token the app could have known at `asOf`.",
  ageSeconds: "Seconds from the ingest of the newest item to `asOf`.",
  recorded: "True in demo mode: `asOf` is the time of the recording, and the age is the age then.",
  sample: "The past items with a price at this age, and the tokens they are about.",
  medianShare:
    "Median share of the move that past news had done at this age, a decimal from 0 to 1. Null when the sample is too small.",
  settings: "The horizon, the smallest move, the importance and liquidity bands and the smallest sample of the gauge.",
  horizonMinutes: "Minutes after which a news move counts as done.",
  reason:
    "Why there is no gauge: the token has no listed coin or no news in the window (`no_news`), or the news could not be read (`news_unavailable`).",
  windowFrom: "The start of the news window read, ISO 8601 UTC.",
};

export const HEALTH_FIELDS: FieldDocs = {
  status: "`ok` when the environment is valid.",
  commit: "The commit of the running build. Null when the build does not know it.",
};
