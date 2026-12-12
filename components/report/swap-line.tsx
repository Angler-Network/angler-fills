import { Badge } from "@/components/ui/badge";
import { DATA_ROW } from "@/components/ui/data-table";
import { formatRate, formatUsd } from "@/lib/format";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { formatUtcMinute } from "@/lib/report/view/format-time";
import { groupState } from "@/lib/report/view/swap-state";
import { groupFigures, type SwapGroup } from "@/lib/report/view/swap-groups";
import { shortAddress } from "@/lib/solana/tokens";
import { useCostTone } from "./cost-levels";

/** Columns of the line, counting the one that opens the detail. */
export const LINE_COLUMNS = 7;

export const LINE_HEADINGS = ["Time (UTC)", "Pair", "Venue", "Size (USD)", "Cost (USD)", "Cost rate", "State"] as const;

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
  const symbol = (address: string) => symbols[address] ?? shortAddress(address);
  return (
    <tr className={`${DATA_ROW} ${highlighted ? "bg-app-selected" : ""} whitespace-nowrap tabular-nums`}>
      <th scope="row" className="px-3 py-2 text-left font-normal">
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
      <td className="px-3 py-2">
        {symbol(first.swap.sold.address)} → {symbol(first.swap.bought.address)}
        {group.legs.length > 1 && (
          <>
            {" "}
            <Badge tone="neutral" title="One transaction through several pools: open it to see each leg">
              {group.legs.length} legs
            </Badge>
          </>
        )}
      </td>
      <td className="px-3 py-2 text-app-muted">{first.swap.dex}</td>
      <td className="px-3 py-2 text-right">{figures === null ? "n/a" : formatUsd(figures.valueIn)}</td>
      <td className={`px-3 py-2 text-right ${figures === null ? "" : tone.rate(figures.costBps)}`}>
        {figures === null ? "n/a" : formatUsd(figures.totalCost)}
      </td>
      <td className={`px-3 py-2 text-right ${figures === null ? "text-app-muted" : tone.rate(figures.costBps)}`}>
        {figures === null ? "n/a" : formatRate(figures.costBps)}
      </td>
      <td className="px-3 py-2">
        <Badge tone={state.tone} title={state.title}>
          {state.label}
        </Badge>
      </td>
    </tr>
  );
}
