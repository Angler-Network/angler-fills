import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { optionalText, positiveIntMax } from "@/lib/config/env-parsers";

const SECRET_KEY_BYTES = 64;
const MAX_LOCKS_PER_DAY = 10_000;
const MAX_CONFIRM_SECONDS = 90;

/** A keypair as `solana-keygen` writes it: a JSON array of 64 bytes. Blank: no key, and no rule is locked. */
const secretKey = optionalText.pipe(
  z
    .string()
    .transform((text, context) => {
      try {
        return JSON.parse(text) as unknown;
      } catch {
        context.addIssue({ code: "custom", message: "a JSON array of 64 bytes" });
        return z.NEVER;
      }
    })
    .pipe(z.array(z.number().int().min(0).max(255)).length(SECRET_KEY_BYTES))
    .optional(),
);

export const ruleLockEnvShape = {
  RULE_LOCK_SIGNER_KEY: secretKey,
  RULE_LOCK_MEMO_PROGRAM: solanaAddress,
  RULE_LOCK_MAX_PER_DAY: positiveIntMax(MAX_LOCKS_PER_DAY),
  RULE_LOCK_CONFIRM_SECONDS: positiveIntMax(MAX_CONFIRM_SECONDS),
};

export type RuleLockSettings = {
  /** The secret key of the server wallet that pays for the memos. Undefined: no rule is locked, and the page says so. */
  signerKey: readonly number[] | undefined;
  memoProgram: string;
  /** New locks a server writes in one UTC day at most: each costs a network fee. A rule locked before is reused, free. */
  maxPerDay: number;
  /** How long the backtest waits for the memo to be confirmed before it shows the result as not locked. */
  confirmSeconds: number;
};

export function ruleLockSettings(e: z.output<z.ZodObject<typeof ruleLockEnvShape>>): RuleLockSettings {
  return {
    signerKey: e.RULE_LOCK_SIGNER_KEY,
    memoProgram: e.RULE_LOCK_MEMO_PROGRAM,
    maxPerDay: e.RULE_LOCK_MAX_PER_DAY,
    confirmSeconds: e.RULE_LOCK_CONFIRM_SECONDS,
  };
}
