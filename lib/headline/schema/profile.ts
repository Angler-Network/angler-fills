import { z } from "zod";
import { solanaAddress } from "@/lib/config/address-list";
import { provenanceSchema } from "@/lib/shared/provenance";
import { IMPORTANCE_MAX } from "../types";

// Query and answer of our own /api/headline/news-profile route. The server builds the answer, the browser parses it with the same schema.

/** Bars of the importance histogram: 10 bars of 10 points each, the last one including 100. */
export const HISTOGRAM_BUCKETS = 10;

export const profileQuerySchema = z.object({
  token: solanaAddress.describe("Mint address of the Solana token whose headlines are counted."),
});

/** How many of the scores have each importance from 0 to 100. A score is rounded down to a whole importance. */
export function importanceCounts(scores: readonly number[]): number[] {
  const counts = Array.from({ length: IMPORTANCE_MAX + 1 }, () => 0);
  for (const score of scores) {
    const index = Math.min(IMPORTANCE_MAX, Math.max(0, Math.floor(score)));
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts;
}

/** Headlines at `minimum` or more, from `importanceCounts`. */
export function countAtOrAbove(byImportance: readonly number[], minimum: number): number {
  return byImportance.slice(Math.max(0, Math.ceil(minimum))).reduce((sum, count) => sum + count, 0);
}

/** How many of the scores fall in each bucket of the 0 to 100 scale, lowest first. */
export function bucketCounts(scores: readonly number[]): number[] {
  const width = IMPORTANCE_MAX / HISTOGRAM_BUCKETS;
  const counts = Array.from({ length: HISTOGRAM_BUCKETS }, () => 0);
  for (const score of scores) {
    const index = Math.min(Math.floor(score / width), HISTOGRAM_BUCKETS - 1);
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts;
}

const tokenCount = z.object({
  address: z.string(),
  symbol: z.string(),
  count: z.number().int(),
  /** A tokenized stock (`TOKENIZED_STOCKS`): its news is the company's. */
  stock: z.boolean(),
  /** The lowest importance the count starts at (the profile's `floor`). */
  fromImportance: z.number().int(),
});

export const newsProfileSchema = z.object({
  /** Angler: the news the counts are of. In demo mode: when the fixtures were recorded. */
  provenance: provenanceSchema,
  token: z.object({ address: z.string(), symbol: z.string() }),
  window: z.object({ from: z.string(), to: z.string() }),
  /** The lowest importance in the counts: 0 live, the importance the demo recorded for in demo mode. */
  floor: z.number().int(),
  /** Headlines linked to the token (its coin, scored at the confidence limit) in the window. */
  total: z.number().int(),
  highest: z.number().int().nullable(),
  /** `bucketCounts` of the linked headlines. */
  buckets: z.array(z.number().int()),
  /** Headlines at each importance from 0 to 100 (index = importance): the page counts what a minimum keeps, exactly. */
  byImportance: z.array(z.number().int()),
  /** Why there is no news to count, when there is none to read. */
  unavailable: z.string().nullable(),
  /** The tokens the page offers, with their headlines in the window, most first. The token on screen is among them when it is one. */
  candidates: z.array(tokenCount),
});

export type NewsProfile = z.infer<typeof newsProfileSchema>;

export function profileUrl(token: string): string {
  return `/api/headline/news-profile?${new URLSearchParams({ token })}`;
}
