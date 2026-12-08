import { isAddress } from "@solana/kit";
import { z } from "zod";
import { fitsU64 } from "@/lib/base-units";
import { BPS_SCALE } from "@/lib/money";
import { MAX_SLIPPAGE_BPS, MIN_SLIPPAGE_BPS } from "@/lib/swap/slippage";
import { quoteSchema } from "./schema";

const mint = z.string().refine((value): boolean => isAddress(value), "a Solana address");

/** Query of our own GET /api/swap/quote. A missing slippageBps is Auto: Jupiter picks its default. */
export const quoteRequestSchema = z
  .object({
    inputMint: mint,
    outputMint: mint,
    amount: z
      .string()
      .regex(/^[1-9]\d*$/, "positive integer base units")
      .refine(fitsU64, "an amount that fits in a u64"),
    slippageBps: z.coerce.number().int().min(MIN_SLIPPAGE_BPS).max(MAX_SLIPPAGE_BPS).optional(),
  })
  .refine((request) => request.inputMint !== request.outputMint, "input and output must differ");

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

// Jupiter's rounding of the minimum received differs by a base unit or so; one basis point covers it and still rejects a tampered value.
const ROUNDING_TOLERANCE_BPS = 1;

/**
 * The quote arrives from the browser, so it is not trusted: it must be one our own quote route could have
 * produced. Jupiter builds the swap from `otherAmountThreshold`, so a threshold of 0 would sign away the whole output.
 */
const signableQuoteSchema = quoteSchema
  .refine((quote) => quote.swapMode === "ExactIn", "only ExactIn quotes are swapped")
  .refine(
    (quote) => quote.slippageBps >= MIN_SLIPPAGE_BPS && quote.slippageBps <= MAX_SLIPPAGE_BPS,
    "slippage outside the allowed range",
  )
  .refine(
    (quote) =>
      BigInt(quote.otherAmountThreshold) <= BigInt(quote.outAmount) &&
      BigInt(quote.otherAmountThreshold) >=
        (BigInt(quote.outAmount) * BigInt(BPS_SCALE - quote.slippageBps - ROUNDING_TOLERANCE_BPS)) / BigInt(BPS_SCALE),
    "minimum received does not match the output and the slippage",
  );

/** Body of our own POST /api/swap/transaction: the quote the user saw and the wallet that signs. */
export const transactionRequestSchema = z.object({
  quote: signableQuoteSchema,
  userPublicKey: mint,
});

export type TransactionRequest = z.infer<typeof transactionRequestSchema>;
