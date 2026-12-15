import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { provenanceSchema } from "@/lib/shared/provenance";

// Query and answer of our own GET /api/swap/balance. The server builds the answer, the browser parses it with the same schema.

export const balanceQuerySchema = z.object({ owner: solanaAddress, mint: solanaAddress });

/** What the wallet holds of one token, in integer base units: for SOL its lamports, for any other mint the sum over its token accounts. */
export const balanceAnswerSchema = z.object({
  amount: z.string().regex(/^\d+$/),
  provenance: provenanceSchema,
});

export type BalanceAnswer = z.infer<typeof balanceAnswerSchema>;

export function balanceUrl(owner: string, mint: string): string {
  return `/api/swap/balance?${new URLSearchParams({ owner, mint })}`;
}
