import "server-only";
import { isAddress } from "@solana/kit";
import type { CallToolResult } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { describeError } from "@/lib/api/errors/describe-error";
import { explorerTxUrl } from "@/lib/shared/links";
import { cachedWalletReport, hasCachedReport } from "@/lib/report/ingest/cache/report-cache";
import { invalidWallet, toReportFailure } from "@/lib/report/ingest/report-error";
import { isFillingFees } from "@/lib/report/ingest/solana/fee-fill";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { sortRows } from "@/lib/report/view/swaps/sort-rows";
import { limitReportCall } from "./limits";
import type { reportInput, reportOutput } from "./schemas";
import { ATTRIBUTION } from "./schemas";
import { reportPageUrl, sourceOf } from "./sources";
import { toolFailure, toolOk } from "./tool-result";

const TOP_SWAPS = 5;
const SECONDS_TO_MS = 1000;

/** The report of the page, as the tool outputs it: the totals, the pools, the five dearest swaps and what is left out of them. */
export function reportResult(report: WalletReport, origin: string): z.infer<typeof reportOutput> {
  const { overall } = report.totals;
  const { counts, totals } = report;
  const dearest = sortRows(report.rows)
    .filter((row) => row.status === "priced")
    .slice(0, TOP_SWAPS);
  return {
    wallet: report.wallet,
    window: report.window,
    total_cost_usd: overall.totalCost,
    cost_bps: overall.costBps,
    value_sold_usd: overall.valueIn,
    cost_by_pool: totals.byPool.map((pool) => ({
      pool_address: pool.key,
      dex: pool.dex,
      token_mint: pool.token,
      token_symbol: report.tokenSymbols[pool.token] ?? null,
      swaps: pool.swaps,
      total_cost_usd: pool.totalCost,
      cost_bps: pool.costBps,
      pool_liquidity_usd: pool.poolLiquidityUsd,
    })),
    most_expensive_swaps: dearest.map((row) => ({
      tx_signature: row.swap.txSignature,
      explorer_url: explorerTxUrl(row.swap.txSignature),
      executed_at: new Date(row.swap.timestamp * SECONDS_TO_MS).toISOString(),
      dex: row.swap.dex,
      pool_address: row.swap.poolAddress,
      value_sold_usd: row.valueIn,
      thin_liquidity: row.thinLiquidity.flagged,
      total_cost_usd: row.totalCost,
      cost_bps: row.costBps,
    })),
    coverage: {
      trades_read: counts.tradesRead,
      swaps_in_report: counts.swaps,
      swaps_in_totals: overall.swaps,
      without_market_price: totals.swapsWithoutMarketPrice,
      unreliable_market_price: totals.swapsWithUnreliableMarketPrice,
      invalid_amount: totals.swapsWithInvalidAmount,
      multiplier_not_read: totals.swapsMultiplierNotRead,
      budget_exhausted: totals.swapsBudgetExhausted,
      without_network_fee: totals.swapsWithoutNetworkFee,
      excluded_anomalous: totals.excludedAnomalous,
      more_trades_than_read: counts.truncated,
      network_fees_still_reading: report.feesFilling,
    },
    sources: [
      sourceOf("CoinGecko", report.provenance.coingecko),
      sourceOf("Solana", report.provenance.solana),
      sourceOf("Angler", report.provenance.angler),
    ],
    attribution: ATTRIBUTION,
    page_url: reportPageUrl(origin, report.wallet),
  };
}

export async function reportTool(
  { wallet }: z.infer<typeof reportInput>,
  request: Request,
  origin: string,
): Promise<CallToolResult> {
  if (!isAddress(wallet)) return toolFailure(invalidWallet());
  const limited = limitReportCall(request, wallet, hasCachedReport(wallet));
  if (limited !== null) return toolFailure(limited);
  try {
    const report = await cachedWalletReport(wallet);
    return toolOk(reportResult({ ...report, feesFilling: isFillingFees(wallet) }, origin));
  } catch (error) {
    console.error("mcp report failed:", describeError(error));
    return toolFailure(toReportFailure(error));
  }
}
