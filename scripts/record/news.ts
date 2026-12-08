import { fetchLive, parseResponse } from "@/lib/angler/client";
import { AnglerError } from "@/lib/angler/errors";
import { writeFixture } from "@/lib/angler/fixtures";
import { newsPageSchema, newsPageWireSchema, newsRequest } from "@/lib/angler/news";
import type { FixtureManifest } from "@/lib/coingecko/manifest";
import { WALLET_WINDOW_DAYS } from "@/lib/coingecko/report-requests";
import type { AppConfig } from "@/lib/config";
import { NEWS_REQUEST_INTERVAL_MS } from "./criteria";
import { retryOnRateLimit, sleep } from "./retry";

const MS_PER_DAY = 86_400_000;

function isRateLimited(error: unknown): boolean {
  return error instanceof AnglerError && error.kind === "rate_limit";
}

/**
 * One news call per distinct demo token symbol, for the same number of days as the wallet's swaps. The window is in the
 * manifest, because the window is part of the request that names a fixture. Returns null without ANGLER_API_KEY: the
 * rest of the recording stays valid and demo mode answers "no recording" for news.
 */
export async function recordNews(
  config: AppConfig,
  fixturesDir: string,
  symbols: string[],
  now: Date,
): Promise<FixtureManifest["news"]> {
  if (config.angler.apiKey === undefined) {
    console.log("ANGLER_API_KEY is empty: the news is not recorded.");
    return null;
  }
  const coins = [...new Set(symbols)];
  const from = new Date(now.getTime() - WALLET_WINDOW_DAYS * MS_PER_DAY);
  for (const [index, coin] of coins.entries()) {
    if (index > 0) await sleep(NEWS_REQUEST_INTERVAL_MS);
    const request = newsRequest({ coin, from, to: now });
    const body = await retryOnRateLimit(() => fetchLive(request, config), isRateLimited);
    const stored = parseResponse(request, newsPageWireSchema, body);
    const page = parseResponse(request, newsPageSchema, stored);
    await writeFixture(request, stored, fixturesDir);
    console.log(
      `News ${coin}: ${page.items.length} items${page.nextCursor === null ? "" : " (more pages not recorded)"}`,
    );
  }
  return { window: { from: from.toISOString(), to: now.toISOString() }, coins };
}
