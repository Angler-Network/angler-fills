import "server-only";
import type { CallToolResult } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { describeError } from "@/lib/api/errors/describe-error";
import { retryOnTimeout } from "@/lib/api/retry-timeout";
import { type AppConfig } from "@/lib/config/config";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import { toBacktestFailure } from "@/lib/headline/ingest/backtest/backtest-failure";
import { cachedBacktest } from "@/lib/headline/ingest/backtest/backtest-cache";
import type { Rule } from "@/lib/headline/types";
import { limitToolCall } from "./limits";
import { resolveToken, isFailure } from "./resolve-token";
import type { backtestInput, backtestOutput } from "./schemas";
import { ATTRIBUTION } from "./schemas";
import { headlinePageUrl, sourceOf } from "./sources";
import { toolFailure, toolOk } from "./tool-result";

const SECONDS_TO_MS = 1000;

const isoOf = (unixSeconds: number | null): string | null =>
  unixSeconds === null ? null : new Date(unixSeconds * SECONDS_TO_MS).toISOString();

/** The backtest of the page, as the tool outputs it: the same figures, snake_case, each with its unit in the name. */
export function backtestResult(response: BacktestResponse, origin: string): z.infer<typeof backtestOutput> {
  const { result, study, news, candles, pool } = response;
  const { totals, edge, rule } = result;
  return {
    token: { mint: response.token.address, symbol: response.token.symbol },
    rule: {
      min_importance: rule.minImportance,
      size_usd: rule.sizeUsd,
      holding_minutes: rule.holdingMinutes,
      max_cost_bps: rule.maxCostBps,
    },
    sample_size: study.all.priced,
    median_move_after_news: study.all.byHorizon.map((horizon) => ({
      horizon_minutes: horizon.minutes,
      sample_size: horizon.n,
      median_move_bps: horizon.median,
      first_quartile_bps: horizon.q1,
      third_quartile_bps: horizon.q3,
    })),
    round_trip_cost_bps: study.roundTripBps,
    edge: {
      verdict: edge.verdict,
      median_move_bps: edge.medianMoveBps,
      cost_bps: edge.costBps,
      holding_minutes: edge.holdingMinutes,
      sample_size: edge.n,
    },
    totals: {
      headlines: totals.newsItems,
      trades_taken: totals.taken,
      blocked_by_cost: totals.blockedByCost,
      blocked_no_edge: totals.blockedNoEdge,
      no_price: totals.noPrice,
      skipped_late: totals.skippedLate,
      skipped_overlap: totals.skippedOverlap,
      gross_pnl_usd: totals.grossPnlUsd,
      cost_usd: totals.costUsd,
      net_pnl_usd: totals.netPnlUsd,
      hit_rate: totals.hitRate,
    },
    window: {
      news_from: news.from,
      news_to: news.to,
      candles_from: isoOf(candles.coveredFrom),
      candles_to: isoOf(candles.coveredTo),
      candle_windows_read: candles.windows.read,
      candle_windows_planned: candles.windows.planned,
    },
    pool: { address: pool.address, name: pool.name, dex: pool.dex, liquidity_usd: result.pool.liquidityUsd },
    sources: [
      sourceOf("CoinGecko", response.provenance),
      sourceOf("CoinGecko", response.poolProvenance),
      sourceOf("Angler", response.newsProvenance),
    ],
    attribution: ATTRIBUTION,
    page_url: headlinePageUrl(origin, rule),
  };
}

export async function backtestTool(
  input: z.infer<typeof backtestInput>,
  request: Request,
  config: AppConfig,
  origin: string,
): Promise<CallToolResult> {
  const limited = limitToolCall(request, "backtest");
  if (limited !== null) return toolFailure(limited);
  try {
    const token = await resolveToken(input.token, config);
    if (isFailure(token)) return toolFailure(token);
    const rule: Rule = {
      token: token.mint,
      side: "buy",
      minImportance: input.min_importance,
      keyword: "",
      sizeUsd: input.size_usd,
      holdingMinutes: input.holding_minutes,
      maxCostBps: input.max_cost_bps,
    };
    return toolOk(backtestResult(await retryOnTimeout(() => cachedBacktest(rule, config)), origin));
  } catch (error) {
    const failure = toBacktestFailure(error);
    console.error("mcp backtest failed:", failure.body.error, describeError(error));
    return toolFailure(failure);
  }
}
