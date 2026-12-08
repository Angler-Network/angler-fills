import { formatBps, formatUsd, parseDecimal, USD_PLACES } from "@/lib/money";
import type { WalletReport } from "@/lib/report/ingest/report-schema";
import { barPercents } from "@/lib/report/view/bar-shares";
import { costTextClass } from "./cost-tone";

type TotalsBarsProps = {
  title: string;
  groups: WalletReport["totals"]["byToken"];
  /** The text shown for a key. The full key is always in the tooltip. */
  labelOf?: (key: string) => string;
  /** Groups listed at first; the rest are behind "Show all". Without it every group is listed. */
  limit?: number;
};

type TotalsGroup = WalletReport["totals"]["byToken"][number];

function TotalsBar({ group, label, percent }: { group: TotalsGroup; label: string; percent: string }) {
  const gain = parseDecimal(group.totalCost).lt(0);
  return (
    <li className="grid grid-cols-[11rem_1fr_auto] items-center gap-2 text-body">
      <span className="truncate font-mono text-app-muted" title={group.key}>
        {label}
      </span>
      <span aria-hidden className="h-2 rounded-control bg-app-chip">
        <span
          className={`block h-2 rounded-control ${gain ? "bg-app-up" : "bg-app-down"}`}
          style={{ width: `${percent}%` }}
        />
      </span>
      <span className="text-right tabular-nums">
        <span className={costTextClass(group.totalCost)}>{formatUsd(group.totalCost, USD_PLACES)}</span>
        <span className="ml-2 text-label text-app-faint">
          {formatBps(group.costBps)} · {group.swaps} {group.swaps === 1 ? "swap" : "swaps"}
        </span>
      </span>
    </li>
  );
}

function identity(key: string): string {
  return key;
}

/** One bar per group, as long as its total cost. Groups arrive sorted by the report math. */
export function TotalsBars({ title, groups, labelOf = identity, limit = groups.length }: TotalsBarsProps) {
  const percents = barPercents(groups.map((group) => group.totalCost));
  const rows = groups.map((group, index) => (
    <TotalsBar key={group.key} group={group} label={labelOf(group.key)} percent={percents[index] ?? "0"} />
  ));
  return (
    <section aria-label={title} className="rounded-card bg-app-card p-4">
      <h2 className="mb-3 text-title">{title}</h2>
      {groups.length === 0 ? (
        <p className="text-body text-app-muted">No priced swaps.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">{rows.slice(0, limit)}</ul>
          {rows.length > limit && (
            <details className="mt-2">
              <summary className="cursor-pointer text-label text-app-muted">
                Show all {rows.length} (the other {rows.length - limit})
              </summary>
              <ul className="mt-2 flex flex-col gap-2">{rows.slice(limit)}</ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
