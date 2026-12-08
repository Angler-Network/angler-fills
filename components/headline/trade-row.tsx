import type { TradeRowView } from "@/lib/headline/view/trade-row";
import { Badge } from "@/components/ui/badge";
import type { ReactNode } from "react";
import { toneClass } from "./tone";
import { CELL, CELL_TITLE, TRADE_COLUMNS } from "./trade-columns";

type TradeRowProps = {
  row: TradeRowView;
};

function Article({ row }: TradeRowProps) {
  const { article } = row;
  if (article === null) return <span className="text-app-muted">News {row.newsId}</span>;
  return (
    <>
      {article.url === null ? (
        <span className="text-app-ink">{article.title}</span>
      ) : (
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-app-ink underline underline-offset-2"
        >
          {article.title}
        </a>
      )}
      <span className="block text-label text-app-muted">Ingested {row.ingestedText} (rounded up to the second)</span>
      <span className="block text-label text-app-faint">
        Published {article.publishedText}, importance {article.importance}
      </span>
    </>
  );
}

function Candle({ point, wait }: { point: TradeRowView["entry"]; wait?: string | null }) {
  if (point === null) return <span className="text-app-faint">none</span>;
  return (
    <>
      <span className="block tabular-nums text-app-ink">{point.priceText}</span>
      <span className="block text-label text-app-muted">{point.timeText}</span>
      {wait != null && <span className="block text-label text-app-muted">{wait} after the ingest</span>}
    </>
  );
}

function ExactValues({ row }: TradeRowProps) {
  if (row.money === null) return null;
  return (
    <details className="mt-1 text-label">
      <summary className="text-app-muted">Exact values</summary>
      <dl className="mt-1 flex flex-col gap-1">
        {row.money.exact.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-app-muted">{label}</dt>
            <dd className="break-all font-mono text-app-faint">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

type TradeCellProps = {
  column: keyof typeof TRADE_COLUMNS;
  className?: string;
  children: ReactNode;
};

/** A cell with its column title inside it: on a phone the headings are gone and the title names the value. */
function TradeCell({ column, className = "", children }: TradeCellProps) {
  return (
    <td role="cell" data-label={TRADE_COLUMNS[column]} className={`${CELL} ${className}`}>
      <span className={CELL_TITLE}>{TRADE_COLUMNS[column]}</span>
      {children}
    </td>
  );
}

/** One news item of the backtest: what happened to it, and for a priced trade the figures with their inputs. */
export function TradeRow({ row }: TradeRowProps) {
  const { money } = row;
  return (
    <tr role="row" className="border-t border-app-hairline align-top max-md:block max-md:py-3">
      <TradeCell column="status">
        <Badge tone={row.statusLabel === "Blocked by cost" ? "warn" : "neutral"}>{row.statusLabel}</Badge>
        {row.reason !== null && <span className="block max-w-56 text-label text-app-muted">{row.reason}</span>}
      </TradeCell>
      <TradeCell column="news" className="max-w-80">
        <Article row={row} />
      </TradeCell>
      <TradeCell column="entry">
        <Candle point={row.entry} wait={row.entryWaitText} />
      </TradeCell>
      <TradeCell column="exit">
        <Candle point={row.exit} />
      </TradeCell>
      {money === null ? (
        <td role="cell" colSpan={4} className={`${CELL} text-app-faint`}>
          No figures: the trade has no prices.
        </td>
      ) : (
        <>
          <TradeCell column="gross" className={`tabular-nums ${toneClass(money.grossTone)}`}>
            {money.grossText}
            <span className="block text-label text-app-muted">{money.grossReturnText}</span>
          </TradeCell>
          <TradeCell column="estimate" className="tabular-nums">
            {money.estimatedBpsText}
            <span className="block text-label text-app-muted">Limit {money.limitBpsText}</span>
            <span className="block max-w-56 text-label text-app-faint">{money.estimatedInputsText}</span>
          </TradeCell>
          <TradeCell column="cost" className="tabular-nums">
            {money.realisedUsdText}
            <span className="block text-label text-app-muted">{money.realisedBpsText}</span>
            <span className="block max-w-56 text-label text-app-faint">{money.realisedInputsText}</span>
            <ExactValues row={row} />
          </TradeCell>
          <TradeCell column="net" className={`tabular-nums ${toneClass(money.netTone)}`}>
            {money.netText}
          </TradeCell>
        </>
      )}
    </tr>
  );
}
