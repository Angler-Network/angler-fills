import "server-only";
import { AnglerError } from "@/lib/angler/errors";
import { getNews, normalizeSymbol } from "@/lib/angler/news/news";
import { NEWS_MAX_PAGES } from "@/lib/angler/news/news-pages";
import { collectNews, type NewsWindow } from "@/lib/angler/news/news-window";
import { readRecordedManifest } from "@/lib/coingecko/recording/manifest";
import type { WalletWindow } from "@/lib/coingecko/endpoints/report-requests";
import type { AppConfig } from "@/lib/config/config";
import { mapLimit } from "@/lib/shared/async/map-limit";
import type { Latency, UnreadReason } from "../../schema/latency-schema";

type NewsRange = { from: Date; to: Date };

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

export type NewsRead = {
  range: NewsRange;
  byCoin: Map<string, NewsWindow>;
  /** The coins asked for and not read, with why. A coin is in `byCoin` or here, never both. */
  unread: Map<string, UnreadReason>;
};

function unreadReason(error: AnglerError): UnreadReason {
  if (error.kind === "rate_limit") return "rate_limited";
  return error.kind === "fixture" ? "not_recorded" : "failed";
}

/** The failure that names the section's reason when no coin was read: one kind says itself, a mix is a plain failure. */
function representative(failures: readonly AnglerError[]): AnglerError {
  const [first] = failures as [AnglerError, ...AnglerError[]];
  if (failures.every((failure) => failure.kind === first.kind)) return first;
  return failures.find((failure) => failure.kind !== "fixture" && failure.kind !== "config") ?? first;
}

/** The report's Angler calls are spent. */
class BudgetSpent extends Error {}

/**
 * The news of each distinct symbol, read once, newest page first, for at most `NEWS_MAX_PAGES` pages. A coin that fails
 * does not stop the others: it is listed in `unread`. Each page call takes one call from the budget, checked before
 * the call, so what one coin does not use stays for the next. A coin that meets an empty budget is listed as
 * `over_budget`. After a rate limit no new coin starts. Only when no coin could be read is the failure thrown, so the
 * section says why.
 */
export async function readNews(symbols: readonly string[], config: AppConfig, window: WalletWindow): Promise<NewsRead> {
  const distinct = [...new Set(symbols.map(normalizeSymbol))];
  // Without a symbol nothing is read, so a recording without news is no obstacle.
  const range = distinct.length === 0 ? windowRange(window) : await newsRange(config, window);
  const byCoin = new Map<string, NewsWindow>();
  const unread = new Map<string, UnreadReason>();
  const failures: AnglerError[] = [];
  let callsLeft = config.report.latencyNewsMaxCalls;
  let rateLimited = false;
  await mapLimit(distinct, config.report.latencyNewsConcurrency, async (coin) => {
    if (rateLimited) {
      unread.set(coin, "rate_limited");
      return;
    }
    try {
      byCoin.set(
        coin,
        await collectNews({ coin, ...range }, NEWS_MAX_PAGES, (cursor) => {
          if (callsLeft < 1) throw new BudgetSpent();
          callsLeft -= 1;
          return getNews({ coin, ...range, cursor }, config);
        }),
      );
    } catch (error) {
      if (error instanceof BudgetSpent) {
        unread.set(coin, "over_budget");
        return;
      }
      if (!(error instanceof AnglerError)) throw error;
      rateLimited ||= error.kind === "rate_limit";
      unread.set(coin, unreadReason(error));
      failures.push(error);
    }
  });
  if (byCoin.size === 0 && failures.length > 0) throw representative(failures);
  return { range, byCoin, unread };
}

type UnavailableReason = Extract<Latency, { status: "unavailable" }>["reason"];

/** Why the news could not be read, or null when the failure is not about the news and must stop the report. */
export function unavailableReason(error: unknown): UnavailableReason | null {
  if (!(error instanceof AnglerError)) return null;
  if (error.kind === "config") return "no_angler_key";
  return error.kind === "fixture" ? "no_news_recording" : "news_failed";
}
