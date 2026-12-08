import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import { mapLimit } from "./map-limit";

export type TradeFee = {
  /** The whole fee of the trade's transaction, or null when the transaction could not be read. */
  lamports: string | null;
  countedOnAnotherSwap: boolean;
};

export const NO_FEE: TradeFee = { lamports: null, countedOnAnotherSwap: false };

/**
 * The fee of each trade, in the order of `trades`. A route through several pools is several trades of one
 * transaction, and the transaction pays its fee once: the first trade adds it to its cost, the later ones show
 * the same lamports and are marked, so the totals count the fee once and each row can be checked on the explorer.
 */
export async function networkFeesByTrade(
  trades: readonly WalletTrade[],
  readFee: (signature: string) => Promise<string | null>,
  concurrency: number,
): Promise<TradeFee[]> {
  const signatures = [...new Set(trades.map((trade) => trade.txHash))];
  const fees = await mapLimit(signatures, concurrency, readFee);
  const feeBySignature = new Map(signatures.map((signature, index) => [signature, fees[index] ?? null]));

  const seen = new Set<string>();
  return trades.map((trade) => {
    const countedOnAnotherSwap = seen.has(trade.txHash);
    seen.add(trade.txHash);
    return { lamports: feeBySignature.get(trade.txHash) ?? null, countedOnAnotherSwap };
  });
}
