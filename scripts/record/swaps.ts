import { ohlcvSchema } from "@/lib/coingecko/ohlcv";
import { poolListSchema, poolSchema } from "@/lib/coingecko/pool";
import { solCandlesRequest, solPoolsRequest, swapMarketRequests } from "@/lib/coingecko/report-requests";
import type { WalletTrade } from "@/lib/coingecko/wallet-trades";
import type { AppConfig } from "@/lib/config";
import { readSolFeeCandles } from "@/lib/report/ingest/sol-fee-candles";
import { rankSolFeePools } from "@/lib/report/ingest/sol-fee-pool";
import type { Recorder } from "./recorder";
import { recordTransaction } from "./solana";

/**
 * Everything the report reads for each swap: its pool with liquidity, the minute candles of both sides,
 * the Solana transaction, and for the network fee the SOL pool list and the candles of its ranked pools (up to
 * `SOL_FEE_POOL_FALLBACKS`, until one prices the swap).
 */
export async function recordSwapData(
  recorder: Recorder,
  config: AppConfig,
  trades: WalletTrade[],
  fixturesDir: string,
): Promise<string[]> {
  const gapMinutes = config.marketPriceMaxGapMinutes;
  const solPools = await recorder.record(solPoolsRequest(config.coingecko.network, config.solMint), poolListSchema);
  const rankedSolPools = rankSolFeePools(solPools, config.solMint, config.quoteAssetAddresses);
  for (const trade of trades) {
    const requests = swapMarketRequests(config.coingecko.network, trade, { gapMinutes });
    await recorder.record(requests.pool, poolSchema);
    for (const candles of [requests.baseCandles, requests.quoteCandles]) {
      await recorder.record(candles, ohlcvSchema);
    }
    // The same selection as the report, so the candles recorded are the candles it reads, in the same order.
    await readSolFeeCandles(rankedSolPools, config.report.solFeePoolFallbacks, trade.timestamp, gapMinutes, (pool) =>
      recorder.record(
        solCandlesRequest(config.coingecko.network, trade, {
          gapMinutes,
          solMint: config.solMint,
          solPoolAddress: pool.address,
        }),
        ohlcvSchema,
      ),
    );
  }

  const txHashes = [...new Set(trades.map((trade) => trade.txHash))];
  for (const txHash of txHashes) await recordTransaction(config.solanaRpcUrl, txHash, fixturesDir);
  return txHashes;
}
