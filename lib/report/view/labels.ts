import type { WalletReport } from "../ingest/report-schema";
import type { PricedRow, UnpricedRow } from "./row-types";

export const RULE_LABELS: Record<PricedRow["soldBenchmark"]["rule"], string> = {
  prev_close: "Previous minute close",
  own_open: "Swap minute open",
  nearest: "Nearest candle",
};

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
};

export const PROVIDER_LABELS: Record<WalletReport["sources"]["marketPrice"]["provider"], string> = {
  coingecko: "CoinGecko",
  solana: "Solana",
};
