import type { WalletReport } from "../ingest/report-schema";
import { minuteStart } from "../market-price";
import type { PricedRow, UnpricedRow } from "./row-types";

/** The rule that chose a benchmark. A nearest candle before the swap gives its close, one after it gives its open. */
export function ruleLabel(benchmark: PricedRow["soldBenchmark"], swapTimestamp: number): string {
  switch (benchmark.rule) {
    case "prev_close":
      return "Previous minute close";
    case "own_open":
      return "Swap minute open";
    case "nearest":
      return benchmark.candleTimestamp < minuteStart(swapTimestamp) ? "Nearest candle, close" : "Nearest candle, open";
  }
}

export const MISSING_LABELS: Record<UnpricedRow["missing"][number], string> = {
  sold_token: "sold token",
  bought_token: "bought token",
  sol: "SOL (network fee)",
};

export const MODE_LABELS: Record<WalletReport["mode"], string> = {
  live: "Live data",
  demo: "Demo: recorded fixtures",
};

export const SOURCE_LABELS: Record<keyof WalletReport["sources"], string> = {
  marketPrice: "Market price",
  solPrice: "SOL price",
  networkFee: "Network fee",
  poolLiquidity: "Pool liquidity",
  executedPrice: "Executed price",
  publicationPrice: "Price at publication",
  news: "News",
};

export const PROVIDER_LABELS: Record<WalletReport["sources"]["marketPrice"]["provider"], string> = {
  coingecko: "CoinGecko",
  solana: "Solana",
  angler: "Angler",
};
