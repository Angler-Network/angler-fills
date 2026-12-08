import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import { mapLimit } from "@/lib/map-limit";

/** The whole fee of each trade's transaction in lamports, in the order of `trades`. Null when it could not be read. */
export async function networkFeesByTrade(
  trades: readonly WalletTrade[],
  readFee: (signature: string) => Promise<string | null>,
  concurrency: number,
): Promise<(string | null)[]> {
  const signatures = [...new Set(trades.map((trade) => trade.txHash))];
  const fees = await mapLimit(signatures, concurrency, readFee);
  const feeBySignature = new Map(signatures.map((signature, index) => [signature, fees[index] ?? null]));
  return trades.map((trade) => feeBySignature.get(trade.txHash) ?? null);
}
