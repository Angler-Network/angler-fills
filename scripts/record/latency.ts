import type { NewsItem } from "@/lib/angler/news";
import { normalizeSymbol } from "@/lib/angler/news";
import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { poolSchema } from "@/lib/coingecko/pool";
import { poolRequest } from "@/lib/coingecko/pool-details";
import { publicationCandlesRequest } from "@/lib/coingecko/report-requests";
import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { AppConfig } from "@/lib/config";
import { toSwap } from "@/lib/report/ingest/swap-mapper";
import { isListed, type ListedToken, newsBeforeSwap, tradedToken, withinLookback } from "@/lib/report/latency";
import type { Recorder } from "./recorder";
import { MS_PER_SECOND } from "@/lib/time";

type LatencyTrade = { trade: WalletTrade; token: ListedToken };

/** The trades whose token has a listed coin, with that token: the swaps whose news the report looks up. */
async function listedTrades(
  recorder: Recorder,
  config: AppConfig,
  trades: readonly WalletTrade[],
): Promise<LatencyTrade[]> {
  const quoteAssets = new Set(config.quoteAssetAddresses);
  const found: LatencyTrade[] = [];
  for (const trade of trades) {
    const pool = await recorder.record(poolRequest(config.coingecko.network, trade.poolAddress), poolSchema);
    const traded = tradedToken(toSwap(trade, { status: "not_read" }), pool, quoteAssets);
    if (traded !== null && isListed(traded)) found.push({ trade, token: traded });
  }
  return found;
}

/** The symbols whose news the demo needs for the wallet's swaps. */
export async function latencySymbols(
  recorder: Recorder,
  config: AppConfig,
  trades: readonly WalletTrade[],
): Promise<string[]> {
  return (await listedTrades(recorder, config, trades)).map(({ token }) => normalizeSymbol(token.coin.symbol));
}

/**
 * The candles at the publication of the news before each swap, found by the report's own join (`newsBeforeSwap`) and read
 * with the report's own request (`publicationCandlesRequest`), so the report finds them in demo mode.
 */
export async function recordPublicationCandles(
  recorder: Recorder,
  config: AppConfig,
  trades: readonly WalletTrade[],
  newsBySymbol: ReadonlyMap<string, readonly NewsItem[]>,
): Promise<number> {
  let recorded = 0;
  for (const { trade, token } of await listedTrades(recorder, config, trades)) {
    const { symbol, name } = token.coin;
    const item = newsBeforeSwap(newsBySymbol.get(normalizeSymbol(symbol)) ?? [], { symbol, name }, trade.timestamp);
    if (item === null || !withinLookback(item, trade.timestamp, config.report.latencyMaxLookbackHours)) continue;
    const request = publicationCandlesRequest(
      config.coingecko.network,
      { poolAddress: trade.poolAddress, tokenAddress: token.address },
      Date.parse(item.publishedAt) / MS_PER_SECOND,
      config.marketPriceMaxGapMinutes,
    );
    await recorder.record(request, ohlcvSchema);
    recorded += 1;
  }
  return recorded;
}
