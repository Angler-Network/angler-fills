import { z } from "zod";
import { fitsU64 } from "@/lib/shared/base-units";

const baseUnits = z.string().refine(fitsU64, "integer base units that fit in a u64");

const routeLegSchema = z.looseObject({
  swapInfo: z.looseObject({
    label: z.string().nullish(),
    /**
     * Documented fields; the recorded v1 quote has none, and a leg without a fee carries "0" and the system program as mint.
     * Read loosely: a fee field this app cannot read must not make the swap itself unusable.
     */
    feeAmount: z.string().nullish(),
    feeMint: z.string().nullish(),
  }),
});

/**
 * GET /quote response. Loose on purpose: the whole object goes back to Jupiter's /swap unchanged, and
 * a schema that strips the fields it does not read would make that swap differ from the quote the user saw.
 */
export const quoteSchema = z.looseObject({
  inputMint: z.string(),
  inAmount: baseUnits,
  outputMint: z.string(),
  outAmount: baseUnits,
  otherAmountThreshold: baseUnits,
  swapMode: z.string(),
  slippageBps: z.number().int().nonnegative(),
  platformFee: z.unknown().nullish(),
  priceImpactPct: z.string().regex(/^-?\d+(\.\d+)?(e-?\d+)?$/i, "decimal string"),
  routePlan: z.array(routeLegSchema),
});

export type JupiterQuote = z.infer<typeof quoteSchema>;

export const swapResponseSchema = z.looseObject({
  swapTransaction: z.string().min(1),
  lastValidBlockHeight: z.number().int().nonnegative(),
});

export const jupiterErrorSchema = z.looseObject({
  error: z.string(),
  errorCode: z.string().optional(),
});

/** The DEX labels a route goes through, in order, once each. */
export function routeLabels(quote: JupiterQuote): string[] {
  const labels = quote.routePlan.flatMap((leg) => (leg.swapInfo.label ? [leg.swapInfo.label] : []));
  return [...new Set(labels)];
}
