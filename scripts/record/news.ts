import { fetchLive, parseResponse } from "@/lib/angler/client";
import { AnglerError } from "@/lib/angler/errors";
import { writeFixture } from "@/lib/angler/fixtures";
import { type NewsItem, newsPageSchema, newsPageWireSchema, newsRequest, normalizeSymbol } from "@/lib/angler/news";
import { collectNews, NEWS_MAX_PAGES } from "@/lib/angler/news-window";
import type { FixtureManifest } from "@/lib/coingecko/manifest";
import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/report-requests";
import type { AppConfig } from "@/lib/config";
import { NEWS_REQUEST_INTERVAL_MS } from "./criteria";
import { retryOnRateLimit, sleep } from "./retry";

const MS_PER_DAY = 86_400_000;

function isRateLimited(error: unknown): boolean {
  return error instanceof AnglerError && error.kind === "rate_limit";
}

export type RecordedNews = {
  manifest: NonNullable<FixtureManifest["news"]>;
  /** The items of each symbol, as the report reads them back from the fixtures. */
  items: Map<string, NewsItem[]>;
};

/**
 * Up to NEWS_MAX_PAGES pages per distinct demo token symbol, for the same number of days as the wallet's swaps. The window
 * is in the manifest, because the window is part of the request that names a fixture; so is the span each coin's pages
 * really cover, because a busy coin fills its pages before the window starts. Returns null without ANGLER_API_KEY: the
 * rest of the recording stays valid and demo mode answers "no recording" for news. The symbols are the spot screen's
 * and those of the tokens the demo wallet traded, so the latency section finds the news it joins.
 *
 * A failed call throws and stops the whole recording on purpose: the run writes into a staging directory and replaces
 * the published fixtures only when everything succeeded, so the old set stays consistent.
 */
export async function recordNews(
  config: AppConfig,
  fixturesDir: string,
  symbols: string[],
  now: Date,
): Promise<RecordedNews | null> {
  if (config.angler.apiKey === undefined) {
    console.log("ANGLER_API_KEY is empty: the news is not recorded.");
    return null;
  }
  const symbolsOnce = [...new Set(symbols.map(normalizeSymbol))];
  const from = new Date(now.getTime() - WALLET_WINDOW_DAYS * MS_PER_DAY);
  const coins: RecordedNews["manifest"]["coins"] = [];
  const items = new Map<string, NewsItem[]>();
  let calls = 0;
  for (const symbol of symbolsOnce) {
    const loadPage = async (cursor: string | undefined) => {
      if (calls > 0) await sleep(NEWS_REQUEST_INTERVAL_MS);
      calls += 1;
      const request = newsRequest({ coin: symbol, from, to: now, cursor });
      const body = await retryOnRateLimit(() => fetchLive(request, config), isRateLimited);
      const stored = parseResponse(request, newsPageWireSchema, body);
      await writeFixture(request, stored, fixturesDir);
      return parseResponse(request, newsPageSchema, stored);
    };
    const news = await collectNews({ coin: symbol, from, to: now }, NEWS_MAX_PAGES, loadPage);
    coins.push({ symbol, coveredFrom: news.coveredFrom, truncated: news.truncated });
    items.set(symbol, news.items);
    console.log(`News ${symbol}: ${news.items.length} items from ${news.coveredFrom}${news.truncated ? " (cut)" : ""}`);
  }
  return { manifest: { window: { from: from.toISOString(), to: now.toISOString() }, coins }, items };
}
