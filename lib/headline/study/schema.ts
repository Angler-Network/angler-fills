import { z } from "zod";

const spread = z.object({
  n: z.number().int(),
  median: z.string().nullable(),
  q1: z.string().nullable(),
  q3: z.string().nullable(),
});

/** The move of the price, in bps, a number of minutes after the entry. */
const horizonSpread = spread.extend({ minutes: z.number().int() });

const moves = z.object({
  /** Headlines with an entry price. */
  priced: z.number().int(),
  byHorizon: z.array(horizonSpread),
});

export const studySchema = z.object({
  /** Both legs of the rule's size, as the cost gate reads it (bps). */
  roundTripBps: z.string(),
  all: moves,
  /** By importance, from the rule's minimum up. `to` is the last importance of the bucket, null for the last one. */
  buckets: z.array(moves.extend({ from: z.number().int(), to: z.number().int().nullable() })),
  /** The move at every step of the path, from the entry to the longest horizon. */
  path: z.array(horizonSpread),
});

export type Study = z.infer<typeof studySchema>;

/** One minute candle as the page draws it: time (unix seconds), open, high, low, close. For a picture, not for a sum. */
export const chartCandleSchema = z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]);

export const tradeChartsSchema = z.record(z.string(), z.array(chartCandleSchema));

export type TradeCharts = z.infer<typeof tradeChartsSchema>;
