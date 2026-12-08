import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { poolListSchema, poolSchema } from "@/lib/coingecko/pool";
import { solCandlesRequest, solPoolsRequest, swapMarketRequests } from "@/lib/coingecko/report-requests";
import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { AppConfig } from "@/lib/config";
import { chooseSolFeePool } from "@/lib/report/ingest/sol-fee-pool";
import type { Recorder } from "./recorder";
import { recordTransaction } from "./solana";

/**
 * Everything the report reads for each swap: its pool with liquidity, the minute candles of both sides,
 * the Solana transaction, and for the network fee the SOL pool list and the candles of the pool chosen from it.
 */
export async function recordSwapData(
  recorder: Recorder,
  config: AppConfig,
  trades: WalletTrade[],
  fixturesDir: string,
): Promise<string[]> {
  const gapMinutes = config.marketPriceMaxGapMinutes;
  const solPools = await recorder.record(solPoolsRequest(config.coingecko.network, config.solMint), poolListSchema);
  const solPool = chooseSolFeePool(solPools, config.solMint, config.quoteAssetAddresses);
  for (const trade of trades) {
    const requests = swapMarketRequests(config.coingecko.network, trade, { gapMinutes });
    await recorder.record(requests.pool, poolSchema);
    for (const candles of [requests.baseCandles, requests.quoteCandles]) {
      await recorder.record(candles, ohlcvSchema);
    }
    if (solPool !== null) {
      const solOptions = { gapMinutes, solMint: config.solMint, solPoolAddress: solPool.address };
      await recorder.record(solCandlesRequest(config.coingecko.network, trade, solOptions), ohlcvSchema);
    }
  }

  const txHashes = [...new Set(trades.map((trade) => trade.txHash))];
  for (const txHash of txHashes) await recordTransaction(config.solanaRpcUrl, txHash, fixturesDir);
  return txHashes;
}
