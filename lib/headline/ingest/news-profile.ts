import "server-only";
import { anglerProvenance } from "@/lib/angler/provenance";
import { readRecordedBacktestTokens, readRecordedTokens } from "@/lib/coingecko/manifest";
import { type AppConfig, getConfig } from "@/lib/config";
import { bucketCounts, importanceCounts, type NewsProfile } from "@/lib/headline/profile";
import { shortAddress } from "@/lib/solana/tokens";
import { armCaches, getUnlessLimited } from "./arm-cache";
import { resolveToken } from "./arm-news";
import { HeadlineDataError } from "./data-error";
import { readHeadlineNews } from "./read-news";
import { profileRecording } from "./recording";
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

/**
 * The tokens the page offers as chips: in demo mode the ones with a recorded backtest, in live mode every recorded token
 * (a live read works for any of them). A stablecoin is left out (news on it is no trade), SOL kept.
 */
async function offeredTokens(config: AppConfig): Promise<string[]> {
  const stablecoins = new Set(config.quoteAssetAddresses.filter((address) => address !== config.solMint));
  const tokens = config.demoMode ? await readRecordedBacktestTokens() : await readRecordedTokens();
  return tokens.map(({ address }) => address).filter((address) => !stablecoins.has(address));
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
  const [selected, offered] = await Promise.all([coreOf(address, config, now), offeredTokens(config)]);
  const settled = await Promise.allSettled(offered.map((token) => coreOf(token, config, now)));
  const candidates = settled
    .flatMap((read) => (read.status === "fulfilled" && read.value.total > 0 ? [read.value] : []))
    .map(({ token, total }) => ({ address: token.address, symbol: token.symbol, count: total }))
    .sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol));
  return { ...selected, candidates };
}
