import type { AppConfig } from "@/lib/config";
import type { SolPool } from "../types";
import type { WalletReport } from "./report-schema";

type Sources = WalletReport["sources"];

/** The endpoints are templates for the reader. The calls are built by `lib/coingecko/report-requests.ts`. */
export function reportSources(config: AppConfig, solPools: readonly SolPool[]): Sources {
  const onchain = `/onchain/networks/${config.coingecko.network}`;
  const qualifying =
    "the qualifying pools on the first page of the SOL token's pools (other token a quote asset with a listed coin), ranked by reserve_in_usd";
  const tried = `up to ${config.report.solFeePoolFallbacks} pools, best first`;
  const [first] = solPools;
  return {
    marketPrice: {
      provider: "coingecko",
      endpoint: `${onchain}/pools/{pool}/ohlcv/minute?token={base|quote}&currency=usd`,
      note: "Minute candles of the pool the swap went through, for each side of the trade. Close of the last full minute before the swap.",
    },
    solPrice: {
      provider: "coingecko",
      endpoint:
        first === undefined
          ? `${onchain}/tokens/${config.solMint}/pools`
          : `${onchain}/pools/${first.address}/ohlcv/minute?token=${config.solMint}&currency=usd`,
      note:
        first === undefined
          ? `No SOL price was needed, or none of ${qualifying} had a candle within the gap limit of a swap (${tried}).`
          : `Minute candles of the SOL side of ${solPools.map((pool) => pool.name).join(", ")}. A swap uses the first of ${qualifying} that has a candle within the gap limit of the swap (${tried}). Each row names the pool it used. Prices the network fee.`,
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
