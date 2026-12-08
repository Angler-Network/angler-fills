import "server-only";
import { AnglerError } from "@/lib/angler/errors";
import { getNews, normalizeSymbol } from "@/lib/angler/news";
import { collectNews, NEWS_MAX_PAGES, type NewsWindow } from "@/lib/angler/news-window";
import { readRecordedManifest } from "@/lib/coingecko/manifest";
import type { WalletWindow } from "@/lib/coingecko/report-requests";
import type { AppConfig } from "@/lib/config";
import { mapLimit } from "./map-limit";
import type { Latency } from "./latency-schema";

export type NewsRange = { from: Date; to: Date };

/**
 * The window the news is asked for. Live: the report's window. Demo: the window the news was recorded for, because the
 * window is part of the request that names a fixture. A recording without news is a fixture error.
 */
function windowRange(window: WalletWindow): NewsRange {
  return { from: new Date(`${window.from}:00Z`), to: new Date(`${window.to}:00Z`) };
}

async function newsRange(config: AppConfig, window: WalletWindow): Promise<NewsRange> {
  if (!config.demoMode) return windowRange(window);
  const { news } = await readRecordedManifest();
  if (news === null) {
    throw new AnglerError(
      "fixture",
      "fixtures/manifest.json",
      "no recorded news. Run pnpm fixtures:record with ANGLER_API_KEY.",
    );
  }
  return { from: new Date(news.window.from), to: new Date(news.window.to) };
}

export type NewsRead = { range: NewsRange; byCoin: Map<string, NewsWindow> };

/** The news of each distinct symbol, read once, newest page first, for at most `NEWS_MAX_PAGES` pages. */
export async function readNews(symbols: readonly string[], config: AppConfig, window: WalletWindow): Promise<NewsRead> {
  const distinct = [...new Set(symbols.map(normalizeSymbol))];
  // Without a symbol nothing is read, so a recording without news is no obstacle.
  const range = distinct.length === 0 ? windowRange(window) : await newsRange(config, window);
  const windows = await mapLimit(distinct, config.report.concurrency, (coin) =>
    collectNews({ coin, ...range }, NEWS_MAX_PAGES, (cursor) => getNews({ coin, ...range, cursor }, config)),
  );
  return { range, byCoin: new Map(distinct.map((symbol, index) => [symbol, windows[index] as NewsWindow])) };
}

type UnavailableReason = Extract<Latency, { status: "unavailable" }>["reason"];

/** Why the news could not be read, or null when the failure is not about the news and must stop the report. */
export function unavailableReason(error: unknown): UnavailableReason | null {
  if (!(error instanceof AnglerError)) return null;
  if (error.kind === "config") return "no_angler_key";
  return error.kind === "fixture" ? "no_news_recording" : "news_failed";
}
