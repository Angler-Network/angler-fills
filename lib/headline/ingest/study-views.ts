import type { AppConfig } from "@/lib/config";
import { estimateTradeCost } from "@/lib/headline/cost";
import { usableCloses } from "@/lib/headline/entry-exit";
import { distinctNews } from "@/lib/headline/news";
import { eventStudy } from "@/lib/headline/study/event-study";
import type { Study, TradeCharts } from "@/lib/headline/study/schema";
import { tradeCharts } from "@/lib/headline/study/trade-chart";
import type { BacktestInput, BacktestResult } from "@/lib/headline/types";

/** What the result view draws besides the trades: the move of the price after the rule's headlines, and the candles round each trade. */
export function studyViews(
  input: BacktestInput,
  result: BacktestResult,
  config: AppConfig,
): { study: Study; tradeCharts: TradeCharts } {
  const { rule } = input;
  const { headline } = config;
  const items = distinctNews(input.news).filter((item) => !item.late && item.importanceScore >= rule.minImportance);
  const study = eventStudy({
    items,
    candles: usableCloses(input.candles),
    gapMinutes: input.maxGapMinutes,
    minImportance: rule.minImportance,
    horizons: headline.studyHorizonsMinutes,
    pathStepMinutes: headline.studyPathStepMinutes,
    bucketStarts: headline.studyImportanceBuckets,
    roundTripBps: estimateTradeCost(rule, input.pool, input.cost).estimatedCostBps,
  });
  return {
    study,
    tradeCharts: tradeCharts({
      trades: result.trades,
      candles: input.candles,
      holdingMinutes: rule.holdingMinutes,
      marginMinutes: headline.chartMarginMinutes,
      maxCharts: headline.maxTradeCharts,
    }),
  };
}
