import { isAddress } from "@solana/kit";
import { z } from "zod";
import type { Candle, OhlcvTimeframe } from "@/lib/coingecko/ohlcv";
import { timeframeSchema } from "./intervals";

/** The contract between the /api/spot routes and the hooks that call them. Imported on both sides. */

export const SEARCH_MIN_LENGTH = 2;
const SEARCH_MAX_LENGTH = 64;

const solanaAddress = z.string().refine((value): boolean => isAddress(value), "a Solana address");

export const searchQuerySchema = z.object({ q: z.string().trim().min(SEARCH_MIN_LENGTH).max(SEARCH_MAX_LENGTH) });
export const poolsQuerySchema = z.object({ token: solanaAddress });
export const tokenSideSchema = z.enum(["base", "quote"]);
export type TokenSide = z.infer<typeof tokenSideSchema>;

export const candlesQuerySchema = z.object({
  pool: solanaAddress,
  timeframe: timeframeSchema,
  token: tokenSideSchema,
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
});

/** What the pools and search routes send: the `Pool` of lib/coingecko/pool.ts as JSON (undefined fields are left out). */
export const poolViewSchema = z.object({
  address: z.string(),
  name: z.string(),
  dex: z.object({ id: z.string(), name: z.string() }).optional(),
  baseToken: tokenView,
  quoteToken: tokenView,
  baseTokenPriceUsd: z.string().nullable(),
  quoteTokenPriceUsd: z.string().nullable(),
  reserveInUsd: z.string().nullable(),
  volumeH24Usd: z.string().nullable(),
  createdAt: z.string().nullable(),
});

export type PoolView = z.infer<typeof poolViewSchema>;

export const poolsResponseSchema = z.array(poolViewSchema);

export const candlesResponseSchema = z.array(
  z.object({
    time: z.number().int(),
    open: z.string(),
    high: z.string(),
    low: z.string(),
    close: z.string(),
    volume: z.string(),
  }),
) satisfies z.ZodType<Candle[]>;
