import { fetchLive, parseResponse } from "@/lib/angler/client";
import { AnglerError } from "@/lib/angler/errors";
import { writeFixture } from "@/lib/angler/fixtures";
import {
  type NewsArgs,
  type NewsItem,
  type NewsPage,
  newsPageSchema,
  newsPageWireSchema,
  newsRequest,
  normalizeSymbol,
} from "@/lib/angler/news/news";
import { NEWS_MAX_PAGES } from "@/lib/angler/news/news-pages";
import { collectNews } from "@/lib/angler/news/news-window";
import type { FixtureManifest } from "@/lib/coingecko/recording/manifest";
import type { AppConfig } from "@/lib/config/config";
import { headlineWindow } from "@/lib/headline/ingest/window";
import { NEWS_REQUEST_INTERVAL_MS } from "../criteria";
import { retryOnRateLimit, sleep } from "../retry";

function isRateLimited(error: unknown): boolean {
  return error instanceof AnglerError && error.kind === "rate_limit";
}

/**
 * Reads one news page live and writes it as a fixture, spacing the calls and waiting out a rate limit. A failed call
 * throws: the run writes into a staging directory, so a failure leaves the published fixtures as they were. With no
 * directory it only reads, to look at the news before recording it.
 */
export function recordedNewsLoader(
  config: AppConfig,
  fixturesDir: string | null,
): (args: NewsArgs) => Promise<NewsPage> {
  let calls = 0;
  return async (args) => {
    if (calls > 0) await sleep(NEWS_REQUEST_INTERVAL_MS);
    calls += 1;
    const request = newsRequest(args);
    const body = await retryOnRateLimit(() => fetchLive(request, config), isRateLimited);
    const stored = parseResponse(request, newsPageWireSchema, body);
    if (fixturesDir !== null) await writeFixture(request, stored, fixturesDir);
    return parseResponse(request, newsPageSchema, stored);
  };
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
  const { from, to } = headlineWindow(now);
  const coins: RecordedNews["manifest"]["coins"] = [];
  const items = new Map<string, NewsItem[]>();
  const load = recordedNewsLoader(config, fixturesDir);
  for (const symbol of symbolsOnce) {
    const news = await collectNews({ coin: symbol, from, to }, NEWS_MAX_PAGES, (cursor) =>
      load({ coin: symbol, from, to, cursor }),
    );
    coins.push({ symbol, coveredFrom: news.coveredFrom, truncated: news.truncated });
    items.set(symbol, news.items);
    console.log(`News ${symbol}: ${news.items.length} items from ${news.coveredFrom}${news.truncated ? " (cut)" : ""}`);
  }
  return { manifest: { window: { from: from.toISOString(), to: to.toISOString() }, coins }, items };
}
