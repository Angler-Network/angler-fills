import { z } from "zod";
import { TIMELINE_STEPS } from "./timeline";

const marketPriceSchema = z.object({
  price: z.string(),
  rule: z.enum(["prev_close", "own_open", "nearest"]),
  candleTimestamp: z.number().int(),
  ageSeconds: z.number().nullable(),
});

export const timelineStepSchema = z.object({
  key: z.enum(TIMELINE_STEPS),
  at: z.string().nullable(),
  secondsFromPrevious: z.string().nullable(),
  secondsFromPublished: z.string().nullable(),
  price: marketPriceSchema.nullable(),
  moveBps: z.string().nullable(),
});

const median = z.object({ n: z.number().int(), median: z.string().nullable() });

/** The split over the priced trades of a backtest: how long each step took and how much of the move was already in the price. */
export const timelineSummarySchema = z.object({
  /** Seconds from the publisher's time to the time Angler received the item. */
  publishedToReceived: median,
  /** Seconds from the time Angler received the item to the entry price (the close of the entry candle). */
  receivedToEntry: median,
  /** Move since the publisher's time, in bps in the rule's direction, at the time Angler received the item. */
  moveAtReceived: median,
  /** The same at the entry. */
  moveAtEntry: median,
});

export type TimelineSummary = z.infer<typeof timelineSummarySchema>;
