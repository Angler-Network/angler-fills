"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { StateFrame } from "@/components/ui/state-frame";
import { Newspaper } from "lucide-react";
import type { BacktestResponse } from "@/lib/headline/schema/api";
import type { RulePatch } from "@/lib/headline/types";
import { SECONDS_PER_MINUTE } from "@/lib/shared/time";
import { emptyNotices } from "@/lib/headline/view/backtest/news/empty-state";
import { type FunnelSegment, funnelOf } from "@/lib/headline/view/backtest/news/funnel";
import { stockNotice } from "@/lib/headline/view/backtest/news/stock-notice";
import { rowSources } from "@/lib/headline/view/backtest/news/row-sources";
import { testedLine } from "@/lib/headline/view/backtest/news/spans";
import { replayPageUrl } from "@/lib/headline/view/rule/rule-link";
import { BacktestProvenance } from "./backtest-provenance";
import { BacktestSources } from "./backtest-sources";
import { BacktestTotals } from "./backtest-totals";
import { EventStudyBlock } from "../study/event-study-block";
import { FunnelBar } from "./funnel-bar";
import { LateEntryCard } from "../study/late-entry-card";
import { PublisherOutCard } from "../study/publisher-out-card";
import { ReceivedWithinCard } from "../study/received-within-card";
import type { RowReplay } from "../trades/row-replay";
import { StockNotice } from "./stock-notice";
import { TradeChart } from "./trade-chart";
import { TradeTable } from "../trades/trade-table";
import { TimelineSummaryLine } from "./timeline-summary";

type BacktestContentProps = {
  response: BacktestResponse;
  onChangeRule: (patch: RulePatch) => void;
  replay: RowReplay | null;
  /** Trade rows rendered before the reader asks for all of them. */
  tableMaxRows: number;
};

function chartsOf(response: BacktestResponse) {
  const holdSeconds = response.result.rule.holdingMinutes * SECONDS_PER_MINUTE;
  return Object.fromEntries(
    response.result.trades.flatMap((trade) => {
      const candles = response.tradeCharts[trade.newsId];
      if (candles === undefined) return [];
      const chart = (
        <TradeChart
          candles={candles}
          ingestedAt={trade.ingestedAt}
          entryTime={"entry" in trade ? (trade.entry?.candleTime ?? null) : null}
          exitTime={"exit" in trade ? trade.exit.candleTime : null}
          holdSeconds={holdSeconds}
        />
      );
      return [[trade.newsId, chart] as const];
    }),
  );
}

/** One backtest: what it ran on, the result, the move of the price after the headlines and every trade. With no trade the notices speak alone: zero tiles would read like a result. */
export function BacktestContent({ response, onChangeRule, replay, tableMaxRows }: BacktestContentProps) {
  const [selected, setSelected] = useState<FunnelSegment["key"] | null>(null);
  const sources = rowSources(response);
  const funnel = funnelOf(response);
  const statuses = funnel.segments.find((segment) => segment.key === selected)?.statuses;
  const trades = response.result.trades.filter((trade) => statuses === undefined || statuses.includes(trade.status));
  const notices = emptyNotices(response);
  const { suggestion } = response;
  const hasTrades = response.result.trades.length > 0;
  const stock = stockNotice(response);
  return (
    <div className="flex flex-col gap-4">
      {stock !== null && <StockNotice notice={stock} />}
      {notices.length > 0 && (
        <StateFrame
          icon={Newspaper}
          heading="h3"
          title="No trade for this rule"
          action={
            suggestion !== null && (
              <Button
                type="button"
                variant="primary"
                onClick={() => onChangeRule({ minImportance: suggestion.minImportance })}
              >
                Use {suggestion.minImportance}
              </Button>
            )
          }
        >
          <ul className="flex flex-col gap-1">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </StateFrame>
      )}
      <BacktestProvenance response={response} />
      {hasTrades && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-setting-title text-app-ink">{testedLine(response)}</p>
            <ButtonLink variant="secondary" href={replayPageUrl(response.result.rule)}>
              Replay a past headline, step by step
            </ButtonLink>
          </div>
          <BacktestTotals response={response} onChangeRule={onChangeRule} />
          <TimelineSummaryLine summary={response.timelineSummary} />
          <EventStudyBlock study={response.study} symbol={response.token.symbol} rule={response.result.rule} />
          {response.lateEntry.priced > 0 && (
            <LateEntryCard
              late={response.lateEntry}
              symbol={response.token.symbol}
              holdingMinutes={response.result.rule.holdingMinutes}
              pool={response.pool}
              candles={response.provenance}
              news={response.newsProvenance}
            />
          )}
          <PublisherOutCard response={response} />
          <ReceivedWithinCard response={response} />
          <FunnelBar funnel={funnel} selected={selected} onSelect={setSelected} />
          <TradeTable
            trades={trades}
            articles={response.articles}
            sources={sources}
            timelines={response.timelines}
            priceSource={`the ${response.pool.name} pool's minute candles (CoinGecko)`}
            charts={chartsOf(response)}
            replay={replay}
            maxRows={tableMaxRows}
          />
        </>
      )}
      <BacktestSources response={response} />
    </div>
  );
}
