import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { Swap } from "../types";
import type { TradeFee } from "./network-fees";

/** The wallet sold `from` and bought `to`. The amounts are token units, as Coingecko sends them. */
export function toSwap(trade: WalletTrade, fee: TradeFee): Swap {
  return {
    txSignature: trade.txHash,
    poolAddress: trade.poolAddress,
    dex: trade.poolDex,
    timestamp: trade.timestamp,
    sold: { address: trade.fromTokenAddress, amount: trade.fromTokenAmount },
    bought: { address: trade.toTokenAddress, amount: trade.toTokenAmount },
    executedSoldPriceUsd: trade.priceFromInUsd,
    executedBoughtPriceUsd: trade.priceToInUsd,
    networkFeeLamports: fee.lamports,
    networkFeeCountedOnAnotherSwap: fee.countedOnAnotherSwap,
  };
}
