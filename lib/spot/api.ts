import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import type { Candle, OhlcvTimeframe } from "@/lib/coingecko/endpoints/ohlcv";
import { provenanceSchema } from "@/lib/shared/provenance";
import { priceScaledUiSchema } from "@/lib/solana/scaled-ui/scaled-unit";
import { timeframeSchema } from "./chart/intervals";

/** The contract between the /api/spot routes and the hooks that call them. Imported on both sides. */

export const SEARCH_MIN_LENGTH = 2;
const SEARCH_MAX_LENGTH = 64;

export const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(SEARCH_MIN_LENGTH)
    .max(SEARCH_MAX_LENGTH)
    .describe(`Token name, symbol or mint address, ${SEARCH_MIN_LENGTH} to ${SEARCH_MAX_LENGTH} characters.`),
});
export const poolsQuerySchema = z.object({
  token: solanaAddress.describe("Mint address of the Solana token whose pools are listed."),
});
const tokenSideSchema = z.enum(["base", "quote"]);
export type TokenSide = z.infer<typeof tokenSideSchema>;

export const candlesQuerySchema = z.object({
  pool: solanaAddress.describe("Address of the pool, as `/api/spot/pools` lists it."),
  timeframe: timeframeSchema.describe("Length of one candle."),
  token: tokenSideSchema.describe("Which token of the pool the prices are of: `base` or `quote`."),
});

export const searchUrl = (query: string): string => `/api/spot/search?${new URLSearchParams({ q: query })}`;
export const poolsUrl = (token: string): string => `/api/spot/pools?${new URLSearchParams({ token })}`;
export const candlesUrl = (pool: string, timeframe: OhlcvTimeframe, token: TokenSide): string =>
  `/api/spot/candles?${new URLSearchParams({ pool, timeframe, token })}`;

const tokenView = z.object({
  address: z.string(),
  symbol: z.string(),
  name: z.string(),
  decimals: z.number().int().optional(),
  /** Set when Coingecko links the token to a listed coin. Look-alike tokens have none. */
  coingeckoCoinId: z.string().optional(),
  /** An https link to the token's logo. Without it the page draws the token's initials. */
  imageUrl: z.string().optional(),
});

/** What the pools and search routes send: the `Pool` of lib/coingecko/endpoints/pool.ts as JSON (undefined fields are left out). */
const poolViewSchema = z.object({
  address: z.string(),
  name: z.string(),
  dex: z.object({ id: z.string(), name: z.string() }).optional(),
  baseToken: tokenView,
  quoteToken: tokenView,
  baseTokenPriceUsd: z.string().nullable(),
  quoteTokenPriceUsd: z.string().nullable(),
  reserveInUsd: z.string().nullable(),
  volumeH24Usd: z.string().nullable(),
  /** Percent change over 24 hours of the base token's price. */
  priceChangeH24Percent: z.string().nullish(),
  /** Buys and sells of the last 24 hours: the main pool is the one with the most. */
  transactionsH24: z.number().int().nullish(),
  createdAt: z.string().nullable(),
  /** Set by the pools route for a pool of a scaled token: what was decided about the unit of its price. */
  scaledUi: priceScaledUiSchema.optional(),
});

export type PoolView = z.infer<typeof poolViewSchema>;

export const poolListSchema = z.array(poolViewSchema);

/** What the pools and search routes answer: the pools, where they come from, and when a pool counts as thin. */
export const poolsResponseSchema = z.object({
  provenance: provenanceSchema,
  /** A pool whose liquidity is below this (USD, decimal string) holds too little for its price to be trusted. */
  thinPoolLiquidityUsd: z.string(),
  /** A pool that lists more liquidity than this times its 24 hour volume is flagged "Liquidity not credible" and is never the main pool. */
  maxLiquidityToVolume: z.string(),
  /** A pool with at least this share of the busiest pool's 24 hour trades is active; the main pool is the deepest active one. */
  activeTradeShare: z.string(),
  pools: poolListSchema,
});

export type PoolsAnswer = z.infer<typeof poolsResponseSchema>;

export const candleListSchema = z.array(
  z.object({
    time: z.number().int(),
    open: z.string(),
    high: z.string(),
    low: z.string(),
    close: z.string(),
    volume: z.string(),
  }),
) satisfies z.ZodType<Candle[]>;

/** What the candles route answers. */
export const candlesResponseSchema = z.object({
  provenance: provenanceSchema,
  /** The chart is stale when its newest candle is older than this many seconds at the time of the read. */
  staleAfterSeconds: z.number().int().positive(),
  candles: candleListSchema,
});

export type CandlesAnswer = z.infer<typeof candlesResponseSchema>;

/** The pool rule of a pools answer, so the page ranks the pools as the server does. */
export function poolRuleOfAnswer(answer: Pick<PoolsAnswer, "maxLiquidityToVolume" | "activeTradeShare">) {
  return { maxLiquidityToVolume: answer.maxLiquidityToVolume, activeTradeShare: answer.activeTradeShare };
}
