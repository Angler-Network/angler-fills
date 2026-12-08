import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { Swap } from "../types";

/** The wallet sold `from` and bought `to`. The amounts are token units, as Coingecko sends them. */
/** Every swap starts as the carrier of its transaction's fee. `assignFeeCarriers` moves the fee off the later ones. */
export function toSwap(trade: WalletTrade, networkFeeLamports: string | null): Swap {
  return {
    txSignature: trade.txHash,
    poolAddress: trade.poolAddress,
    dex: trade.poolDex,
    timestamp: trade.timestamp,
    sold: { address: trade.fromTokenAddress, amount: trade.fromTokenAmount },
    bought: { address: trade.toTokenAddress, amount: trade.toTokenAmount },
    executedSoldPriceUsd: trade.priceFromInUsd,
    executedBoughtPriceUsd: trade.priceToInUsd,
    networkFeeLamports,
    networkFeeCountedOnAnotherSwap: false,
  };
}
