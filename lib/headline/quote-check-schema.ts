import { z } from "zod";
import { provenanceSchema } from "@/lib/provenance";
import { priceScaledUiSchema } from "@/lib/solana/scaled-unit";

const decimal = z.string();

/** A token of the quoted swap. */
const quotedTokenSchema = z.object({
  mint: z.string(),
  symbol: z.string(),
  decimals: z.number().int().nonnegative(),
  /** Coingecko's USD price of one token in its main pool, in the unit of the quote's amounts: per raw token for a scaled UI amount token. */
  priceUsd: decimal,
  /** Set for a scaled UI amount token: the unit Coingecko's price was found in. */
  scaledUi: priceScaledUiSchema.optional(),
});

export type QuotedToken = z.infer<typeof quotedTokenSchema>;

const quoteReadSchema = z.object({
  status: z.literal("read"),
  input: quotedTokenSchema,
  output: quotedTokenSchema,
  /** The quote as Jupiter gave it: base units in and out, and the DEXes of its route. */
  inAmount: decimal,
  outAmount: decimal,
  route: z.array(z.string()),
  /** The pool the rule's token is priced in: its main pool, the one the backtest estimates the cost on. */
  pricePool: z.object({ address: z.string(), name: z.string() }),
  /** inAmount x the input's price. The base of every bps figure. */
  valueInUsd: decimal,
  /** outAmount x the output's price. */
  valueOutUsd: decimal,
  /** valueIn - valueOut. Negative when the quote fills better than the Coingecko price. */
  priceCostUsd: decimal,
  /** The network fee of one swap at the backtest's SOL price. Null with no SOL price, as in the estimate. */
  networkFeeUsd: decimal.nullable(),
  /** USD paid (a buy) or received (a sell) per token at the quote's amounts, in the unit of `priceUsd`. */
  fillPriceUsd: decimal,
  /** One swap: max(priceCost, 0) + network fee, over valueIn, x 10000. The swap card's pre-trade cost. */
  costBps: decimal,
  /** Set when the quote fills better than the Coingecko price: the gap in bps, counted as 0 in `costBps`. */
  betterThanPriceBps: decimal.nullable(),
  /** estimatePerLegBps - costBps: positive when the pool model counts more cost per swap than the quote. */
  differenceBps: decimal,
  /**
   * The output sold straight back for the input, at once. `lossShare` = (inAmount - backOutAmount) / inAmount, in the
   * input's units: the cost of both swaps with no reference price. Every trade pays half of it a swap (`perSwapBps`, the
   * loss floored at 0), plus the network fee. Null when Jupiter gave no quote back: the one-way cost is used.
   */
  roundTrip: z
    .object({
      backInAmount: decimal,
      backOutAmount: decimal,
      route: z.array(z.string()),
      lossShare: decimal,
      perSwapBps: decimal,
    })
    .nullable(),
  quoteProvenance: provenanceSchema,
  /** The two Coingecko reads the prices come from: the token's pools and USDC's pools. */
  pricesProvenance: provenanceSchema,
});

export type QuoteRead = z.infer<typeof quoteReadSchema>;

const quoteNotReadSchema = z.object({ status: z.literal("not_read"), reason: z.string() });

/**
 * Today's Jupiter quote for one swap of the rule at its size (a buy pays USDC for the token, a sell the token for
 * USDC), held next to the backtest's estimate of one swap. Both are today's figures: the past trades keep the estimate.
 */
export const quoteCheckSchema = z.object({
  side: z.enum(["buy", "sell"]),
  sizeUsd: decimal,
  /** The pool model's cost of one swap at the rule's size: constant-product impact on today's reserve of the cost pool plus the network fee, in bps of the size. The trades use the quote instead when it is read. */
  estimatePerLegBps: decimal,
  quote: z.discriminatedUnion("status", [quoteReadSchema, quoteNotReadSchema]),
});

export type QuoteCheck = z.infer<typeof quoteCheckSchema>;
