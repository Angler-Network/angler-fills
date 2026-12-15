import { ohlcvSchema } from "@/lib/coingecko/endpoints/ohlcv";
import { poolListSchema, poolSchema } from "@/lib/coingecko/endpoints/pool";
import { poolRequest } from "@/lib/coingecko/endpoints/pool-details";
import { poolCandlesRequest, solPoolsRequest } from "@/lib/coingecko/endpoints/report-requests";
import type { WalletTrade } from "@/lib/coingecko/endpoints/wallet-trades";
import type { AppConfig } from "@/lib/config/config";
import { poolCandlePlan, solCandlePlan } from "@/lib/report/ingest/market/candle-plan";
import { readSolFeeCandles } from "@/lib/report/ingest/market/sol-fee-candles";
import { rankSolFeePools } from "@/lib/shared/market/sol-fee-pool";
import type { Recorder } from "../recorder";
import { recordTransaction } from "./solana";

/**
 * What the report reads from Coingecko for each swap: its pool with liquidity, the minute candles of both sides, and for
 * the network fee the SOL pool list and the candles of its ranked pools (up to `SOL_FEE_POOL_FALLBACKS`, until one
 * prices the swap). The candles are read in the windows the report plans from the same swaps, one request for all the
 * swaps of a pool that a window covers.
 */
async function recordSwapMarket(recorder: Recorder, config: AppConfig, trades: readonly WalletTrade[]): Promise<void> {
  const network = config.coingecko.network;
  const gapMinutes = config.marketPriceMaxGapMinutes;
  const poolWindow = poolCandlePlan(trades, gapMinutes);
  const solWindow = solCandlePlan(trades, gapMinutes);
  const solPools = await recorder.record(solPoolsRequest(network, config.solMint), poolListSchema);
  const rankedSolPools = rankSolFeePools(solPools, config.solMint, config.quoteAssetAddresses);
  for (const trade of trades) {
    await recorder.record(poolRequest(network, trade.poolAddress), poolSchema);
    for (const token of ["base", "quote"]) {
      const request = poolCandlesRequest(network, { poolAddress: trade.poolAddress, token }, poolWindow(trade));
      await recorder.record(request, ohlcvSchema);
    }
    // The same selection as the report, so the candles recorded are the candles it reads, in the same order.
    await readSolFeeCandles(rankedSolPools, config.report.solFeePoolFallbacks, trade.timestamp, gapMinutes, (pool) =>
      recorder.record(
        poolCandlesRequest(network, { poolAddress: pool.address, token: config.solMint }, solWindow(trade.timestamp)),
        ohlcvSchema,
      ),
    );
  }
}

/** Everything the report reads for each swap: its market data and its Solana transaction. */
export async function recordSwapData(
  recorder: Recorder,
  config: AppConfig,
  trades: WalletTrade[],
  fixturesDir: string,
): Promise<string[]> {
  await recordSwapMarket(recorder, config, trades);
  const txHashes = [...new Set(trades.map((trade) => trade.txHash))];
  for (const txHash of txHashes) await recordTransaction(config.solanaRpcUrl, txHash, fixturesDir);
  return txHashes;
}
