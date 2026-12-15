import { z } from "zod";

/**
 * What a report build is doing, as the page asks for it while it waits. Every count is of work that happened: a step
 * the build has not reached has no count, and `idle` says no build of the wallet is running.
 */
export const reportProgressSchema = z.object({
  step: z.enum(["idle", "trades", "fees", "market", "news"]),
  /** Swaps read from Coingecko, anomalous ones left out. Null until the trades are read. */
  tradesRead: z.number().int().nullable(),
  /** Transactions whose network fee was asked of the Solana RPC so far, of `feesTotal`. */
  feesRead: z.number().int(),
  feesTotal: z.number().int().nullable(),
  /** Swaps whose market data has been read, of `tradesRead`. */
  swapsPriced: z.number().int(),
});

export type ReportProgress = z.infer<typeof reportProgressSchema>;

export const IDLE_PROGRESS: ReportProgress = {
  step: "idle",
  tradesRead: null,
  feesRead: 0,
  feesTotal: null,
  swapsPriced: 0,
};

export const reportProgressUrl = (wallet: string): string => `/api/report-progress/${encodeURIComponent(wallet)}`;
