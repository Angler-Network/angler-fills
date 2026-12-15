import type { NewsItem } from "@/lib/angler/news/news";
import { normalizeSymbol } from "@/lib/angler/news/news";
import { ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { poolSchema } from "@/lib/coingecko/endpoints/pool";
import { poolRequest } from "@/lib/coingecko/endpoints/pool-details";
import { poolCandlesRequest } from "@/lib/coingecko/endpoints/report-requests";
import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import type { AppConfig } from "@/lib/config/config";
import { type Publication, publicationCandlePlan } from "@/lib/report/ingest/market/candle-plan";
import { toSwap } from "@/lib/report/ingest/swap-mapper";
import { isListed, type ListedToken, newsBeforeSwap, tradedToken, withinNewsAge } from "@/lib/report/math/latency";
import type { Recorder } from "../recorder";
import { MS_PER_SECOND } from "@/lib/shared/time";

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
 * with the report's own windows (`publicationCandlePlan`), so the report finds them in demo mode. Returns the number of
 * swaps with news before them.
 */
export async function recordPublicationCandles(
  recorder: Recorder,
  config: AppConfig,
  trades: readonly WalletTrade[],
  newsBySymbol: ReadonlyMap<string, readonly NewsItem[]>,
): Promise<number> {
  const publications: Publication[] = [];
  for (const { trade, token } of await listedTrades(recorder, config, trades)) {
    const { symbol, name } = token.coin;
    const item = newsBeforeSwap(newsBySymbol.get(normalizeSymbol(symbol)) ?? [], { symbol, name }, trade.timestamp);
    if (item === null || !withinNewsAge(item, trade.timestamp, config.gauge.horizonMinutes)) continue;
    publications.push({
      poolAddress: trade.poolAddress,
      tokenAddress: token.address,
      publishedAt: Date.parse(item.publishedAt) / MS_PER_SECOND,
    });
  }
  const windowOf = publicationCandlePlan(publications, config.marketPriceMaxGapMinutes);
  for (const publication of publications) {
    const { poolAddress, tokenAddress } = publication;
    const request = poolCandlesRequest(
      config.coingecko.network,
      { poolAddress, token: tokenAddress },
      windowOf(publication),
    );
    await recorder.record(request, ohlcvSchema);
  }
  return publications.length;
}
