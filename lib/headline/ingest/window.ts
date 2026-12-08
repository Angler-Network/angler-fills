import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/report-requests";

const MS_PER_DAY = 86_400_000;

export type HeadlineWindow = { from: Date; to: Date };

/**
 * The span the news is asked for: the same number of days as the wallet's swaps, ending at `now`. The recorder and the
 * route both use it, because the window is part of the news request and so names its fixture. In demo mode `now` is the
 * time of the recording (`recordedAt` in the manifest).
 */
export function headlineWindow(now: Date): HeadlineWindow {
  return { from: new Date(now.getTime() - WALLET_WINDOW_DAYS * MS_PER_DAY), to: now };
}
