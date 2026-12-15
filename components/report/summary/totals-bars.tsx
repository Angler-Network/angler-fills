import { formatRate, formatUsd } from "@/lib/shared/format";
import { parseDecimal } from "@/lib/shared/money";
import type { WalletReport } from "@/lib/report/schema/report-schema";
import { SourceChip } from "@/components/ui/source-chip";
import { PROVIDERS } from "@/lib/shared/links";
import { barPercents } from "@/lib/report/view/summary/bar-shares";
import { useCostTone } from "../cost-levels";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type TotalsBarsProps = {
  title: string;
  groups: WalletReport["totals"]["byToken"];
  /** Where the prices behind the sums were read. */
  provenance: WalletReport["provenance"]["coingecko"];
  /** The text shown for a key. The full key is always in the tooltip. */
  labelOf?: (key: string) => string;
  /** Groups listed at first; the rest are behind "Show all". Without it every group is listed. */
  limit?: number;
};

type TotalsGroup = WalletReport["totals"]["byToken"][number];

function TotalsBar({ group, label, percent }: { group: TotalsGroup; label: string; percent: string }) {
  const gain = parseDecimal(group.totalCost).lt(0);
  const tone = useCostTone();
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 text-control">
      <span className="truncate font-mono text-app-muted" title={group.key}>
        {label}
      </span>
      <span className="flex flex-col items-end tabular-nums">
        <span className={tone.rate(group.costBps)}>{formatUsd(group.totalCost)}</span>
        <span className="whitespace-nowrap text-caption text-app-faint">
          {formatRate(group.costBps)} · {group.swaps} {group.swaps === 1 ? "swap" : "swaps"}
        </span>
        {group.assumedUnitSwaps > 0 && (
          <span
            className="block text-caption text-app-warn"
            title="The unit of a tokenized stock's amounts could not be read from the transaction, so the cost of these swaps is off by up to this much"
          >
            Unit assumed in {group.assumedUnitSwaps} {group.assumedUnitSwaps === 1 ? "swap" : "swaps"}: cost off by up
            to {formatUsd(group.assumedUnitBound)}
          </span>
        )}
      </span>
      <span aria-hidden className="col-span-2 h-2 rounded-control bg-app-chip">
        <span
          className={`block h-2 rounded-control ${gain ? "bg-app-up" : "bg-app-down"}`}
          style={{ width: `${percent}%` }}
        />
      </span>
    </li>
  );
}

function identity(key: string): string {
  return key;
}

/** One bar per group, as long as its total cost. Groups arrive sorted by the report math. */
export function TotalsBars({ title, groups, provenance, labelOf = identity, limit = groups.length }: TotalsBarsProps) {
  const percents = barPercents(groups.map((group) => group.totalCost));
  const rows = groups.map((group, index) => (
    <TotalsBar key={group.key} group={group} label={labelOf(group.key)} percent={percents[index] ?? "0"} />
  ));
  return (
    <Card gap="none" label={title} title={title}>
      {groups.length === 0 ? (
        <Notice announce={false}>
          No swap has a market price, so there is nothing to add up here. The counts above say why.
        </Notice>
      ) : (
        <>
          <ul className="flex flex-col gap-3">{rows.slice(0, limit)}</ul>
          {rows.length > limit && (
            <details className="mt-2">
              <summary className="cursor-pointer text-caption text-app-muted">
                Show all {rows.length} (the other {rows.length - limit})
              </summary>
              <ul className="mt-3 flex flex-col gap-3">{rows.slice(limit)}</ul>
            </details>
          )}
        </>
      )}
      <div className="mt-3">
        <SourceChip
          subject="Sums of the swaps with a price; prices"
          provider={PROVIDERS.coingecko}
          provenance={provenance}
        />
      </div>
    </Card>
  );
}
