import type { TradeRowView } from "@/lib/headline/view/trade-row";
import { Badge } from "@/components/ui/badge";
import { HeadlineTitle } from "@/components/ui/headline-title";
import { ExactValues } from "@/components/ui/exact-values";
import type { ReactNode } from "react";
import { toneClass } from "./tone";
import type { RowReplay } from "./row-replay";
import { CELL, CELL_TITLE, TRADE_COLUMNS } from "./trade-columns";

type TradeRowProps = {
  row: TradeRowView;
  /** The candles round the trade, drawn under the article when the row has them. */
  chart?: ReactNode;
  /** Set when the page can replay a headline: the row then offers it. */
  replay?: RowReplay | null;
};

function Article({ row }: { row: TradeRowView }) {
  const { article } = row;
  if (article === null) return <span className="text-app-muted">News {row.newsId}</span>;
  return (
    <>
      <HeadlineTitle {...article} />
      <span className="block text-caption text-app-muted">
        Angler read it {row.ingestedText} (rounded up to the second)
      </span>
      <span className="block text-caption text-app-faint">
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
      <span className="block text-caption text-app-muted">{point.timeText}</span>
      {wait != null && <span className="block text-caption text-app-muted">{wait} after Angler read it</span>}
    </>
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
export function TradeRow({ row, chart, replay }: TradeRowProps) {
  const { money } = row;
  return (
    <tr role="row" className="border-t border-app-hairline align-top max-md:block max-md:py-3">
      <TradeCell column="status">
        <Badge tone={row.statusLabel.startsWith("Blocked") ? "warn" : "neutral"}>{row.statusLabel}</Badge>
        {row.reason !== null && <span className="block max-w-56 text-caption text-app-muted">{row.reason}</span>}
      </TradeCell>
      {money === null ? (
        <TradeCell column="net">
          <span className="text-app-faint">none</span>
        </TradeCell>
      ) : (
        <TradeCell column="net" className={`tabular-nums ${toneClass(money.netTone)}`}>
          {money.netText}
        </TradeCell>
      )}
      <TradeCell column="news" className="max-w-80">
        <Article row={row} />
        {replay?.ids.has(row.newsId) === true && (
          <button
            type="button"
            disabled={replay.disabled}
            onClick={() => replay.onReplay(row.newsId)}
            className="mt-2 h-7 rounded-control bg-app-chip px-2 text-caption font-semibold text-app-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            Replay this headline now
          </button>
        )}
        {chart != null && (
          <details className="mt-2">
            <summary className="cursor-pointer text-caption text-app-muted">Show the candles</summary>
            <div className="mt-2 min-w-72">{chart}</div>
          </details>
        )}
      </TradeCell>
      <TradeCell column="entry">
        <Candle point={row.entry} wait={row.entryWaitText} />
      </TradeCell>
      <TradeCell column="exit">
        <Candle point={row.exit} />
      </TradeCell>
      {money === null ? (
        <td role="cell" colSpan={3} className={`${CELL} text-app-faint`}>
          No figures: the trade has no prices.
        </td>
      ) : (
        <>
          <TradeCell column="gross" className={`tabular-nums ${toneClass(money.grossTone)}`}>
            {money.grossText}
            <span className="block text-caption text-app-muted">{money.grossReturnText}</span>
          </TradeCell>
          <TradeCell column="estimate" className="tabular-nums">
            {money.estimatedBpsText}
            <span className="block text-caption text-app-muted">Limit {money.limitBpsText}</span>
            <span className="block max-w-56 text-caption text-app-faint">{money.estimatedInputsText}</span>
          </TradeCell>
          <TradeCell column="cost" className="tabular-nums">
            {money.realisedUsdText}
            <span className="block text-caption text-app-muted">{money.realisedBpsText}</span>
            <span className="block max-w-56 text-caption text-app-faint">{money.realisedInputsText}</span>
            <ExactValues entries={money.exact} />
          </TradeCell>
        </>
      )}
    </tr>
  );
}
