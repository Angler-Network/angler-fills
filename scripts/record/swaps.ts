import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { poolSchema } from "@/lib/coingecko/pool";
import { swapMarketRequests } from "@/lib/coingecko/report-requests";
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
  const options = { gapMinutes: config.marketPriceMaxGapMinutes, solMint: config.solMint };
  for (const trade of trades) {
    const requests = swapMarketRequests(config.coingecko.network, trade, options);
    await recorder.record(requests.pool, poolSchema);
    for (const candles of [requests.baseCandles, requests.quoteCandles, requests.solCandles]) {
      await recorder.record(candles, ohlcvSchema);
    }
  }

  const txHashes = [...new Set(trades.map((trade) => trade.txHash))];
  for (const txHash of txHashes) await recordTransaction(config.solanaRpcUrl, txHash, fixturesDir);
  return txHashes;
}
