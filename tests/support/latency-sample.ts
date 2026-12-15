import type { NewsItem } from "@/lib/angler/news/news";
import { type EntryInput, latencyEntry as entryWith, type TradedToken } from "@/lib/report/math/latency";
import { computeLatencyTotals } from "@/lib/report/math/latency-totals";
import type { Latency } from "@/lib/report/schema/latency-schema";
import type { SwapCost } from "@/lib/shared/market/swap-cost";
import { MS_PER_SECOND } from "@/lib/shared/time";
import { TOKEN_A, TOKEN_B } from "./report-helpers";

const MAX_AGE_MINUTES = 60;
const MINUTE = 60;
const HOUR = 3600;

const latencyEntry = (input: Omit<EntryInput, "maxAgeMinutes">) =>
  entryWith({ ...input, maxAgeMinutes: MAX_AGE_MINUTES });

function coin(address: string, symbol: string, coingeckoCoinId: string | undefined) {
  return { address, symbol, name: `Token ${symbol}`, decimals: 6, coingeckoCoinId };
}

function article(id: number, title: string, publishedAt: string, ingestedAt: string): NewsItem {
  return {
    id,
    sourceId: undefined,
    title,
    url: `https://news.example.test/${id}`,
    importanceScore: 80,
    coins: [],
    coinEntities: [],
    equityEntities: [],
    summary: undefined,
    publishedAt,
    ingestedAt,
    late: false,
  };
}

function iso(unixSeconds: number): string {
  return new Date(unixSeconds * MS_PER_SECOND).toISOString();
}

/** A latency section for the rows of `sampleReport`, built with the real join math: one row of every status that a sample can have. */
export function sampleLatency(rows: readonly SwapCost[]): Latency {
  const [buy, sell, buyAgain, noCoin, unpriced, invalid, older] = rows as [
    SwapCost,
    SwapCost,
    SwapCost,
    SwapCost,
    SwapCost,
    SwapCost,
    SwapCost,
  ];
  const a = (side: TradedToken["side"]): TradedToken => ({
    side,
    address: TOKEN_A,
    coin: coin(TOKEN_A, "AAA", "token-a"),
  });
  const noon = buy.swap.timestamp;
  const first = article(
    1,
    "Exchange lists AAA with a funding round",
    iso(noon - HOUR - MINUTE),
    iso(noon - 40 * MINUTE),
  );
  const second = article(
    2,
    "AAA team ships mainnet upgrade",
    iso(sell.swap.timestamp - 30 * MINUTE),
    iso(sell.swap.timestamp - 20 * MINUTE),
  );
  const covered = { coveredFrom: iso(noon - 29 * 86_400), truncated: false };
  const swaps = [
    latencyEntry({
      row: buy,
      traded: a("buy"),
      news: { item: first, ...covered },
      publication: { candleTime: noon - HOUR, price: "195" },
    }),
    latencyEntry({
      row: sell,
      traded: a("sell"),
      news: { item: second, ...covered },
      publication: { candleTime: sell.swap.timestamp - 30 * MINUTE, price: "203" },
    }),
    latencyEntry({ row: buyAgain, traded: a("buy"), news: { item: first, ...covered }, publication: null }),
    latencyEntry({
      row: noCoin,
      traded: { side: "buy", address: TOKEN_B, coin: coin(TOKEN_B, "BBB", undefined) },
      news: null,
      publication: null,
    }),
    latencyEntry({ row: unpriced, traded: null, news: null, publication: null }),
    latencyEntry({ row: invalid, traded: null, news: null, publication: null }),
    latencyEntry({ row: older, traded: a("buy"), news: { item: null, ...covered }, publication: null }),
  ];
  return {
    status: "ready",
    maxNewsAgeMinutes: MAX_AGE_MINUTES,
    news: {
      window: { from: iso(noon - 29 * 86_400), to: iso(noon) },
      coins: [{ symbol: "AAA", ...covered }],
      unreadCoins: [],
    },
    swaps,
    totals: computeLatencyTotals(swaps),
  };
}
