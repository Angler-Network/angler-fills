import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { TradeLineView } from "@/lib/headline/view/trades/trade-line";
import type { TradeRowView } from "@/lib/headline/view/trades/trade-row";
import { TRADE_COLUMNS, WIDE } from "./trade-columns";
import type { RowReplay } from "./row-replay";
import { toneClass } from "./tone";
import { TradeDetail } from "./trade-detail";
import type { TimelineStep } from "@/lib/headline/timeline/timeline";

type TradeRowProps = {
  row: TradeRowView;
  line: TradeLineView;
  expanded: boolean;
  onToggle: () => void;
  /** The trade's timeline from the publisher's time to the entry. */
  timeline?: { steps: readonly TimelineStep[]; priceSource: string } | null;
  /** The candles round the trade, drawn in the details when the row has them. */
  chart?: ReactNode;
  /** Set when the page can replay a headline: the details then offer it. */
  replay?: RowReplay | null;
};

const CELL = "px-3 py-1.5 max-md:hidden";
const NONE = <span className="text-app-faint">—</span>;

function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={`size-3 shrink-0 text-app-muted transition-transform ${expanded ? "rotate-90" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}

/** A taken trade stands out; the others are muted, so a table of blocked rows is not a wall of warnings (the verdict above says why once). */
function StatusBadge({ label }: { label: string }) {
  return <Badge tone={label === "Taken" ? "good" : "neutral"}>{label}</Badge>;
}

/**
 * One trade in one line, and its details under it on a click. The whole line opens it; the button in its first cell is
 * the keyboard's way in, and its click reaches the line, so one press toggles once. Under 768 px the line is a card of two lines.
 */
export function TradeRow({ row, line, expanded, onToggle, timeline, chart, replay }: TradeRowProps) {
  const detailId = `trade-detail-${row.newsId}`;
  const title = row.article?.title ?? `News ${row.newsId}`;
  const net = row.money === null ? NONE : <span className={toneClass(row.money.netTone)}>{row.money.netText}</span>;
  return (
    <>
      <tr
        onClick={onToggle}
        className={`h-12 cursor-pointer border-t border-app-hairline whitespace-nowrap tabular-nums transition-colors hover:bg-app-chip/40 max-md:block max-md:h-auto ${expanded ? "bg-app-selected" : ""}`}
      >
        <th scope="row" className="px-3 py-1.5 text-left font-normal max-md:hidden">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailId}
            aria-label={`${row.statusLabel}: ${title}. Show the details`}
            className="accent-focus flex items-center gap-1.5 rounded-control"
          >
            <Chevron expanded={expanded} />
            <StatusBadge label={row.statusLabel} />
          </button>
        </th>
        <td className={`${CELL} text-app-muted`}>{line.readText}</td>
        <td className={`${CELL} w-full max-w-0 min-w-48`}>
          <span className="block truncate text-app-ink" title={title}>
            {title}
            {row.article?.language !== undefined && (
              <span className="ml-1.5 text-caption text-app-faint">{row.article.language}</span>
            )}
          </span>
        </td>
        <td className={`${CELL} ${WIDE} text-right text-app-muted`}>{row.article?.importance ?? NONE}</td>
        <td className={`${CELL} ${WIDE}`}>{line.moveText ?? NONE}</td>
        <td className={`${CELL} text-right ${row.money === null ? "" : toneClass(row.money.grossTone)}`}>
          {line.grossText ?? NONE}
        </td>
        <td className={`${CELL} text-right text-app-muted`}>{line.costText ?? NONE}</td>
        <td className={`${CELL} text-right`}>{net}</td>
        <td className="block px-1 py-3 whitespace-normal md:hidden">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailId}
            className="accent-focus flex w-full items-start gap-2 rounded-control text-left"
          >
            <Chevron expanded={expanded} />
            <span className="line-clamp-2 text-control text-app-ink">{title}</span>
          </button>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-5 text-caption text-app-muted">
            <StatusBadge label={row.statusLabel} />
            <span>{line.readText}</span>
            {line.costText !== null && <span>Cost {line.costText}</span>}
            <span className="ml-auto text-control">{net}</span>
          </span>
        </td>
      </tr>
      {expanded && (
        <tr id={detailId} className="max-md:block">
          <td colSpan={TRADE_COLUMNS.length} className="px-3 pb-4 max-md:block max-md:px-0">
            <TradeDetail row={row} timeline={timeline} chart={chart} replay={replay} />
          </td>
        </tr>
      )}
    </>
  );
}
