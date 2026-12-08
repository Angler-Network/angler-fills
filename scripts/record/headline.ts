import type { PoolToken } from "@/lib/coingecko/pool";
import type { AppConfig } from "@/lib/config";
import { isCoinRequest } from "@/lib/coingecko/coin";
import { type Get, readHeadlineMarket } from "@/lib/headline/ingest/read-market";
import { headlineWindow } from "@/lib/headline/ingest/window";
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
 * What the backtest page reads from Coingecko for each demo token: its pools, the name of its listed coin, the pages of
 * minute candles of its first pool back from `now`, and the SOL price. It runs the route's own `readHeadlineMarket` with a
 * reader that writes each answer, so the route in demo mode finds every request it builds. The news is `recordNews`.
 */
export async function recordHeadlineMarket(
  recorder: Recorder,
  config: AppConfig,
  tokens: PoolToken[],
  now: Date,
): Promise<void> {
  const window = headlineWindow(now);
  for (const token of tokens) {
    const market = await readHeadlineMarket(token.address, window, config, recordReader(recorder));
    if (market === null) console.log(`Headline ${token.symbol}: no pool, nothing recorded.`);
    else
      console.log(
        `Headline ${token.symbol}: ${market.candles.candles.length} minute candles from ${market.candles.coveredFrom}`,
      );
  }
}
