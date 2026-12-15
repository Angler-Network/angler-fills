import { headlineFields } from "@/lib/angler/news/article";
import type { NewsItem } from "@/lib/angler/news/news";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { BacktestResult } from "@/lib/headline/types";
import type { PriceScaledUi } from "@/lib/solana/scaled-ui/scaled-unit";
import { articlesById } from "./news-span";
import type { TokenRead } from "../read-market";

/** The article of each trade, by news id: its headline fields, link, times and importance. */
export function articlesOf(
  trades: BacktestResult["trades"],
  inside: readonly NewsItem[],
  symbol: string,
): BacktestResponse["articles"] {
  const byId = articlesById(inside);
  const articles: BacktestResponse["articles"] = {};
  for (const trade of trades) {
    const item = byId.get(trade.newsId);
    if (item === undefined) continue;
    const { url, publishedAt, ingestedAt, importanceScore } = item;
    articles[trade.newsId] = {
      ...headlineFields(item, symbol),
      url: url ?? null,
      publishedAt,
      ingestedAt,
      importanceScore,
    };
  }
  return articles;
}

/** How the pool the cost is estimated on was chosen, in words, for the answer and the page. */
function costPoolMethod(chosenAs: "deepest" | "main", symbol: string, maxRatio: string): string {
  return chosenAs === "deepest"
    ? `The pool with the most reserve_in_usd among the pools where ${symbol} is the base side, the liquidity is at most ${maxRatio} times the 24 hour volume and the other side is a listed coin. A router reaches this pool at least; the busiest pool, which gives the candles, can be a small one.`
    : `No pool of ${symbol} is the base side with credible liquidity and a listed coin on the other side, so the main pool is used.`;
}

/** The token, its main pool and the pool the cost is estimated on, as the answer names them. */
export function marketAnswer(
  { token, coin, pool, poolNotice, costPool, costPoolIs }: TokenRead,
  scaledUi: PriceScaledUi | null,
  liquidityUsd: string,
  maxLiquidityToVolume: string,
): Pick<BacktestResponse, "token" | "pool" | "costPool"> {
  return {
    token: {
      address: token.address,
      symbol: token.symbol,
      coinName: coin?.name ?? null,
      stock: token.stock ? { ticker: token.stock.ticker, company: token.stock.company } : null,
    },
    pool: {
      address: pool.address,
      name: pool.name,
      dex: pool.dex?.name ?? null,
      notice: poolNotice ?? null,
      transactionsH24: pool.transactionsH24,
      ...(scaledUi && { scaledUi }),
    },
    costPool: {
      address: costPool.address,
      name: costPool.name,
      dex: costPool.dex?.name ?? null,
      reserveInUsd: liquidityUsd,
      chosenAs: costPoolIs,
      method: costPoolMethod(costPoolIs, token.symbol, maxLiquidityToVolume),
    },
  };
}
