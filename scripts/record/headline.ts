import type { FixtureManifest } from "@/lib/coingecko/manifest";
import type { AppConfig } from "@/lib/config";
import { isCoinRequest } from "@/lib/coingecko/coin";
import { readBacktest } from "@/lib/headline/ingest/read-backtest";
import { type Get, readTokenCoin } from "@/lib/headline/ingest/read-market";
import { backtestWindow } from "@/lib/headline/ingest/window";
import { recordedNewsLoader } from "./news";
import type { Recorder } from "./recorder";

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
 * What the backtest page reads for the demo's default token: its pools and coin, its news of the default importance and
 * over `HEADLINE_NEWS_DAYS` (Angler is asked for that importance), one window of minute candles around each headline and
 * the SOL price. It runs the route's own `readBacktest` with a reader that writes each answer, so the route in demo mode
 * finds every request it builds. Returns what the manifest says about the recording; null without ANGLER_API_KEY, because
 * the backtest has nothing to run on without news.
 */
export async function recordHeadlineBacktest(
  recorder: Recorder,
  config: AppConfig,
  fixturesDir: string,
  token: { address: string; symbol: string },
  now: Date,
): Promise<FixtureManifest["headline"]> {
  if (config.angler.apiKey === undefined) {
    console.log("ANGLER_API_KEY is empty: the headline backtest is not recorded.");
    return null;
  }
  const get = recordReader(recorder);
  const found = await readTokenCoin(token.address, config, get);
  if (found === null) {
    console.log(`Headline ${token.symbol}: no pool, nothing recorded.`);
    return null;
  }
  const minImportance = config.headline.defaults.minImportance;
  const { news, candles } = await readBacktest(found, config, {
    window: backtestWindow(now, config.headline.newsDays),
    newsMinImportance: minImportance,
    get,
    loadNewsPage: recordedNewsLoader(config, fixturesDir),
  });
  console.log(
    `Headline ${token.symbol}: ${news.items.length} headlines of importance ${minImportance} or more, ` +
      `${candles.candles.length} minute candles in ${candles.windows.read} of ${candles.windows.planned} windows`,
  );
  return { recordedAt: now.toISOString(), mint: token.address, minImportance };
}
