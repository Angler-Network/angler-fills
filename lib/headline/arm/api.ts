import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { newsArticleSchema } from "@/lib/angler/news/article";
import { digits } from "@/lib/headline/schema/api";
import { ruleSchema } from "@/lib/headline/schema/rule";
import type { Rule } from "@/lib/headline/types";
import { provenanceSchema } from "@/lib/shared/provenance";
import { mainPoolSchema } from "@/lib/pretrade/api";

// Query and answer of our own /api/headline/arm and /api/headline/replay routes. The server builds the answer, the browser parses it with the same schema.

const ARM_PATH = "/api/headline/arm";
const REPLAY_PATH = "/api/headline/replay";
const GUARD_PATH = "/api/headline/guard";

/** What the news of an armed rule depends on. The size, the holding time and the cost limit are the guard's, on the client. */
export const armQuerySchema = z.object({
  token: solanaAddress,
  /** The rule's side. It decides what a match trades, on the client, and not which news matches. */
  side: ruleSchema.shape.side.default("buy"),
  minImportance: digits.pipe(ruleSchema.shape.minImportance),
  /** Only the news whose headline holds this text matches. */
  keyword: ruleSchema.shape.keyword.default(""),
  /** The `cursor` of the last answer: where the read starts, less the lookback. Absent on the first poll, which only sets the cursor. */
  since: z.iso.datetime({ offset: true }).optional(),
  /** The cursor of the first answer: the time of arming. Only an item ingested at or after it can match. Defaults to `since`. */
  after: z.iso.datetime({ offset: true }).optional(),
});

export type ArmQuery = z.infer<typeof armQuerySchema>;

export type PollCursor = { since: string; after: string };

/** The parts of a rule that decide which news matches. */
type ArmRule = Pick<Rule, "token" | "side" | "minImportance" | "keyword">;

function ruleQuery({ token, side, minImportance, keyword }: ArmRule): URLSearchParams {
  return new URLSearchParams({ token, side, minImportance: String(minImportance), keyword });
}

export function armPollUrl(rule: ArmRule, cursor: PollCursor | null): string {
  const query = ruleQuery(rule);
  if (cursor !== null) {
    query.set("since", cursor.since);
    query.set("after", cursor.after);
  }
  return `${ARM_PATH}?${query}`;
}

export function replayUrl(rule: ArmRule): string {
  return `${REPLAY_PATH}?${ruleQuery(rule)}`;
}

const armNewsSchema = newsArticleSchema.extend({ importanceScore: z.number(), late: z.boolean() });

export type ArmNews = z.infer<typeof armNewsSchema>;

export const armAnswerSchema = z.object({
  /**
   * Angler news: when the server read it. In a replay: when the fixtures were recorded. Null for the first poll, which
   * reads no news and only sets the cursor.
   */
  provenance: provenanceSchema.nullable(),
  /** Send it back as `since`. The newest ingest time of the token's news, or the time of the first poll. */
  cursor: z.string(),
  /** The pages ran out before the window did: the news may be incomplete. */
  truncated: z.boolean(),
  /** Items that match the rule, oldest ingest first. Never late, never below the importance. A poll reads back over the lookback, so an item can come again: the seen set stops a second trigger. */
  items: z.array(armNewsSchema),
  /** The newest headlines of the token that were read, of any importance, so the page can say why each did not match. */
  recent: z.array(armNewsSchema),
});

/** How many of the newest headlines a poll answers with: the armed panel lists them. */
export const RECENT_HEADLINES = 5;

export type ArmAnswer = z.infer<typeof armAnswerSchema>;

/** What the guard needs besides the quote: the token's pool and the prices of USDC and SOL. A price Coingecko does not give is null. */
export const guardInputsSchema = mainPoolSchema.extend({
  /** `NETWORK_FEE_ESTIMATE_LAMPORTS`, from configuration. */
  networkFeeLamports: z.number().int().nonnegative(),
  /**
   * The pool the cost and the thin-liquidity check are measured on: the deepest credible pool of the token, as in the
   * backtest (`deepestPool`). Null when no pool qualifies: the main pool is then used.
   */
  costPool: z
    .object({ address: z.string(), name: z.string(), dex: z.string().nullable(), reserveInUsd: z.string().nullable() })
    .nullable(),
  /** USD of the reference quote a swap's cost is measured against (`QUOTE_REFERENCE_USD`). */
  quoteReferenceUsd: z.string(),
  /** Coingecko USD price of USDC, the token an armed rule pays with. */
  payPriceUsd: z.string().nullable(),
  solPriceUsd: z.string().nullable(),
});

export type GuardInputs = z.infer<typeof guardInputsSchema>;

export function guardUrl(token: string): string {
  return `${GUARD_PATH}?${new URLSearchParams({ token })}`;
}
