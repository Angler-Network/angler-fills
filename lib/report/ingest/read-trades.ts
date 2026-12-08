import type { WalletTrade, WalletTradesPage } from "@/lib/coingecko/wallet-trades";

export type WalletTradesRead = {
  /** Trades that are not anomalous, newest first as Coingecko sends them. */
  trades: WalletTrade[];
  tradesRead: number;
  excludedAnomalous: number;
  /** True when the wallet has more trades in the window than `maxTrades`. */
  truncated: boolean;
};

/**
 * Follows the cursor until the pages end or `maxTrades` trades are read. The pages carry the anomalous trades
 * too (`include_anomalous`), so the report can count what it leaves out instead of hiding it.
 */
export async function readWalletTrades(
  fetchPage: (cursor: string | undefined) => Promise<WalletTradesPage>,
  maxTrades: number,
): Promise<WalletTradesRead> {
  const all: WalletTrade[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  let more = false;
  do {
    const page = await fetchPage(cursor);
    all.push(...page.trades);
    cursor = page.nextCursor ?? undefined;
    // A cursor that repeats would loop forever.
    more = cursor !== undefined && !seen.has(cursor);
    if (cursor !== undefined) seen.add(cursor);
  } while (more && all.length < maxTrades);

  const read = all.slice(0, maxTrades);
  return {
    trades: read.filter((trade) => !trade.isAnomalous),
    tradesRead: read.length,
    excludedAnomalous: read.filter((trade) => trade.isAnomalous).length,
    truncated: more || all.length > maxTrades,
  };
}
