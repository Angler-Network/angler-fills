import { z } from "zod";
import { provenanceSchema } from "@/lib/shared/provenance";
import { priceScaledUiSchema } from "@/lib/solana/scaled-ui/scaled-unit";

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

/**
 * The quote against Coingecko's prices: the fallback when the sized quotes could not be read. Its cost is one way,
 * max(valueIn - valueOut, 0) + network fee over valueIn, and the exit pays the same.
 */
const oneWaySchema = z.object({
  /** outAmount x the output's Coingecko price. */
  valueOutUsd: decimal,
  /** valueIn - valueOut. Negative when the quote fills better than the Coingecko price. */
  priceCostUsd: decimal,
  /** USD paid (a buy) or received (a sell) per token at the quote's amounts, in the unit of `priceUsd`. */
  fillPriceUsd: decimal,
  /** One swap: max(priceCost, 0) + network fee, over valueIn, x 10000. */
  costBps: decimal,
  /** Set when the quote fills better than the Coingecko price: the gap in bps, counted as 0 in `costBps`. */
  betterThanPriceBps: decimal.nullable(),
});

/** The one cost of the trade: what each swap pays and the round trip, and how it was measured. */
const tradeCostSchema = z.object({
  /**
   * `sized_quotes`: the direct round trip from the quotes at size (buy, sell straight back), no price.
   * `one_way_against_coingecko`: the fallback.
   */
  method: z.enum(["sized_quotes", "one_way_against_coingecko"]),
  /** The entry swap: its size impact, half the route's fees and spread, and the network fee, in bps of the size. */
  entryBps: decimal,
  /** The exit swap, the same way. */
  exitBps: decimal,
  /** With the sized quotes: each swap's impact against its $1 reference quote, network fee left out. Null otherwise. */
  entryImpactBps: decimal.nullable(),
  exitImpactBps: decimal.nullable(),
  /** With the sized quotes: the route's pool fees and spread, the part of the round trip a $1 quote pays too. */
  routeBps: decimal.nullable(),
  /** The network fee of one swap, in bps of the size; 0 without a SOL price. */
  networkFeeBps: decimal,
  /**
   * entryBps + exitBps: the direct round trip plus both network fees. What every trade pays, and what the cost limit
   * and the edge are checked against.
   */
  roundTripBps: decimal,
  /** How far two quotes of the same pair a few seconds apart differ, in bps: a quote read now can differ by this much. */
  repeatBps: decimal,
});

const quoteReadSchema = z.object({
  status: z.literal("read"),
  input: quotedTokenSchema,
  output: quotedTokenSchema,
  /** The entry quote as Jupiter gave it: base units in and out, and the DEXes of its route. */
  inAmount: decimal,
  outAmount: decimal,
  route: z.array(z.string()),
  /** The pool whose Coingecko price set the quote's size in the token: its main pool. */
  pricePool: z.object({ address: z.string(), name: z.string() }),
  /** The rule's size in USD at the input's Coingecko price: the base of every bps figure. */
  valueInUsd: decimal,
  /** The network fee of one swap at the backtest's SOL price. Null with no SOL price. */
  networkFeeUsd: decimal.nullable(),
  /** The cost every trade pays: one figure per swap and their sum. */
  cost: tradeCostSchema,
  /**
   * The quotes the cost is measured from: for the entry (this pair, at the rule's size) and the exit (the other
   * direction, selling what the entry bought), a quote at size and a reference quote of about `referenceUsd`.
   * Each swap's cost = (1 - rate at size / rate at the reference) x 10000, floored at 0. Null when one could not be read.
   */
  sized: sizedCostSchema.nullable(),
  /** Set only when `sized` is null: the fallback the cost then comes from. */
  oneWay: oneWaySchema.nullable(),
  quoteProvenance: provenanceSchema,
  /** The Coingecko reads that set the quote's size (and price the fallback): the token's pools and USDC's pools. */
  pricesProvenance: provenanceSchema,
});

export type QuoteRead = z.infer<typeof quoteReadSchema>;
export type OneWay = z.infer<typeof oneWaySchema>;
export type TradeCost = z.infer<typeof tradeCostSchema>;

const quoteNotReadSchema = z.object({ status: z.literal("not_read"), reason: z.string() });

/**
 * The cost every trade pays, from today's Jupiter quotes of the rule's swaps (a buy pays USDC for the token, a sell the
 * token for USDC). A past quote cannot be read, so every trade pays today's route; without a quote, the pool model.
 */
export const quoteCheckSchema = z.object({
  side: z.enum(["buy", "sell"]),
  sizeUsd: decimal,
  /**
   * Fallback, no quote: the pool model's cost of one swap at the rule's size (constant-product impact on today's reserve
   * of the cost pool plus the network fee, in bps of the size). Set only when no quote was read; the trades pay it then.
   */
  estimatePerLegBps: decimal.nullable(),
  quote: z.discriminatedUnion("status", [quoteReadSchema, quoteNotReadSchema]),
});

export type QuoteCheck = z.infer<typeof quoteCheckSchema>;
