import { z } from "zod";

/** A blockhash lives about 90 seconds: waiting longer for a signature than that only hides an expired transaction. */
const MAX_CONFIRM_SECONDS = 90;

export const swapEnvShape = {
  SWAP_QUOTE_MAX_AGE_SECONDS: z.coerce.number().int().positive(),
  SOLANA_COMMITMENT: z.enum(["confirmed", "finalized"]),
  JUPITER_PRIORITY_LEVEL: z.enum(["medium", "high", "veryHigh"]),
  JUPITER_PRIORITY_MAX_LAMPORTS: z.coerce.number().int().positive(),
  SWAP_CONFIRM_TIMEOUT_SECONDS: z.coerce.number().int().positive().max(MAX_CONFIRM_SECONDS),
  SWAP_CONFIRM_POLL_MS: z.coerce.number().int().positive(),
};

export type SwapSettings = {
  /** A loaded quote cannot be signed after this age. */
  quoteMaxAgeSeconds: number;
  /** Commitment of the preflight when a signed swap is sent, and the level a swap must reach to count as confirmed. */
  commitment: "confirmed" | "finalized";
  /** The priority fee Jupiter puts in the swap transaction: a level, and the most it may cost in lamports. */
  priorityFee: { level: "medium" | "high" | "veryHigh"; maxLamports: number };
  /** After our server sends a signed swap: how long it waits for the commitment, and how often it asks the RPC. */
  confirm: { timeoutSeconds: number; pollMs: number };
};

export function swapSettings(e: z.output<z.ZodObject<typeof swapEnvShape>>): SwapSettings {
  return {
    quoteMaxAgeSeconds: e.SWAP_QUOTE_MAX_AGE_SECONDS,
    commitment: e.SOLANA_COMMITMENT,
    priorityFee: { level: e.JUPITER_PRIORITY_LEVEL, maxLamports: e.JUPITER_PRIORITY_MAX_LAMPORTS },
    confirm: { timeoutSeconds: e.SWAP_CONFIRM_TIMEOUT_SECONDS, pollMs: e.SWAP_CONFIRM_POLL_MS },
  };
}
