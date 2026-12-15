import { headlineFields } from "@/lib/angler/news/article";
import "server-only";
import { anglerProvenance } from "@/lib/angler/provenance";
import { newsWithKeyword } from "@/lib/angler/news/keyword";
import { getNews, type NewsItem } from "@/lib/angler/news/news";
import { NEWS_MAX_PAGES } from "@/lib/angler/news/news-pages";
import { collectNews } from "@/lib/angler/news/news-window";
import { coingeckoGet } from "@/lib/coingecko/client";
import { readRecordedManifest } from "@/lib/coingecko/recording/manifest";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { type ArmAnswer, type ArmNews, type ArmQuery, RECENT_HEADLINES } from "@/lib/headline/arm/api";
import { advanceCursor, matchNews } from "@/lib/headline/arm/poll/matcher";
import { armCaches, getUnlessLimited } from "./arm-cache";
import { HeadlineDataError } from "../../ingest/data-error";
import { missingCoin, newsFilter, newsOfToken, readHeadlineNews } from "../../ingest/read-news";
import { demoStockUnrecorded } from "../../ingest/backtest/stock-demo";
import { readTokenCoin, type TokenRead } from "../../ingest/read-market";
import { headlineWindow } from "../../ingest/window";
import { MS_PER_MINUTE } from "@/lib/shared/time";

const NO_SEEN: ReadonlySet<number> = new Set();

function toArmNews(item: NewsItem, symbol: string): ArmNews {
  const { id, url, importanceScore, publishedAt, ingestedAt, late } = item;
  return { id, ...headlineFields(item, symbol), url: url ?? null, importanceScore, publishedAt, ingestedAt, late };
}

/** The newest headlines read, newest first, of any importance. */
function recentOf(items: readonly NewsItem[], symbol: string): ArmNews[] {
  return [...items]
    .sort((a, b) => Date.parse(b.ingestedAt) - Date.parse(a.ingestedAt) || b.id - a.id)
    .slice(0, RECENT_HEADLINES)
    .map((item) => toArmNews(item, symbol));
}

/** The token's default pool and listed coin, which are the ones the backtest matches its news on. Throws `HeadlineDataError` without them. */
export async function resolveToken(tokenAddress: string, config: AppConfig): Promise<TokenRead> {
  const found = await getUnlessLimited(armCaches(config).tokens, tokenAddress, () =>
    readTokenCoin(tokenAddress, config, (request, schema) => coingeckoGet(request, schema, config)),
  );
  if (found === null) throw new HeadlineDataError("no_pool", "Coingecko lists no pool for this token.");
  if (found.coin === null && tokenAddress !== config.solMint && found.token.stock === undefined) {
    throw new HeadlineDataError("no_coin", missingCoin(found.token.coinId));
  }
  return found;
}

/**
 * One poll of an armed rule. The first poll (no `since`) reads no news: it checks that the token can be matched to its
 * news at all and returns the server's clock as the cursor, so arming never fires on an item from before it.
 *
 * Each next poll reads the token's news from `since` minus the lookback on every poll, because Angler can show an item
 * after a poll has already seen a later one (Angler also filters on the publication time, and an item is ingested after
 * it). The read follows `next_cursor` for at most `NEWS_MAX_PAGES` pages and says when that cut it (`truncated`). An item
 * matches when it was ingested at or after `after`, the time of arming, so the lookback never reaches back before it; an
 * item that comes in two polls is stopped by the client's seen set. Both times are held to no older than the lookback, so
 * the caller cannot widen the read. Live only: demo mode replays (`replayNews`).
 */
export async function pollNews(query: ArmQuery, config: AppConfig = getConfig(), now = new Date()): Promise<ArmAnswer> {
  const { token, coin } = await resolveToken(query.token, config);
  const asOf = now.toISOString();
  if (query.since === undefined) return { provenance: null, cursor: asOf, truncated: false, items: [], recent: [] };
  const provenance = anglerProvenance(config, now);
  const lookbackMs = config.headline.pollLookbackMinutes * MS_PER_MINUTE;
  const oldest = now.getTime() - lookbackMs;
  const sinceMs = Math.max(Date.parse(query.since), oldest);
  const afterMs = Math.max(Date.parse(query.after ?? query.since), oldest);
  const args = { ...newsFilter(token), from: new Date(sinceMs - lookbackMs), to: now };
  const news = await collectNews(args, NEWS_MAX_PAGES, (cursor) => getNews({ ...args, cursor }, config));
  const items = newsWithKeyword(newsOfToken(news.items, token, coin, config), query.keyword);
  const matches = matchNews(items, { minImportance: query.minImportance, sinceMs: afterMs, seen: NO_SEEN });
  return {
    provenance,
    cursor: new Date(advanceCursor(sinceMs, items)).toISOString(),
    truncated: news.truncated,
    items: matches.map((item) => toArmNews(item, token.symbol)),
    recent: recentOf(items, token.symbol),
  };
}

function noMatchText(symbol: string, query: ArmQuery, items: readonly NewsItem[]): string {
  const best = items.filter((item) => !item.late).reduce((top, item) => Math.max(top, item.importanceScore), -1);
  const recorded = best < 0 ? "holds no headline" : `reaches an importance of ${best}`;
  const keyword = query.keyword === "" ? "" : ` with "${query.keyword}" in its headline`;
  return `No recorded headline about ${symbol}${keyword} has an importance of ${query.minImportance} or more: the recording ${recorded}. Lower the minimum importance.`;
}

/**
 * The newest recorded headline of the token that matches the rule, as a poll answer. It reads the news the way the
 * backtest does, from the fixtures of the window the recording was made for. Demo mode only.
 */
export async function replayNews(query: ArmQuery, config: AppConfig = getConfig()): Promise<ArmAnswer> {
  await demoStockUnrecorded(query.token, config);
  const resolved = await resolveToken(query.token, config);
  const recordedAt = new Date((await readRecordedManifest()).recordedAt);
  const news = await readHeadlineNews(resolved.token, resolved.coin, headlineWindow(recordedAt), config, undefined, {
    keyword: query.keyword,
  });
  if (news.unavailable !== null) throw new HeadlineDataError("no_news", news.unavailable);
  const newest = matchNews(news.items, { minImportance: query.minImportance, sinceMs: 0, seen: NO_SEEN }).at(-1);
  if (newest === undefined)
    throw new HeadlineDataError("no_news", noMatchText(resolved.token.symbol, query, news.items));
  return {
    provenance: anglerProvenance(config, recordedAt),
    cursor: newest.ingestedAt,
    truncated: news.truncated,
    items: [toArmNews(newest, resolved.token.symbol)],
    recent: [],
  };
}
