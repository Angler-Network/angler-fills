import { isAddress } from "@solana/kit";
import { z } from "zod";
import { MAX_SLIPPAGE_BPS, MIN_SLIPPAGE_BPS } from "@/lib/swap/slippage";
import { quoteSchema } from "./schema";

const mint = z.string().refine((value): boolean => isAddress(value), "a Solana address");

/** Query of our own GET /api/swap/quote. A missing slippageBps is Auto: Jupiter picks its default. */
export const quoteRequestSchema = z
  .object({
    inputMint: mint,
    outputMint: mint,
    amount: z.string().regex(/^[1-9]\d*$/, "positive integer base units"),
    slippageBps: z.coerce.number().int().min(MIN_SLIPPAGE_BPS).max(MAX_SLIPPAGE_BPS).optional(),
  })
  .refine((request) => request.inputMint !== request.outputMint, "input and output must differ");

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

/** Body of our own POST /api/swap/transaction: the quote the user saw and the wallet that signs. */
export const transactionRequestSchema = z.object({
  quote: quoteSchema,
  userPublicKey: mint,
});

export type TransactionRequest = z.infer<typeof transactionRequestSchema>;
