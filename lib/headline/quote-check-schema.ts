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

/** One swap measured by two quotes of the same pair. */
const sizedSwapSchema = z.object({
  inAmount: decimal,
  outAmount: decimal,
  referenceInAmount: decimal,
  referenceOutAmount: decimal,
  route: z.array(z.string()),
  /** 1 - rate at size / rate at the reference, in bps; negative when the size gets the better rate. */
  impactBps: decimal,
  /** `impactBps` floored at 0: what the swap pays. */
  costBps: decimal,
});

export type SizedSwap = z.infer<typeof sizedSwapSchema>;

const sizedCostSchema = z.object({
  referenceUsd: decimal,
  entry: sizedSwapSchema,
  exit: sizedSwapSchema,
});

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
   * The cost of each swap of the trade from Jupiter alone: for the entry (this pair, at the rule's size) and the exit
   * (the other direction, selling what the entry bought), a quote at size and a reference quote of about
   * `referenceUsd`. `costBps` = (1 - rate at size / rate at the reference) x 10000, floored at 0. No Coingecko price
   * enters it. Every trade pays these, plus the network fee. Null when one of the quotes could not be read.
   */
  sized: sizedCostSchema.nullable(),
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
