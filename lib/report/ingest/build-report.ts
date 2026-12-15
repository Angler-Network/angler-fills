import "server-only";
import { collectReadTime } from "@/lib/coingecko/read-time";
import { reportWalletTradesRequest, type WalletWindow } from "@/lib/coingecko/endpoints/report-requests";
import { walletTradesSchema } from "@/lib/coingecko/endpoints/wallet-trades";
import { type AppConfig, getConfig } from "@/lib/config/config";
import type { NetworkFeeRead } from "@/lib/solana/transaction/network-fee-read";
import { readNetworkFee } from "@/lib/solana/transaction/transaction-fee";
import { budgetExhausted, computeSwapCost } from "../../shared/market/swap-cost";
import { computeTotals } from "../math/totals";
import type { ScaledUi } from "@/lib/solana/scaled-ui/scaled-ui";
import type { SolPool, Swap, SwapMarketData } from "../types";
import { assignFeeCarriers } from "./solana/fee-carrier";
import { buildLatency } from "./latency/latency";
import { marketPlan, readSwapMarketData } from "./market/market-data";
import { readScaledMints, type ScaledMints } from "./solana/scaled-mints";
import { candlesInUiUnits } from "@/lib/solana/scaled-ui/scaled-ui";
import { withScaledUi } from "./solana/scaled-ui-swaps";
import { mapLimit } from "@/lib/shared/async/map-limit";
import { networkFeesByTrade } from "./solana/network-fees";
import { readWalletTrades, type WalletTradesRead } from "./read-trades";
import { cachedGet, createReadCache, isBudgetReached, type ReadCache } from "./cache/request-cache";
import type { WalletReport } from "../schema/report-schema";
import { NO_PROGRESS, type ProgressSink } from "./report-progress";
import { reportProvenance } from "./report-provenance";
import { reportSources } from "./report-sources";
import { reportWindow } from "./report-window";
import { toSwap } from "./swap-mapper";

/** The SOL pools that priced a fee, each once, in the order the swaps first used them. */
function usedSolPools(market: readonly (SwapMarketData | null)[]): SolPool[] {
  const byAddress = new Map<string, SolPool>();
  for (const solPool of market.map((data) => data?.solPool ?? null)) {
    if (solPool !== null && !byAddress.has(solPool.address)) byAddress.set(solPool.address, solPool);
  }
  return [...byAddress.values()];
}

/** The candles of each scaled token of a swap, unless Coingecko already reports it in the wallet's units or it was not read, in the wallet's units like the amounts. */
function inUiUnits(swap: Swap, market: SwapMarketData, scaled: ReadonlyMap<string, ScaledUi>): SwapMarketData {
  const convert = (candles: SwapMarketData["soldCandles"], address: string) => {
    const entry = swap.scaledUi?.find((item) => item.mint === address);
    const config = scaled.get(address);
    return entry === undefined || entry.unit === "already_ui" || entry.unit === "not_read" || config === undefined
      ? candles
      : candlesInUiUnits(candles, config);
  };
  return {
    ...market,
    soldCandles: convert(market.soldCandles, swap.sold.address),
    boughtCandles: convert(market.boughtCandles, swap.bought.address),
  };
}

/** The symbols of the swaps' tokens. Coingecko answers the address as the symbol of a token it does not name: that is no symbol. */
export function tokenSymbols(market: readonly (SwapMarketData | null)[]): Record<string, string> {
  const symbols: Record<string, string> = {};
  for (const data of market) {
    for (const { address, symbol } of data?.poolTokens ?? []) {
      if (symbol !== "" && symbol !== address) symbols[address] = symbol;
    }
  }
  return symbols;
}

/** The execution-quality report of one wallet: its swaps of the last window, each priced against the market. */
export async function buildWalletReport(
  address: string,
  config: AppConfig = getConfig(),
  now: Date = new Date(),
  cache: ReadCache = createReadCache(config.report.maxCoingeckoCalls),
  progress: ProgressSink = NO_PROGRESS,
): Promise<WalletReport> {
  const window = await reportWindow(config, now);
  const { value, upstreamReadAt, newestReadAt } = await collectReadTime(() =>
    readReport(address, window, config, cache, progress),
  );
  const provenance = await reportProvenance(config, now, {
    coingecko: upstreamReadAt,
    coingeckoNewest: newestReadAt,
    solana: value.feesReadAt,
  });
  const { counts, totals } = value.report;
  console.info(
    `report ${address}: ${counts.coingeckoCalls} Coingecko calls (budget ${config.report.maxCoingeckoCalls}), ${counts.swaps} swaps, ${totals.swapsBudgetExhausted} not read for the budget`,
  );
  return { ...value.report, dataAsOf: provenance.coingecko.newestReadAt ?? provenance.coingecko.readAt, provenance };
}

