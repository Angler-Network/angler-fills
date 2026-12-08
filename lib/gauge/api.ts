import { isAddress } from "@solana/kit";
import { z } from "zod";

// Query and answer of our own /api/gauge route. The server builds the answer, the browser parses it with the same schema.

export const gaugeQuerySchema = z.object({
  token: z.string().refine((value): boolean => isAddress(value), "a Solana address"),
});

const asOf = z.string();

const newestNewsSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  url: z.string().nullable(),
  importanceScore: z.number().int(),
  publishedAt: z.string(),
  ingestedAt: z.string(),
});

const settingsSchema = z.object({
  horizonMinutes: z.number().int(),
  minMoveBps: z.string(),
  importanceBand: z.number().int(),
  liquidityBand: z.string(),
  minSample: z.number().int(),
});

/** Why the news could not be read. The same three causes as the report's latency section. */
export const NEWS_UNAVAILABLE_REASONS = ["no_angler_key", "no_news_recording", "news_failed"] as const;

const newestFields = {
  asOf,
  symbol: z.string(),
  newest: newestNewsSchema,
  /** Seconds from the ingest of the newest item to `asOf`. */
  ageSeconds: z.number().int().nonnegative(),
};

export const gaugeSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    ...newestFields,
    /** True in demo mode: `asOf` is the time of the recording, and the age is the age then. */
    recorded: z.boolean(),
    /** Past items with a price at this age, and the tokens they are about. */
    sample: z.object({
      size: z.number().int().nonnegative(),
      tokens: z.array(z.object({ mint: z.string(), symbol: z.string() })),
    }),
    /** Decimal from 0 to 1. Null when the sample is below `settings.minSample`. */
    medianShare: z.string().nullable(),
    settings: settingsSchema,
  }),
  /** The newest news is older than the horizon: the move it started is over, so no sample is read. */
  z.object({ status: z.literal("past_horizon"), ...newestFields, horizonMinutes: z.number().int() }),
  z.object({
    status: z.literal("no_news"),
    asOf,
    symbol: z.string(),
    reason: z.enum(["no_listed_coin", "none_in_window"]),
    windowFrom: z.string(),
  }),
  z.object({ status: z.literal("no_pool"), asOf }),
  z.object({ status: z.literal("news_unavailable"), asOf, reason: z.enum(NEWS_UNAVAILABLE_REASONS) }),
]);

export type Gauge = z.infer<typeof gaugeSchema>;
export type GaugeReady = Extract<Gauge, { status: "ready" }>;

export function gaugeUrl(token: string): string {
  return `/api/gauge?${new URLSearchParams({ token })}`;
}
