import { isAddress } from "@solana/kit";
import { z } from "zod";

// Query and answer of our own /api/pretrade routes. The server builds the answer, the browser parses it with the same schema.

const mint = z.string().refine((value): boolean => isAddress(value), "a Solana address");
const decimal = z.string();

export const pricesQuerySchema = z.object({ inputMint: mint, outputMint: mint });
export const poolQuerySchema = z.object({ token: mint });

/** Coingecko USD prices of the trade's tokens and of SOL. A token Coingecko does not know is null. */
export const tradePricesSchema = z.object({
  /** ISO time the prices were read. In demo mode: when the fixtures were recorded. */
  asOf: z.string(),
  inputPriceUsd: decimal.nullable(),
  outputPriceUsd: decimal.nullable(),
  solPriceUsd: decimal.nullable(),
  /** From configuration. It travels with the SOL price because the fee in USD needs both. */
  networkFeeEstimateLamports: z.number().int().nonnegative(),
});

export type TradePrices = z.infer<typeof tradePricesSchema>;

/** The pool Coingecko ranks first for the token (by 24h volume and liquidity), or null when the token has no pool. */
export const mainPoolSchema = z.object({
  asOf: z.string(),
  /** The report's threshold: a trade at this share of the pool's liquidity or more is thin. */
  thinLiquidityTradeShare: decimal,
  pool: z
    .object({
      address: z.string(),
      name: z.string(),
      dex: z.string().nullable(),
      reserveInUsd: decimal.nullable(),
    })
    .nullable(),
});

export type MainPool = z.infer<typeof mainPoolSchema>;

export function pricesUrl(inputMint: string, outputMint: string): string {
  return `/api/pretrade/prices?${new URLSearchParams({ inputMint, outputMint })}`;
}

export function poolUrl(token: string): string {
  return `/api/pretrade/pool?${new URLSearchParams({ token })}`;
}
