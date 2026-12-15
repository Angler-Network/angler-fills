import { healthSchema } from "@/lib/api/health-schema";
import type { ApiErrorCode } from "@/lib/api/errors/error-codes";
import { gaugeQuerySchema, gaugeSchema } from "@/lib/late-gauge/api";
import { guardInputsSchema } from "@/lib/headline/arm/api";
import { newsProfileSchema, profileQuerySchema } from "@/lib/headline/schema/profile";
import { orderTimelineQuerySchema, orderTimelineSchema } from "@/lib/headline/timeline/order-api";
import { poolQuerySchema, pricesQuerySchema, tradePricesSchema } from "@/lib/pretrade/api";
import { DEFAULT_TIMEFRAME } from "@/lib/spot/chart/intervals";
import {
  candlesQuerySchema,
  candlesResponseSchema,
  poolsQuerySchema,
  poolsResponseSchema,
  searchQuerySchema,
} from "@/lib/spot/api";
import type { ApiRouteDoc, ExampleInputs } from "./api-docs-types";
import {
  CANDLES_FIELDS,
  GAUGE_FIELDS,
  GUARD_FIELDS,
  HEALTH_FIELDS,
  NEWS_PROFILE_FIELDS,
  ORDER_TIMELINE_FIELDS,
  POOLS_FIELDS,
  TRADE_PRICES_FIELDS,
} from "./field-docs-read";

/** The errors of a route that reads CoinGecko once: its own 404 code, and the failures every such read can have. */
function readErrors(notFound: ApiErrorCode): ApiErrorCode[] {
  return ["invalid_query", notFound, "no_demo_data", "rate_limited", "upstream_failed", "internal_error"];
}

const POOLS_ANSWER = { name: "PoolsAnswer", schema: poolsResponseSchema, fields: POOLS_FIELDS };

/** A value the reader takes from another answer: the example then shows where to put it. */
const placeholder = (name: string) => `{${name}}`;

