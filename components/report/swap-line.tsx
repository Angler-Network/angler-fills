import { Badge } from "@/components/ui/badge";
import { DATA_ROW, PHONE_CARD, PHONE_LABEL } from "@/components/ui/data-table";
import { formatRate, formatUsd } from "@/lib/shared/format";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { formatUtcMinute } from "@/lib/shared/format-time";
import { FEE_NOT_READ_LABEL, groupFeeNote, groupState } from "@/lib/report/view/swap-state";
import { groupFigures, type SwapGroup, venuesOf } from "@/lib/report/view/swap-groups";
import { shortAddress } from "@/lib/solana/tokens";
import { useCostTone } from "./cost-levels";

/** Columns of the line, counting the one that opens the detail. */
export const LINE_COLUMNS = 7;

export const LINE_HEADINGS = ["Time (UTC)", "Pair", "Venue", "Size (USD)", "Cost (USD)", "Cost rate", "State"] as const;
/** The headings of the number columns, right-aligned like their cells. */
export const LINE_NUMERIC = new Set<string>(["Size (USD)", "Cost (USD)", "Cost rate"]);

/** A figure the report could not price: a faint dash, with the reason for a screen reader. */
function NoFigure() {
  return (
    <span className="text-app-faint">
      <span aria-hidden>—</span>
      <span className="sr-only">not priced</span>
    </span>
  );
}

/** The tag of a transaction whose network fee was not read. It comes before the figure on a wide screen so the figures stay aligned. */
function FeeNotRead({ note }: { note: string }) {
  return (
    <span className="md:order-first">
      <Badge tone="warn" title={note}>
        <span aria-hidden>{FEE_NOT_READ_LABEL}</span>
        <span className="sr-only">{note}</span>
      </Badge>
    </span>
  );
}

type SwapLineProps = {
  group: SwapGroup;
  symbols: WalletReport["tokenSymbols"];
  expanded: boolean;
  detailId: string;
  highlighted: boolean;
  onToggle: () => void;
};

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

/** One swap, or the swaps of one transaction, in one line. The first cell opens the inputs of its cost. */
export function SwapLine({ group, symbols, expanded, detailId, highlighted, onToggle }: SwapLineProps) {
  const tone = useCostTone();
  const [first] = group.legs;
  if (first === undefined) return null;
  const figures = groupFigures(group);
  const state = groupState(group);
  const feeNote = groupFeeNote(group);
  const symbol = (address: string) => symbols[address] ?? shortAddress(address);
  return (
    <tr className={`${DATA_ROW} ${highlighted ? "bg-app-selected" : ""} ${PHONE_CARD} whitespace-nowrap tabular-nums`}>
      <th
        scope="row"
        className="px-3 py-2 text-left font-normal max-md:col-start-1 max-md:row-start-1 max-md:p-0 max-md:whitespace-nowrap"
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={detailId}
          onClick={onToggle}
          className="flex items-center gap-1.5"
        >
          <Chevron expanded={expanded} />
          {formatUtcMinute(first.swap.timestamp)}
        </button>
      </th>
      <td className="px-3 py-2 max-md:row-start-2 max-md:p-0 max-md:whitespace-nowrap">
        {symbol(first.swap.sold.address)} to {symbol(first.swap.bought.address)}
        {group.legs.length > 1 && (
          <>
            {" "}
            <Badge tone="neutral" title="One transaction through several pools: open it to see each swap">
              {group.legs.length} swaps
            </Badge>
          </>
        )}
      </td>
      <td className="px-3 py-2 text-app-muted max-md:hidden">{venuesOf(group)}</td>
      <td data-label="Size" className={`px-3 py-2 text-right max-md:row-start-2 ${PHONE_LABEL}`}>
        {figures === null ? <NoFigure /> : formatUsd(figures.valueIn)}
      </td>
      <td
        data-label="Cost"
        className={`px-3 py-2 text-right max-md:row-start-3 max-md:text-left ${PHONE_LABEL} ${figures === null ? "" : tone.rate(figures.costBps)}`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span>{figures === null ? <NoFigure /> : formatUsd(figures.totalCost)}</span>
          {feeNote !== null && <FeeNotRead note={feeNote} />}
        </span>
      </td>
      <td
        className={`px-3 py-2 text-right max-md:row-start-3 max-md:p-0 ${figures === null ? "text-app-muted" : tone.rate(figures.costBps)}`}
      >
        {figures === null ? <NoFigure /> : formatRate(figures.costBps)}
      </td>
      <td className="px-3 py-2 max-md:col-start-2 max-md:row-start-1 max-md:justify-self-end max-md:p-0">
        <Badge tone={state.tone} title={state.title}>
          {state.label}
        </Badge>
      </td>
    </tr>
  );
}
