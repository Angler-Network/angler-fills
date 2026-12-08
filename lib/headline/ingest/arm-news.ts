import "server-only";
import { getNews, type NewsItem } from "@/lib/angler/news";
import { collectNews, NEWS_MAX_PAGES } from "@/lib/angler/news-window";
import { coingeckoGet } from "@/lib/coingecko/client";
import { readRecordedManifest } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import { type ArmAnswer, type ArmNews, type ArmQuery } from "@/lib/headline/arm/api";
import { advanceCursor, matchNews } from "@/lib/headline/arm/matcher";
import { HeadlineDataError } from "./data-error";
import { missingCoin, newsOfToken, readHeadlineNews } from "./read-news";
import { readTokenCoin, type TokenRead } from "./read-market";
import { headlineWindow } from "./window";

const MS_PER_MINUTE = 60_000;
const NO_SEEN: ReadonlySet<number> = new Set();

function toArmNews(item: NewsItem): ArmNews {
  const { id, title, url, importanceScore, publishedAt, ingestedAt, late } = item;
  return { id, title, url: url ?? null, importanceScore, publishedAt, ingestedAt, late };
}

/** The token's default pool and listed coin, which are the ones the backtest matches its news on. Throws `HeadlineDataError` without them. */
async function resolveToken(tokenAddress: string, config: AppConfig): Promise<TokenRead> {
  const found = await readTokenCoin(tokenAddress, config, (request, schema) => coingeckoGet(request, schema, config));
  if (found === null) throw new HeadlineDataError("no_pool", "Coingecko lists no pool for this token.");
  if (found.coin === null && tokenAddress !== config.solMint) {
    throw new HeadlineDataError("no_coin", missingCoin(found.token.coinId));
  }
  return found;
}

/**
 * One poll of an armed rule. The first poll (no `since`) reads no news: it checks that the token can be matched to its
 * news at all and returns the server's clock as the cursor, so arming never fires on an item from before it. Each next
 * poll reads the token's news (the pages the recorder reads, at most `NEWS_MAX_PAGES`, so a busy token cannot push items out of the cursor unseen) from `since` minus the lookback (Angler filters on the publication time and an
 * item is ingested after it), keeps the items of the token (`newsOfToken`) and answers with the ones that match.
 * Live only: demo mode replays (`replayNews`).
 */
export async function pollNews(query: ArmQuery, config: AppConfig = getConfig(), now = new Date()): Promise<ArmAnswer> {
  const { token, coin } = await resolveToken(query.token, config);
  if (query.since === undefined) return { asOf: now.toISOString(), cursor: now.toISOString(), items: [] };
  const sinceMs = Date.parse(query.since);
  const from = new Date(sinceMs - config.headline.pollLookbackMinutes * MS_PER_MINUTE);
  const args = { coin: token.symbol, from, to: now };
  const news = await collectNews(args, NEWS_MAX_PAGES, (cursor) => getNews({ ...args, cursor }, config));
  const items = newsOfToken(news.items, token, coin, config);
  const matches = matchNews(items, { minImportance: query.minImportance, sinceMs, seen: NO_SEEN });
  return {
    asOf: now.toISOString(),
    cursor: new Date(advanceCursor(sinceMs, items)).toISOString(),
    items: matches.map(toArmNews),
  };
}

function noMatchText(symbol: string, query: ArmQuery, items: readonly NewsItem[]): string {
  const best = items.filter((item) => !item.late).reduce((top, item) => Math.max(top, item.importanceScore), -1);
  const recorded = best < 0 ? "holds no headline" : `reaches an importance of ${best}`;
  return `No recorded headline about ${symbol} has an importance of ${query.minImportance} or more: the recording ${recorded}. Lower the minimum importance.`;
}

/**
 * The newest recorded headline of the token that matches the rule, as a poll answer. It reads the news the way the
 * backtest does, from the fixtures of the window the recording was made for. Demo mode only.
 */
export async function replayNews(query: ArmQuery, config: AppConfig = getConfig()): Promise<ArmAnswer> {
  const resolved = await resolveToken(query.token, config);
  const recordedAt = new Date((await readRecordedManifest()).recordedAt);
  const news = await readHeadlineNews(resolved.token, resolved.coin, headlineWindow(recordedAt), config);
  if (news.unavailable !== null) throw new HeadlineDataError("no_news", news.unavailable);
  const newest = matchNews(news.items, { minImportance: query.minImportance, sinceMs: 0, seen: NO_SEEN }).at(-1);
  if (newest === undefined)
    throw new HeadlineDataError("no_news", noMatchText(resolved.token.symbol, query, news.items));
  return { asOf: recordedAt.toISOString(), cursor: newest.ingestedAt, items: [toArmNews(newest)] };
}
