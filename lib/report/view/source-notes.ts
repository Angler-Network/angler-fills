import type { Latency } from "@/lib/report/ingest/latency-schema";

/** What a source line adds when part of its figures were not read: a clean line would claim the whole read worked. */
export function rpcLimitedText(transactionsRpcLimited: number): string | undefined {
  if (transactionsRpcLimited === 0) return undefined;
  return `${transactionsRpcLimited} ${transactionsRpcLimited === 1 ? "transaction" : "transactions"} not read (RPC limited)`;
}

export function unreadNewsText(latency: Latency): string | undefined {
  if (latency.status !== "ready" || latency.news.unreadCoins.length === 0) return undefined;
  const { unreadCoins } = latency.news;
  const symbols = unreadCoins.map((coin) => coin.symbol).join(", ");
  return `news of ${unreadCoins.length} ${unreadCoins.length === 1 ? "coin" : "coins"} not read: ${symbols}`;
}