/** The time of the oldest fee read the report used: a fee can come from the fee cache, read long before the report. */
function oldestFeeRead(fees: readonly NetworkFeeRead[]): Date | null {
  const times = fees.flatMap((fee) => (fee.status === "read" && fee.readAt !== undefined ? [fee.readAt] : []));
  return times.length === 0 ? null : new Date(Math.min(...times));
}

/** The scaled mints of the trades, then the network fee of each trade, then the trades as swaps in the wallet's units. */
async function readFeesAndSwaps(
  trades: WalletTradesRead["trades"],
  address: string,
  config: AppConfig,
  progress: ProgressSink,
): Promise<{ mints: ScaledMints; fees: NetworkFeeRead[]; swaps: Swap[] }> {
  progress.set({
    step: "fees",
    tradesRead: trades.length,
    feesRead: 0,
    feesTotal: new Set(trades.map((trade) => trade.txHash)).size,
    swapsPriced: 0,
  });
  const budget = { deadlineMs: Date.now() + config.solanaRpc.readBudgetMs, exhausted: false };
  // The mints come first: they are few, and a swap of a mint that was not read is left out of the totals.
  const mints = await readScaledMints(
    trades.flatMap((trade) => [trade.fromTokenAddress, trade.toTokenAddress]),
    config,
    budget,
  );
  const fees = await networkFeesByTrade(
    trades,
    async (signature) => {
      const fee = await readNetworkFee(signature, config, { budget });
      progress.increment("feesRead");
      return fee;
    },
    config.solanaRpc.concurrency,
  );
  const unscaled = trades.map((trade, index) => toSwap(trade, fees[index] ?? { status: "not_read" }));
  const swaps = withScaledUi(
    unscaled,
    new Map(
      trades.map((trade, index) => {
        const fee = fees[index];
        return [trade.txHash, fee?.status === "read" ? fee.tokenChanges : []] as const;
      }),
    ),
    address,
    mints,
  );
  return { mints, fees, swaps };
}

/** The market data of each swap within the call budget, and its cost row. */
async function priceSwaps(
  swaps: Swap[],
  mints: ScaledMints,
  config: AppConfig,
  cache: ReadCache,
  progress: ProgressSink,
) {
  const costParams = {
    marketPriceMaxGapMinutes: config.marketPriceMaxGapMinutes,
    thinLiquidityTradeShare: config.thinLiquidityTradeShare,
    maxPriceDeviationBps: config.report.maxPriceDeviationBps,
  };
  const plan = marketPlan(swaps, config.marketPriceMaxGapMinutes);
  progress.set({ step: "market" });
  const market = await mapLimit(swaps, config.report.concurrency, async (swap) => {
    try {
      return inUiUnits(swap, await readSwapMarketData(swap, plan, config, cache), mints.scaled);
    } catch (error) {
      if (isBudgetReached(error)) return null;
      throw error;
    } finally {
      progress.increment("swapsPriced");
    }
  });
  const rows = assignFeeCarriers(
    swaps.map((swap, index) => {
      const data = market[index];
      return data === null || data === undefined ? budgetExhausted(swap) : computeSwapCost(swap, data, costParams);
    }),
    market,
    costParams,
  );
  return { market, rows };
}

async function readReport(
  address: string,
  window: WalletWindow,
  config: AppConfig,
  cache: ReadCache,
  progress: ProgressSink,
): Promise<{ report: Omit<WalletReport, "dataAsOf" | "provenance">; feesReadAt: Date | null }> {
  const read = await readWalletTrades(
    (cursor) =>
      cachedGet(
        cache,
        reportWalletTradesRequest(config.coingecko.network, { address, window, includeAnomalous: true, cursor }),
        walletTradesSchema,
        config,
      ),
    config.report.maxTrades,
  );

  const { mints, fees, swaps } = await readFeesAndSwaps(read.trades, address, config, progress);
  const { market, rows } = await priceSwaps(swaps, mints, config, cache, progress);
  progress.set({ step: "news" });
  const latency = await buildLatency(rows, config, cache, window);

  const report = {
    wallet: address,
    network: config.coingecko.network,
    mode: config.demoMode ? "demo" : "live",
    window,
    counts: {
      tradesRead: read.tradesRead,
      swaps: swaps.length,
      truncated: read.truncated,
      coingeckoCalls: cache.calls,
    },
    feesFilling: false,
    rows,
    totals: computeTotals(rows, {
      quoteAssets: new Set(config.quoteAssetAddresses),
      excludedAnomalous: read.excludedAnomalous,
    }),
    costLevels: config.swap.costLevels,
    tokenSymbols: tokenSymbols(market),
    latency,
    sources: reportSources(config, usedSolPools(market)),
  } satisfies Omit<WalletReport, "dataAsOf" | "provenance">;
  return { report, feesReadAt: oldestFeeRead(fees) };
}
