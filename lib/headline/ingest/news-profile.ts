import "server-only";
import { anglerProvenance } from "@/lib/angler/provenance";
import { readRecordedBacktestTokens } from "@/lib/coingecko/recording/manifest";
import { type AppConfig, getConfig } from "@/lib/config/config";
import { bucketCounts, importanceCounts, type NewsProfile } from "@/lib/headline/schema/profile";
import { stockOfMint } from "@/lib/headline/stocks";
import { shortAddress } from "@/lib/solana/tokens";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TtlCache } from "@/lib/shared/async/ttl-cache";
import { readsWithin } from "./reads-within";
import { armCaches, getUnlessLimited, refreshUnlessLimited } from "../arm/poll/arm-cache";
import { resolveToken } from "../arm/poll/arm-news";
import { HeadlineDataError } from "./data-error";
import { readHeadlineNews } from "./read-news";
import { profileRecording } from "./backtest/recording";
import { backtestWindow } from "./window";

type Core = Omit<NewsProfile, "candidates">;

async function readCore(address: string, config: AppConfig, now: Date): Promise<Core> {
  const { asOf, newsMinImportance, unavailable } = await profileRecording(address, config, now);
  const window = backtestWindow(asOf, config.headline.newsDays);
  const empty = (reason: string, symbol = shortAddress(address)): Core => ({
    provenance: anglerProvenance(config, asOf),
    token: { address, symbol },
    window: { from: window.from.toISOString(), to: window.to.toISOString() },
    floor: newsMinImportance,
    total: 0,
    highest: null,
    buckets: bucketCounts([]),
    byImportance: importanceCounts([]),
    unavailable: reason,
  });
  // A token the demo did not record is not looked up: its pool has no recording either.
  if (unavailable !== undefined) return empty(unavailable);
  let found;
  try {
    found = await resolveToken(address, config);
  } catch (error) {
    if (error instanceof HeadlineDataError) return empty(error.message);
    throw error;
  }
  const news = await readHeadlineNews(found.token, found.coin, window, config, undefined, {
    minImportance: newsMinImportance,
    maxPages: config.headline.newsMaxPages,
  });
  if (news.unavailable !== null) return empty(news.unavailable, found.token.symbol);
  const scores = news.items.map((item) => item.importanceScore);
  return {
    ...empty("", found.token.symbol),
    total: scores.length,
    highest: scores.length === 0 ? null : Math.max(...scores),
    buckets: bucketCounts(scores),
    byImportance: importanceCounts(scores),
    unavailable: null,
  };
}

function coreOf(address: string, config: AppConfig, now: Date): Promise<Core> {
  return getUnlessLimited(armCaches(config).profiles, address, () => readCore(address, config, now));
}

// On `globalThis`: the start-up warm-up (instrumentation.ts) runs in its own bundle, with its own copy of this module.
const store = globalThis as { headlineChipCounts?: TtlCache<Core> };

/**
 * The profile of a chip, kept for `HEADLINE_SUGGESTED_CACHE_SECONDS`: a count over the whole window moves slowly, and
 * every page load asks for all of them. A failed read (Angler rate limits a burst) waits `HEADLINE_SUGGESTED_RETRY_SECONDS`
 * before it is tried again, so page loads do not repeat the burst.
 */
function chipOf(address: string, config: AppConfig, now: Date): Promise<Core> {
  return getUnlessLimited(keptChips(config), address, () => readCore(address, config, now));
}

/** Reads the headline counts of a token again while the kept ones are still served, and keeps the new ones in their place. */
export function refreshChip(address: string, config: AppConfig = getConfig()): Promise<Core> {
  return refreshUnlessLimited(keptChips(config), address, () => readCore(address, config, new Date()));
}

function keptChips(config: AppConfig): TtlCache<Core> {
  const ttl = config.headline.suggestedCacheSeconds * MS_PER_SECOND;
  const retry = config.headline.suggestedRetrySeconds * MS_PER_SECOND;
  return (store.headlineChipCounts ??= new TtlCache<Core>(ttl, retry, config.headline.cacheMaxTokens));
}

/** The headline count of each chip already read, by mint, without reading any: what the chips show now. */
export async function keptChipCounts(tokens: readonly string[]): Promise<Map<string, number>> {
  const kept = await Promise.all(
    tokens.map((token) => store.headlineChipCounts?.peek(token)?.catch(() => undefined) ?? Promise.resolve(undefined)),
  );
  return new Map(kept.flatMap((core) => (core === undefined ? [] : [[core.token.address, core.total] as const])));
}

/**
 * The tokens the page offers as chips. Live: `HEADLINE_SUGGESTED_TOKENS` and the tokenized stocks of
 * `TOKENIZED_STOCKS`. Demo: the tokens with a recorded backtest, as no other token has recorded news.
 */
export async function offeredTokens(config: AppConfig): Promise<string[]> {
  if (config.demoMode) return (await readRecordedBacktestTokens()).map(({ address }) => address);
  const stocks = config.headline.tokenizedStocks.map(({ mint }) => mint);
  return [...new Set([...config.headline.suggestedTokens, ...stocks])];
}

/**
 * How many headlines a token has in the backtest window, by importance, and how many each of the offered tokens has. The
 * counts are the ones the backtest runs on (linked to the coin, scored at `HEADLINE_MIN_COIN_CONFIDENCE`), read once per
 * token and kept for `COINGECKO_CACHE_SECONDS`. A token that cannot be read is left out of the chips, not of the answer.
 */
export async function readNewsProfile(
  address: string,
  config: AppConfig = getConfig(),
  now = new Date(),
): Promise<NewsProfile> {
  const offered = await offeredTokens(config);
  // A chip already read answers for the token on screen; a chip whose read failed does not keep its own profile out.
  const selected = await (store.headlineChipCounts?.peek(address) ?? Promise.reject(new Error("not read"))).catch(() =>
    coreOf(address, config, now),
  );
  // A few at a time: every chip is up to HEADLINE_NEWS_MAX_PAGES Angler calls, and Angler limits bursts. A chip Angler
  // is slow to count does not hold the page: it is left out of this answer and shows on the next load.
  const read = await readsWithin(offered, config.headline.chipConcurrency, config.headline.chipWaitMs, (token) =>
    chipOf(token, config, now),
  );
  const candidates = read
    .filter((core) => core.total > 0)
    .map(({ token, total, floor }) => ({
      address: token.address,
      symbol: token.symbol,
      count: total,
      fromImportance: floor,
      stock: stockOfMint(config.headline.tokenizedStocks, token.address) !== undefined,
    }))
    .sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol));
  return { ...selected, candidates };
}
