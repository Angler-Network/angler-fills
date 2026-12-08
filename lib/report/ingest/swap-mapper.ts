import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { NetworkFeeRead } from "@/lib/solana/network-fee-read";
import type { Swap } from "../types";

/** The wallet sold `from` and bought `to`. The amounts are token units, as Coingecko sends them. */
/** Every swap starts as the carrier of its transaction's fee. `assignFeeCarriers` moves the fee off the later ones. */
export function toSwap(trade: WalletTrade, fee: NetworkFeeRead): Swap {
  return {
    txSignature: trade.txHash,
    poolAddress: trade.poolAddress,
    dex: trade.poolDex,
    timestamp: trade.timestamp,
    sold: { address: trade.fromTokenAddress, amount: trade.fromTokenAmount },
    bought: { address: trade.toTokenAddress, amount: trade.toTokenAmount },
    executedSoldPriceUsd: trade.priceFromInUsd,
    executedBoughtPriceUsd: trade.priceToInUsd,
    networkFeeLamports: fee.status === "read" ? fee.lamports : null,
    networkFeeRpcLimited: fee.status === "rpc_limited",
    networkFeeCountedOnAnotherSwap: false,
  };
}