/** The read routes besides the backtest, the report and the main pool: what the pages call to draw and to guard. */
export function readRouteDocs({ token, solMint, searchText }: ExampleInputs): ApiRouteDoc[] {
  const byToken = `?${new URLSearchParams({ token })}`;
  return [
    {
      operationId: "tokenNewsProfile",
      path: "/api/headline/news-profile",
      summary: "How many headlines a token has, by importance",
      description:
        "The Angler headlines linked to the token in the backtest window, counted at each importance from 0 to 100, and the same count for the tokens the rule form offers. The page uses it to say what a minimum importance keeps.",
      pathParams: [],
      query: profileQuerySchema,
      answer: { name: "NewsProfile", schema: newsProfileSchema, fields: NEWS_PROFILE_FIELDS },
      example: `/api/headline/news-profile${byToken}`,
      limit: "backtest",
      errors: readErrors("no_pool"),
    },
    {
      operationId: "orderTimeline",
      path: "/api/headline/timeline",
      summary: "The moments of one triggered order, each with the pool's price then",
      description:
        "From the publisher's time to the block the swap landed in: the seconds between the moments and how much of the move was already in the pool's price at each. Every moment is one the browser, Angler or the chain recorded; none is estimated. Take `published` and `received` from the headline (`publishedAt`, `ingestedAt`) as epoch milliseconds.",
      pathParams: [],
      query: orderTimelineQuerySchema,
      answer: { name: "OrderTimeline", schema: orderTimelineSchema, fields: ORDER_TIMELINE_FIELDS },
      example: `/api/headline/timeline?${new URLSearchParams({ token, side: "buy" })}&published=${placeholder("published")}&received=${placeholder("received")}`,
      limit: "guard",
      errors: readErrors("no_pool"),
    },
    {
      operationId: "guardInputs",
      path: "/api/headline/guard",
      summary: "The pool and the prices the cost guard of an armed rule runs on",
      description:
        "The token's main pool and the deepest credible pool the cost is measured on, the share of liquidity at which a trade is thin, the network fee, and the USD prices of USDC and SOL. An armed rule reads it when a headline matches, before it asks the wallet to sign.",
      pathParams: [],
      query: poolQuerySchema,
      answer: { name: "GuardInputs", schema: guardInputsSchema, fields: GUARD_FIELDS },
      example: `/api/headline/guard${byToken}`,
      limit: "guard",
      errors: readErrors("no_pool"),
    },
    {
      operationId: "tradePrices",
      path: "/api/pretrade/prices",
      summary: "USD prices of the two tokens of a swap and of SOL, with the pool of each",
      description:
        "CoinGecko USD prices of the token sold, the token bought and SOL, each from the token's main pool, with the age of the pool's newest candle. The swap card prices the expected cost of a quote with them.",
      pathParams: [],
      query: pricesQuerySchema,
      answer: { name: "TradePrices", schema: tradePricesSchema, fields: TRADE_PRICES_FIELDS },
      example: `/api/pretrade/prices?${new URLSearchParams({ inputMint: solMint, outputMint: token })}`,
      limit: "pretrade",
      errors: readErrors("no_price"),
    },
    {
      operationId: "tokenPools",
      path: "/api/spot/pools",
      summary: "The pools of a token, with their liquidity, volume and trades",
      description:
        "Every pool CoinGecko lists for the token on the network, with the rules the page ranks them by: the main pool is the deepest active pool with credible liquidity.",
      pathParams: [],
      query: poolsQuerySchema,
      answer: POOLS_ANSWER,
      example: `/api/spot/pools${byToken}`,
      limit: "spot",
      errors: readErrors("no_pool"),
    },
    {
      operationId: "poolCandles",
      path: "/api/spot/candles",
      summary: "The price candles of a pool",
      description:
        "CoinGecko OHLCV candles of one pool, in USD, for the token on the chosen side. Take `pool` from the `pools` of `/api/spot/pools`.",
      pathParams: [],
      query: candlesQuerySchema,
      answer: { name: "CandlesAnswer", schema: candlesResponseSchema, fields: CANDLES_FIELDS },
      example: `/api/spot/candles?pool=${placeholder("pool")}&${new URLSearchParams({ timeframe: DEFAULT_TIMEFRAME, token: "base" })}`,
      limit: "spot",
      errors: readErrors("no_candles"),
    },
    {
      operationId: "searchTokens",
      path: "/api/spot/search",
      summary: "Find a Solana token by name, symbol or mint",
      description:
        "CoinGecko's pool search on the network: the pools whose tokens match the text, with the pool rules.",
      pathParams: [],
      query: searchQuerySchema,
      answer: POOLS_ANSWER,
      example: `/api/spot/search?${new URLSearchParams({ q: searchText })}`,
      limit: "spot",
      errors: readErrors("no_pool"),
    },
    {
      operationId: "newsGauge",
      path: "/api/gauge",
      summary: "How old the newest news of a token is, and how much of such a move is usually done by then",
      description:
        "The age of the token's newest headline and the median share of the price move that past headlines of the same importance, on tokens of similar liquidity, had done at that age. A token with no news or no pool answers 200 with that `status`.",
      pathParams: [],
      query: gaugeQuerySchema,
      answer: { name: "Gauge", schema: gaugeSchema, fields: GAUGE_FIELDS },
      example: `/api/gauge${byToken}`,
      limit: "gauge",
      errors: [...readErrors("no_pool"), "busy"],
    },
    {
      operationId: "health",
      path: "/api/health",
      summary: "Whether the server runs, and which build",
      description:
        "Calls no upstream service and is not rate limited. A server whose environment is not valid answers 500.",
      pathParams: [],
      query: null,
      answer: { name: "Health", schema: healthSchema, fields: HEALTH_FIELDS },
      example: "/api/health",
      limit: null,
      errors: [],
    },
  ];
}
