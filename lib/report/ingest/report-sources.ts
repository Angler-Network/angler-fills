import type { AppConfig } from "@/lib/config";
import type { WalletReport } from "./report-schema";

type Sources = WalletReport["sources"];

/** The endpoints are templates for the reader. The calls are built by `lib/coingecko/report-requests.ts`. */
export function reportSources(config: AppConfig): Sources {
  const onchain = `/onchain/networks/${config.coingecko.network}`;
  return {
    marketPrice: {
      provider: "coingecko",
      endpoint: `${onchain}/pools/{pool}/ohlcv/minute?token={base|quote}&currency=usd`,
      note: "Minute candles of the pool the swap went through, for each side of the trade. Close of the last full minute before the swap.",
    },
    solPrice: {
      provider: "coingecko",
      endpoint: `${onchain}/tokens/${config.solMint}/ohlcv/minute?currency=usd`,
      note: "Minute candles of the SOL token, to price the network fee.",
    },
    networkFee: {
      provider: "solana",
      endpoint: "getTransaction: meta.fee",
      note: "Lamports the transaction paid, counted once per transaction.",
    },
    poolLiquidity: {
      provider: "coingecko",
      endpoint: `${onchain}/pools/{pool}`,
      note: "reserve_in_usd as read at dataAsOf. It is the current liquidity of the pool, not its liquidity at the swap's time.",
    },
    executedPrice: {
      provider: "coingecko",
      endpoint: `${onchain}/wallets/{wallet}/trades`,
      note: "price_from_in_usd and price_to_in_usd of the trade. Shown only, never used as the market price.",
    },
  };
}
