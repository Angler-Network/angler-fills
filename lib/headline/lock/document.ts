import { createHash } from "node:crypto";
import type { Rule } from "@/lib/headline/types";

/** The version of the document's shape: a reader who hashes a document knows which fields it holds. */
const LOCK_VERSION = 1;
const MEMO_PREFIX = "angler-fills rule-lock";

/** What a lock fixes: every parameter of the rule, the length of the data window, and the code that runs it. */
export type LockInput = { rule: Rule; windowDays: number; commit: string | null };

/**
 * The rule as one line of JSON with a fixed key order, so the same rule always gives the same bytes and anyone can hash
 * the text the page shows and get the hash in the memo.
 */
export function lockDocument({ rule, windowDays, commit }: LockInput): string {
  return JSON.stringify({
    v: LOCK_VERSION,
    rule: {
      token: rule.token,
      side: rule.side,
      minImportance: rule.minImportance,
      keyword: rule.keyword,
      sizeUsd: rule.sizeUsd,
      holdingMinutes: rule.holdingMinutes,
      maxCostBps: rule.maxCostBps,
    },
    windowDays,
    commit,
  });
}

/** SHA-256 of the document's UTF-8 bytes, as lowercase hex: what `sha256sum` prints. */
export function lockHash(document: string): string {
  return createHash("sha256").update(document, "utf8").digest("hex");
}

/** The text the memo carries. */
export function memoText(hash: string): string {
  return `${MEMO_PREFIX} v${LOCK_VERSION} sha256:${hash}`;
}
