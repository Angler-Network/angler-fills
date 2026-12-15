import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { provenanceSchema } from "@/lib/shared/provenance";
import { priceScaledUiSchema } from "@/lib/solana/scaled-ui/scaled-unit";

// Query and answer of our own /api/pretrade routes. The server builds the answer, the browser parses it with the same schema.

const decimal = z.string();

export const pricesQuerySchema = z.object({
  inputMint: solanaAddress.describe("Mint address of the token the swap sells."),
  outputMint: solanaAddress.describe("Mint address of the token the swap buys."),
});
export const poolQuerySchema = z.object({
  token: solanaAddress.describe("Mint address of the Solana token whose main pool is read."),
});

/** The Coingecko pool a price was read from. */
const pricePoolSchema = z.object({
  address: z.string(),
  name: z.string(),
  dex: z.string().nullable(),
  /** Unix seconds of the start of the pool's newest minute candle: the pool price is its last trade, so this is its age. Null when the candles could not be read. */
  newestCandleTime: z.number().int().nullable(),
});

export type PricePool = z.infer<typeof pricePoolSchema>;

/** Coingecko USD prices of the trade's tokens and of SOL, each the price in the token's default pool. A token with no pool price is null. */
export const tradePricesSchema = z.object({
  provenance: provenanceSchema,
  /** The pool each price comes from, null when the token has no priced pool. */
  pricePools: z.object({
    input: pricePoolSchema.nullable(),
    output: pricePoolSchema.nullable(),
    sol: pricePoolSchema.nullable(),
  }),
  /** USD per raw token, the unit of the quote's amounts. Null when Coingecko has none, or its unit cannot be decided. */
  inputPriceUsd: decimal.nullable(),
  outputPriceUsd: decimal.nullable(),
  /** Set for a scaled UI amount token: what was decided about the unit of its price. */
  inputScaledUi: priceScaledUiSchema.optional(),
  outputScaledUi: priceScaledUiSchema.optional(),
  solPriceUsd: decimal.nullable(),
  /** From configuration. It travels with the SOL price because the fee in USD needs both. */
  networkFeeEstimateLamports: z.number().int().nonnegative(),
});

export type TradePrices = z.infer<typeof tradePricesSchema>;

/** The pool Coingecko ranks first for the token (by 24h volume and liquidity), or null when the token has no pool. */
export const mainPoolSchema = z.object({
  provenance: provenanceSchema,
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
