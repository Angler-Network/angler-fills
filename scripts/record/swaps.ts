import { ohlcvSchema, minuteWindowAround } from "@/lib/coingecko/ohlcv";
import { poolRequest } from "@/lib/coingecko/pool-details";
import { poolOhlcvRequest } from "@/lib/coingecko/pool-ohlcv";
import { tokenOhlcvRequest } from "@/lib/coingecko/token-ohlcv";
import { poolSchema } from "@/lib/coingecko/pool";
import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { AppConfig } from "@/lib/config";
import type { Recorder } from "./recorder";
import { recordTransaction } from "./solana";

/**
 * Everything the report reads for each swap: its pool with liquidity, the minute candles of both sides,
 * the SOL candles for the network fee, and the Solana transaction.
 */
export async function recordSwapData(
  recorder: Recorder,
  config: AppConfig,
  trades: WalletTrade[],
  fixturesDir: string,
): Promise<string[]> {
  const network = config.coingecko.network;
  const poolAddresses = [...new Set(trades.map((trade) => trade.poolAddress))];
  for (const poolAddress of poolAddresses) await recorder.record(poolRequest(network, poolAddress), poolSchema);

  for (const trade of trades) {
    const window = minuteWindowAround(trade.timestamp, config.marketPriceMaxGapMinutes);
    for (const token of ["base", "quote"]) {
      const request = poolOhlcvRequest(network, {
        poolAddress: trade.poolAddress,
        timeframe: "minute",
        token,
        ...window,
      });
      await recorder.record(request, ohlcvSchema);
    }
    const sol = tokenOhlcvRequest(network, { tokenAddress: config.solMint, timeframe: "minute", ...window });
    await recorder.record(sol, ohlcvSchema);
  }

  const txHashes = [...new Set(trades.map((trade) => trade.txHash))];
  for (const txHash of txHashes) await recordTransaction(config.solanaRpcUrl, txHash, fixturesDir);
  return txHashes;
}
