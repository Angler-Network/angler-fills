/** What the matcher reads of a news item. The route's answer and Angler's item both fit it. */
export type MatchableNews = {
  id: number;
  importanceScore: number;
  /** ISO time Angler read the item. The only time that says what the app could have known. */
  ingestedAt: string;
  late: boolean;
};

export type MatchQuery = {
  /** The rule's minimum importance: an item at or above it matches. */
  minImportance: number;
  /** Unix milliseconds. An item ingested at or after it is new. */
  sinceMs: number;
  /** Items that already triggered or were replayed: one trigger per news item. */
  seen: ReadonlySet<number>;
};

function ingestedMs(item: MatchableNews): number {
  return Date.parse(item.ingestedAt);
}

/**
 * The items that match the armed rule, oldest ingest first, then lowest id. A match is at or above the minimum
 * importance, not late, ingested at or after `sinceMs` and not seen. `ingestedAt` decides, never `publishedAt`: a late
 * item reached the app hours after its publisher posted it and never reached Angler's live channels.
 * The cursor is inclusive on purpose: two items can share one millisecond, and the second may arrive after the cursor
 * moved to that millisecond. `seen` keeps the first of them from triggering twice.
 */
export function matchNews<T extends MatchableNews>(items: readonly T[], query: MatchQuery): T[] {
  return items
    .filter(
      (item) =>
        item.importanceScore >= query.minImportance &&
        !item.late &&
        ingestedMs(item) >= query.sinceMs &&
        !query.seen.has(item.id),
    )
    .sort((a, b) => ingestedMs(a) - ingestedMs(b) || a.id - b.id);
}

/** Why an item that was read does not trigger the rule, in words with the two numbers compared. Null when it matches. */
export function rejectionReason(item: MatchableNews, query: MatchQuery): string | null {
  if (query.seen.has(item.id)) return "already checked";
  if (item.late) return "read by Angler long after publication";
  if (item.importanceScore < query.minImportance) {
    return `importance ${item.importanceScore} under ${query.minImportance}`;
  }
  if (ingestedMs(item) < query.sinceMs) return "ingested before you armed";
  return null;
}

/** The newest ingest time of the items read, or the old cursor when there is none or all are older. Items of any importance count. */
export function advanceCursor(sinceMs: number, items: readonly MatchableNews[]): number {
  return items.reduce((newest, item) => Math.max(newest, ingestedMs(item)), sinceMs);
}
