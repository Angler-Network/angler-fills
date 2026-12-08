import { z } from "zod";
import { digits, tokenParam } from "@/lib/headline/api";
import { ruleSchema } from "@/lib/headline/rule";
import { mainPoolSchema } from "@/lib/pretrade/api";

// Query and answer of our own /api/headline/arm and /api/headline/replay routes. The server builds the answer, the browser parses it with the same schema.

export const ARM_PATH = "/api/headline/arm";
export const REPLAY_PATH = "/api/headline/replay";
export const GUARD_PATH = "/api/headline/guard";

/** What the news of an armed rule depends on. The size, the holding time and the cost limit are the guard's, on the client. */
export const armQuerySchema = z.object({
  token: tokenParam,
  minImportance: digits.pipe(ruleSchema.shape.minImportance),
  /** The `cursor` of the last answer. Absent on the first poll, which only sets the cursor. */
  since: z.iso.datetime({ offset: true }).optional(),
});

export type ArmQuery = z.infer<typeof armQuerySchema>;

export function armPollUrl(token: string, minImportance: number, since: string | null): string {
  const query = new URLSearchParams({ token, minImportance: String(minImportance) });
  if (since !== null) query.set("since", since);
  return `${ARM_PATH}?${query}`;
}

export function replayUrl(token: string, minImportance: number): string {
  return `${REPLAY_PATH}?${new URLSearchParams({ token, minImportance: String(minImportance) })}`;
}

export const armNewsSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  url: z.string().nullable(),
  importanceScore: z.number(),
  publishedAt: z.string(),
  ingestedAt: z.string(),
  late: z.boolean(),
});

export type ArmNews = z.infer<typeof armNewsSchema>;

export const armAnswerSchema = z.object({
  /** ISO time the server read the news. In a replay: when the fixtures were recorded. */
  asOf: z.string(),
  /** Send it back as `since`. The newest ingest time of the token's news, or the time of the first poll. */
  cursor: z.string(),
  /** New items that match the rule, oldest ingest first. Never late, never below the importance. */
  items: z.array(armNewsSchema),
});

export type ArmAnswer = z.infer<typeof armAnswerSchema>;

/** What the guard needs besides the quote: the token's pool and the prices of USDC and SOL. A price Coingecko does not give is null. */
export const guardInputsSchema = mainPoolSchema.extend({
  /** `NETWORK_FEE_ESTIMATE_LAMPORTS`, from configuration. */
  networkFeeLamports: z.number().int().nonnegative(),
  /** Coingecko USD price of USDC, the token an armed rule pays with. */
  payPriceUsd: z.string().nullable(),
  solPriceUsd: z.string().nullable(),
});

export type GuardInputs = z.infer<typeof guardInputsSchema>;

export function guardUrl(token: string): string {
  return `${GUARD_PATH}?${new URLSearchParams({ token })}`;
}
