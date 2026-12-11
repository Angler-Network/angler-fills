import { Button } from "@/components/ui/button";
import type { BacktestResponse } from "@/lib/headline/api";
import type { RulePatch } from "@/lib/headline/types";
import { emptyNotices } from "@/lib/headline/view/empty-state";
import { rowSources } from "@/lib/headline/view/row-sources";
import { tradeRowView } from "@/lib/headline/view/trade-row";
import { BacktestProvenance } from "./backtest-provenance";
import { BacktestSources } from "./backtest-sources";
import { BacktestTotals } from "./backtest-totals";
import { testedLine } from "@/lib/headline/view/spans";
import { TradeTable } from "./trade-table";

type BacktestContentProps = {
  response: BacktestResponse;
  onChangeRule: (patch: RulePatch) => void;
};

/** One backtest: what it ran on, the totals and every trade. With no trade the notices speak alone: zero tiles would read like a result. */
export function BacktestContent({ response, onChangeRule }: BacktestContentProps) {
  const sources = rowSources(response);
  const rows = response.result.trades.map((trade) => tradeRowView(trade, response.articles[trade.newsId], sources));
  const notices = emptyNotices(response);
  const { suggestion } = response;
  return (
    <div className="flex flex-col gap-4">
      {notices.length > 0 && (
        <div className="flex flex-col items-start gap-3 rounded-card bg-app-card p-4 text-body text-app-muted">
          <ul role="status" className="flex flex-col gap-1">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
          {suggestion !== null && (
            <Button
              type="button"
              variant="primary"
              onClick={() => onChangeRule({ minImportance: suggestion.minImportance })}
            >
              Use {suggestion.minImportance}
            </Button>
          )}
        </div>
      )}
      <BacktestProvenance response={response} />
      {rows.length > 0 && (
        <>
          <p className="text-title text-app-ink">{testedLine(response)}</p>
          <BacktestTotals response={response} onChangeRule={onChangeRule} />
          <TradeTable rows={rows} />
        </>
      )}
      <BacktestSources response={response} />
    </div>
  );
}
