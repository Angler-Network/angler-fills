import type { z } from "zod";
import { backtestQuerySchema, backtestResponseSchema } from "@/lib/headline/api";
import { mainPoolSchema, poolQuerySchema } from "@/lib/pretrade/api";
import type { ApiErrorCode } from "@/lib/api/error-codes";
import type { RateLimitGroup } from "@/lib/rate-limit/groups";
import { walletReportSchema } from "@/lib/report/ingest/report-schema";
import { readRouteDocs } from "./api-docs-read";
import { BACKTEST_FIELDS, MAIN_POOL_FIELDS, REPORT_FIELDS } from "./field-docs";

/** The values the example URLs of the documents are made of: this deployment's defaults, so every example is a request that works. */
export type ExampleInputs = {
  token: string;
  /** The network's native mint: the token the swap example sells. */
  solMint: string;
  /** What the search example looks for: the token's symbol when the recording names it, else its mint. */
  searchText: string;
  /** An example wallet of the deployment (or its demo wallet); null when it has none. */
  wallet: string | null;
  rule: { minImportance: number; sizeUsd: string; holdingMinutes: number; maxCostBps: string };
};

/** One read route of the public API, as both documents describe it. */
export type ApiRouteDoc = {
  operationId: string;
  /** OpenAPI path template, such as `/api/report/{wallet}`. */
  path: string;
  summary: string;
  description: string;
  /** The parts of the path, each described. */
  pathParams: readonly { name: string; description: string }[];
  /** The query as the route parses it; null for a route with none. */
  query: z.ZodType | null;
  answer: { name: string; schema: z.ZodType; fields: Record<string, string> };
  /** A working request, path and query, with this deployment's values. */
  example: string;
  /** The rate limit group the route is counted in. Null for a route that is not limited. */
  limit: RateLimitGroup | null;
  /** The error codes the route answers with. */
  errors: readonly ApiErrorCode[];
};

export const WALLET_PARAM_DOC = "Base58 address of the Solana wallet to audit.";

export function apiRouteDocs(inputs: ExampleInputs): ApiRouteDoc[] {
  const { token, wallet, rule } = inputs;
  const backtestQuery = new URLSearchParams({
    token,
    minImportance: String(rule.minImportance),
    sizeUsd: rule.sizeUsd,
    holdingMinutes: String(rule.holdingMinutes),
    maxCostBps: rule.maxCostBps,
  });
  return [
    {
      operationId: "backtestHeadlineRule",
      path: "/api/headline/backtest",
      summary: "Backtest a news-triggered order on a Solana token",
      description:
        "Runs a rule (news importance at or above a minimum, a size, a holding time and a cost limit) over the Angler news history of the token against CoinGecko pool minute candles. A trade enters at the close of the first candle that opens after the app could have known the news (`ingestedAt`, not `publishedAt`) and exits at the close of the first candle after the holding time. The cost of each trade is an estimate, not a fill.",
      pathParams: [],
      query: backtestQuerySchema,
      answer: { name: "BacktestResponse", schema: backtestResponseSchema, fields: BACKTEST_FIELDS },
      example: `/api/headline/backtest?${backtestQuery}`,
      limit: "backtest",
      errors: [
        "invalid_query",
        "no_pool",
        "no_liquidity",
        "no_coin",
        "no_news",
        "no_demo_data",
        "rate_limited",
        "upstream_failed",
        "internal_error",
      ],
    },
    {
      operationId: "walletExecutionReport",
      path: "/api/report/{wallet}",
      summary: "What a Solana wallet paid in slippage and fees on its DEX swaps",
      description:
        "For each DEX swap of the wallet in the window: the fill price against the market price at that minute, the cost of slippage and fees in dollars, and totals by token, pool, venue and day. A first request for a wallet builds the report (about 20 seconds); the next ones come from the cache.",
      pathParams: [{ name: "wallet", description: WALLET_PARAM_DOC }],
      query: null,
      answer: { name: "WalletReport", schema: walletReportSchema, fields: REPORT_FIELDS },
      example: `/api/report/${wallet ?? "{wallet}"}`,
      limit: "report",
      errors: ["invalid_wallet", "no_demo_data", "rate_limited", "upstream_failed", "internal_error"],
    },
    {
      operationId: "tokenMainPool",
      path: "/api/pretrade/pool",
      summary: "The main pool of a token and its liquidity, for the cost of a swap now",
      description:
        "The pool CoinGecko ranks first for the token by 24 hour volume and liquidity, with its liquidity in USD and the share of it at which a trade counts as thin. A swap of a given size costs its price impact against this pool: the size over the liquidity.",
      pathParams: [],
      query: poolQuerySchema,
      answer: { name: "MainPool", schema: mainPoolSchema, fields: MAIN_POOL_FIELDS },
      example: `/api/pretrade/pool?${new URLSearchParams({ token })}`,
      limit: "pretrade",
      errors: ["invalid_query", "no_pool_data", "no_demo_data", "rate_limited", "upstream_failed", "internal_error"],
    },
    ...readRouteDocs(inputs),
  ];
}
