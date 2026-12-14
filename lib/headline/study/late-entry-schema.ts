import { z } from "zod";

const point = z.object({ candleTime: z.number().int(), price: z.string() });

/**
 * One headline in both scenarios: the same exit, the entry at the first eligible close (the close of the first candle that
 * opens at or after Angler read the news) and the entry `delayMinutes` later.
 */
const lateEntryRowSchema = z.object({
  newsId: z.string(),
  entry: point,
  late: point,
  exit: point,
  /** Gross move in the rule's direction, bps, unrounded: the same formula as the trade's `grossReturn`, times 10,000. */
  grossAtReceiptBps: z.string(),
  grossLateBps: z.string(),
});

/**
 * Why a priced headline is in neither group: no usable candle opens exactly `delayMinutes` after the entry candle, or that
 * candle opens at or after the exit candle, so the late entry would hold nothing.
 */
const excludedReason = z.enum(["no_candle", "not_before_exit"]);

export const lateEntrySchema = z.object({
  delayMinutes: z.number().int(),
  /** Trades with an entry and an exit price, whatever their status. */
  priced: z.number().int(),
  /** Of those, the trades the rule did not take (blocked by cost or by the edge check). */
  blocked: z.number().int(),
  /** Headlines in both groups. */
  compared: z.number().int(),
  excluded: z.object({
    n: z.number().int(),
    items: z.array(z.object({ newsId: z.string(), reason: excludedReason })),
  }),
  /**
   * Seconds from the trade's `ingestedAt` to the close of its entry candle (its start + one minute), over the `priced`
   * trades: `spreadOf` median (4 places) and the largest. Null with none.
   */
  readToFirstCloseSeconds: z.object({
    n: z.number().int(),
    median: z.string().nullable(),
    max: z.number().int().nullable(),
  }),
  /** `spreadOf` medians of the compared headlines, 4 places. Null with none. */
  medianAtReceiptBps: z.string().nullable(),
  medianLateBps: z.string().nullable(),
  /** Late median minus the first-eligible-close median: not the median of each headline's change. */
  differenceOfMediansBps: z.string().nullable(),
  /** Compared headlines whose gross is above zero in one scenario and below zero in the other. A zero flips nothing. */
  flipped: z.number().int(),
  rows: z.array(lateEntryRowSchema),
});

export type LateEntry = z.infer<typeof lateEntrySchema>;
export type LateEntryRow = LateEntry["rows"][number];
