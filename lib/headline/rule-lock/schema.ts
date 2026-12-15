import { z } from "zod";

const base = {
  /** The JSON text that was hashed, exactly: hash it again to check the memo. */
  document: z.string(),
  /** SHA-256 of the document, lowercase hex. */
  hash: z.string(),
};

/** Whether the rule was fixed on chain before the result was built, and the proof when it was. */
export const ruleLockSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("locked"),
    ...base,
    /** The memo transaction. */
    signature: z.string(),
    /** When the server saw the memo confirmed, before it started the backtest. ISO time. */
    lockedAt: z.string(),
    /** The same rule was locked by an earlier run: its memo is older than this result. */
    reused: z.boolean(),
  }),
  z.object({ status: z.literal("not_locked"), ...base, reason: z.string() }),
]);

export type RuleLock = z.infer<typeof ruleLockSchema>;
