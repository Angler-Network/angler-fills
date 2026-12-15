import type { StockNotice as StockNoticeView } from "@/lib/headline/view/backtest/news/stock-notice";

type StockNoticeProps = {
  notice: StockNoticeView;
};

/** The label and the three things to know about a tokenized stock's result, above the rest of it. */
export function StockNotice({ notice }: StockNoticeProps) {
  return (
    <div
      role="note"
      className="flex flex-col gap-1.5 rounded-card border border-app-hairline bg-app-card shadow-card p-4 text-control text-app-muted"
    >
      <p className="flex items-center gap-2 text-app-ink">
        <span className="rounded-control bg-app-chip px-2 py-0.5 text-caption font-semibold">{notice.label}</span>
        Tokenized stock
      </p>
      {notice.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
