"use client";

import { type LiveSwap, useLiveEntryCost } from "@/hooks/use-live-entry-cost";
import { formatRateParts, formatTokenAmount } from "@/lib/format";
import { parseDecimal } from "@/lib/money";
import { formatUtcSecond } from "@/lib/report/view/format-time";
import { MS_PER_SECOND } from "@/lib/time";

type LiveCostLineProps = {
  swap: LiveSwap;
  /** The entry's input token, for the amount the swap card is asked for. */
  input: { symbol: string; decimals: number };
};

/** The entry swap's cost as the swap card prices it now, next to the cost the backtest was quoted at. */
export function LiveCostLine({ swap, input }: LiveCostLineProps) {
  const cost = useLiveEntryCost(swap);
  const amount = formatTokenAmount(parseDecimal(swap.amount).div(parseDecimal("10").pow(input.decimals)), input.symbol);
  return (
    <p className="text-caption text-app-muted" aria-live="off">
      Now, read again every 10 seconds: the entry swap ({amount}) costs{" "}
      {cost === null ? (
        "…"
      ) : (
        <>
          <span className="font-medium text-app-ink tabular-nums">{formatRateParts(cost.bps).percent}</span> (
          {formatRateParts(cost.bps).basis}), read{" "}
          {formatUtcSecond(Math.floor(Date.parse(cost.readAt) / MS_PER_SECOND))}
        </>
      )}
      . The swap card shows the same for the same amount. The totals keep the cost quoted for the backtest.
    </p>
  );
}
