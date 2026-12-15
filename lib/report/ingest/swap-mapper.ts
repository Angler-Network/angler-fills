import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import { feeParts } from "@/lib/solana/transaction/fee-parts";
import type { NetworkFeeRead } from "@/lib/solana/transaction/network-fee-read";
import type { NetworkFeeParts, Swap } from "../types";

/** The base and priority parts of a fee that was read, in lamports; null when its signatures were not read. */
export function networkFeePartsOf(fee: NetworkFeeRead): NetworkFeeParts | null {
  if (fee.status !== "read") return null;
  const parts = feeParts(BigInt(fee.lamports), fee.signatureCount);
  return parts === null
    ? null
    : { baseLamports: String(parts.baseLamports), priorityLamports: String(parts.priorityLamports) };
}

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
    networkFeeParts: networkFeePartsOf(fee),
    networkFeeRpcLimited: fee.status === "rpc_limited",
    networkFeeCountedOnAnotherSwap: false,
  };
}
