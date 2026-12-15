import type { WalletTrade, WalletTradesPage } from "@/lib/coingecko/endpoints/wallet-trades";

export type WalletTradesRead = {
  /** Trades that are not anomalous, newest first as Coingecko sends them. */
  trades: WalletTrade[];
  tradesRead: number;
  excludedAnomalous: number;
  /** The read stopped before the last page: the wallet has more trades than `maxTrades`, or the cursor looped. */
  truncated: boolean;
};

/**
 * Follows the cursor until the pages end or `maxTrades` trades are read. The pages carry the anomalous trades
 * too (`include_anomalous`), so the report can count what it leaves out instead of hiding it. A trade that
 * appears on two pages counts once, and a cursor already used is never fetched again.
 */
export async function readWalletTrades(
  fetchPage: (cursor: string | undefined) => Promise<WalletTradesPage>,
  maxTrades: number,
): Promise<WalletTradesRead> {
  const byId = new Map<string, WalletTrade>();
  const used = new Set<string>();
  let cursor: string | undefined;
  let truncated = false;
  for (;;) {
    const page = await fetchPage(cursor);
    for (const trade of page.trades) if (!byId.has(trade.id)) byId.set(trade.id, trade);
    if (cursor !== undefined) used.add(cursor);
    if (page.nextCursor === null) break;
    if (used.has(page.nextCursor) || byId.size >= maxTrades) {
      truncated = true;
      break;
    }
    cursor = page.nextCursor;
  }

  const read = [...byId.values()].slice(0, maxTrades);
  return {
    trades: read.filter((trade) => !trade.isAnomalous),
    tradesRead: read.length,
    excludedAnomalous: read.filter((trade) => trade.isAnomalous).length,
    truncated: truncated || byId.size > maxTrades,
  };
}
