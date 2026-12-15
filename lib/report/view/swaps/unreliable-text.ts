import { formatRate } from "@/lib/shared/format";
import { SECONDS_PER_MINUTE } from "../../../shared/time";
import type { UnreliableRow } from "./row-types";

type Reason = UnreliableRow["reasons"][number];

const SIDE_LABELS: Record<Extract<Reason, { rule: "stale_price" }>["side"], string> = {
  sold_token: "sold token",
  bought_token: "bought token",
};

function minutes(seconds: number): string {
  return `${seconds / SECONDS_PER_MINUTE} min`;
}

/** How long the pool had no trade before the swap, as the row shows it next to a market price. */
export function ageText(ageSeconds: number | null): string {
  return ageSeconds === null ? "no earlier candle" : `age ${minutes(ageSeconds)}`;
}

/** One line per rule that failed, with the numbers it compared and its limit, so the reader can redo the check. */
export function reasonText(reason: Reason): string {
  switch (reason.rule) {
    case "stale_price": {
      const age =
        reason.ageSeconds === null
          ? "Coingecko returned no candle before the swap"
          : `the last trade before the swap ended ${minutes(reason.ageSeconds)} earlier`;
      return `The market price of the ${SIDE_LABELS[reason.side]} is old: ${age}, the limit is ${minutes(reason.maxAgeSeconds)}.`;
    }
    case "far_fill":
      return `The fill is ${formatRate(reason.deviationBps)} from the market price, above the limit of ${formatRate(String(reason.maxPriceDeviationBps))}. The pool may have moved inside the minute before the swap, so the market price at the previous close is not the price the swap could have had.`;
  }
}
