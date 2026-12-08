import type { BacktestResponse } from "@/lib/headline/api";
import { emptyNotices } from "@/lib/headline/view/empty-state";
import { tradeRowView } from "@/lib/headline/view/trade-row";
import { BacktestSources } from "./backtest-sources";
import { BacktestTotals } from "./backtest-totals";
import { TradeTable } from "./trade-table";

type BacktestContentProps = {
  response: BacktestResponse;
};

/** One backtest: what it ran on, the totals and every trade. */
export function BacktestContent({ response }: BacktestContentProps) {
  const rows = response.result.trades.map((trade) => tradeRowView(trade, response.articles[trade.newsId]));
  const notices = emptyNotices(response);
  return (
    <div className="flex flex-col gap-4">
      {notices.length > 0 && (
        <ul role="status" className="flex flex-col gap-1 rounded-card bg-app-card p-4 text-body text-app-muted">
          {notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      )}
      <BacktestTotals totals={response.result.totals} />
      <TradeTable rows={rows} />
      <BacktestSources response={response} />
    </div>
  );
}
