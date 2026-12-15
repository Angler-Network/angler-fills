import type { FixtureManifest } from "@/lib/coingecko/recording/manifest";
import type { AppConfig } from "@/lib/config/config";
import { isCoinRequest } from "@/lib/coingecko/endpoints/coin";
import { planHeadlineWindows } from "@/lib/headline/ingest/candle-windows";
import { toNewsInput } from "@/lib/headline/ingest/backtest/news-input";
import { readBacktest } from "@/lib/headline/ingest/backtest/read-backtest";
import { readHeadlineNews } from "@/lib/headline/ingest/read-news";
import { type Get, readTokenCoin, type TokenRead } from "@/lib/headline/ingest/read-market";
import { backtestWindow } from "@/lib/headline/ingest/window";
import { IMPORTANCE_MAX } from "@/lib/headline/types";
import { recordedNewsLoader } from "./news";
import type { Recorder } from "../recorder";

type HeadlineEntry = FixtureManifest["headline"][number];

/** How far the recorder raises the importance of a token that has more headlines than it records windows for. */
const IMPORTANCE_STEP = 10;

/** A coin answer is a large document (platforms, descriptions); only the name is read, so only the name is stored. */
function recordReader(recorder: Recorder): Get {
  return async (request, schema) => {
    if (!isCoinRequest(request)) return recorder.record(request, schema);
    const { data } = await recorder.fetch(request, schema);
    await recorder.save(request, data);
    return data;
  };
}

/**
 * The importance a token is recorded at: the default one, raised by `IMPORTANCE_STEP` until the headlines at or above it
 * need no more candle windows than `HEADLINE_RECORD_MAX_WINDOWS`. Decided from Angler's own answer (no Coingecko call and
 * nothing written), so a busy token such as SOL is recorded from the importance at which its windows fit.
 */
async function fittingImportance(
  found: TokenRead,
  config: AppConfig,
  maxWindows: number,
  window: ReturnType<typeof backtestWindow>,
): Promise<number> {
  const { headline } = config;
  const look = recordedNewsLoader(config, null);
  for (let floor = headline.defaults.minImportance; ; floor += IMPORTANCE_STEP) {
    const news = await readHeadlineNews(found.token, found.coin, window, config, (args) => look(args), {
      minImportance: floor,
      maxPages: headline.newsMaxPages,
    });
    const times = news.items.filter((item) => !item.late).map((item) => toNewsInput(item).ingestedAt);
    const needed = planHeadlineWindows(times, config.marketPriceMaxGapMinutes, headline.chartMarginMinutes).length;
    if (needed <= maxWindows || floor >= IMPORTANCE_MAX) return Math.min(floor, IMPORTANCE_MAX);
  }
}

/**
 * What the backtest page reads for one demo token: its pools and coin, its news over `HEADLINE_NEWS_DAYS` at the importance
 * that fits (`fittingImportance`), one window of minute candles around each headline and the SOL price. It runs the
 * route's own `readBacktest` with a reader that writes each answer, so the route in demo mode finds every request it
 * builds. Returns the manifest entry; null when the token has no pool.
 */
export async function recordHeadlineBacktest(
  recorder: Recorder,
  config: AppConfig,
  maxWindows: number,
  fixturesDir: string,
  token: { address: string; symbol: string },
  now: Date,
): Promise<HeadlineEntry | null> {
  const get = recordReader(recorder);
  const found = await readTokenCoin(token.address, config, get);
  if (found === null) {
    console.log(`Headline ${token.symbol}: no pool, nothing recorded.`);
    return null;
  }
  const window = backtestWindow(now, config.headline.newsDays);
  const minImportance = await fittingImportance(found, config, maxWindows, window);
  const { news, candles } = await readBacktest(found, config, {
    window,
    newsMinImportance: minImportance,
    keyword: "",
    get,
    loadNewsPage: recordedNewsLoader(config, fixturesDir),
  });
  console.log(
    `Headline ${token.symbol}: ${news.items.length} headlines of importance ${minImportance} or more, ` +
      `${candles.candles.length} minute candles in ${candles.windows.read} of ${candles.windows.planned} windows`,
  );
  return { recordedAt: now.toISOString(), mint: token.address, minImportance };
}

/** The tokens a backtest is worth recording for: the native token and the other volatile ones, not a stablecoin (a quote asset other than SOL). */
export function backtestTokens<T extends { address: string }>(config: AppConfig, tokens: readonly T[]): T[] {
  const stable = new Set(config.quoteAssetAddresses.filter((address) => address !== config.solMint));
  return tokens.filter(({ address }) => !stable.has(address));
}

/** Records the backtest of each token that has no entry yet, and returns the entries of all of them. Needs both keys. */
export async function recordHeadlineBacktests(
  recorder: Recorder,
  config: AppConfig,
  maxWindows: number,
  fixturesDir: string,
  tokens: readonly { address: string; symbol: string }[],
  existing: FixtureManifest["headline"],
  now: Date,
): Promise<FixtureManifest["headline"]> {
  if (config.angler.apiKey === undefined) {
    console.log("ANGLER_API_KEY is empty: the headline backtest is not recorded.");
    return existing;
  }
  const entries = [...existing];
  for (const token of backtestTokens(config, tokens)) {
    if (entries.some(({ mint }) => mint === token.address)) continue;
    const entry = await recordHeadlineBacktest(recorder, config, maxWindows, fixturesDir, token, now);
    if (entry !== null) entries.push(entry);
  }
  return entries;
}
