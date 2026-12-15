import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import { mapLimit } from "@/lib/shared/async/map-limit";
import type { NetworkFeeRead } from "@/lib/solana/transaction/network-fee-read";

/** The fee read of each trade's transaction, in the order of `trades`. A transaction shared by several trades is read once. */
export async function networkFeesByTrade(
  trades: readonly WalletTrade[],
  readFee: (signature: string) => Promise<NetworkFeeRead>,
  concurrency: number,
): Promise<NetworkFeeRead[]> {
  const signatures = [...new Set(trades.map((trade) => trade.txHash))];
  const reads = await mapLimit(signatures, concurrency, readFee);
  const readBySignature = new Map(signatures.map((signature, index) => [signature, reads[index]]));
  return trades.map((trade) => readBySignature.get(trade.txHash) ?? { status: "not_read" });
}
