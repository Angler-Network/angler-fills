import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import { mapLimit } from "@/lib/map-limit";

/** What `read` says of each trade's transaction, in the order of `trades`. A transaction is read once, whatever number of trades it holds. Null when it could not be read. */
export async function byTransaction<T>(
  trades: readonly WalletTrade[],
  read: (signature: string) => Promise<T | null>,
  concurrency: number,
): Promise<(T | null)[]> {
  const signatures = [...new Set(trades.map((trade) => trade.txHash))];
  const results = await mapLimit(signatures, concurrency, read);
  const bySignature = new Map(signatures.map((signature, index) => [signature, results[index] ?? null]));
  return trades.map((trade) => bySignature.get(trade.txHash) ?? null);
}
