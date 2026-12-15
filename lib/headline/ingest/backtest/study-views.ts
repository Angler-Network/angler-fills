import type { AppConfig } from "@/lib/config/config";
import { estimateTradeCost } from "@/lib/headline/engine/cost";
import { usableCloses } from "@/lib/shared/market/entry-exit";
import { distinctNews } from "@/lib/headline/engine/news";
import { eventStudy } from "@/lib/headline/study/event-study";
import { lateEntry } from "@/lib/headline/study/late-entry";
import type { LateEntry } from "@/lib/headline/study/late-entry-schema";
import type { Study, TradeCharts } from "@/lib/headline/study/schema";
import { tradeCharts } from "@/lib/headline/study/trade-chart";
import type { BacktestInput, BacktestResult } from "@/lib/headline/types";

/** What the result view draws besides the trades: the move of the price after the rule's headlines, the same trades entered later, and the candles round each trade. */
export function studyViews(
  input: BacktestInput,
  result: BacktestResult,
  config: AppConfig,
): { study: Study; lateEntry: LateEntry; tradeCharts: TradeCharts } {
  const { rule } = input;
  const { headline } = config;
  const items = distinctNews(input.news).filter((item) => !item.late && item.importanceScore >= rule.minImportance);
  const closes = usableCloses(input.candles);
  const study = eventStudy({
    items,
    candles: closes,
    gapMinutes: input.maxGapMinutes,
    minImportance: rule.minImportance,
    horizons: headline.studyHorizonsMinutes,
    pathStepMinutes: headline.studyPathStepMinutes,
    bucketStarts: headline.studyImportanceBuckets,
    roundTripBps: estimateTradeCost(rule, input.pool, input.cost).estimatedCostBps,
  });
  return {
    study,
    lateEntry: lateEntry({
      trades: result.trades,
      candles: closes,
      side: rule.side,
      delayMinutes: headline.lateEntryMinutes,
    }),
    tradeCharts: tradeCharts({
      trades: result.trades,
      candles: input.candles,
      holdingMinutes: rule.holdingMinutes,
      marginMinutes: headline.chartMarginMinutes,
      maxCharts: headline.maxTradeCharts,
    }),
  };
}
