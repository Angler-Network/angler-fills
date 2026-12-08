import { formatBps, formatDecimal, formatUsd, LIQUIDITY_USD_PLACES } from "../../money";
import { SECONDS_PER_MINUTE } from "../../time";
import type { UnreliableRow } from "./row-types";

type Reason = UnreliableRow["reasons"][number];

const SIDE_LABELS: Record<Extract<Reason, { rule: "stale_price" }>["side"], string> = {
  sold_token: "sold token",
  bought_token: "bought token",
};

function minutes(seconds: number): string {
  return `${seconds / SECONDS_PER_MINUTE} min`;
}

/** One line per rule that failed, with the numbers it compared, so the reader can redo the check. */
export function reasonText(reason: Reason): string {
  switch (reason.rule) {
    case "low_liquidity":
      return `Pool liquidity ${formatUsd(reason.poolLiquidityUsd, LIQUIDITY_USD_PLACES)} is below the minimum of ${formatUsd(reason.minPoolLiquidityUsd, LIQUIDITY_USD_PLACES)} (today's value, not at the swap's time).`;
    case "stale_price": {
      const age =
        reason.ageSeconds === null
          ? "no earlier candle in the window"
          : `last trade before the swap ended ${minutes(reason.ageSeconds)} earlier`;
      return `Market price of the ${SIDE_LABELS[reason.side]} is old: ${age}, the limit is ${minutes(reason.maxAgeSeconds)}.`;
    }
    case "price_deviation":
      return `The fill ${formatDecimal(reason.fillPrice)} is ${formatBps(reason.deviationBps)} from the ${formatDecimal(reason.benchmarkFillPrice)} the market prices imply, the limit is ${formatBps(String(reason.maxPriceDeviationBps))}.`;
  }
}
